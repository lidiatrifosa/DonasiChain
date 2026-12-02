"use strict";

const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const db = require("../config/db");

async function promoteUser() {
  const userId = Number(process.argv[2]);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    throw new Error("Gunakan: npm run admin:promote -- <user_id>");
  }

  const [users] = await db.query(
    "SELECT id, name, email, role FROM users WHERE id = ?",
    [userId]
  );
  if (users.length === 0) {
    throw new Error(`User dengan ID ${userId} tidak ditemukan.`);
  }

  const user = users[0];
  if (user.role === "admin") {
    console.log(`User ID ${userId} sudah memiliki role admin.`);
    return;
  }

  console.log(`Akun yang akan dipromosikan: ${user.name} (${user.email})`);
  const prompt = readline.createInterface({ input: stdin, output: stdout });
  try {
    const confirmation = await prompt.question(`Ketik PROMOTE ${userId} untuk melanjutkan: `);
    if (confirmation !== `PROMOTE ${userId}`) {
      throw new Error("Promosi dibatalkan; role tidak diubah.");
    }
  } finally {
    prompt.close();
  }

  await db.query("UPDATE users SET role = 'admin' WHERE id = ?", [userId]);
  console.log(`User ID ${userId} sekarang admin. Token lama akan mengikuti role terbaru dari database.`);
}

promoteUser()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.end();
  });
