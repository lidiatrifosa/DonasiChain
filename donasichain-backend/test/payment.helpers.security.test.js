"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");
const { verifyWebhookSignature } = require("../utils/payment.helpers");

const serverKey = "unit-test-server-key";
const notification = {
  order_id: "DONASI-6b4d8cf95fb6b96fd7f68b60d7e3ac14",
  status_code: "200",
  gross_amount: "50000.00",
};

function signatureFor(data, key = serverKey) {
  return crypto.createHash("sha512")
    .update(data.order_id + data.status_code + data.gross_amount + key)
    .digest("hex");
}

test("accepts a valid Midtrans signature", () => {
  assert.equal(
    verifyWebhookSignature(
      { ...notification, signature_key: signatureFor(notification) },
      serverKey,
    ),
    true,
  );
});

test("rejects malformed or incomplete signature input without throwing", () => {
  assert.equal(verifyWebhookSignature(null, serverKey), false);
  assert.equal(verifyWebhookSignature(notification, serverKey), false);
  assert.equal(
    verifyWebhookSignature({ ...notification, signature_key: "not-a-signature" }, serverKey),
    false,
  );
  assert.equal(
    verifyWebhookSignature({ ...notification, order_id: null, signature_key: "a".repeat(128) }, serverKey),
    false,
  );
  assert.equal(
    verifyWebhookSignature({ ...notification, signature_key: signatureFor(notification) }, ""),
    false,
  );
});

test("rejects changed webhook fields and a signature from another key", () => {
  const signature = signatureFor(notification);
  assert.equal(
    verifyWebhookSignature(
      { ...notification, gross_amount: "50001.00", signature_key: signature },
      serverKey,
    ),
    false,
  );
  assert.equal(
    verifyWebhookSignature(
      { ...notification, signature_key: signatureFor(notification, "wrong-key") },
      serverKey,
    ),
    false,
  );
});
