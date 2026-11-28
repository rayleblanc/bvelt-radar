import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import {
  sanitizeEmail,
  assessEmailTrust,
  isOffIcpName,
  isCategoryNameMismatch,
  outreachQualityBlocked,
} from "../src/emailSanitizer";

describe("email trust", () => {
  it("rejects example@mail.com as placeholder", () => {
    const r = sanitizeEmail("example@mail.com");
    assert.equal(r.valid, false);
    assert.equal(r.reason, "placeholder_email");
    const t = assessEmailTrust("example@mail.com");
    assert.equal(t.level, "rejected");
    assert.equal(t.outreachEligible, false);
  });

  it("accepts plausible business email at syntax layer only", () => {
    const t = assessEmailTrust("office@jameslewiselectrical.ca");
    assert.equal(t.outreachEligible, true);
    assert.equal(t.level, "syntax_ok");
  });

  it("upgrades to business_aligned when domain matches website", () => {
    const t = assessEmailTrust("hello@acmeplumbing.com", {
      websiteHost: "www.acmeplumbing.com",
      mxOk: true,
    });
    assert.equal(t.level, "business_aligned");
  });
});

describe("ICP / category coherence", () => {
  it("flags East York Minor Soccer Club as non-business", () => {
    assert.equal(isOffIcpName("East York Minor Soccer Club"), true);
  });

  it("flags restaurant labeled as landscaping via mismatch + outreach gate", () => {
    assert.equal(isCategoryNameMismatch("Sun Garden Chinese", "landscaping"), true);
    // isOffIcpName stays soft so checkTradeCoherence can reclassify the trade
    assert.equal(isOffIcpName("Sun Garden Chinese", false, "landscaping"), false);
    const gate = outreachQualityBlocked({
      name: "Sun Garden Chinese",
      categoryOrTrade: "landscaping",
      email: "hello@sungardenchinese.example",
    });
    assert.equal(gate.blocked, true);
    assert.ok(gate.reasons.includes("off_icp_or_category_mismatch"));
  });

  it("flags wholesale lighting as contractor mismatch", () => {
    assert.equal(
      isCategoryNameMismatch("Prestige Lighting", "electrical contractor"),
      true
    );
  });

  it("allows genuine electrical contractor", () => {
    assert.equal(isOffIcpName("James Lewis Electrical", false, "electrician"), false);
  });

  it("outreach quality blocks bad ICP even with high score context", () => {
    const gate = outreachQualityBlocked({
      name: "East York Minor Soccer Club",
      categoryOrTrade: "services",
      email: "info@eastyorksoccer.ca",
    });
    assert.equal(gate.blocked, true);
    assert.ok(gate.reasons.includes("off_icp_or_category_mismatch"));
  });
});


describe("WhatsApp dialling variant audit trail", () => {
  it("records national and international handoff attempts as tenant-scoped metadata only", () => {
    const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
    const worker = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");

    assert.match(app, /phone_variant: phoneVariant/);
    assert.match(app, /recordProspectMessageEvent\(p\.id, 'message_channel_opened', 'whatsapp', option\.key\)/);
    assert.match(app, /WhatsApp · \{option\.label\}/);
    assert.match(worker, /phoneVariant !== null && \(channel !== "whatsapp" \|\| eventType !== "message_channel_opened" \|\| !\["national", "international"\]\.includes\(phoneVariant\)\)/);
    assert.match(worker, /phone_variant: phoneVariant/);
    assert.match(worker, /auth\.canAccessTenant\(String\(p\.tenant_id \|\| "founder"\)\)/);
    assert.match(worker, /Copy and channel handoff are separate events; neither event marks a prospect contacted/);
  });
});
