import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function signSvixBody(rawBody: string, secret: string) {
  const id = "evt_route_security_test";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const encodedSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const secretBytes = Uint8Array.from(atob(encodedSecret), character => character.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", secretBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, signed));
  return new Headers({
    "Content-Type": "application/json",
    "svix-id": id,
    "svix-timestamp": timestamp,
    "svix-signature": `v1,${toBase64(signature)}`
  });
}

test("Radar health diagnostics require founder authentication", async () => {
  const response = await worker.fetch(
    new Request("https://radar.test/health?tenant_id=tenant_victim"),
    { FOUNDER_SERVICE_KEY: "founder-secret" } as any,
    {} as any
  );
  assert.equal(response.status, 401);
});

test("legacy generic event aliases reject shared URL tokens", async () => {
  const env: any = {
    WEBHOOK_SECRET: "legacy-token",
    TELEGRAM_WEBHOOK_SECRET: "legacy-token",
    FOUNDER_SERVICE_KEY: "founder-secret"
  };
  for (const path of ["/api/events", "/events", "/api/reply", "/webhook/events", "/webhook/brevo"]) {
    const response = await worker.fetch(
      new Request(`https://radar.test${path}?token=legacy-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prospect_id: "cross-tenant-prospect", event_type: "replied", email: "victim@example.com" })
      }),
      env,
      {} as any
    );
    assert.equal(response.status, 401, `${path} must not accept the legacy shared query token`);
  }
});

test("Resend webhook fails closed without a valid Svix signature even when legacy token is present", async () => {
  const response = await worker.fetch(
    new Request("https://radar.test/webhook/resend?token=legacy-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "email.delivered", data: { email_id: "email-1", to: ["recipient@example.com"] } })
    }),
    {
      RESEND_WEBHOOK_SIGNING_SECRET: "whsec_AA==",
      WEBHOOK_SECRET: "legacy-token",
      TELEGRAM_WEBHOOK_SECRET: "legacy-token",
      FOUNDER_SERVICE_KEY: "founder-secret"
    } as any,
    {} as any
  );
  assert.equal(response.status, 401);
});

test("valid Svix-signed Resend webhook reaches the provider receipt matcher", async () => {
  const secretBytes = new TextEncoder().encode("route-level-local-test-secret");
  const secret = `whsec_${toBase64(secretBytes)}`;
  const rawBody = JSON.stringify({
    type: "email.delivered",
    data: { email_id: "email-without-receipt", to: ["recipient@example.com"] }
  });
  const headers = await signSvixBody(rawBody, secret);
  const db: any = {
    prepare: (_sql: string) => ({
      bind: (..._args: any[]) => ({
        all: async () => ({ results: [] }),
        first: async () => null,
        run: async () => ({ success: true, meta: { changes: 0 } })
      })
    })
  };
  const response = await worker.fetch(
    new Request("https://radar.test/webhook/resend", { method: "POST", headers, body: rawBody }),
    { RESEND_WEBHOOK_SIGNING_SECRET: secret, RADAR_DB: db } as any,
    {} as any
  );
  assert.equal(response.status, 200);
  const result = await response.json() as any;
  assert.equal(result.success, true);
  assert.equal(result.applied, false);
  assert.match(result.message, /no matching dispatch receipt/);
});
