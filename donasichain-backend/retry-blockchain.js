"use strict";

/**
 * Retry otomatis pencatatan blockchain untuk donasi yang gagal.
 * - Cek donasi dengan blockchain_status = 'failed'
 * - Reset status kampanye di kontrak bila TARGET_REACHED
 * - Record ulang donasi ke blockchain
 * Jalankan: RETRY_LOOP=true node retry-blockchain.js (loop tiap 60 detik)
 * atau: node retry-blockchain.js (sekali)
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const { ethers } = require("ethers");
const db = require("./config/db");
const { recordDonationOnChain } = require("./config/blockchain");

const ABI = [
  "function updateCampaignStatus(uint256 campaignId, string calldata newStatus) external",
  "function getCampaign(uint256 campaignId) external view returns (uint256 id, string memory title, uint256 targetAmount, uint256 collectedAmount, uint256 createdAt, uint256 deadline, uint256 extendedDeadline, string memory status)",
];

async function ensureCampaignActive(contract, campaignId) {
  const c = await contract.getCampaign(campaignId);
  if (c.status !== "ACTIVE" && c.status !== "EXTENDED") {
    const tx = await contract.updateCampaignStatus(campaignId, "ACTIVE");
    await tx.wait();
    console.log(`[retry] Kampanye ${campaignId} direset ke ACTIVE`);
  }
}

async function retryFailedDonations() {
  const [failed] = await db.query(
    "SELECT id, order_id, campaign_id, amount FROM donations WHERE payment_status = 'success' AND (blockchain_status = 'failed' OR blockchain_status = 'not_recorded')"
  );

  if (failed.length === 0) {
    console.log("[retry] Tidak ada donasi yang perlu di-retry");
    return;
  }

  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  const wallet = new ethers.Wallet(process.env.BACKEND_WALLET_PRIVATE_KEY, provider);
  const contract = new ethers.Contract(process.env.CONTRACT_ADDRESS, ABI, wallet);

  const resetCache = new Set();

  for (const d of failed) {
    try {
      if (!resetCache.has(d.campaign_id)) {
        await ensureCampaignActive(contract, d.campaign_id);
        resetCache.add(d.campaign_id);
      }

      const txHash = await recordDonationOnChain(d.campaign_id, d.order_id, d.amount);
      if (txHash) {
        await db.query(
          "UPDATE donations SET blockchain_status = 'recorded', blockchain_tx_hash = ? WHERE order_id = ?",
          [txHash, d.order_id]
        );
        console.log(`[retry] OK ${d.order_id} -> ${txHash}`);
      } else {
        console.log(`[retry] GAGAL ${d.order_id}`);
      }
    } catch (e) {
      console.error(`[retry] Error ${d.order_id}:`, e.message.substring(0, 100));
    }
  }
}

async function main() {
  console.log(`[retry] Mulai ${new Date().toISOString()}`);
  try {
    await retryFailedDonations();
  } catch (e) {
    console.error("[retry] Fatal:", e.message);
  }
  console.log("[retry] Selesai");
}

if (process.env.RETRY_LOOP === "true") {
  const INTERVAL_MS = parseInt(process.env.RETRY_INTERVAL_MS || "60000", 10);
  main();
  setInterval(main, INTERVAL_MS);
} else {
  main().then(() => process.exit(0));
}
