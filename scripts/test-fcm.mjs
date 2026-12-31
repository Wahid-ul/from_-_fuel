// Tests Firebase service-account credentials end-to-end:
//   1. Exchanges the service account JWT for an FCM OAuth access token
//   2. Optionally sends a test push to a device token
//
// Usage:
//   node scripts/test-fcm.mjs <path-to-service-account.json> [fcm-device-token]

import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";

const saPath = process.argv[2];
const deviceToken = process.argv[3];
if (!saPath) {
  console.error("Usage: node scripts/test-fcm.mjs <service-account.json> [device-token]");
  process.exit(1);
}

const sa = JSON.parse(readFileSync(saPath, "utf8"));
console.log(`Project : ${sa.project_id}`);
console.log(`Client  : ${sa.client_email}`);

const b64u = (value) =>
  Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

const now = Math.floor(Date.now() / 1000);
const unsigned =
  b64u({ alg: "RS256", typ: "JWT" }) +
  "." +
  b64u({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  });

const signer = createSign("RSA-SHA256");
signer.update(unsigned);
const jwt = `${unsigned}.${signer.sign(sa.private_key, "base64url")}`;

const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${jwt}`,
});
const tokenData = await tokenRes.json();

if (!tokenRes.ok || !tokenData.access_token) {
  console.error("AUTH FAILED:", JSON.stringify(tokenData, null, 2));
  process.exit(1);
}
console.log("Auth OK — got FCM access token");

if (!deviceToken) {
  console.log("\nNo device token given — auth verified. To test delivery, pass a token from device_push_tokens.");
  process.exit(0);
}

const sendRes = await fetch(
  `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenData.access_token}`,
    },
    body: JSON.stringify({
      message: {
        token: deviceToken,
        notification: { title: "Form & Fuel", body: "FCM test — keys are working!" },
        android: { priority: "HIGH" },
      },
    }),
  },
);
console.log(`Send status: ${sendRes.status}`);
console.log(await sendRes.text());
