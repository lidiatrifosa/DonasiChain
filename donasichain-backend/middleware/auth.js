const jwt = require("jsonwebtoken");
const db = require("../config/db");

// Verifikasi JWT — wajib login
async function authenticate(req, res, next) {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Token tidak ditemukan." });
  }

  const token = authHeader.split(" ")[1];
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ success: false, message: "Token tidak valid atau sudah kedaluwarsa." });
  }

  if (!Number.isSafeInteger(decoded.id) || decoded.id < 1) {
    return res.status(401).json({ success: false, message: "Token tidak valid atau sudah kedaluwarsa." });
  }

  let users;
  try {
    [users] = await db.query(
      "SELECT id, email, role FROM users WHERE id = ?",
      [decoded.id]
    );
  } catch (err) {
    console.error("authenticate error:", err);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan server." });
  }

  if (users.length === 0) {
    return res.status(401).json({ success: false, message: "Sesi tidak lagi berlaku." });
  }

  req.user = users[0];
  return next();
}

// Batasi akses berdasarkan role
function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: "Akses ditolak." });
    }
    next();
  };
}

module.exports = { authenticate, authorize };
