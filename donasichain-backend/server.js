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

const jwtSecret = process.env.JWT_SECRET || "";
if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET wajib diisi dengan minimal 32 karakter.");
}

app.disable("x-powered-by");
const allowedOrigins = new Set(
  (process.env.CLIENT_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error("Origin tidak diizinkan."));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json({ limit: "20kb" }));

// Webhook universal — handle semua notifikasi Midtrans
// Bypass CORS untuk server-to-server call dari Midtrans (tidak ada Origin header)
app.post("/api/webhook", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  next();
}, (req, res) => {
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
  if (err.message === "Origin tidak diizinkan.") {
    return res.status(403).json({ success: false, message: "Origin tidak diizinkan." });
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, message: "Terjadi kesalahan server." });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`DonasiChain API berjalan di http://localhost:${PORT}`);
  startScheduler();
});
