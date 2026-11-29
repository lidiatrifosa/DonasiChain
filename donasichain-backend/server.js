const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth.routes");
const campaignRoutes = require("./routes/campaign.routes");
const donationRoutes = require("./routes/donation.routes");
const transactionRoutes = require("./routes/transaction.routes");
const adminRoutes = require("./routes/admin.routes");
const voluntaryRoutes = require("./routes/voluntary.routes");
const { startScheduler } = require("./scheduler");

const { handleWebhook } = require("./controllers/donation.controller");
const { handleVoluntaryWebhook } = require("./controllers/voluntary.controller");

const app = express();

app.use(cors());
app.use(express.json());

// Webhook universal — handle semua notifikasi Midtrans
app.post("/api/webhook", (req, res) => {
  const orderId = req.body?.order_id || "";
  if (orderId.startsWith("VOLUNTARY-")) {
    return handleVoluntaryWebhook(req, res);
  }
  return handleWebhook(req, res);
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/campaigns", campaignRoutes);
app.use("/api/donations", donationRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/voluntary", voluntaryRoutes);

// Health check
app.get("/", (req, res) => {
  res.json({ success: true, message: "DonasiChain API berjalan." });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Endpoint tidak ditemukan." });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, message: "Terjadi kesalahan server." });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`DonasiChain API berjalan di http://localhost:${PORT}`);
  startScheduler();
});
