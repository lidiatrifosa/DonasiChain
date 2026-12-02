"use strict";

const crypto = require("crypto");

function verifyWebhookSignature(notification, serverKey) {
  if (
    !notification ||
    typeof serverKey !== "string" ||
    serverKey.length === 0 ||
    typeof notification.order_id !== "string" ||
    typeof notification.status_code !== "string" ||
    typeof notification.gross_amount !== "string" ||
    typeof notification.signature_key !== "string" ||
    !/^[a-f\d]{128}$/i.test(notification.signature_key)
  ) {
    return false;
  }

  const raw = notification.order_id + notification.status_code + notification.gross_amount + serverKey;
  const expected = crypto.createHash("sha512").update(raw).digest();
  const received = Buffer.from(notification.signature_key, "hex");
  return crypto.timingSafeEqual(received, expected);
}

function mapMidtransStatus(transaction_status, fraud_status) {
  if (transaction_status === "capture") {
    if (fraud_status === "accept") return "success";
    if (fraud_status === "challenge") return "pending";
    return "failed";
  }
  if (transaction_status === "settlement") return "success";
  if (["cancel", "deny", "failure"].includes(transaction_status)) return "failed";
  if (transaction_status === "expire") return "expired";
  if (transaction_status === "pending") return "pending";
  return "pending";
}

function isFinalPaymentStatus(paymentStatus) {
  return ["success", "failed", "expired"].includes(paymentStatus);
}

function applySnapTokenVisibility(donation) {
  if (donation.payment_status !== "pending") {
    delete donation.snap_token;
  }
  return donation;
}

function webhookAmountMatchesDb(grossAmountStr, dbAmount) {
  if (
    typeof grossAmountStr !== "string" ||
    !/^\d+(\.\d{1,2})?$/.test(grossAmountStr)
  ) {
    return false;
  }

  const parsed = Number(grossAmountStr);

  if (!Number.isFinite(parsed) || !Number.isSafeInteger(Number(dbAmount))) {
    return false;
  }

  return parsed === Number(dbAmount);
}

module.exports = {
  verifyWebhookSignature,
  mapMidtransStatus,
  isFinalPaymentStatus,
  applySnapTokenVisibility,
  webhookAmountMatchesDb,
  calculatePlatformFee,
};

/**
 * Hitung platform fee dan net amount dari nominal bruto.
 * Fee hanya untuk donasi kampanye, bukan donasi sukarela.
 * Ini adalah pencatatan akuntansi — belum ada mekanisme pemisahan dana nyata.
 * @param {number} amount - Nominal bruto dalam Rupiah
 * @param {number} feePercent - Persentase fee (default dari env)
 * @returns {{ platformFee: number, netAmount: number }}
 */
function calculatePlatformFee(amount, feePercent) {
  const pct = feePercent ?? parseFloat(process.env.PLATFORM_FEE_PERCENT || "5");
  const platformFee = Math.round(amount * pct / 100);
  const netAmount = amount - platformFee;
  return { platformFee, netAmount };
}
