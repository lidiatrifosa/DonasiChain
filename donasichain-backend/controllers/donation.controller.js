const midtransClient = require("midtrans-client");
const crypto = require("crypto");
const db = require("../config/db");
const { recordDonationOnChain } = require("../config/blockchain");
const {
  verifyWebhookSignature,
  mapMidtransStatus,
  isFinalPaymentStatus,
  applySnapTokenVisibility,
  webhookAmountMatchesDb,
  calculatePlatformFee,
} = require("../utils/payment.helpers");

const snap = new midtransClient.Snap({
  isProduction: false,
  serverKey: process.env.MIDTRANS_SERVER_KEY,
  clientKey: process.env.MIDTRANS_CLIENT_KEY,
});

async function createDonation(req, res) {
  const { campaign_id, amount, message } = req.body;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [campaigns] = await conn.query(
      "SELECT * FROM campaigns WHERE id = ? AND is_approved = TRUE",
      [campaign_id]
    );
    if (campaigns.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Kampanye tidak ditemukan atau belum disetujui." });
    }

    const campaign = campaigns[0];
    const acceptableStatuses = ["active", "extended"];
    if (!acceptableStatuses.includes(campaign.status)) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Kampanye tidak menerima donasi saat ini." });
    }

    const order_id = `DONASI-${crypto.randomBytes(16).toString("hex")}`;

    const [users] = await conn.query("SELECT name, email FROM users WHERE id = ?", [req.user.id]);
    const user = users[0];

    const midtransParam = {
      transaction_details: {
        order_id,
        gross_amount: parseInt(amount),
      },
      customer_details: {
        first_name: user.name,
        email: user.email,
      },
      item_details: [
        {
          id: `CAMPAIGN-${campaign_id}`,
          price: parseInt(amount),
          quantity: 1,
          name: `Donasi: ${campaign.title}`.substring(0, 50),
        },
      ],
    };

    let transaction;
    try {
      transaction = await snap.createTransaction(midtransParam);
    } catch (gatewayError) {
      await conn.rollback();

      if (Number(gatewayError.httpStatusCode) === 401) {
        console.error("createDonation: Midtrans Sandbox menolak kredensial (401).");
        return res.status(503).json({
          success: false,
          message: "Pembayaran belum tersedia: konfigurasi Midtrans Sandbox ditolak. Admin perlu memeriksa kredensial Sandbox.",
        });
      }

      console.error("createDonation: Midtrans gagal membuat transaksi:", {
        status: gatewayError.httpStatusCode || null,
        code: gatewayError.code || null,
      });
      return res.status(502).json({
        success: false,
        message: "Layanan pembayaran sedang bermasalah. Coba lagi beberapa saat.",
      });
    }

    const [result] = await conn.query(
      `INSERT INTO donations (campaign_id, user_id, order_id, amount, snap_token, message)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [campaign_id, req.user.id, order_id, parseInt(amount), transaction.token, message || null]
    );

    await conn.commit();

    return res.status(201).json({
      success: true,
      message: "Donasi berhasil dibuat. Selesaikan pembayaran.",
      data: {
        donation_id: result.insertId,
        order_id,
        snap_token: transaction.token,
        redirect_url: transaction.redirect_url,
        amount: parseInt(amount),
      },
    });
  } catch (err) {
    await conn.rollback();
    console.error("createDonation error:", err);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan server." });
  } finally {
    conn.release();
  }
}

async function handleWebhook(req, res) {
  const notification = req.body;

  if (!verifyWebhookSignature(notification, process.env.MIDTRANS_SIGNATURE_KEY || process.env.MIDTRANS_SERVER_KEY)) {
    console.warn(`Webhook: signature tidak valid. order_id=${notification.order_id}`);
    return res.status(200).json({ success: false, message: "Signature tidak valid." });
  }

  const { order_id, transaction_status, fraud_status, payment_type, transaction_id } = notification;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [donations] = await conn.query(
      "SELECT * FROM donations WHERE order_id = ? FOR UPDATE",
      [order_id]
    );

    if (donations.length === 0) {
      await conn.rollback();
      return res.status(200).json({ success: false, message: "Donasi tidak ditemukan." });
    }

    const donation = donations[0];

    if (!webhookAmountMatchesDb(notification.gross_amount, donation.amount)) {
      await conn.rollback();
      console.warn(`Webhook: nominal tidak cocok. order_id=${order_id}`);
      return res.status(200).json({ success: false, message: "Nominal tidak cocok." });
    }

    if (isFinalPaymentStatus(donation.payment_status)) {
      await conn.rollback();
      console.log(`Webhook: notifikasi berulang diabaikan. order_id=${order_id} status=${donation.payment_status}`);
      return res.status(200).json({ success: true, message: "Notifikasi sudah diproses sebelumnya." });
    }

    const newPaymentStatus = mapMidtransStatus(transaction_status, fraud_status);

    await conn.query(
      `UPDATE donations
       SET payment_status = ?, payment_method = ?, midtrans_transaction_id = ?, updated_at = NOW()
       WHERE order_id = ?`,
      [newPaymentStatus, payment_type || null, transaction_id || null, order_id]
    );

    if (newPaymentStatus === "success") {
      // Hitung platform fee (pencatatan akuntansi — belum ada pemisahan dana nyata)
      const { platformFee, netAmount } = calculatePlatformFee(donation.amount);
      await conn.query(
        `UPDATE donations
         SET platform_fee_amount = ?, net_amount = ?
         WHERE order_id = ?`,
        [platformFee, netAmount, order_id]
      );

      await conn.query(
        "UPDATE campaigns SET collected_amount = collected_amount + ? WHERE id = ?",
        [donation.amount, donation.campaign_id]
      );

      const [updatedCampaign] = await conn.query(
        "SELECT * FROM campaigns WHERE id = ?",
        [donation.campaign_id]
      );
      const campaign = updatedCampaign[0];

if (
  campaign.collected_amount >= campaign.target_amount &&
  campaign.status !== "target_reached" &&
  campaign.status !== "released"
) {
  await conn.query(
    "UPDATE campaigns SET status = 'target_reached' WHERE id = ?",
    [donation.campaign_id]
  );

  await conn.query(
    `INSERT INTO campaign_status_logs (campaign_id, old_status, new_status, note)
     VALUES (?, ?, 'target_reached', 'Target dana tercapai secara otomatis.')`,
    [donation.campaign_id, campaign.status]
  );
}

await conn.commit();

      setImmediate(async () => {
  try {
    await db.query(
      "UPDATE donations SET blockchain_status = 'pending' WHERE order_id = ?",
      [order_id]
    );

    const txHash = await recordDonationOnChain(
      donation.campaign_id,
      order_id,
      donation.amount
    );

          if (txHash) {
            await db.query(
              "UPDATE donations SET blockchain_tx_hash = ?, blockchain_status = 'recorded' WHERE order_id = ?",
              [txHash, order_id]
            );
          } else {
            await db.query(
              "UPDATE donations SET blockchain_status = 'failed' WHERE order_id = ?",
              [order_id]
            );
          }
        } catch (blockchainErr) {
          console.error("Blockchain async error:", blockchainErr.message);
          await db.query(
            "UPDATE donations SET blockchain_status = 'failed' WHERE order_id = ?",
            [order_id]
          );
        }
      });
    } else {
      await conn.commit();
    }

    return res.status(200).json({ success: true, message: "Notifikasi berhasil diproses." });
  } catch (err) {
    await conn.rollback();
    console.error("handleWebhook error:", err);
    return res.status(200).json({ success: false, message: "Terjadi kesalahan saat memproses notifikasi." });
  } finally {
    conn.release();
  }
}

async function getDonationById(req, res) {
  try {
    const [rows] = await db.query(
      `SELECT d.id, d.order_id, d.amount, d.payment_status, d.payment_method,
              d.blockchain_tx_hash, d.blockchain_status, d.message, d.created_at,
              c.title AS campaign_title, c.id AS campaign_id
       FROM donations d
       JOIN campaigns c ON d.campaign_id = c.id
       WHERE d.id = ? AND d.user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Donasi tidak ditemukan." });
    }

    return res.status(200).json({ success: true, data: rows[0] });
  } catch (err) {
    console.error("getDonationById error:", err);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan server." });
  }
}

async function getDonationStatusByOrderId(req, res) {
  try {
    const [rows] = await db.query(
      `SELECT d.order_id, d.amount, d.platform_fee_amount, d.net_amount,
              d.payment_status, d.payment_method,
              d.snap_token, d.blockchain_tx_hash, d.blockchain_status, d.created_at, d.updated_at,
              c.title AS campaign_title, c.id AS campaign_id
       FROM donations d
       JOIN campaigns c ON d.campaign_id = c.id
       WHERE d.order_id = ? AND d.user_id = ?`,
      [req.params.order_id, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Donasi tidak ditemukan." });
    }

    return res.status(200).json({ success: true, data: applySnapTokenVisibility(rows[0]) });
  } catch (err) {
    console.error("getDonationStatusByOrderId error:", err);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan server." });
  }
}

module.exports = { createDonation, handleWebhook, getDonationById, getDonationStatusByOrderId };
