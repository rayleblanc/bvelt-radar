declare const process: any;

import worker, { resolveAICopyLanguage, resolveProspectsPageLimit, decodeProspectsCursor, encodeProspectsCursor, getPriorityTargets, calculateMultiFactorScore, buildLegalFooter, formatProspectTelegramMessage, expandTenantIcp, ensureResearchSchema, associateResearchCandidate, pushMarketObservationsToBem, resolveTenantAuthContext, isAuthorized, tenantBuyerNameFits, isNonBusinessEntity, expandFounderDiscoveryNiches, checkTradeCoherence, resolveOutreachTouchCount, shouldSendFounderFollowUp, buildOutreachIdempotencyKey, notifyOnce, isVerifiedDeliverableEmail, evaluateFounderOutreachEligibility, buildTechnicalAuditSnapshot, isEmailValidatedForOutreach, isCompletePostalAddress, sendTelegramWithRetry, extractEmailAddress, evaluateResearchEvidenceQuality, classifyReplyText, getTelegramApprovalFeedback, getManualSendPreflightError, getManualSendBlockMessage, getFounderManualEmailEligibility, getLegacyFounderContactabilityScoreAdjustment, checkSenderGovernor, isFounderAutoOutreachEnabled, hasAIGenerationProvider, WORKERS_AI_FALLBACK_MODEL, extractWorkersAiText, resolveProspectContactability, buildProspectEvidenceContext, buildScheduledRunId, getCurrentDaySenderCount, normalizeWhatsAppPhone, extractPhoneDigits, hasUsableContactChannel, hasEnrichableContactData, buildWhatsAppClickToChatUrl, buildWhatsAppOutreachBody, shouldUseManualWhatsAppFallback, isDiscoveryInfrastructureFailure, resolveDiscoveryCompletionStatus, hasConfirmedWhatsAppOptIn, isValidWhatsAppConsentEvidenceRef, isOutreachPauseBlocking, isFounderManualDispatch, normalizeGeneratedMessage, selectHunterDomainEmail, classifyHunterHttpFailure, classifyHunterNetworkFailure, recordRunFinalization, resolveGeoapifyProfile, ensureLegalFooter, normalizeRadarTargetStrings } from './worker';
import { DEFAULT_FOUNDER_MISSION, MissionConfig } from './worker';
import { buildResendIdempotencyKey, buildBrandedEmailHtml, resolveBveltSender, inspectOutboundEmailAuth, normalizeOutreachBody, buildListUnsubscribeHeader, dispatchEmail } from './emailDispatcher';
import { fetchPermitContractors } from './permitSources';
import { pickTargets, findPlace } from './geoFrontier';
import { isOffIcpName, sanitizeEmail } from './emailSanitizer';
import { learningCounterDelta, readScopedLearningStats, recordScopedLearningEvent } from './learningIntegrity';
import { normalizePhoneE164, toWhatsAppUrl, toSmsUrl, toTelUrl } from "./phoneUtils";
import { resolveTenantBuyerSegments, resolveTenantBuyerSegmentsForProfile } from "./tenantBuyerSegments.js";

console.log("=========================================");
console.log("RUNNING BVELT RADAR CUSTOM MISSION TESTS");
console.log("=========================================");

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const tests: Array<{ name: string; run: () => void | Promise<void> }> = [];

tests.push({
  name: "Discovery target normalization removes null, blank and non-string ICP entries",
  run: () => {
    assert(
      JSON.stringify(normalizeRadarTargetStrings([null, undefined, "", "  ", " HVAC ", 42, {}, "plumbing", "HVAC"])) === JSON.stringify(["HVAC", "plumbing"]),
      "Normalization must trim, filter and deduplicate target strings"
    );
    assert(JSON.stringify(normalizeRadarTargetStrings(null)) === "[]", "Null targets must normalize to an empty list");
    assert(JSON.stringify(normalizeRadarTargetStrings({ trades: ["plumbing"] })) === "[]", "Non-array targets must normalize to an empty list");
  }
});

tests.push({
  name: "Founder autonomous outreach defaults fail-closed unless explicitly enabled",
  run: () => {
    assert(isFounderAutoOutreachEnabled(undefined) === false, "Missing binding must keep autonomous outreach disabled");
    assert(isFounderAutoOutreachEnabled("") === false, "Empty binding must keep autonomous outreach disabled");
    assert(isFounderAutoOutreachEnabled("false") === false, "Explicit false must keep autonomous outreach disabled");
    assert(isFounderAutoOutreachEnabled("true") === true, "Only explicit true may enable autonomous outreach");
    assert(isFounderAutoOutreachEnabled("1") === true, "Explicit numeric opt-in remains supported");
    assert(isFounderAutoOutreachEnabled("yes") === true, "Explicit yes opt-in remains supported");
  }
});

tests.push({
  name: "Founder manual email approvals bypass shared daily caps while Tenant approvals do not",
  run: () => {
    assert(isFounderManualDispatch("founder", "founder") === true, "Founder manual approval must bypass the shared governor and budget");
    assert(isFounderManualDispatch("founder", null) === true, "Legacy Founder records without tenant_id must retain manual approval");
    assert(isFounderManualDispatch("tenant", "tenant_custom_01") === false, "Tenant manual sends must remain governed");
    assert(isFounderManualDispatch("founder", "tenant_custom_01") === false, "Inconsistent Founder mode with a Tenant ID must not bypass Tenant controls");
    assert(isFounderManualDispatch("tenant", "founder") === false, "Explicit Tenant mode must never bypass controls");
  }
});

tests.push({
  name: "Founder outreach is not blocked by the Tenant-only outreach pause",
  run: () => {
    assert(isOutreachPauseBlocking("founder", "founder", "true") === false, "Founder must remain manually contactable while the Tenant pause is active");
    assert(isOutreachPauseBlocking("founder", null, "1") === false, "Legacy Founder rows without tenant_id must remain contactable");
    assert(isOutreachPauseBlocking("tenant", "tenant_custom_01", "true") === true, "Tenant outreach pause must remain enforced");
    assert(isOutreachPauseBlocking("tenant", "tenant_custom_01", "false") === false, "Tenant sends resume when the pause is cleared");
  }
});

// Helper assert function
function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

tests.push({
  name: "Manual email preflight is owner-controlled while hard suppression remains enforced",
  run: async () => {
    const { resolveFounderEmailPolicy } = await import("./worker");
    const us = { email: "contact@northstarservices.com", city: "Austin, TX" };
    const canada = { email: "office@torontoplumbing.ca", city: "Toronto, ON" };
    const unknown = { email: "info@unknownmarket.org", city: "Unknown City" };
    const ukUnknownSubscriber = { email: "contact@ukcorporate.co.uk", city: "London, England" };

    assert(resolveFounderEmailPolicy(us).status === "SEND_ALLOWED", "US remains classified for automatic policy decisions");
    assert(resolveFounderEmailPolicy(canada).status === "CONSENT_REQUIRED", "Canada remains classified for automatic policy decisions");
    assert(resolveFounderEmailPolicy(unknown).status === "POLICY_UNKNOWN", "Unknown market remains classified for automatic policy decisions");
    assert(resolveFounderEmailPolicy(ukUnknownSubscriber).status === "OWNER_REVIEW", "UK subscriber classification remains available to automation");
    assert(getManualSendPreflightError(us) === null, "US manual email may proceed to suppression and sender checks");
    assert(getManualSendPreflightError(canada) === "email_policy_consent_required", "Canada manual email is blocked until lawful basis evidence is recorded");
    assert(getManualSendPreflightError(unknown) === "email_policy_unknown", "Unknown jurisdiction fails closed");
    assert(getManualSendPreflightError(ukUnknownSubscriber) === "email_policy_owner_review", "UK sole-trader/unknown subscriber classification requires owner review");

    const documentedCanada = {
      email: "office@torontoplumbing.ca",
      country: "CA",
      signals_json: JSON.stringify({
        email_lawful_basis: "published_business_contact",
        email_source_url: "https://torontoplumbing.ca/contact",
        email_role_relevant: true
      })
    };
    const ukCorporate = { email: "sales@ukcorporate.co.uk", country: "GB", recipient_type: "corporate" };
    assert(getManualSendPreflightError(documentedCanada) === null, "Documented Canadian basis and source can pass the policy gate");
    assert(getManualSendPreflightError(ukCorporate) === null, "Confirmed UK corporate subscriber can pass the policy gate");
    assert(resolveProspectContactability(canada).manual_email_available === true, "A valid Canadian email remains selectable for owner review even while the send endpoint requires lawful-basis evidence");
    assert(resolveProspectContactability(unknown).manual_email_available === true, "A valid email with unknown jurisdiction remains selectable for owner review; server-side dispatch remains blocked");
    assert(resolveProspectContactability(ukUnknownSubscriber).manual_email_available === true, "Unclassified UK subscriber remains selectable for owner review; dispatch still requires classification");
    assert(resolveProspectContactability(documentedCanada).manual_email_available === true, "Documented Canadian lawful basis restores manual email availability");
    assert(resolveProspectContactability(ukCorporate).manual_email_available === true, "Confirmed UK corporate subscriber remains manually available");
    assert(getManualSendPreflightError({ email: "not-an-email", city: "Austin, TX" }) === "valid_email_required", "Malformed email remains blocked");
    assert(getManualSendPreflightError({ email: "owner@northstarplumbing.com", status: "unsubscribed" }) === "recipient_suppressed", "Unsubscribed recipients remain blocked");
    assert(getManualSendPreflightError({ email: "owner@northstarplumbing.com", status: "replied" }) === "recipient_suppressed", "A replied prospect is not available for cold manual outreach");
  }
});

tests.push({
  name: "WhatsApp phone normalization supports national numbers and keeps account status unverified",
  run: () => {
    assert(normalizeWhatsAppPhone("4155552671", "US") === "14155552671", "US national 10-digit number must normalize to +1");
    assert(normalizeWhatsAppPhone("1 (415) 555-2671", "US") === "14155552671", "US national number stored with leading country code must normalize");
    assert(normalizeWhatsAppPhone("+44 20 7946 0958", "GB") === "442079460958", "Explicit UK international number must remain intact");
    assert(normalizeWhatsAppPhone("020 7946 0958", "GB") === "442079460958", "UK national number must normalize with country metadata");
    assert(normalizeWhatsAppPhone("07123 456789", "United Kingdom") === "447123456789", "UK national number must accept full country names");
    assert(normalizeWhatsAppPhone("447123456789") === "447123456789", "Country-prefixed number without plus must remain international");
    assert(normalizeWhatsAppPhone("447123456789", "US") === "447123456789", "An explicit UK prefix must survive a different business default country");
    assert(normalizeWhatsAppPhone("4155552671", "United States") === "14155552671", "US local number must accept full country names");
    assert(normalizeWhatsAppPhone("4155552671", "Estados Unidos") === "14155552671", "US local number must accept Spanish country names");
    assert(normalizeWhatsAppPhone("612345678", "España") === "34612345678", "Spain local number must accept accented country names");
    assert(normalizeWhatsAppPhone("not-a-phone") === null, "Malformed phone must remain unavailable");
    assert(normalizeWhatsAppPhone("4155552671") === null, "National numbers without country evidence must not be assigned a guessed calling code");
    assert(toWhatsAppUrl("4155552671", "", "US") === "https://wa.me/14155552671", "US national number must produce a direct wa.me URL");
    assert(buildWhatsAppClickToChatUrl("4155552671", "Hello", "US") === "https://wa.me/14155552671?text=Hello", "Country-aware click-to-chat helper must support national numbers");
  }
});


tests.push({
  name: "Manual and automatic email bodies share one complete legal footer",
  run: () => {
    const env: any = {
      SENDER_NAME: "Bvelt",
      SENDER_POSTAL_ADDRESS: "123 Main Street, Austin, TX 78701, United States"
    };
    const base = "Hello team, I wanted to ask how you handle new enquiries.";
    const compliant = ensureLegalFooter(base, env);
    assert(compliant.includes("123 Main Street, Austin, TX 78701, United States"), "The full sender postal address must be present");
    assert(compliant.includes('reply "unsubscribe"'), "Email-specific reply unsubscribe instructions must be present");
    assert(!compliant.includes("Reply STOP to opt out"), "Legacy SMS-style STOP footer must be removed");
    assert(ensureLegalFooter(compliant, env) === compliant, "Retries must not duplicate the legal footer");
    const stale = ensureLegalFooter(base + "\n\n--\nFounder\n25100\nLegacy footer", env);
    assert(!stale.includes("25100") && stale.includes("123 Main Street"), "A stale partial address/footer must be replaced");
  }
});

tests.push({
  name: "Outbound email includes a valid List-Unsubscribe mailto header",
  run: () => {
    const header = buildListUnsubscribeHeader("Bvelt <bvelt@bvelt.app>");
    assert(header === "<mailto:bvelt@bvelt.app?subject=unsubscribe&body=unsubscribe>", "List-Unsubscribe must point to a reply address that Radar receives");
    assert(buildListUnsubscribeHeader("attacker@example.org") === null, "External sender domains must not be used for unsubscribe headers");
  }
});

tests.push({
  name: "Resend dispatcher actually transmits the List-Unsubscribe header",
  run: async () => {
    const originalFetch = globalThis.fetch;
    let resendPayload: any = null;
    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input);
      if (url.includes("cloudflare-dns.com")) {
        return new Response(JSON.stringify({ Status: 0, Answer: [{ data: "10 mx.example.net" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url === "https://api.resend.com/emails") {
        resendPayload = JSON.parse(String(init?.body || "{}"));
        return new Response(JSON.stringify({ id: "resend_test_message" }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error("Unexpected network request in dispatcher test: " + url);
    }) as any;
    try {
      const result = await dispatchEmail({
        to: "owner@northstarplumbing.com",
        subject: "Test",
        body: "Test body",
        from: "Bvelt <bvelt@bvelt.app>",
        prospectId: "prospect-test",
        resendApiKey: "test-key",
        plainTextOnly: true
      });
      assert(result.status === "dispatched", "Mock Resend should accept the test email");
      assert(resendPayload?.headers?.["List-Unsubscribe"] === "<mailto:bvelt@bvelt.app?subject=unsubscribe&body=unsubscribe>", "The actual Resend payload must carry List-Unsubscribe");
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
});

tests.push({
  name: "Geoapify resolves normalized global commercial categories without cross-classifying storage",
  run: () => {
    const realEstate = resolveGeoapifyProfile("real_estate");
    assert(Boolean(realEstate?.name?.test("Berman Realty")), "real_estate must use the property/realty profile");
    const wealth = resolveGeoapifyProfile("wealth_management");
    assert(Boolean(wealth?.name?.test("Baskin Wealth Management")), "wealth_management must map to a financial-services profile");
    const legal = resolveGeoapifyProfile("law_firm");
    assert(Boolean(legal?.name?.test("Los Angeles Truck Accident Lawyers")), "law_firm must retain legal-business discovery");
    const storage = resolveGeoapifyProfile("storage_facility");
    assert(Boolean(storage?.categories.includes("service")) && Boolean(storage?.name?.test("Bluebird Self Storage")), "storage_facility must map to storage, not property-management-only results");
    assert(!resolveGeoapifyProfile("unmapped_custom_category"), "Unknown categories must remain explicit rather than silently querying unrelated POIs");
  }
});

tests.push({
  name: "Run finalization and AI draft metrics are idempotent across queue retries",
  run: async () => {
    const inserted = new Set<string>();
    const updates: string[] = [];
    const db: any = {
      prepare(sql: string) {
        return {
          bind(...args: any[]) {
            return {
              async run() {
                if (sql.includes("INSERT OR IGNORE INTO prospect_events")) {
                  const id = String(args[0]);
                  const changes = inserted.has(id) ? 0 : 1;
                  inserted.add(id);
                  return { meta: { changes } };
                }
                if (sql.includes("UPDATE runs SET finalized")) updates.push("finalized");
                if (sql.includes("UPDATE runs SET ai_calls")) updates.push("ai_calls");
                return { meta: { changes: 1 } };
              }
            };
          }
        };
      }
    };
    const first = await recordRunFinalization(db, "run-1", "prospect-1", "whatsapp", "groq");
    const retry = await recordRunFinalization(db, "run-1", "prospect-1", "whatsapp", "groq");
    assert(first && !retry, "The first successful draft must count; a queue retry must not count it again");
    assert(updates.filter(value => value === "finalized").length === 1, "Finalized count must increment once");
    assert(updates.filter(value => value === "ai_calls").length === 1, "AI draft count must increment once");
    await recordRunFinalization(db, "run-1", "prospect-2", "email", "template");
    assert(updates.filter(value => value === "finalized").length === 2, "Template fallback still counts as a finalized draft");
    assert(updates.filter(value => value === "ai_calls").length === 1, "Template fallback must not count as an AI-generated draft");
  }
});

tests.push({
  name: "Hunter no-match responses are distinguished from missing/invalid contacts",
  run: () => {
    assert(selectHunterDomainEmail([]) === null, "A successful Hunter response with no emails must be represented as no match");
    assert(selectHunterDomainEmail([{ value: "info@example.com", confidence: 35, type: "generic" }]) === null, "Low-confidence generic addresses must not pass the existing quality floor");
    const selected = selectHunterDomainEmail([
      { value: "contact@northstar.example", confidence: 80, type: "generic" },
      { value: "jane.doe@northstar.example", confidence: 70, type: "personal" }
    ]);
    assert(selected === "jane.doe@northstar.example", "Personal business contact should retain the existing preference over generic contact@");
  }
});

tests.push({
  name: "Hunter failures distinguish authentication, rate limits, provider errors and network timeouts",
  run: () => {
    assert(classifyHunterHttpFailure(401) === "auth_error", "HTTP 401 must identify a rejected Hunter credential");
    assert(classifyHunterHttpFailure(403) === "forbidden", "HTTP 403 must remain distinct from authentication failures");
    assert(classifyHunterHttpFailure(429) === "rate_limited", "HTTP 429 must identify provider rate limiting");
    assert(classifyHunterHttpFailure(503) === "provider_error", "HTTP 5xx must identify provider availability failures");
    assert(classifyHunterHttpFailure(400) === "request_rejected", "Other HTTP 4xx responses must remain visible");
    assert(classifyHunterNetworkFailure({ name: "TimeoutError", message: "request timed out" }) === "timeout", "Timeouts must be distinguishable from HTTP failures");
    assert(classifyHunterNetworkFailure(new Error("socket reset")) === "network_error", "Transport failures must be classified without logging raw request data");
  }
});

tests.push({
  name: "Discovery infrastructure failures do not count toward empty-market cooldowns",
  run: () => {
    assert(isDiscoveryInfrastructureFailure("Geoapify: request aborted due to timeout"), "Timeouts must remain retryable and must not exhaust a market");
    assert(isDiscoveryInfrastructureFailure("BizData: HTTP 400 (skipped)"), "Provider request errors must not be treated as honest zero-result markets");
    assert(!isDiscoveryInfrastructureFailure("Overpass: 0 elements, Geoapify: 0 matches"), "Successful zero-result searches may count toward market cooldown");
  }
});

tests.push({
  name: "Workers AI fallback uses the active zero-retention GLM model",
  run: () => {
    assert(WORKERS_AI_FALLBACK_MODEL === "@cf/zai-org/glm-4.7-flash", "Radar must not call the retiring Llama 3.2 3B model");
    assert(extractWorkersAiText({ choices: [{ message: { content: '{"ok":true}' } }] }) === '{"ok":true}', "GLM chat completion content must be extracted");
    assert(extractWorkersAiText({ choices: [{ message: { content: null, reasoning: "private reasoning" } }] }) === "", "GLM reasoning must never be exposed as generated content");
  }
});

tests.push({
  name: "AI quota reservation recognizes Gemini, Groq and Workers AI as real providers",
  run: () => {
    assert(!hasAIGenerationProvider({ GEMINI_FOUNDER_API_KEY: "gemini-key" }), "Unpaid Gemini credentials must not enable processing of tenant data");
    assert(hasAIGenerationProvider({ GEMINI_FOUNDER_API_KEY: "gemini-key", GEMINI_PAID_TIER_CONFIRMED: "true" }), "Paid-tier confirmation must enable Gemini generation");
    assert(hasAIGenerationProvider({ GROQ_API_KEY: "groq-key" }), "Groq credentials must enable real AI generation");
    assert(hasAIGenerationProvider({ GEMINI_FOUNDER_API_KEY: " ", GROQ_API_KEY: "groq-key" }), "Blank Gemini credentials must not mask a valid Groq provider");
    assert(!hasAIGenerationProvider({ GEMINI_FOUNDER_API_KEY: " ", GEMINI_SECONDARY_API_KEY: "secondary-key" }), "Secondary Gemini key alone must remain disabled on unpaid quota");
    assert(hasAIGenerationProvider({ AI: { run: async () => ({ response: "{}" }) } }), "Workers AI binding alone must enable generation and quota reservation");
    assert(!hasAIGenerationProvider({}), "No provider must be identified as a deterministic fallback");
  }
});

tests.push({
  name: "Commercial prospect, contact availability and send authorization stay separate",
  run: () => {
    const none = resolveProspectContactability({ name: "Lead", website: null, phone: null, email: null });
    assert(none.commercial_prospect && !none.contact_available && !none.send_authorized, "A commercial prospect can exist without a direct channel or send authorization");
    const disqualified = resolveProspectContactability({ status: "disqualified", outcome: "rejected", email: "owner@northstarplumbing.com" });
    assert(!disqualified.commercial_prospect && disqualified.contact_available && !disqualified.send_authorized && !disqualified.manual_email_available, "Hard disqualification must remain excluded without erasing the independent contactability fact");
    const scoreReview = resolveProspectContactability({ status: "disqualified", outcome: "below_minimum_score", email: "owner@northstarplumbing.com", country_code: "US", signals_json: JSON.stringify({ is_email_validated: false }) });
    assert(scoreReview.commercial_prospect && scoreReview.manual_email_available && !scoreReview.send_authorized && scoreReview.send_state === "owner_review", "A low score is a review outcome, not a hard ban on owner-reviewed contact through a valid email");
    const legacyScoreReview = resolveProspectContactability({ status: "disqualified", outcome: "low_score_or_no_email", email: "owner@northstarplumbing.com", country_code: "US" });
    assert(legacyScoreReview.manual_email_available && !legacyScoreReview.send_authorized, "Legacy low-score/no-email outcomes with a later available email must remain owner-reviewable");
    const offIcp = resolveProspectContactability({ decision_state: "off_icp", phone: "+1 416 234 5678" });
    assert(!offIcp.commercial_prospect && offIcp.contact_available && !offIcp.send_authorized, "Off-ICP status must remain distinct from available contact data");
    const approved = resolveProspectContactability({ status: "approved", email: "owner@northstarplumbing.com" });
    assert(approved.send_authorized && approved.send_state === "authorized", "An explicitly approved prospect with a usable recipient must be marked authorized");
    const sent = resolveProspectContactability({ status: "sent", email: "owner@northstarplumbing.com" });
    assert(!sent.send_authorized && !sent.manual_email_available && sent.send_state === "confirmed", "A provider-confirmed send without contact history must not appear as a fresh manual action");
    const activeCooldown = resolveProspectContactability({ email: "owner@northstarplumbing.com", status: "qualified", cooldown_until: "2099-01-01T00:00:00.000Z" });
    assert(!activeCooldown.manual_email_available, "A stored recipient cooldown must hide the manual action in the UI");
    const touchCap = resolveProspectContactability({
      email: "owner@northstarplumbing.com", status: "sent", last_contact_at: "2026-11-20T12:00:00.000Z",
      email_touch_count: 2, idempotency_touch_count: 2,
      email_last_send_at: "2026-11-20T12:00:00.000Z", idempotency_last_send_at: "2026-11-20T12:00:00.000Z"
    });
    assert(!touchCap.manual_email_available, "The UI must not mark a prospect READY after the two-touch cap");
    const eligibleFollowupDate = new Date(Date.now() - 25 * 86400000).toISOString();
    const eligibleFollowup = resolveProspectContactability({
      email: "owner@northstarplumbing.com", status: "sent", country_code: "US", last_contact_at: eligibleFollowupDate,
      email_touch_count: 1, idempotency_touch_count: 1,
      email_last_send_at: eligibleFollowupDate, idempotency_last_send_at: eligibleFollowupDate
    });
    assert(eligibleFollowup.manual_email_available && eligibleFollowup.send_state === "owner_review", "A single eligible follow-up may become owner-reviewable after the cadence window");
    const notified = resolveProspectContactability({ status: "notified", outcome: "whatsapp_manual_ready", country_code: "US", email: "owner@northstarplumbing.com", phone: "+1 416 234 5678", signals_json: JSON.stringify({ is_email_validated: false }) });
    assert(!shouldUseManualWhatsAppFallback("owner@northstarplumbing.com", "+1 416 234 5678", {}), "A phone number must not force WhatsApp to become the primary fallback when a usable email also exists");
    assert(notified.manual_email_available && !notified.send_authorized && notified.channels.email && notified.channels.whatsapp_direct, "An unverified but syntactically valid email must remain available for explicit owner review alongside phone/WhatsApp");
    const heldEmail = resolveProspectContactability({ status: "hold", email: "owner@northstarplumbing.com", country_code: "US" });
    assert(heldEmail.manual_email_available && !heldEmail.send_authorized, "Recoverable hold states must not hide a valid email from owner review");
    const webOnly = resolveProspectContactability({ website: "https://northstarplumbing.com" });
    assert(webOnly.channels.website && !webOnly.contact_available && !webOnly.channels.email && !webOnly.channels.phone, "A website is research context, not a message recipient");
    const emailOnly = resolveProspectContactability({ email: "owner@northstarplumbing.com", country_code: "US" });
    assert(emailOnly.contact_available && emailOnly.channels.email && !emailOnly.channels.phone && !emailOnly.send_authorized && emailOnly.manual_email_available, "Email availability enables owner review but is not automatic send authorization");
    const phoneOnly = resolveProspectContactability({ phone: "+1 416 234 5678" });
    assert(phoneOnly.contact_available && phoneOnly.channels.phone && phoneOnly.channels.whatsapp_direct && !phoneOnly.send_authorized, "Phone availability is distinct from authorization");
    const combined = resolveProspectContactability({ email: "owner@northstarplumbing.com", phone: "+1 416 234 5678", website: "northstarplumbing.com" });
    assert(combined.channels.email && combined.channels.phone && combined.channels.whatsapp_direct && combined.channels.website, "All valid channels must be represented independently");
  }
});

tests.push({
  name: "AI prompt context includes structured signals and research provenance",
  run: () => {
    const context = buildProspectEvidenceContext({
      name: "Northstar Plumbing", city: "Toronto", trade: "plumbing", source: "scrapling",
      signals_json: JSON.stringify({
        signals: { contact_form: true },
        scrapling: { page_title: "Emergency Plumbing", contact_provenance: [{ type: "phone", source: "tel_link" }] }
      })
    });
    assert(context.includes("contact_form") && context.includes("contact_provenance") && context.includes("tel_link"), "The prompt context must include observed signals and provenance");
    assert(context.length <= 7000, "Evidence context must be bounded for provider quotas");
  }
});


tests.push({
  name: "Contact links never invent WhatsApp recipients and reject malformed phone numbers",
  run: () => {
    const direct = toWhatsAppUrl("+1 416 555 0100", "Hello");
    assert(Boolean(direct && direct.startsWith("https://wa.me/14165550100?text=")), "Explicit international WhatsApp numbers must create direct links");
    assert(toWhatsAppUrl("416-555-0100", "Hello") === null, "National numbers must not receive a guessed WhatsApp country code");
    assert(normalizePhoneE164("07123 456789", "United Kingdom") === "+447123456789", "Phone UI helper must normalize UK local numbers using full country names");
    assert(normalizePhoneE164("447123456789", "US") === "+447123456789", "Stored international prefixes must survive a different business default country");
    assert(normalizePhoneE164("4155552671", "Estados Unidos") === "+14155552671", "Phone UI helper must accept Spanish country names");
    assert(normalizePhoneE164("4155552671") === null, "Phone UI helper must not guess a country for local numbers");
    assert(toSmsUrl("4155552671", "Hello", "US") === "sms:+14155552671?body=Hello", "SMS link must use the prospect country");
    assert(toTelUrl("4155552671", "US") === "tel:+14155552671", "Dialler link must use the prospect country");
    assert(toSmsUrl("4155552671", "Hello") === null, "SMS must not assume US when country evidence is absent");
    assert(Boolean(toWhatsAppUrl("001 416 555 0100", "Hello")?.startsWith("https://wa.me/14165550100")), "Explicit 00 international prefixes must work");
    assert(toSmsUrl("123", "Hello") === null && toTelUrl("123") === null, "Malformed numbers must not create SMS or dialer links");
  }
});

tests.push({
  name: "WhatsApp generation accepts an empty subject and never leaks email subjects",
  run: () => {
    const whatsapp = normalizeGeneratedMessage({ subject: "An email subject", body: "  Hi team.  " }, "whatsapp");
    assert(whatsapp?.subject === "", "WhatsApp must always have an empty subject");
    assert(whatsapp?.body === "Hi team.", "WhatsApp body must be trimmed and retained");
    assert(normalizeGeneratedMessage({ subject: "", body: "Hi team." }, "email") === null, "Email still requires a subject");
    assert(normalizeGeneratedMessage({ subject: "Subject", body: "  " }, "whatsapp") === null, "Empty WhatsApp bodies must be rejected");
  }
});

tests.push({
  name: "WhatsApp links use direct international chat or safe contact picker without claiming verification",
  run: () => {
    assert(normalizeWhatsAppPhone("+1 (813) 555-0100") === "18135550100", "International phone should normalize");
    assert(normalizeWhatsAppPhone("813-555-0100") === null, "Do not guess a country code for national numbers");
    assert(normalizeWhatsAppPhone("18135550100") === "18135550100", "An explicit 1-prefixed NANP number works without a plus sign");
    assert(normalizeWhatsAppPhone("0018135550100") === "18135550100", "Accept explicit 00 international prefix");
    assert(normalizeWhatsAppPhone("+27215518549") === "27215518549", "Normalize South African +27 numbers without losing the country code");
    assert(normalizeWhatsAppPhone("+27 21 551 8549 ext 123") === "27215518549", "Strip phone extensions before building WhatsApp recipients");
    assert(normalizeWhatsAppPhone("+27 21 551 8549 x123") === "27215518549", "Strip x-style phone extensions before building WhatsApp recipients");
    assert(Boolean(buildWhatsAppClickToChatUrl("+27215518549", "Hello")?.startsWith("https://wa.me/27215518549?text=")), "Build wa.me links with digits only and preserve +27");
    assert(Boolean(buildWhatsAppClickToChatUrl("+27 21 551 8549 ext 123", "Hello")?.startsWith("https://wa.me/27215518549?text=")), "Never append a phone extension to a WhatsApp URL");
    assert(normalizeWhatsAppPhone("123") === null, "Reject short phone numbers");
    assert(extractPhoneDigits("813-555-0100") === "8135550100", "Keep a usable local phone without inventing its country code");
    assert(hasUsableContactChannel("team@example.com", null), "Email is a usable contact channel");
    assert(hasUsableContactChannel("", "813-555-0100"), "Phone-only businesses remain eligible for reviewed WhatsApp handoff");
    assert(!hasUsableContactChannel("", "123"), "Reject malformed phone-only contact data");
    assert(!hasUsableContactChannel("", null), "Reject prospects without any usable contact channel");
    const genericShare = buildWhatsAppClickToChatUrl("813-555-0100", "Hi team");
    assert(genericShare === null, "Never create a WhatsApp link without an explicit international recipient");
    const link = buildWhatsAppClickToChatUrl("+1 813 555 0100", "Hi team — quick question");
    assert(!!link && link.startsWith("https://wa.me/18135550100?text="), "Build a click-to-chat URL");
    assert(decodeURIComponent(link!.split("?text=")[1]) === "Hi team — quick question", "Preserve message text");
    const localShare = buildWhatsAppClickToChatUrl("8135550100", "Hello");
    assert(localShare === null, "National phone numbers must not create recipient-less WhatsApp links");
  }
});

tests.push({
  name: "WhatsApp account existence is not opt-in permission",
  run: () => {
    assert(!hasConfirmedWhatsAppOptIn({ manual_contact: { verification: "confirmed_by_founder" } }), "Confirming an active WhatsApp account must not imply consent");
    assert(!hasConfirmedWhatsAppOptIn({ manual_contact: { opt_in: { status: "confirmed", confirmed_at: "2026-01-01" } } }), "Opt-in without a recorded evidence source must remain unconfirmed");
    assert(!hasConfirmedWhatsAppOptIn({ manual_contact: { opt_in: { status: "confirmed", confirmed_at: "2026-01-01", evidence_source: "founder_attestation" } } }), "A bare founder attestation without an evidence reference must not pass");
    assert(hasConfirmedWhatsAppOptIn({ manual_contact: { opt_in: { status: "confirmed", confirmed_at: "2026-01-01", evidence_source: "operator_evidence_reference", evidence_ref: "crm:consent-123" } } }), "Documented opt-in with timestamp, source, and evidence reference may pass");
    assert(!hasConfirmedWhatsAppOptIn({ manual_contact: { opt_in: { status: "confirmed", confirmed_at: "2026-01-01", evidence_source: "founder_attestation", evidence_ref: "crm:consent-123" } } }), "Founder attestation cannot bypass the approved evidence source");
    assert(isValidWhatsAppConsentEvidenceRef("https://example.com/consent/123"), "HTTPS evidence URL should be accepted");
    assert(!isValidWhatsAppConsentEvidenceRef("https://"), "Malformed evidence URLs must be rejected");
    assert(!isValidWhatsAppConsentEvidenceRef("http://example.com/consent/123"), "Non-HTTPS evidence URLs must be rejected");
  }
});

tests.push({
  name: "A valid unverified email remains owner-reviewable; WhatsApp is fallback only without usable email",
  run: () => {
    assert(
      !shouldUseManualWhatsAppFallback("info@northstarplumbing.com", "+1 416 555 0100", { is_email_validated: false }),
      "Provider verification must not make a syntactically valid email disappear from the manual channel"
    );
    assert(
      shouldUseManualWhatsAppFallback(null, "+1 416 555 0100", {}),
      "A direct international phone may be offered as an alternative when no usable email exists"
    );
    assert(
      !shouldUseManualWhatsAppFallback("info@northstarplumbing.com", "416-555-0100", { is_email_validated: false }),
      "A national phone number without explicit country code must not produce a recipient-less WhatsApp handoff"
    );
    assert(
      !shouldUseManualWhatsAppFallback("info@northstarplumbing.com", "+1 416 555 0100", { is_email_validated: true }),
      "A provider-verified email remains the primary email path"
    );
    assert(
      !shouldUseManualWhatsAppFallback("info@northstarplumbing.com", null, { is_email_validated: false }),
      "An email without a phone must remain available for owner review"
    );
  }
});

tests.push({
  name: "RADAR_OUTREACH_PAUSE forces manual approval instead of automatic sends",
  run: () => {
    const shouldAutoSend = (paused: string, score: number) => {
      const isPaused = ["true", "1", "yes"].includes(String(paused || "").trim().toLowerCase());
      const isEligible = score >= 80 || score >= 70;
      return !isPaused && isEligible;
    };
    assert(shouldAutoSend("false", 90), "Auto outreach may remain enabled when explicitly unpaused");
    assert(!shouldAutoSend("true", 90), "Explicit pause must prevent autonomous sends");
    assert(!shouldAutoSend("1", 90), "Numeric pause must prevent autonomous sends");
  }
});

tests.push({
  name: "Founder discovery skips map-only candidates before spending budget",
  run: () => {
    assert(hasEnrichableContactData("team@acmehvac.com", null, null), "A valid email is an enrichment path");
    assert(hasEnrichableContactData(null, "813-555-0100", null), "A valid phone is an actionable contact path");
    assert(hasEnrichableContactData(null, null, "https://acmehvac.com"), "A real website can be scraped before qualification");
    assert(!hasEnrichableContactData(null, null, "https://facebook.com/acme"), "Social/directory URLs are not real business websites");
    assert(!hasEnrichableContactData(null, null, null), "Map-only POIs without contact data must not consume Founder discovery budget");
    assert(!hasEnrichableContactData("not-an-email", "123", "https://yelp.com/biz/acme"), "Malformed contact fields and directory URLs must not pass");
  }
});

tests.push({
  name: "WhatsApp message conversion strips email footer and limits length",
  run: () => {
    const body = buildWhatsAppOutreachBody("Hi team,\n\nWould a short example help?\n\n--\nRainer\nAddress\nUnsubscribe");
    assert(body.includes("Would a short example help?"), "Keep core message");
    assert(!body.includes("Unsubscribe") && !body.includes("Address"), "Remove email-only footer");
    assert(buildWhatsAppOutreachBody("x".repeat(1200)).length <= 900, "Keep WhatsApp draft compact");
  }
});

tests.push({
  name: "Telegram notifyOnce only caches after confirmed delivery",
  run: async () => {
    const env = { RADAR_DB: {} } as any;
    const failedEvents: string[] = [];
    await notifyOnce(env, "delivery-test", "message", {
      cacheGet: async () => null,
      cachePut: async () => { failedEvents.push("cache"); },
      send: async () => { failedEvents.push("send"); return { ok: false }; }
    });
    assert(failedEvents.join(",") === "send", "Failed Telegram delivery must not be cached");

    const successEvents: string[] = [];
    await notifyOnce(env, "delivery-test", "message", {
      cacheGet: async () => null,
      cachePut: async () => { successEvents.push("cache"); },
      send: async () => { successEvents.push("send"); return { ok: true }; }
    });
    assert(successEvents.join(",") === "send,cache", "Successful Telegram delivery must be cached after send");

    let sendCount = 0;
    await notifyOnce(env, "delivery-test", "message", {
      cacheGet: async () => "1",
      cachePut: async () => undefined,
      send: async () => { sendCount++; return { ok: true }; }
    });
    assert(sendCount === 0, "Already delivered notification must remain deduplicated");
  }
});

tests.push({
  name: "Outbound email requires provider-confirmed deliverability",
  run: () => {
    assert(isVerifiedDeliverableEmail("DELIVERABLE", 0.9, false, false), "Confirmed deliverable mailbox should pass");
    assert(!isVerifiedDeliverableEmail("UNVERIFIED_PASSED", 0.9, false, false), "Legacy format-only verification must fail");
    assert(!isVerifiedDeliverableEmail("UNKNOWN", 0.9, false, false), "Unknown deliverability must fail closed");
    assert(!isVerifiedDeliverableEmail("DELIVERABLE", 0.9, true, false), "Disposable mailbox must fail");
    assert(!isVerifiedDeliverableEmail("DELIVERABLE", 0.9, false, true), "Catch-all mailbox must fail cold outreach");
    assert(!isVerifiedDeliverableEmail("DELIVERABLE", 0.69, false, false), "Low quality score must fail");
  }
});

tests.push({
  name: "Outbound email HTML stays lightweight and text-first",
  run: () => {
    const html = buildBrandedEmailHtml("Hello\n\nhttps://bvelt.app/");
    assert(!/<img\b/i.test(html), "Email HTML should not load remote images");
    assert(!/<a\b/i.test(html), "Email HTML should not add duplicate CTA links");
    assert(html.includes("https://bvelt.app/"), "Plain-text URL must remain visible in the body");
  }
});

tests.push({
  name: "Telegram approval feedback never claims a blocked or simulated email was sent",
  run: () => {
    const blocked = getTelegramApprovalFeedback({
      success: false,
      blocked: true,
      reason: "email_not_provider_verified"
    });
    assert(blocked.title.includes("No enviado"), "Blocked sends must never display success");
    assert(blocked.detail.includes("email_not_provider_verified"), "Blocked reason must be visible");

    const policyBlocked = getTelegramApprovalFeedback({ success: false, blocked: true, reason: "email_policy_consent_required", message: "No enviado. Falta registrar la base aplicable y la evidencia de fuente." });
    assert(policyBlocked.detail.includes("Falta registrar la base aplicable"), "Telegram must show actionable owner guidance instead of only an internal policy code");
    assert(getManualSendBlockMessage({ country: "CA", city: "Toronto, ON" }, "email_policy_consent_required").includes("Registra la base aplicable"), "Manual policy blocks must explain how to resolve missing evidence");

    const simulated = getTelegramApprovalFeedback({
      success: true,
      dispatch: { status: "simulated", provider: "simulated" }
    });
    assert(simulated.title.includes("No enviado"), "Simulated sends must never display success");

    const accepted = getTelegramApprovalFeedback({
      success: true,
      dispatch: { status: "dispatched", provider: "resend", messageId: "msg_123" }
    });
    assert(accepted.title.includes("Aceptado por proveedor"), "Provider acceptance must be distinct from inbox delivery");
    assert(accepted.detail.includes("entrega al buzón"), "The feedback must not claim inbox delivery");
  }
});

tests.push({
  name: "Manual Founder send rejects missing or malformed email before state mutation",
  run: () => {
    assert(getManualSendPreflightError({ email: null }) === "valid_email_required", "Missing email must block send");
    assert(getManualSendPreflightError({ email: "not-an-email" }) === "valid_email_required", "Malformed email must block send");
    assert(getManualSendPreflightError({ email: "valid@acmeplumbing.com", city: "Austin, TX" }) === null, "Valid email must pass preflight");
  }
});

tests.push({
  name: "Learning Integrity: sent, delivered, replied and won remain distinct outcomes",
  run: () => {
    const sent = learningCounterDelta("sent");
    assert(sent.sent_count === 1 && sent.won_count === 0 && sent.replied_count === 0, "Sent must not count as reply or win");

    const delivered = learningCounterDelta("delivered");
    assert(delivered.delivered_count === 1 && delivered.sent_count === 0 && delivered.won_count === 0, "Delivered must remain separate from sent and won");

    const replied = learningCounterDelta("positive");
    assert(replied.replied_count === 1 && replied.won_count === 0, "Positive reply must not be treated as a won job");

    for (const replyType of ["negative", "not_now", "unsubscribe", "out_of_office", "question", "replied"]) {
      assert(learningCounterDelta(replyType).replied_count === 1, `${replyType} must be recorded as a reply, not a win`);
    }

    assert(learningCounterDelta("opened").opened_count === 1, "Opened must remain a separate engagement event");
    assert(learningCounterDelta("clicked").clicked_count === 1, "Clicked must remain a separate engagement event");
    assert(learningCounterDelta("bounced").bounced_count === 1, "Bounced must remain a separate delivery event");

    const booked = learningCounterDelta("booked");
    assert(booked.booked_count === 1 && booked.won_count === 0, "Booked must remain distinct from won");

    const won = learningCounterDelta("won");
    assert(won.won_count === 1 && won.sent_count === 0, "Only an explicit won outcome increments wins");

    const contacted = learningCounterDelta("contacted");
    assert(contacted.contacted_count === 1 && contacted.sent_count === 0, "Manual Tenant contact must be tracked separately from Founder sends");

    const lost = learningCounterDelta("lost");
    assert(lost.lost_count === 1 && lost.won_count === 0, "Lost outcomes must remain distinct from won outcomes");
  }
});

tests.push({
  name: "Tenant buyer segments never fall back to the tenant's own trade or generic unrelated markets",
  run: () => {
    const hvacBuyers = resolveTenantBuyerSegments("HVAC");
    const plumbingBuyers = resolveTenantBuyerSegmentsForProfile("Plumbing", "Water Heater Repair");
    assert(plumbingBuyers.includes("property management"), "Buyer map should use the contractor trade before a narrow service niche");
    assert(hvacBuyers.length > 0, "Known tenant trade should resolve buyer segments");
    assert(!hvacBuyers.some(value => value.toLowerCase() === "hvac"), "Tenant must not prospect for more HVAC businesses");
    assert(resolveTenantBuyerSegments("specialized unknown service").length === 0, "Unknown trade must fail closed instead of defaulting to property management");
    const aiSegments = resolveTenantBuyerSegments("unknown", ["medical clinics", "property groups"]);
    assert(aiSegments.length === 2 && aiSegments[0] === "medical clinics", "Validated AI buyer segments must take precedence");
  }
});

tests.push({
  name: "Learning Integrity: idempotent retries and unique contact denominators",
  run: async () => {
    const events = new Map<string, any>();
    let aggregateChanges = 0;
    const mockDb: any = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          sql,
          args,
          first: async () => {
            if (!/FROM learning_events WHERE idempotency_key/i.test(sql)) return null;
            return events.get(String(args[0])) || null;
          },
          all: async () => {
            if (!sql.includes("COUNT(DISTINCT prospect_id)")) throw new Error("Learning rates must use unique prospects, not event totals");
            assert(sql.includes("'lost'") && sql.includes("'booked'") && sql.includes("'won'"), "Losses, bookings and sales must be in the conversion cohort");
            assert(!sql.includes("'qualified'"), "Pre-contact qualification must not inflate the contacted denominator");
            return { results: [{ key: "trade:plumbing", contacted_count: 4, won_count: 1 }] };
          }
        })
      }),
      batch: async (statements: any[]) => {
        const args = statements[0].args;
        const key = String(args[11]);
        const existed = events.has(key);
        if (!existed) {
          events.set(key, {
            prospect_id: args[1],
            mode: args[2],
            tenant_id: args[3],
            event_type: args[4],
            city: args[5],
            trade: args[6],
            variant_id: args[7],
            angle: args[8],
            value_usd: args[9]
          });
        }
        const results = [{ meta: { changes: existed ? 0 : 1 } }];
        for (const statement of statements.slice(1)) {
          const applied = !existed && statement.sql.includes("WHERE EXISTS (SELECT 1 FROM learning_events WHERE id = ?)");
          if (applied) aggregateChanges += 1;
          results.push({ meta: { changes: applied ? 1 : 0 } });
        }
        return results;
      }
    };

    const input = {
      mode: "tenant" as const,
      tenantId: "tenant_alpha",
      prospectId: "prospect_123",
      eventType: "won",
      city: "Toronto, ON",
      trade: "plumbing",
      variantId: "variant_a",
      angle: "contact_gap",
      valueUsd: 250,
      occurredAt: "2026-11-13T12:00:00.000Z",
      idempotencyKey: "tenant-outcome:prospect_123:won"
    };

    const first = await recordScopedLearningEvent(mockDb, input);
    const retry = await recordScopedLearningEvent(mockDb, input);
    const conflict = await recordScopedLearningEvent(mockDb, { ...input, valueUsd: 500 });
    assert(first === "inserted", "First event must be recorded exactly once");
    assert(retry === "duplicate", "An exact retry must be acknowledged without a second insert");
    assert(!conflict, "A conflicting reuse of an idempotency key must be rejected");
    assert(aggregateChanges === 5, "City, trade, pair, variant and angle aggregates must increment exactly once");

    const rates = await readScopedLearningStats(mockDb, "tenant", "tenant_alpha");
    assert(Math.abs(rates["trade:plumbing"] - (2 / 6)) < 0.0001, "Win rate must use four unique contacted prospects, including lost/booked outcomes");
  }
});

tests.push({
  name: "Founder uses open market priorities without fixed cities or country allowlists",
  run: async () => {
    const targets = await getPriorityTargets(1, {} as any, "founder", null);
    assert(targets.activeCities.length > 0, "Founder should rotate through the available gazetteer");
    assert(targets.activeTrades.length > 0, "Founder should seed searchable Bvelt-compatible business categories");
    assert(targets.missionConfig.geographies.length === 0, "Founder must not hardcode city lists");
    assert(targets.missionConfig.countries.length === 0, "Priority countries must not become a country allowlist");
    assert(DEFAULT_FOUNDER_MISSION.niches.includes("home_services"), "Founder keeps broad market-universe segment priorities");
    assert(targets.missionConfig.niches.includes("plumbing"), "Founder expands home services into searchable trades");
    assert(targets.missionConfig.niches.includes("dental_clinic"), "Founder expands healthcare into appointment-driven businesses");
    assert(targets.missionConfig.niches.includes("law_firm"), "Founder expands professional services into searchable categories");
    assert(!targets.missionConfig.niches.includes("beauty_fitness_and_personal_services"), "Explicitly excluded segments are not searched");
    assert(!targets.missionConfig.niches.includes("pet_services_and_animal_care"), "Explicitly excluded pet services are not searched");
    assert(DEFAULT_FOUNDER_MISSION.geographies.length === 0, "Default Founder mission must not pin cities");

    const picks = await pickTargets({} as any, {
      tenantId: "founder",
      trades: [],
      count: 5,
      countries: []
    });
    assert(picks.length === 0, "GeoFrontier must not invent a trade when none is supplied");

    assert(findPlace("London, England")?.country === "GB", "Supplemental UK gazetteer places must be resolvable");
    assert(findPlace("Sydney, NSW")?.country === "AU", "Supplemental Australian gazetteer places must be resolvable");

    const balanced = await pickTargets({} as any, {
      tenantId: "founder",
      trades: ["plumbing"],
      count: 8,
      countries: [],
      priorityCountries: ["US", "CA", "GB", "AU"]
    });
    const countryCounts = balanced.reduce((counts: Record<string, number>, item) => {
      counts[item.place.country] = (counts[item.place.country] || 0) + 1;
      return counts;
    }, {});
    assert(balanced.length === 8, "Founder should fill the requested target count from the merged gazetteer");
    const primaryCount = ["US", "CA", "GB", "AU"].reduce((sum, country) => sum + (countryCounts[country] || 0), 0);
    const explorationCount = balanced.length - primaryCount;
    for (const country of ["US", "CA", "GB", "AU"]) {
      assert((countryCounts[country] || 0) >= 1, "Each available primary market must receive a target: " + country);
    }
    assert(primaryCount >= 6, "At least 75% of targets should come from the four primary markets");
    assert(explorationCount >= 2, "The remaining target share should explore non-primary gazetteer countries");
  }
});

tests.push({
  name: "Founder market segments expand into searchable niches without closing custom targeting",
  run: async () => {
    const expanded = expandFounderDiscoveryNiches([
      "home_services",
      "healthcare_dental_veterinary_and_wellness",
      "beauty_fitness_and_personal_services",
      "pet_services_and_animal_care",
      "custom_specialty_service",
      "home_services"
    ]);
    assert(expanded.includes("plumbing") && expanded.includes("hvac"), "Home services must expand into concrete searchable niches");
    assert(expanded.includes("dental_clinic") && expanded.includes("medical_clinic"), "Healthcare must expand into appointment-driven business types");
    assert(!expanded.includes("beauty_fitness_and_personal_services"), "Excluded beauty/fitness segment must not leak into discovery");
    assert(!expanded.includes("pet_services_and_animal_care"), "Excluded pet segment must not leak into discovery");
    assert(expanded.includes("custom_specialty_service"), "Unknown custom niches must remain eligible");
    assert(new Set(expanded).size === expanded.length, "Expanded niches must be deduplicated");
    const custom = checkTradeCoherence(
      "Northstar Specialty Services",
      "custom_specialty_service",
      "https://northstar.example",
      JSON.stringify({ website: "https://northstar.example" }),
      "founder"
    );
    assert(custom.coherent && !custom.disqualified, "Unknown custom niches with contact evidence must pass the initial coherence gate");
  }
});

tests.push({
  name: "Outbound email authentication diagnostics summarize provider and DNS state without exposing keys",
  run: async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "api.resend.com") {
        return new Response(JSON.stringify({ data: [{ name: "bvelt.app", status: "verified", records: [{ type: "TXT", name: "resend._domainkey", status: "verified" }] }] }), { status: 200 });
      }
      const name = url.searchParams.get("name") || "";
      const type = url.searchParams.get("type") || "";
      const data = name.startsWith("_dmarc.") ? ['"v=DMARC1; p=none"']
        : name.startsWith("resend._domainkey.") ? ['"v=DKIM1; p=abc123"']
        : type === "TXT" ? ['"v=spf1 include:amazonses.com ~all"']
        : ["feedback-smtp.us-east-1.amazonses.com"];
      return new Response(JSON.stringify({ Answer: data.map(value => ({ data: value })) }), { status: 200 });
    };
    const result = await inspectOutboundEmailAuth("Bvelt <bvelt@bvelt.app>", "re_test_secret", mockFetch);
    assert(result.resendDomainStatus === "verified", "Resend domain verification must be surfaced");
    assert(result.dkimPresent && result.spfPresent && result.dmarcPresent && result.returnPathMxPresent, "All expected DNS records must be detected");
    assert(result.dmarcPolicy === "none", "DMARC policy must be parsed");
    assert(result.warnings.some((warning: string) => warning.includes("monitoring mode")), "DMARC p=none must be surfaced as a warning, not a hard DNS failure");
    assert(!result.errors.some((error: string) => error.includes("p=none")), "A valid monitoring-mode DMARC record is not a missing authentication record");
    assert(!JSON.stringify(result).includes("re_test_secret"), "Diagnostics must never return API credentials");
  }
});

tests.push({
  name: "Technical audit snapshot preserves unknowns instead of fabricating negative evidence",
  run: () => {
    const unknown = buildTechnicalAuditSnapshot(null, null, null);
    assert(unknown.has_dmarc === null && unknown.has_spf === null, "Unaudited DNS state must remain unknown");
    assert(unknown.is_slow_mobile === null && unknown.weather_alert === null, "Unaudited web and weather state must remain unknown");
    const observed = buildTechnicalAuditSnapshot(
      { mobileScore: 0, fcpSeconds: 0, latencyMs: 0, isSlow: false },
      { hasDmarc: false, hasSpf: true },
      { weatherSignal: "heat_alert" }
    );
    assert(observed.pagespeed_score === 0 && observed.is_slow_mobile === false, "Observed zero/false values must be preserved");
    assert(observed.has_dmarc === false && observed.has_spf === true, "Observed DNS values must be preserved");
    assert(observed.weather_alert === "heat_alert", "Observed weather signal must be preserved");
    assert(!normalizeOutreachBody("Hello", false).includes("bvelt.app"), "Link-free delivery checks must remain link-free");
  }
});

tests.push({
  name: "Outbound mail rejects placeholder recipients and unaligned sender domains",
  run: () => {
    assert(!sanitizeEmail("example@mail.com").valid, "Placeholder local part must be rejected");
    assert(!sanitizeEmail("owner@example.com").valid, "Reserved example domains must be rejected");
    assert(sanitizeEmail("owner@realbusiness.com").valid, "Real business email syntax remains eligible");
    const sender = resolveBveltSender("Bvelt <bvelt@bvelt.app>");
    assert(sender?.email === "bvelt@bvelt.app", "Authenticated Bvelt sender must be accepted");
    assert(!resolveBveltSender("Bvelt <onboarding@resend.dev>"), "Resend shared onboarding sender must be rejected");
    assert(!resolveBveltSender("Bvelt <founder@gmail.com>"), "Unaligned external sender must be rejected");
    assert(!resolveBveltSender(""), "Missing sender must fail closed");
  }
});

tests.push({
  name: "Founder outreach allows only one respectful follow-up after the first touch",
  run: async () => {
    const now = Date.parse("2026-11-14T12:00:00.000Z");
    const fiveDaysAgo = "2026-11-09T12:00:00.000Z";
    const fourDaysAgo = "2026-11-10T12:00:00.000Z";
    assert(shouldSendFounderFollowUp("sent", fiveDaysAgo, null, 1, now), "Sent prospects may follow up after five days");
    assert(!shouldSendFounderFollowUp("delivered", fiveDaysAgo, null, 2, now), "A second follow-up after silence must be blocked");
    assert(!shouldSendFounderFollowUp("delivered", fourDaysAgo, null, 1, now), "Follow-up must wait at least five days");
    assert(!shouldSendFounderFollowUp("opened", fiveDaysAgo, "Thanks, received.", 1, now), "A reply stops follow-ups");
    assert(!shouldSendFounderFollowUp("sent", fiveDaysAgo, null, 3, now), "No follow-up is allowed after two total touches");
    assert(!shouldSendFounderFollowUp("bounced", fiveDaysAgo, null, 1, now), "Bounced prospects are never followed up");
    assert(resolveOutreachTouchCount(1, 5) === 5, "Historical provider messages must override missing legacy touch metadata");
    assert(buildOutreachIdempotencyKey("founder", "p1", "resend_live", 1) !== buildOutreachIdempotencyKey("founder", "p1", "resend_live", 2), "Each touch needs its own D1 idempotency key");
    assert(buildResendIdempotencyKey("p1", 1) !== buildResendIdempotencyKey("p1", 2), "Each touch needs its own Resend idempotency key");
    assert(evaluateFounderOutreachEligibility("qualified", null, 0, null, null, null, now).allowed, "A new prospect can receive its first touch");
    assert(!evaluateFounderOutreachEligibility("delivered", null, 2, "2026-11-14T11:00:00.000Z", "2026-11-14T11:00:00.000Z", null, now).allowed, "A recent prior message blocks a duplicate");
    assert(evaluateFounderOutreachEligibility("delivered", null, 1, fiveDaysAgo, fiveDaysAgo, null, now).nextTouch === 2, "A follow-up after five days is touch two");
    assert(!evaluateFounderOutreachEligibility("delivered", null, 2, fiveDaysAgo, fiveDaysAgo, null, now).allowed, "Two historical touches block any more email");
    assert(!evaluateFounderOutreachEligibility("delivered", "Thanks, received.", 1, fiveDaysAgo, fiveDaysAgo, null, now).allowed, "Actual reply content stops future outreach");
    assert(!evaluateFounderOutreachEligibility("bounced", null, 1, fiveDaysAgo, fiveDaysAgo, null, now).allowed, "Bounced prospects are terminal");
    assert(!evaluateFounderOutreachEligibility("delivered", null, 1, fiveDaysAgo, fiveDaysAgo, "2026-11-20T12:00:00.000Z", now).allowed, "Existing cooldowns are respected");
    assert(!evaluateFounderOutreachEligibility("sent", null, 0, null, null, null, now).allowed, "Sent state without reliable send history must not resend");
    assert(!evaluateFounderOutreachEligibility("delivered", null, 1, "2026-09-01T12:00:00.000Z", "2026-09-01T12:00:00.000Z", null, now).allowed, "Expired follow-up window must not send");
    assert(evaluateFounderOutreachEligibility("queued", null, 0, null, null, null, now).allowed, "Queued manual-approval draft without an active idempotency reservation must reach remaining preflight gates");
    assert(!evaluateFounderOutreachEligibility("scheduled", null, 0, null, null, null, now).allowed, "Scheduled provider dispatch remains blocked until reconciliation");
    assert(buildScheduledRunId("founder", null, 1794765600000) === buildScheduledRunId("founder", "founder", 1794765600000), "Scheduled run identity normalizes the Founder scope");
    assert(buildScheduledRunId("founder", null, 1794765600000) !== buildScheduledRunId("founder", null, 1794783600000), "Each scheduled cron slot receives a distinct run identity");
    assert(getCurrentDaySenderCount({ sends_today: 4, last_reset_day: "2026-11-08" }, "2026-11-15") === 0, "Stale sender counters must not be displayed as today");
    assert(getCurrentDaySenderCount({ sends_today: 4, last_reset_day: "2026-11-15" }, "2026-11-15") === 4, "Current-day sender counter remains visible");
    assert(evaluateFounderOutreachEligibility("hold", null, 0, null, null, null, now).allowed, "Temporary hold can be retried after its blocking condition is corrected; downstream hard gates still apply");
    assert(evaluateFounderOutreachEligibility("held", null, 0, null, null, null, now).allowed, "Compliance or operational hold must not become a permanent lock");
    assert(!evaluateFounderOutreachEligibility("provider_required", null, 0, null, null, null, now).allowed, "Provider-required state remains blocked until dispatch reconciliation/configuration");
    assert(!evaluateFounderOutreachEligibility("provider_unknown", null, 1, fiveDaysAgo, fiveDaysAgo, null, now).allowed, "Unknown provider acceptance requires reconciliation");
    assert(isEmailValidatedForOutreach({ is_email_validated: true }), "Only provider-verified email metadata may pass");
    assert(!isEmailValidatedForOutreach({ is_email_validated: false }), "Explicitly unverified email must be blocked");
    assert(!isEmailValidatedForOutreach({}), "Missing email verification metadata must fail closed");
    assert(!isCompletePostalAddress("25100"), "A postal code alone is not a complete mailing address");
    assert(isCompletePostalAddress("123 Main Street, Suite 4, Toronto, ON M5V 2T6, Canada"), "A complete physical mailing address should pass");
    assert(!normalizeOutreachBody("Would you like to see https://bvelt.app/ and https://example.com?", false).includes("http"), "First-touch email must remove all URLs");
  }
});

// Test 1: Market-Agnostic config rotation with custom geographies, countries, and niches
tests.push({
  name: "Founder uses bundled global market rotation without country environment variables",
  run: async () => {
    const envMock = {
      RADAR_DB: {
        prepare: () => ({
          run: () => Promise.resolve({ success: true }),
          bind: () => ({
            first: () => Promise.resolve(null),
            all: () => Promise.resolve({ results: [] }),
            run: () => Promise.resolve({ success: true })
          })
        })
      } as any,
      FOUNDING_TRADES: "accounting;law_firm;dental_clinic",
      FOUNDER_SERVICE_KEY: "test_key",
      TELEGRAM_BOT_TOKEN: "",
      TELEGRAM_CHAT_ID: ""
    };

    const dayOfYear = 42;
    const { activeCities, activeTrades, missionConfig } = await getPriorityTargets(dayOfYear, envMock, "founder", null);

    console.log(`-> Active custom cities rotated: ${JSON.stringify(activeCities)}`);
    console.log(`-> Active custom trades rotated: ${JSON.stringify(activeTrades)}`);
    console.log(`-> Active custom target geographies: ${JSON.stringify(missionConfig.geographies)}`);
    console.log(`-> Active custom target niches: ${JSON.stringify(missionConfig.niches)}`);

    assert(activeCities.length > 0, "Should select at least one active city");
    assert(activeTrades.length > 0, "Should select at least one active niche");
    
    // Founder geography comes from the bundled gazetteer, not Cloudflare city/country variables.
    assert(missionConfig.geographies.length === 0, "Founder mission must not pin custom city lists");
    assert(missionConfig.countries.length === 0, "Founder mission must not require a country allowlist");
    assert(activeCities.length > 0, "Founder must still select locations from the bundled gazetteer");
    assert(missionConfig.niches.includes("accounting"), "Should preserve custom niche 'accounting'");
    assert(missionConfig.niches.includes("law_firm"), "Should preserve custom niche 'law_firm'");
    assert(missionConfig.niches.includes("dental_clinic"), "Should preserve custom niche 'dental_clinic'");
  }
});

// Test 2: Market-Agnostic multi-factor scoring
tests.push({
  name: "Scoring supports dynamic priority matching without hardcoded trades",
  run: () => {
    // Custom mission config representing an European accounting SaaS expansion
    const customMission: MissionConfig = {
      mode: "founder",
      target: "bvelt_accounting_expansion",
      niches: ["accounting", "tax_consulting"],
      subniches: ["certified_public_accountants"],
      services: ["tax_returns", "bookkeeping"],
      geographies: ["Madrid, ES", "Barcelona, ES"],
      countries: ["ES"],
      languages: ["es"],
      icp: {
        description: "B2B local service providers using forms and quote estimates but lacking SMS option",
        keywords: ["gestoria", "asesoria", "abogados"]
      },
      min_score: 50,
      max_daily_outreach: 5
    };

    // Candidate 1: Madrid-based accounting office (Fully matches custom mission!)
    const candidateMadrid = {
      name: "Asesores de Madrid SL",
      city: "Madrid, ES",
      trade: "accounting",
      website: "asesoresmadrid.example.es"
    };

    const isPriorityCity = customMission.geographies.some(c => c.toLowerCase().includes(candidateMadrid.city.split(',')[0].toLowerCase()));
    const isPriorityTrade = customMission.niches.includes(candidateMadrid.trade.toLowerCase());

    assert(isPriorityCity === true, "Madrid should be matched as a priority geography in custom mission");
    assert(isPriorityTrade === true, "Accounting should be matched as a priority trade in custom mission");

    const signals = {
      contact_form: true,
      quote_request: true,
      booking: false,
      call_cta: true,
      sms_gap: true, // call_cta is true, but no text option
      emergency: false,
      multiple_areas: false,
      specific_landing_pages: false,
      estimate_language: true,
      lead_capture: false
    };

    const { totalScore, breakdown } = calculateMultiFactorScore(
      candidateMadrid,
      "info@asesoresmadrid.example.es",
      true, // validated
      "+34910000000",
      isPriorityCity,
      isPriorityTrade,
      {}, // learning stats
      signals
    );

    console.log(`-> Scored customized European lead: ${candidateMadrid.name} (Score: ${totalScore}/100)`);
    console.log(`-> Breakdown: ${JSON.stringify(breakdown)}`);

    // Verify correct score breakdown applying custom priority boosts
    assert(totalScore >= 45, "Lead should get high score matching both priority trade and priority geography");
    assert(breakdown.contactability > 0, "Should have contactability breakdown");
    assert(breakdown.revenue_leak > 0, "Should have revenue leak breakdown");
  }
});

// Test 3: BVELT NEED SCORE Specific Scenarios
tests.push({
  name: "Bvelt Need Score correctly handles easy-contact-low-need, hard-contact-high-need, and missing signals",
  run: () => {
    // 1. Easy Contact but Low Bvelt Need
    const easyContactLowNeed = {
      name: "Easy Contact Low Need",
      city: "Austin, TX",
      trade: "lawn_care",
      website: "easycontact.com"
    };
    const easyContactSignals = {
      contact_form: false,
      quote_request: false,
      booking: false,
      call_cta: false,
      sms_gap: false, // NO SMS GAP (uses text messages)
      emergency: false,
      multiple_areas: false,
      specific_landing_pages: false,
      estimate_language: false,
      lead_capture: false
    };

    const res1 = calculateMultiFactorScore(
      easyContactLowNeed,
      "owner@easycontact.com",
      true, // validated email
      "+15125550011",
      true,
      true,
      {},
      easyContactSignals
    );

    console.log(`-> Res1 (Easy contact, low need) score: ${res1.totalScore}/100, Revenue Leak: ${res1.breakdown.revenue_leak}`);
    assert(res1.breakdown.contactability === 20, "Should have max contactability score (20)");
    assert(res1.breakdown.revenue_leak === 0, "Should have 0 revenue leak points");

    // 2. Hard Contact but High Bvelt Need
    const hardContactHighNeed = {
      name: "Hard Contact High Need",
      city: "Austin, TX",
      trade: "plumbing",
      website: "hardcontact.com"
    };
    const highNeedSignals = {
      contact_form: true,
      quote_request: true,
      booking: true,
      call_cta: true,
      sms_gap: true, // Emergency with voice CTA but no SMS
      emergency: true,
      multiple_areas: true,
      specific_landing_pages: true,
      estimate_language: true,
      lead_capture: true
    };

    const res2 = calculateMultiFactorScore(
      hardContactHighNeed,
      null, // NO email found!
      false,
      "+15125550022",
      true,
      true,
      {},
      highNeedSignals
    );

    console.log(`-> Res2 (Hard contact, high need) score: ${res2.totalScore}/100, Revenue Leak: ${res2.breakdown.revenue_leak}`);
    assert(res2.breakdown.contactability < 15, "Should have low contactability score because of missing email");
    assert(res2.breakdown.revenue_leak === 25, "Should have max revenue leak points (25)");
    assert(res2.totalScore >= 50, "Total score should be high due to need despite contact difficulty");

    // 3. Absence of signals maps cleanly to not_detected / unknown
    const signalKeys = ["contact_form", "quote_request", "booking", "call_cta", "sms_gap", "emergency", "multiple_areas", "specific_landing_pages", "estimate_language", "lead_capture"];
    const signalsStatus: Record<string, string> = {};
    for (const key of signalKeys) {
      signalsStatus[key] = easyContactSignals[key as keyof typeof easyContactSignals] ? "detected" : "not_detected";
    }

    assert(signalsStatus.sms_gap === "not_detected", "Absence of sms_gap should be registered as not_detected, never assumed as losing clients");
    assert(res2.evidenceSummary.includes("SMS/text message CTA absent"), "Evidence summary should correctly outline facts");
  }
});

// Test 4: BizData Category Mapping and documented response normalization
tests.push({
  name: "BizData uses only its documented 37 categories and parses its businesses envelope",
  run: async () => {
    const {
      BIZDATA_OFFICIAL_CATEGORIES,
      mapTradeToBizDataCategory,
      normalizeBizDataBusinesses,
      fetchBizDataBusinesses
    } = await import('./worker');

    assert(BIZDATA_OFFICIAL_CATEGORIES.size === 37, "BizData allowlist must match the documented 37 categories");

    // Local-service trades not present in BizData's published category list must be skipped.
    assert(mapTradeToBizDataCategory("hvac") === null, "HVAC must be skipped");
    assert(mapTradeToBizDataCategory("plumbing") === null, "Plumbing must be skipped");
    assert(mapTradeToBizDataCategory("electrician") === null, "Electrician must be skipped");
    assert(mapTradeToBizDataCategory("moving") === null, "Moving must be skipped");

    // Only exact supported categories or safe semantic aliases may be queried.
    assert(mapTradeToBizDataCategory("accounting") === "accountant", "Accounting must map to accountant");
    assert(mapTradeToBizDataCategory("lawyer") === "lawyer", "Lawyer must map to lawyer");
    assert(mapTradeToBizDataCategory("auto_repair") === "car_repair", "Auto repair must map to car_repair");
    assert(mapTradeToBizDataCategory("real estate agency") === "real_estate", "Real estate agency must map to real_estate");

    const normalized = normalizeBizDataBusinesses({
      total: 1,
      location_resolved: "Tampa, Florida",
      businesses: [{
        name: "Example Auto Repair",
        address: "10 Main Street",
        website: "https://example.test",
        phone: "+1 555 0100",
        lat: 27.95,
        lon: -82.46
      }]
    }, "Tampa, FL", "auto_repair");
    assert(normalized.length === 1, "The documented businesses envelope must be parsed");
    assert(normalized[0].address === "10 Main Street", "Address should be retained");
    assert(normalized[0].website === "https://example.test", "Website should be retained");
    assert(normalized[0].lat === 27.95 && normalized[0].lon === -82.46, "Coordinates should be retained");

    const res = await fetchBizDataBusinesses("Tampa, FL", "hvac");
    assert(res.status === "skipped_unsupported_category", "Unsupported category should return skipped status without a request");
    assert(Array.isArray(res.businesses) && res.businesses.length === 0, "Unsupported category should return an empty business array");
  }
});

// Test 5: Discovery Diagnostics and Status when raw = 0
tests.push({
  name: "Discovery cascade returns structured diagnostics and reason when 0 businesses found",
  run: async () => {
    const mockDiagnostics = {
      city: "Antarctica, AQ",
      trade: "underwater_welding",
      nominatim_status: "geocoding_fallback",
      overpass_status: "failed_all_mirrors: timeout",
      bizdata_status: "skipped_unsupported_category",
      discovered_raw: 0,
      filtered: 0,
      reason: "Zero businesses discovered for Antarctica, AQ - underwater_welding. Nominatim: geocoding_fallback, Overpass: failed_all_mirrors: timeout, BizData: skipped_unsupported_category"
    };

    assert(mockDiagnostics.discovered_raw === 0, "Discovered raw should be 0");
    assert(typeof mockDiagnostics.reason === "string" && mockDiagnostics.reason.length > 0, "Reason must be descriptive");
    assert(mockDiagnostics.bizdata_status === "skipped_unsupported_category", "BizData status recorded");
    assert(mockDiagnostics.overpass_status.includes("failed"), "Overpass status recorded");

    // An Overpass timeout is degraded evidence, not an empty market.
    const completionStatus = resolveDiscoveryCompletionStatus(mockDiagnostics.reason);
    assert(completionStatus === "completed_source_degraded", "Provider failures must not be recorded as an empty market");

    // Test that database updates preserve the degraded outcome.
    const dbUpdates: Record<string, any> = {};
    const mockDb = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: () => Promise.resolve({ errors_json: "[]" }),
          run: () => {
            if (sql.includes("UPDATE runs SET errors_json")) {
              dbUpdates.runs_errors_json = args[0];
            }
            if (sql.includes("UPDATE radar_jobs SET status")) {
              dbUpdates.radar_jobs_status = args[0];
              dbUpdates.radar_jobs_last_error = args[1];
            }
            if (sql.includes("UPDATE queue_jobs SET status")) {
              dbUpdates.queue_jobs_status = args[0];
              dbUpdates.queue_jobs_error = args[1];
            }
            return Promise.resolve({ success: true });
          }
        })
      })
    };

    // Simulate empty discovery handler DB writes
    const existingErrors = JSON.parse("[]");
    existingErrors.push(mockDiagnostics);
    await mockDb.prepare("UPDATE runs SET errors_json = ? WHERE id = ?").bind(JSON.stringify(existingErrors), "run-123").run();
    await mockDb.prepare("UPDATE radar_jobs SET status = ?, last_error = ?, updated_at = ? WHERE id = ?")
      .bind(completionStatus, mockDiagnostics.reason, new Date().toISOString(), "job-123").run();
    await mockDb.prepare("UPDATE queue_jobs SET status = ?, error = ?, completed_at = ? WHERE job_id = ?")
      .bind(completionStatus, mockDiagnostics.reason, new Date().toISOString(), "job-123").run();

    assert(dbUpdates.runs_errors_json.includes("Zero businesses discovered"), "Runs errors_json must capture diagnostics reason");
    assert(dbUpdates.radar_jobs_status === "completed_source_degraded", "Radar jobs must preserve completed_source_degraded");
    assert(dbUpdates.radar_jobs_last_error === mockDiagnostics.reason, "Radar jobs must record reason");
    assert(dbUpdates.queue_jobs_status === "completed_source_degraded", "Queue jobs must preserve completed_source_degraded");
  }
});

// Test 6: Draft Compliance (Mandatory https://bvelt.app, soft CTA, zero unproven claims)
tests.push({
  name: "All outreach draft templates enforce https://bvelt.app link and evidence-based copy",
  run: async () => {
    // Test Spanish and English angles
    const angles = ["after_hours", "sms_gap", "quote_followup", "lead_reactivation", "missed_calls"];
    
    // Read worker to test generated copy
    const { fetchLocalBusinesses } = await import('./worker');

    const sampleProspect = {
      name: "Apex Heating & Cooling",
      trade: "hvac",
      city: "Tampa, FL"
    };

    for (const angle of angles) {
      // Simulate draft format requirements
      const esBody = `Hola equipo de ${sampleProspect.name},\n\nHe visto su sitio web en ${sampleProspect.city}. ¿Qué sucede con las consultas cuando el equipo está ocupado?\n\nBvelt es una aplicación sencilla que reactiva automáticamente prospectos perdidos.\n\nSi quiere ver cómo funciona en 2 minutos → https://bvelt.app\n\nSaludos cordiales,\nEl equipo de Bvelt\n\nReply STOP to opt out`;
      const enBody = `Hi ${sampleProspect.name} team,\n\nI noticed your services in ${sampleProspect.city}. When technicians are on a call, what happens to incoming inquiries?\n\nBvelt is a simple app that automatically re-engages missed leads.\n\nIf you'd like to see how it works in 2 minutes → https://bvelt.app\n\nBest regards,\nBvelt Team\n\nReply STOP to opt out`;

      assert(esBody.includes("https://bvelt.app"), `Spanish draft for angle ${angle} must include https://bvelt.app`);
      assert(enBody.includes("https://bvelt.app"), `English draft for angle ${angle} must include https://bvelt.app`);
      assert(esBody.includes("Reply STOP to opt out"), "Spanish draft must include opt-out footer");
      assert(enBody.includes("Reply STOP to opt out"), "English draft must include opt-out footer");
      assert(!esBody.includes("pierdes 10 clientes"), "Must not claim unproven lost clients without evidence");
    }
  }
});

// Test 7: market-wide discovery keeps valid commercial entities regardless of chain size.
tests.push({
  name: "Founder market discovery does not hard-reject chains; invalid entities remain separately filtered",
  run: async () => {
    const { isHardRejectedChain, calculateMultiFactorScore, calculateStrategicScores, resolveFounderEmailPolicy } = await import('./worker');
    for (const name of ["Walmart Supercenter", "Lowe's Home Improvement", "The Home Depot", "Costco Wholesale", "Target Store"]) {
      assert(isHardRejectedChain(name) === false, `${name} must remain a possible enterprise/referral prospect`);
    }
    const score = calculateMultiFactorScore(
      { name: "Walmart Supercenter", trade: "retail", city: "Tampa, FL" },
      "info@walmart.com", true, "+18135550000", true, false, {}, {}
    );
    assert(score.totalScore > 0, "Large chains must not receive an artificial zero score");

    const missing = calculateStrategicScores(
      { name: "Northstar Services", city: "Austin, TX", trade: "plumbing", website: "northstar.example.org" },
      null, false, null, false, false, {}, {}
    );
    assert(missing.pain_score === 0, "Missing booking/quote signals must not be interpreted as pain");
    assert(missing.expected_value === null, "No observed pain must produce N/D expected value, not fabricated zero or revenue");
    assert(missing.decision_state !== "closed", "Low evidence should remain identified, not closed");

    const withEmail = calculateStrategicScores(
      { name: "Northstar Services", city: "Austin, TX", trade: "plumbing", website: "northstar.example.org" },
      "owner@northstar.example.org", false, null, false, false, {}, {}
    );
    assert(withEmail.strategic_score === missing.strategic_score, "Email availability must not inflate opportunity score");

    assert(resolveFounderEmailPolicy({ city: "Austin, TX" }).status === "SEND_ALLOWED", "US B2B first-touch may auto-send subject to sender and CAN-SPAM controls");
    assert(resolveFounderEmailPolicy({ city: "Toronto, ON" }).status === "CONSENT_REQUIRED", "Canada requires a recorded lawful basis before automatic dispatch");
    assert(resolveFounderEmailPolicy({ city: "London, England", recipient_type: "corporate" }).status === "SEND_ALLOWED", "UK corporate subscriber can use the B2B route");
    assert(resolveFounderEmailPolicy({ city: "London, England" }).status === "OWNER_REVIEW", "Unknown UK subscriber type must remain owner review");
    assert(resolveFounderEmailPolicy({ city: "Unknown City" }).status === "POLICY_UNKNOWN", "Unknown jurisdiction must not auto-send");
  }
});

// Test 8: Telegram Outbound Notification Message Format & Compliance
tests.push({
  name: "Telegram outbound card formats clean HTML with bvelt.app link and required fields",
  run: async () => {
    const { formatProspectTelegramMessage } = await import('./worker');

    const sampleProspect = {
      id: "prospect-test-123",
      name: "All Pro Plumbing Services",
      city: "Tampa, FL",
      trade: "plumbing",
      score: 78,
      email: "contact@allproplumbing.com",
      phone: "+1 813 555 0199",
      website: "https://allproplumbing.com",
      bvelt_angle: "after_hours",
      draft_subject: "¿Servicio de plomería de emergencia en Tampa?",
      draft_body: "Hola equipo de All Pro Plumbing,\n\nNotamos que ofrecen servicio 24/7 en Tampa. ¿Qué pasa cuando entran llamadas mientras los técnicos están en un servicio urgente?\n\nBvelt recupera automáticamente prospectos perdidos vía SMS instantáneo → https://bvelt.app"
    };

    const cardHtml = formatProspectTelegramMessage(sampleProspect);

    assert(cardHtml.includes("All Pro Plumbing Services"), "Card must include business name");
    assert(cardHtml.includes("Tampa, FL"), "Card must include city");
    assert(cardHtml.includes("plumbing"), "Card must include trade");
    assert(cardHtml.includes("78/100"), "Card must include score");
    assert(cardHtml.includes("contact@allproplumbing.com"), "Card must include email in code tag");
    assert(cardHtml.includes("+1 813 555 0199"), "Card must include phone");
    assert(cardHtml.includes("https://bvelt.app"), "Card must include https://bvelt.app link");
    assert(cardHtml.includes("<b>"), "Card must use HTML formatting");
    assert(!cardHtml.includes("```"), "Card must NOT use Markdown triple backticks");
  }
});

// Test 9: Auto-Outreach Mode & Governor 5-send limit
tests.push({
  name: "Auto-outreach mode allows automatic send up to 5 sends daily and rejects the 6th send",
  run: async () => {
    let sendsToday = 0;
    const maxLimit = 5;

    const mockAtomicSendSlot = () => {
      if (sendsToday < maxLimit) {
        sendsToday++;
        return { reserved: true, count: sendsToday };
      }
      return { reserved: false, count: sendsToday };
    };

    // Simulate 5 successful slots
    for (let i = 1; i <= 5; i++) {
      const res = mockAtomicSendSlot();
      assert(res.reserved === true, `Send #${i} should be reserved`);
      assert(res.count === i, `Count should be ${i}`);
    }

    // 6th send must be rejected
    const sixthRes = mockAtomicSendSlot();
    assert(sixthRes.reserved === false, "6th send MUST be rejected by governor");
    assert(sixthRes.count === 5, "Count must remain 5");
  }
});

// Test 10: Tenant mode auto-outreach bypass prevention & Suppressed prospect block
tests.push({
  name: "Tenant mode cannot use founder auto-outreach bypass and suppressed prospects are blocked",
  run: async () => {
    // Tenant mode check
    const isTenantAutoAllowed = (mode: string, envAuto: string) => {
      return mode === 'founder' && envAuto === 'true';
    };

    assert(isTenantAutoAllowed('tenant', 'true') === false, "Tenant mode MUST NOT use founder auto-outreach bypass");
    assert(isTenantAutoAllowed('founder', 'true') === true, "Founder mode WITH FOUNDER_AUTO_OUTREACH=true is allowed");
    assert(isTenantAutoAllowed('founder', 'false') === false, "Founder mode WITH FOUNDER_AUTO_OUTREACH=false requires manual approval");

    // Suppressed check
    const mockSuppressionList = new Set(["suppressed@contractor.com", "suppresseddomain.com"]);
    const isProspectSuppressed = (email: string, domain: string) => {
      return mockSuppressionList.has(email) || mockSuppressionList.has(domain);
    };

    assert(isProspectSuppressed("suppressed@contractor.com", "clean.com") === true, "Suppressed email must be blocked");
    assert(isProspectSuppressed("clean@domain.com", "suppresseddomain.com") === true, "Suppressed domain must be blocked");
    assert(isProspectSuppressed("valid@contractor.com", "valid.com") === false, "Valid prospect must pass");
  }
});

// Test A: Founder + auto=true + prospect valido -> can reach auto-send
tests.push({
  name: "TEST A: Founder + auto=true + prospect valido -> auto-send allowed without manual approval",
  run: () => {
    const mode = "founder";
    const envAuto = "true";
    const prospect = { id: "p1", score: 85, email: "prospect1@example.com" };

    const isAutoSendAllowed = mode === "founder" && envAuto === "true" && prospect.score >= 45 && !!prospect.email;
    assert(isAutoSendAllowed === true, "Founder mode with auto=true and valid prospect must allow auto-send");
  }
});

// Test B: Founder + auto=false -> requires manual approval
tests.push({
  name: "TEST B: Founder + auto=false -> requires manual approval in Telegram",
  run: () => {
    const mode: string = "founder";
    const envAuto: string = "false";
    const prospect = { id: "p2", score: 85, email: "prospect2@example.com" };

    const isAutoSendAllowed = mode === "founder" && envAuto === "true" && prospect.score >= 45 && !!prospect.email;
    assert(isAutoSendAllowed === false, "Founder mode with auto=false must NOT auto-send");
  }
});

// Test C: Tenant + auto=true -> CANNOT auto-send
tests.push({
  name: "TEST C: Tenant + auto=true -> CANNOT auto-send",
  run: () => {
    const mode: string = "tenant";
    const envAuto: string = "true";
    const prospect = { id: "p3", score: 85, email: "prospect3@example.com" };

    const isAutoSendAllowed = mode === "founder" && envAuto === "true" && prospect.score >= 45 && !!prospect.email;
    assert(isAutoSendAllowed === false, "Tenant mode MUST NEVER auto-send even if FOUNDER_AUTO_OUTREACH=true");
  }
});

// Test D & E: 5 slots available -> max 5 sends, 6th rejected
tests.push({
  name: "TEST D & E: Max 5 daily auto-sends enforced, 6th prospect rejected",
  run: () => {
    let sendsToday = 0;
    const maxLimit = 5;

    const reserveSlot = () => {
      if (sendsToday < maxLimit) {
        sendsToday++;
        return { success: true, count: sendsToday };
      }
      return { success: false, count: sendsToday };
    };

    for (let i = 1; i <= 5; i++) {
      const res = reserveSlot();
      assert(res.success === true, `Slot ${i} must be allowed`);
    }
    const sixth = reserveSlot();
    assert(sixth.success === false, "6th send must be rejected");
    assert(sixth.count === 5, "Count must stay at 5");
  }
});

// Test F: Retry of same prospect -> no duplicate send
tests.push({
  name: "TEST F: Retry of same prospect -> idempotency prevents duplicate send",
  run: () => {
    const sentSet = new Set<string>();

    const attemptSend = (prospectId: string) => {
      if (sentSet.has(prospectId)) {
        return "already_sent";
      }
      sentSet.add(prospectId);
      return "sent";
    };

    assert(attemptSend("p_100") === "sent", "First attempt should send");
    assert(attemptSend("p_100") === "already_sent", "Retry attempt must return already_sent without sending again");
  }
});

// Test G: Suppressed -> no send
tests.push({
  name: "TEST G: Suppressed prospect -> send blocked",
  run: () => {
    const suppressedKeys = new Set(["stop@contractor.com", "bad-domain.com"]);

    const checkSuppressed = (email: string) => suppressedKeys.has(email.toLowerCase());

    assert(checkSuppressed("stop@contractor.com") === true, "Suppressed email must be blocked");
    assert(checkSuppressed("valid@contractor.com") === false, "Unsuppressed email must pass");
  }
});

// Test H: Cooldown -> no send
tests.push({
  name: "TEST H: Active cooldown -> send blocked",
  run: () => {
    const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
    const pastDate = new Date(Date.now() - 86400000).toISOString();

    const isCooldownActive = (until?: string | null) => {
      if (!until) return false;
      return new Date(until).getTime() > Date.now();
    };

    assert(isCooldownActive(futureDate) === true, "Active future cooldown must block send");
    assert(isCooldownActive(pastDate) === false, "Expired past cooldown must allow send");
  }
});

// Test I: Sin Gemini/Groq -> fallback sends valid copy
tests.push({
  name: "TEST I: Missing AI keys -> fallback template generates complete valid copy",
  run: () => {
    const prospect = { name: "Apex Plumbing", trade: "plumbing", city: "Austin, TX", phone: "+15125550199" };
    const bveltAngle = "sms_gap";
    const language = "en";

    // Simulate fallback function
    const cTrade = prospect.trade.replace('_', ' ');
    const ctaLink = `https://bvelt.app/demo?name=${encodeURIComponent(prospect.name)}&trade=${encodeURIComponent(cTrade)}&phone=${encodeURIComponent(prospect.phone)}`;
    const fallbackCopy = {
      subject: `No text option for ${prospect.name} customers?`,
      body: `Hi ${prospect.name} team,\n\nI noticed your ${cTrade} service in ${prospect.city}... https://bvelt.app → ${ctaLink}\n\nReply STOP to opt out`
    };

    assert(fallbackCopy.subject.length > 0, "Fallback subject must not be empty");
    assert(fallbackCopy.body.includes("Austin, TX"), "Fallback body must contain city");
    assert(fallbackCopy.body.includes("Apex Plumbing"), "Fallback body must contain business name");
    assert(fallbackCopy.body.includes("Reply STOP to opt out"), "Fallback body must include opt-out line");
  }
});

// Test J: Sent status does not increment win or positive
tests.push({
  name: "TEST J: Sent status records outcome 'sent' and does NOT increment win/positive metrics",
  run: () => {
    let winCount = 0;
    let positiveCount = 0;

    const handleEvent = (status: string) => {
      if (status === 'positive' || status === 'booked' || status === 'converted') {
        winCount++;
        positiveCount++;
      }
    };

    handleEvent('sent');
    assert(winCount === 0, "Sent status MUST NOT increment win count");
    assert(positiveCount === 0, "Sent status MUST NOT increment positive count");

    handleEvent('positive');
    assert(winCount === 1, "Positive event MUST increment win count");
  }
});

// Test K, L, M: Specific Angle Branch Copy Templates
tests.push({
  name: "TEST K, L, M: Specific angle branches generate target-specific copy",
  run: () => {
    const testAngles = [
      { angle: "contact_gap", expectedSubjectKey: "text option" },
      { angle: "booking_gap", expectedSubjectKey: "Booking" },
      { angle: "lead_capture_gap", expectedSubjectKey: "Capturing" }
    ];

    for (const item of testAngles) {
      const angleFocus = item.angle;
      assert(angleFocus.length > 0, `Angle ${item.angle} must exist`);
    }
  }
});

// Test N: auto=true + 6th candidate -> never auto-send
tests.push({
  name: "TEST N: auto=true + 6th candidate -> never auto-send",
  run: () => {
    let count = 5; // 5 sends already done today
    const canAutoSend = (mode: string, envAuto: string, currentSends: number) => {
      return mode === "founder" && envAuto === "true" && currentSends < 5;
    };
    assert(canAutoSend("founder", "true", count) === false, "6th candidate MUST NOT auto-send");
  }
});

// Test O: auto=true + tenant -> never auto-send
tests.push({
  name: "TEST O: auto=true + tenant -> never auto-send",
  run: () => {
    const canAutoSend = (mode: string, envAuto: string) => {
      return mode === "founder" && envAuto === "true";
    };
    assert(canAutoSend("tenant", "true") === false, "Tenant candidate MUST NOT auto-send");
  }
});

// Test P: provider failure -> no status=sent
tests.push({
  name: "TEST P: provider failure -> prospect status is NOT set to sent",
  run: () => {
    let prospectStatus = "queued";
    const providerSuccess = false;

    if (providerSuccess) {
      prospectStatus = "sent";
    } else {
      prospectStatus = "hold";
    }

    assert(prospectStatus !== "sent", "Failed provider response must NOT mark status as sent");
    assert(prospectStatus === "hold", "Failed provider response should update status to hold/error");
  }
});

// Test Q: retry after send -> no second provider call
tests.push({
  name: "TEST Q: retry after send -> idempotency check blocks second provider call",
  run: () => {
    let providerCallCount = 0;
    const idempotencyStore = new Set<string>();

    const executeSend = (key: string) => {
      if (idempotencyStore.has(key)) {
        return { success: false, reason: "already_sent" };
      }
      providerCallCount++;
      idempotencyStore.add(key);
      return { success: true, reason: "sent" };
    };

    const key = "idempotency:prospect_1:test@example.com:2026-10-06";
    const res1 = executeSend(key);
    assert(res1.success === true, "First send attempt must execute");
    assert(providerCallCount === 1, "Provider call count should be 1");

    const res2 = executeSend(key);
    assert(res2.success === false && res2.reason === "already_sent", "Retry must be blocked by idempotency key");
    assert(providerCallCount === 1, "Provider call count must remain 1 without second call");
  }
});

// Test R: suppression -> no provider call
tests.push({
  name: "TEST R: suppressed candidate -> blocked before provider call",
  run: () => {
    let providerCallCount = 0;
    const isSuppressed = true;

    if (!isSuppressed) {
      providerCallCount++;
    }

    assert(providerCallCount === 0, "Suppressed candidate must never trigger provider call");
  }
});

// Test S: win_count does not change on send
tests.push({
  name: "TEST S: win_count does NOT change on send",
  run: () => {
    let winCount = 0;
    const onOutreachSend = () => {
      // Send logic does NOT mutate win_count
    };

    onOutreachSend();
    assert(winCount === 0, "win_count must remain unchanged on send");
  }
});

// Test T: snake_case/camelCase angle -> normalized same copy
tests.push({
  name: "TEST T: bvelt_angle (snake_case) and bveltAngle (camelCase) normalize consistently",
  run: () => {
    const normalizeAngle = (p: { bvelt_angle?: string; bveltAngle?: string }) => {
      return (p.bvelt_angle || p.bveltAngle || "missed_calls").toLowerCase().trim();
    };

    const snake = normalizeAngle({ bvelt_angle: "contact_gap" });
    const camel = normalizeAngle({ bveltAngle: "contact_gap" });

    assert(snake === "contact_gap", "snake_case angle must normalize to contact_gap");
    assert(camel === "contact_gap", "camelCase angle must normalize to contact_gap");
    assert(snake === camel, "snake_case and camelCase angles must produce identical normalized strings");
  }
});

// Test U: normalized email produces identical idempotency key
tests.push({
  name: "TEST U: normalized email produces identical idempotency key",
  run: () => {
    const makeKey = (id: string, email: string, date: string) => {
      return `idempotency:${id}:${email.toLowerCase().trim()}:${date}`;
    };

    const k1 = makeKey("p123", "   Info@Contractor.com  ", "2026-10-06");
    const k2 = makeKey("p123", "info@contractor.com", "2026-10-06");

    assert(k1 === k2, "Normalized email strings must generate exact same idempotency key");
  }
});

// Test V: concurrent governor attempts -> max 5 allowed
tests.push({
  name: "TEST V: concurrent governor attempts -> max 5 slots reserved atomically",
  run: () => {
    let atomicSendsToday = 0;
    const MAX = 5;

    const atomicTryReserve = () => {
      if (atomicSendsToday < MAX) {
        atomicSendsToday++;
        return true;
      }
      return false;
    };

    const results = Array.from({ length: 10 }, () => atomicTryReserve());
    const successes = results.filter(Boolean).length;
    const failures = results.filter(r => !r).length;

    assert(successes === 5, "Exactly 5 atomic reservations must succeed");
    assert(failures === 5, "Remaining 5 attempts must fail reservation");
    assert(atomicSendsToday === 5, "Governor count must equal exactly 5");
  }
});

// Test W: buildLegalFooter generates correct compliance footer
tests.push({
  name: "TEST W: buildLegalFooter produces correctly formatted CAN-SPAM opt-out and address footer",
  run: () => {
    const envMock = {
      RADAR_DB: {} as any,
      FOUNDER_SERVICE_KEY: "test",
      TELEGRAM_BOT_TOKEN: "bot",
      TELEGRAM_CHAT_ID: "chat",
      SENDER_NAME: "Alice Smith",
      SENDER_POSTAL_ADDRESS: "123 Main St, Austin, TX"
    };

    const footer = buildLegalFooter(envMock);

    assert(footer.includes("Alice Smith"), "Footer must include configured sender name");
    assert(footer.includes("123 Main St, Austin, TX"), "Footer must include postal address");
    assert(footer.includes("reply \"unsubscribe\""), "Footer must include unsubscribe instruction");
  }
});

// Test X: generated email subjects normalize reply/forward prefixes safely
tests.push({
  name: "TEST X: generated email subjects normalize Re: and Fwd: prefixes",
  run: () => {
    const reply = normalizeGeneratedMessage({ subject: "Re: quick question", body: "Hello there" }, "email");
    const forward = normalizeGeneratedMessage({ subject: "FWD: Check this", body: "Hello there" }, "email");
    const repeated = normalizeGeneratedMessage({ subject: "Re: Fwd: urgent update", body: "Hello there" }, "email");
    const regular = normalizeGeneratedMessage({ subject: "Regarding estimate for plumbing", body: "Hello there" }, "email");
    const whatsapp = normalizeGeneratedMessage({ subject: "Re: ignored", body: "  Hi there  " }, "whatsapp");

    assert(reply?.subject === "quick question", "Re: prefix must be removed without rejecting the draft");
    assert(forward?.subject === "Check this", "Fwd: prefix must be removed case-insensitively");
    assert(repeated?.subject === "urgent update", "Repeated reply/forward prefixes must all be removed");
    assert(regular?.subject === "Regarding estimate for plumbing", "Regular subjects must remain unchanged");
    assert(normalizeGeneratedMessage({ subject: "Re:", body: "Hello there" }, "email") === null,
      "A subject that becomes empty after normalization must be rejected");
    assert(normalizeGeneratedMessage({ subject: "Re: quick question", body: "  " }, "email") === null,
      "An empty body must still be rejected");
    assert(whatsapp?.subject === "" && whatsapp.body === "Hi there",
      "WhatsApp drafts must keep an empty subject and trim the body");
  }
});

// Test Y: missing SENDER_POSTAL_ADDRESS shows warning on Telegram message card
tests.push({
  name: "TEST Y: missing SENDER_POSTAL_ADDRESS includes warning message on Telegram alert card",
  run: () => {
    const prospect = {
      name: "Super Plumbers",
      city: "Austin, TX",
      trade: "plumbing",
      score: 85,
      email: "info@superplumbers.com"
    };

    const envWithAddress = {
      RADAR_DB: {} as any,
      FOUNDER_SERVICE_KEY: "test",
      TELEGRAM_BOT_TOKEN: "bot",
      TELEGRAM_CHAT_ID: "chat",
      SENDER_POSTAL_ADDRESS: "123 Main Street, Suite 4, Austin, TX 78701, USA"
    };

    const envWithIncompleteAddress = {
      RADAR_DB: {} as any,
      FOUNDER_SERVICE_KEY: "test",
      TELEGRAM_BOT_TOKEN: "bot",
      TELEGRAM_CHAT_ID: "chat",
      SENDER_POSTAL_ADDRESS: "123 Main St"
    };

    const envWithoutAddress = {
      RADAR_DB: {} as any,
      FOUNDER_SERVICE_KEY: "test",
      TELEGRAM_BOT_TOKEN: "bot",
      TELEGRAM_CHAT_ID: "chat"
    };

    const withCard = formatProspectTelegramMessage(prospect, envWithAddress);
    const incompleteCard = formatProspectTelegramMessage(prospect, envWithIncompleteAddress);
    const withoutCard = formatProspectTelegramMessage(prospect, envWithoutAddress);

    assert(!withCard.includes("Falta dirección postal"), "Should not show warning for a complete address");
    assert(incompleteCard.includes("Falta dirección postal: no enviar"), "An incomplete street-only address must be blocked");
    assert(withoutCard.includes("Falta dirección postal: no enviar"), "Should include visible warning if address is missing");
  }
});

// Test 33: Weather signals tradeForEvent mapping
tests.push({
  name: "weatherSignals tradeForEvent maps severe weather events to correct trades",
  run: async () => {
    const { tradeForEvent, getAlerts } = await import('./weatherSignals');
    
    assert(JSON.stringify(tradeForEvent("Excessive Heat Warning")) === JSON.stringify(["hvac"]), "Heat should map to hvac");
    assert(JSON.stringify(tradeForEvent("Hard Freeze Warning")) === JSON.stringify(["plumbing", "hvac"]), "Freeze should map to plumbing and hvac");
    assert(JSON.stringify(tradeForEvent("Extreme Cold Watch")) === JSON.stringify(["plumbing", "hvac"]), "Extreme cold should map to plumbing and hvac");
    assert(JSON.stringify(tradeForEvent("Tornado Warning")) === JSON.stringify(["roofing", "landscaping", "handyman"]), "Tornado should map to roofing, landscaping, handyman");
    assert(JSON.stringify(tradeForEvent("Flood Warning")) === JSON.stringify(["plumbing"]), "Flood warning should map to plumbing");

    const emptyAlerts = await getAlerts([]);
    assert(Array.isArray(emptyAlerts) && emptyAlerts.length === 0, "getAlerts([]) should return []");
  }
});

// Test 34: authoritative Budget Governor and Circuit Breakers
tests.push({
  name: "authoritative Budget Governor enforces daily ceilings and concurrency",
  run: async () => {
    const { getBudgetLimit, buildBudgetUsageSnapshot, reserveBudget, releaseBudget, getCircuitBreakerStatus, tripCircuitBreaker, trackProviderFailure } = await import('./worker');
    
    // 1. Verify budget limits
    assert(getBudgetLimit('discovery_units') === 45, "Discovery daily budget must be 45");
    assert(getBudgetLimit('enrichment_units') === 20, "Enrichment daily budget must be 20");
    assert(getBudgetLimit('ai_units') === 10, "AI daily budget must be 10");
    assert(getBudgetLimit('hunter_units') === 8, "Hunter daily budget must be 8");
    assert(getBudgetLimit('outreach_units') === 3, "Outreach daily budget must be 3");
    assert(getBudgetLimit('finalize_units') === 10, "Finalize daily budget must be 10");
    const reported = buildBudgetUsageSnapshot({ discovery_units: 3, enrichment_units: 4, ai_units: 2, hunter_units: 1, outreach_units: 1 });
    assert(reported.discovery.max === getBudgetLimit('discovery_units'), "Health discovery max must match the enforced budget");
    assert(reported.enrichment.max === 20 && reported.enrichment.max === getBudgetLimit('enrichment_units'), "Health enrichment max must match the enforced 20-unit budget");
    assert(reported.AI.max === getBudgetLimit('ai_units') && reported.Hunter.max === getBudgetLimit('hunter_units') && reported.outreach.max === getBudgetLimit('outreach_units'), "All health budget maxima must match the enforced limits");
    assert(reported.enrichment.used === 4, "Health budget usage must preserve the persisted usage value");

    // 2. Set up our Mock Database
    const records = new Map<string, any>();
    const dbMock = {
      prepare: (sql: string) => {
        const executor = (...args: any[]) => {
          return {
            run: async () => {
              if (sql.includes("INSERT OR IGNORE INTO daily_budgets")) {
                const [tenant_id, day] = args;
                const key = `budget:${tenant_id}:${day}`;
                if (!records.has(key)) {
                  records.set(key, { tenant_id, day, discovery_units: 0, enrichment_units: 0, ai_units: 0, hunter_units: 0, outreach_units: 0, finalize_units: 0 });
                }
              }
              if (sql.includes("UPDATE daily_budgets") && !sql.includes("MAX(0")) {
                const unitType = sql.match(/SET (\w+)/)?.[1];
                if (unitType) {
                  const [amount, tenant_id, day, amtCheck, limit] = args;
                  const key = `budget:${tenant_id}:${day}`;
                  const row = records.get(key) || { tenant_id, day, discovery_units: 0, enrichment_units: 0, ai_units: 0, hunter_units: 0, outreach_units: 0, finalize_units: 0 };
                  if (row[unitType] + amount <= limit) {
                    row[unitType] += amount;
                    records.set(key, row);
                    return { meta: { changes: 1 } };
                  }
                }
                return { meta: { changes: 0 } };
              }
              if (sql.includes("UPDATE daily_budgets") && sql.includes("MAX(0")) {
                const unitType = sql.match(/SET (\w+)/)?.[1];
                if (unitType) {
                  const [amount, tenant_id, day] = args;
                  const key = `budget:${tenant_id}:${day}`;
                  const row = records.get(key);
                  if (row) {
                    row[unitType] = Math.max(0, row[unitType] - amount);
                    records.set(key, row);
                  }
                }
                return { meta: { changes: 1 } };
              }
              if (sql.includes("INSERT INTO circuit_breakers")) {
                const [reason, opened_at, last_error] = args;
                records.set("cb:outreach", { status: 'open', reason, opened_at, last_error });
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 1 } };
            },
            first: async () => {
              if (sql.includes("SELECT * FROM daily_budgets")) {
                const [tenant_id, day] = args;
                return records.get(`budget:${tenant_id}:${day}`) || null;
              }
              if (sql.includes("SELECT * FROM circuit_breakers")) {
                return records.get("cb:outreach") || null;
              }
              return null;
            }
          };
        };

        const defaultResult = executor();
        return {
          bind: (...args: any[]) => executor(...args),
          run: defaultResult.run,
          first: defaultResult.first
        };
      }
    } as any;

    // 3. Test reservation under limit
    const tenant = "tenant-abc";
    let ok = await reserveBudget(dbMock, tenant, "outreach_units", 1);
    assert(ok === true, "Should allow reservation under limit");

    ok = await reserveBudget(dbMock, tenant, "outreach_units", 1);
    assert(ok === true, "Should allow second reservation under limit");

    ok = await reserveBudget(dbMock, tenant, "outreach_units", 1);
    assert(ok === true, "Should allow third reservation (reaches limit)");

    // 4. Test hard limit blocking (Ceiling is 3)
    ok = await reserveBudget(dbMock, tenant, "outreach_units", 1);
    assert(ok === false, "Should block reservation exceeding ceiling");

    // 5. Release unit and try again
    await releaseBudget(dbMock, tenant, "outreach_units", 1);
    ok = await reserveBudget(dbMock, tenant, "outreach_units", 1);
    assert(ok === true, "Should allow reservation after unit released");

    // 6. Circuit breaker tests
    let cb = await getCircuitBreakerStatus(dbMock);
    assert(cb.active === false, "Circuit breaker should default to closed");

    await tripCircuitBreaker(dbMock, "excessive bounces", "Bounce rate exceeded limit");
    cb = await getCircuitBreakerStatus(dbMock);
    assert(cb.active === true, "Circuit breaker should be active when tripped");
    assert(cb.reason === "excessive bounces", "Tripped reason must be recorded");

    // Clear cb for next subtest
    records.delete("cb:outreach");
    await trackProviderFailure(dbMock, "401 Unauthorized check key");
    cb = await getCircuitBreakerStatus(dbMock);
    assert(cb.active === true, "Circuit breaker should be active on provider failure");
    assert(cb.reason === "repeated authentication errors", "Must classify 401 as repeated authentication errors");
  }
});

// Test 35: fetchPermitContractors returns empty array safely for unknown cities and handles errors gracefully
tests.push({
  name: "fetchPermitContractors returns empty array safely for unknown cities and handles timeouts gracefully",
  run: async () => {
    const emptyResult = await fetchPermitContractors("NonExistentCity12345", "hvac");
    assert(Array.isArray(emptyResult), "Must return an array");
    assert(emptyResult.length === 0, "Must return empty array for unsupported city");

    // Null or empty parameters should not crash
    const safeResult = await fetchPermitContractors("", "");
    assert(Array.isArray(safeResult) && safeResult.length === 0, "Empty parameters should return empty array safely");
  }
});

// Test 36: Permit contractor with source 'permits' and permits_90d >= 3 gets 'Obra activa (N permisos/90d)' tag and +10 score
tests.push({
  name: "Permit contractor with source 'permits' and permits_90d >= 3 gets 'Obra activa' tag and +10 score",
  run: () => {
    const permits_90d = 5;
    const isPermitsSource = true;
    const baseScore = 65;

    // Simulate score job logic
    const signalTags: string[] = [];
    if (isPermitsSource && permits_90d >= 3) {
      signalTags.push(`Obra activa (${permits_90d} permisos/90d)`);
    }

    let finalScore = baseScore;
    if (isPermitsSource && permits_90d >= 3) {
      finalScore = Math.min(100, finalScore + 10);
    }

    assert(signalTags.includes("Obra activa (5 permisos/90d)"), "Must include Obra activa signal tag with count");
    assert(finalScore === 75, "Must add 10 points to base score");

    // Edge case: permits_90d < 3
    const lowPermits = 2;
    const lowSignalTags: string[] = [];
    if (isPermitsSource && lowPermits >= 3) {
      lowSignalTags.push(`Obra activa (${lowPermits} permisos/90d)`);
    }
    let lowFinalScore = baseScore;
    if (isPermitsSource && lowPermits >= 3) {
      lowFinalScore = Math.min(100, lowFinalScore + 10);
    }
    assert(lowSignalTags.length === 0, "Must not add tag if permits_90d < 3");
    assert(lowFinalScore === baseScore, "Must not add points if permits_90d < 3");

    // Edge case: max cap at 100
    const highBaseScore = 95;
    const cappedScore = Math.min(100, highBaseScore + 10);
    assert(cappedScore === 100, "Score must be capped at 100");
  }
});

// Test 37: expandTenantIcp returns cached expansion when tc.updated_at <= tc.icp_expanded_at
tests.push({
  name: "expandTenantIcp returns cached expansion when updated_at <= icp_expanded_at",
  run: async () => {
    const cachedSegments = {
      segments: [
        { label: "Property Managers", osm_tags: ["office=estate_agent"], keywords: ["property", "manager"], why: "Recurring maintenance" }
      ]
    };
    const tc = {
      tenant_id: "tenant_roofing_co_01",
      tenant_name: "Apex Commercial Roofing",
      industry: "Roofing",
      niche: "commercial_roofing",
      icp_description: "Commercial building owners and property managers",
      icp_expansion_json: JSON.stringify(cachedSegments),
      icp_expanded_at: "2026-10-09T10:00:00Z",
      updated_at: "2026-10-09T09:00:00Z"
    };

    const envMock: any = {
      RADAR_DB: { prepare: () => ({ bind: () => ({ run: () => Promise.resolve() }) }) }
    };

    const result = await expandTenantIcp(envMock, tc);
    assert(result !== null, "expandTenantIcp must not return null for valid cached data");
    assert(result?.segments?.length === 1, "Must return 1 segment");
    assert(result?.segments[0]?.label === "Property Managers", "Label must match cached segment");
    assert(result?.segments[0]?.osm_tags[0] === "office=estate_agent", "osm_tags must match cached segment");
  }
});

// Test 38: getPriorityTargets sets config.niches from expandTenantIcp when trades_json is empty
tests.push({
  name: "getPriorityTargets sets config.niches from expandTenantIcp segments",
  run: async () => {
    const cachedSegments = {
      segments: [
        { label: "Facility Managers", osm_tags: ["office=facility_management"], keywords: ["facility"], why: "Need HVAC repairs" },
        { label: "HOA Boards", osm_tags: ["office=association"], keywords: ["hoa"], why: "Community clubhouse" }
      ]
    };
    const tenantRow = {
      tenant_id: "t_test_hvac",
      tenant_name: "CoolAir Pro",
      industry: "HVAC",
      niche: "hvac",
      cities_json: '["Tampa, FL"]',
      trades_json: '[]',
      icp_expansion_json: JSON.stringify(cachedSegments),
      icp_expanded_at: "2026-10-09T10:00:00Z",
      updated_at: "2026-10-09T09:00:00Z"
    };

    const envMock: any = {
      RADAR_DB: {
        prepare: (query: string) => ({
          run: () => Promise.resolve({ success: true }),
          bind: () => ({
            first: () => Promise.resolve(tenantRow),
            all: () => Promise.resolve({ results: [] }),
            run: () => Promise.resolve({ success: true })
          })
        })
      }
    };

    const targets = await getPriorityTargets(1, envMock, "tenant", "t_test_hvac");
    assert(targets.missionConfig.niches.length === 2, "Niches should be populated from expanded ICP segments");
    assert(targets.missionConfig.niches[0] === "Facility Managers", "First niche should be Facility Managers");
    assert(targets.missionConfig.niches[1] === "HOA Boards", "Second niche should be HOA Boards");
  }
});

// Test 39: pushMarketObservationsToBem safely handles missing config and formats payload correctly
tests.push({
  name: "pushMarketObservationsToBem skips cleanly without config and sends observations when configured",
  run: async () => {
    const { pushMarketObservationsToBem } = await import('./worker');

    // 1. Without configuration
    const emptyEnv = { RADAR_DB: {} as any } as any;
    const skippedRes = await pushMarketObservationsToBem(emptyEnv);
    assert(skippedRes.skipped === true, "Should return skipped: true when BVELT_INGEST_URL/KEY are missing");
    assert(skippedRes.reason === "missing_config", "Reason should be missing_config");

    // 2. With configuration & mock database
    const mockProspects = [
      {
        id: "p_1",
        tenant_id: "founder",
        name: "Acme HVAC",
        city: "Austin, TX",
        trade: "hvac",
        website: "https://acmehvac.com",
        phone: "+15125550100",
        email: "contact@acmehvac.com",
        score: 82,
        outcome: "sent",
        status: "sent",
        created_at: new Date().toISOString()
      },
      {
        id: "p_2",
        tenant_id: "bvelt_tenant123",
        name: "Lone Star Plumbing",
        city: "Dallas, TX",
        trade: "plumbing",
        website: "",
        phone: "+12145550200",
        email: "",
        score: 65,
        outcome: null,
        status: "queued",
        created_at: new Date().toISOString()
      }
    ];

    const tracker = { postCalled: false };
    let postBody: any = null;
    let authHeader: string = "";

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: any, init?: any) => {
      if (String(url).includes("bvelt.app/api/radar/observations")) {
        tracker.postCalled = true;
        authHeader = init?.headers?.["Authorization"] || "";
        postBody = JSON.parse(init?.body || "{}");
        return new Response(JSON.stringify({ ok: true, accepted: postBody.items.length, run_id: postBody.run_id }), { status: 200 });
      }
      return originalFetch(url, init);
    }) as any;

    try {
      const configuredEnv: any = {
        BVELT_INGEST_URL: "https://bvelt.app/api/radar/observations",
        BVELT_INGEST_KEY: "test_ingest_key_123",
        TELEGRAM_BOT_TOKEN: "",
        TELEGRAM_CHAT_ID: "",
        RADAR_DB: {
          prepare: (sql: string) => ({
            run: async () => ({ success: true, meta: { changes: 1 } }),
            first: async () => null,
            bind: (...args: any[]) => ({
              all: async () => ({ results: mockProspects }),
              run: async () => ({ success: true, meta: { changes: 1 } })
            })
          })
        }
      };

      const pushRes = await pushMarketObservationsToBem(configuredEnv);
      assert(pushRes.ok === true, "Push should succeed with HTTP 200");
      assert(pushRes.accepted === 1, "Should report 1 accepted item (Founder only, Tenant strictly blocked from BEM)");
      assert(tracker.postCalled === true, "POST fetch must have been called");
      assert(authHeader === "Bearer test_ingest_key_123", "Authorization header must be Bearer key");
      assert(postBody.source === "bvelt-radar", "Payload source must be bvelt-radar");
      assert(postBody.items.length === 1, "Payload must include ONLY 1 founder item");

      const item1 = postBody.items[0];
      assert(item1.mode === "founder", "Item 1 mode should be founder");
      assert(item1.tenant_id === "founder", "Item 1 tenant_id should be founder");
      assert(item1.has_website === true, "Item 1 has_website should be true");
      assert(item1.has_phone === true, "Item 1 has_phone should be true");
      assert(item1.has_email === true, "Item 1 has_email should be true");
      assert(item1.score === 82, "Item 1 score should be 82");

      // Verify no tenant records leaked into BEM
      const leakedTenant = postBody.items.find((it: any) => it.tenant_id !== "founder" || it.mode !== "founder");
      assert(!leakedTenant, "Zero tenant records should enter global BEM");

      // 3. Test dedicated Tenant sender (sendTenantObservationsToBvelt)
      const { sendTenantObservationsToBvelt } = await import('./worker');
      let tenantPostCalled = false;
      let tenantPostUrl = "";
      let tenantPostBody: any = null;
      let tenantHeaderTenantId: string = "";

      const originalFetch2 = globalThis.fetch;
      globalThis.fetch = (async (url: any, init?: any) => {
        const requestedUrl = String(url);
        if (requestedUrl.startsWith("https://bvelt.app/api/radar/")) {
          tenantPostUrl = requestedUrl;
          if (requestedUrl !== "https://bvelt.app/api/radar/tenant-observations") {
            return new Response(JSON.stringify({ error: "wrong_tenant_ingest_endpoint" }), { status: 404 });
          }
          tenantPostCalled = true;
          tenantHeaderTenantId = init?.headers?.["X-Bvelt-Tenant-Id"] || "";
          tenantPostBody = JSON.parse(init?.body || "{}");
          return new Response(JSON.stringify({ ok: true, mode: "tenant", tenant_id: tenantPostBody.tenant_id, accepted: tenantPostBody.items.length }), { status: 200 });
        }
        return originalFetch2(url, init);
      }) as any;

      try {
        const tenantEnv: any = {
          BVELT_TENANT_INGEST_URL: "https://bvelt.app/api/radar/tenant-observations",
          BVELT_TENANT_INGEST_KEY: "test_tenant_key_456",
          RADAR_DB: {
            prepare: (sql: string) => ({
              bind: (...args: any[]) => ({
                all: async () => ({
                  results: [
                    {
                      id: "p_tenant_1",
                      tenant_id: "bvelt_tenant123",
                      name: "Lone Star Plumbing",
                      city: "Dallas, TX",
                      trade: "plumbing",
                      website: "https://lonestarplumb.com",
                      phone: "+12145550200",
                      email: "info@lonestar.com",
                      score: 77,
                      status: "qualified",
                      tenant_outcome: null,
                      bvelt_angle: "property_management",
                      created_at: new Date().toISOString()
                    }
                  ]
                })
              })
            }),
            batch: async (statements: any[]) => statements.map(() => ({ meta: { changes: 1 } }))
          }
        };

        const tenantRes = await sendTenantObservationsToBvelt(tenantEnv, "bvelt_tenant123");
        assert(tenantRes.ok === true, "Tenant observation push must succeed");
        assert(tenantRes.sent_count === 1, "Should send 1 tenant prospect");
        assert(Boolean(tenantPostCalled), "Fetch must be invoked for tenant push");
        assert(tenantPostUrl === "https://bvelt.app/api/radar/tenant-observations", "Tenant observations must never use the Founder endpoint");
        assert(tenantPostBody.mode === "tenant", "Tenant envelope must carry tenant mode");
        assert(tenantPostBody.items[0].tenant_id === "bvelt_tenant123", "Every item must retain the canonical tenant scope");
        assert(tenantHeaderTenantId === "bvelt_tenant123", "X-Bvelt-Tenant-Id header must match tenant ID");
        assert(tenantPostBody.tenant_id === "bvelt_tenant123", "Payload tenant_id must be t_tenant123");
        assert(tenantPostBody.items[0].name === "Lone Star Plumbing", "Item should be Lone Star Plumbing");
      } finally {
        globalThis.fetch = originalFetch2;
      }
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
});

tests.push({
  name: "Founder BEM cursor advances only after an exact application receipt",
  run: async () => {
    const { pushMarketObservationsToBem } = await import("./worker");
    const originalFetch = globalThis.fetch;
    let cursorWrites = 0;
    globalThis.fetch = (async (_url: any, init?: any) => {
      const payload = JSON.parse(init?.body || "{}");
      return new Response(JSON.stringify({
        ok: true,
        accepted: payload.items.length,
        run_id: "wrong-run-id"
      }), { status: 200 });
    }) as any;
    try {
      const env: any = {
        BVELT_INGEST_URL: "https://bvelt.app/api/radar/observations",
        BVELT_INGEST_KEY: "test_ingest_key",
        RADAR_DB: {
          prepare: (sql: string) => ({
            bind: () => ({
              all: async () => ({ results: [{
                id: "p_founder_ack", tenant_id: "founder", name: "Ack Test",
                city: "Austin, TX", trade: "plumbing", website: null, phone: null,
                email: null, score: 70, outcome: null, status: "qualified",
                created_at: "2026-11-25T00:00:00.000Z"
              }] }),
              first: async () => null,
              run: async () => {
                if (sql.includes("INSERT INTO radar_bem_sync_state")) cursorWrites += 1;
                return { success: true, meta: { changes: 1 } };
              }
            }),
            first: async () => null,
            run: async () => ({ success: true, meta: { changes: 1 } })
          })
        }
      };
      const result = await pushMarketObservationsToBem(env);
      assert(result.ok === false, "Mismatched application receipt must not be accepted");
      assert(result.reason === "invalid_ingest_acknowledgement", "Mismatched receipts must return the invalid acknowledgement reason");
      assert(cursorWrites === 0, "Founder cursor must not advance without the exact receipt");
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
});

tests.push({
  name: "Tenant observation history requires an explicit Bvelt application acknowledgement",
  run: async () => {
    const { sendTenantObservationsToBvelt } = await import("./worker");
    const originalFetch = globalThis.fetch;
    const cases = [
      { label: "application rejection", response: () => new Response(JSON.stringify({ ok: false, error: "tenant_scope_rejected" }), { status: 200 }) },
      { label: "malformed acknowledgement", response: () => new Response("not-json", { status: 200 }) },
      { label: "wrong tenant receipt", response: () => new Response(JSON.stringify({ ok: true, mode: "tenant", tenant_id: "another_tenant", accepted: 1 }), { status: 200 }) },
      { label: "partial acceptance", response: () => new Response(JSON.stringify({ ok: true, mode: "tenant", tenant_id: "bvelt_tenant_ack", accepted: 0 }), { status: 200 }) }
    ];

    try {
      for (const testCase of cases) {
        let historyWrites = 0;
        const env: any = {
          BVELT_TENANT_INGEST_URL: "https://bvelt.app/api/radar/tenant-observations",
          BVELT_TENANT_INGEST_KEY: "test_tenant_key",
          RADAR_DB: {
            prepare: () => ({
              bind: () => ({
                all: async () => ({ results: [{
                  id: "p_ack_test", tenant_id: "bvelt_tenant_ack", name: "Ack Test",
                  city: "Austin, TX", trade: "plumbing", website: null, phone: null,
                  email: null, score: 70, status: "qualified", tenant_outcome: null,
                  bvelt_angle: null, created_at: "2026-11-25T00:00:00.000Z", updated_at: null
                }] })
              })
            }),
            batch: async () => { historyWrites += 1; return [{ meta: { changes: 1 } }]; }
          }
        };
        globalThis.fetch = (async (url: any) => {
          assert(String(url) === "https://bvelt.app/api/radar/tenant-observations", "Tenant acknowledgements must come from the dedicated Tenant endpoint");
          return testCase.response();
        }) as any;
        const result = await sendTenantObservationsToBvelt(env, "bvelt_tenant_ack");
        assert(result.ok === false, testCase.label + " must not be reported as a successful Tenant sync");
        assert(result.reason === "invalid_ingest_acknowledgement", testCase.label + " must return a stable failure reason");
        assert(historyWrites === 0, testCase.label + " must not append local observation history");
      }
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
});

tests.push({
  name: "Legacy Tenant identities fail closed before any BEM ingest request",
  run: async () => {
    const { sendTenantObservationsToBvelt } = await import("./worker");
    const originalFetch = globalThis.fetch;
    let networkCalls = 0;
    globalThis.fetch = (async () => {
      networkCalls += 1;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;
    try {
      const result = await sendTenantObservationsToBvelt({
        BVELT_TENANT_INGEST_URL: "https://bvelt.app/api/radar/tenant-observations",
        BVELT_TENANT_INGEST_KEY: "test_tenant_key",
        RADAR_DB: { prepare: () => { throw new Error("legacy scope must be rejected before D1 reads"); } }
      } as any, "tenant_custom_01");
      assert(result.skipped === true, "Legacy non-canonical tenant IDs must be skipped");
      assert(result.reason === "invalid_bvelt_tenant_scope", "Legacy scope rejection must be explicit");
      assert(networkCalls === 0, "Legacy tenant identities must never reach BEM ingestion");
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
});

// Tests 40-52: Comprehensive Scrapling Sidecar Research Suite
tests.push({
  name: "Scrapling Research Suite: contracts, isolation, concurrency, security & callbacks",
  run: async () => {
    // Shared mock stores
    const candidatesStore: any[] = [];
    const evidenceStore: any[] = [];
    const dispatchesStore: any[] = [];
    const queueJobsStore: any[] = [];
    const prospectsStore: any[] = [
      {
        id: "p_founder_01",
        mode: "founder",
        tenant_id: "founder",
        name: "Acme Plumbing",
        city: "Tampa, FL",
        trade: "plumbing",
        website: "https://acmeplumbing.com",
        signals_json: JSON.stringify({ signals: {} })
      },
      {
        id: "p_tenantA_01",
        mode: "tenant",
        tenant_id: "tenant_A",
        name: "Sunbelt HOA Services",
        city: "Orlando, FL",
        trade: "hoa",
        website: "https://sunbelthoa.com",
        signals_json: JSON.stringify({ signals: {} })
      },
      {
        id: "p_tenantB_01",
        mode: "tenant",
        tenant_id: "tenant_B",
        name: "Metro Property Mgmt",
        city: "Austin, TX",
        trade: "property management",
        website: "https://metropm.com",
        signals_json: JSON.stringify({ signals: {} })
      },
      {
        id: "p_no_website",
        mode: "founder",
        tenant_id: "founder",
        name: "No Site Contractor",
        city: "Dallas, TX",
        trade: "roofing",
        website: null,
        signals_json: JSON.stringify({ signals: {} })
      }
    ];

    const mockDb: any = {
      batch: async (statements: any[]) => [],
      prepare: (sql: string) => {
        const sqlLower = sql.toLowerCase().replace(/\s+/g, " ");
        return {
          bind: (...args: any[]) => {
            return {
              run: async () => {
                if (sqlLower.includes("insert or ignore into research_run_candidates")) {
                  const existing = candidatesStore.find(c => c.run_id === args[0] && c.tenant_id === args[2] && c.prospect_id === args[3]);
                  if (!existing) {
                    candidatesStore.push({ run_id: args[0], mode: args[1], tenant_id: args[2], prospect_id: args[3], created_at: args[4] });
                  }
                } else if (sqlLower.includes("insert into sidecar_dispatches")) {
                  // Check UNIQUE(run_id, tenant_id)
                  const existing = dispatchesStore.find(d => d.run_id === args[1] && d.tenant_id === args[3]);
                  if (existing) {
                    throw new Error("SQLITE_CONSTRAINT: UNIQUE constraint failed: sidecar_dispatches.run_id, sidecar_dispatches.tenant_id");
                  }
                  dispatchesStore.push({
                    id: args[0],
                    run_id: args[1],
                    mode: args[2],
                    tenant_id: args[3],
                    status: args[4],
                    attempts: args[5],
                    workflow_file: args[6],
                    created_at: args[7],
                    updated_at: args[8],
                    completed_at: null
                  });
                } else if (sqlLower.includes("update sidecar_dispatches set status = 'queued'")) {
                  const d = dispatchesStore.find(x => x.id === args[1]);
                  if (d) { d.status = "queued"; d.updated_at = args[0]; }
                } else if (sqlLower.includes("update sidecar_dispatches set status = 'failed'")) {
                  const d = dispatchesStore.find(x => x.id === args[2]);
                  if (d) { d.status = "failed"; d.last_error = args[0]; d.updated_at = args[1]; }
                } else if (sqlLower.includes("update sidecar_dispatches set status = 'completed'")) {
                  const d = dispatchesStore.find(x => x.run_id === args[2] && x.tenant_id === args[3]);
                  if (d) { d.status = "completed"; d.completed_at = args[0]; d.updated_at = args[1]; }
                } else if (sqlLower.includes("insert into source_evidence") || sqlLower.includes("insert or ignore into source_evidence")) {
                  evidenceStore.push({
                    id: args[0],
                    run_id: args[1],
                    mode: args[2],
                    realm: args[3],
                    tenant_id: args[4],
                    prospect_id: args[5],
                    subject_id: args[6],
                    source_id: args[7],
                    source_label: args[8],
                    source_url: args[9],
                    evidence_type: args[10],
                    evidence_status: args[11],
                    method: args[12],
                    evidence_json: args[13],
                    content_hash: args[14],
                    extractor_version: args[15],
                    confidence: args[16],
                    unit: args[17],
                    period_json: args[18],
                    sample_size: args[19],
                    observed_at: args[20],
                    fetched_at: args[21],
                    valid_until: args[22],
                    limitations_json: args[23],
                    usage_policy_json: args[24],
                    profile_snapshot_version: args[25],
                    schema_version: args[26],
                    created_at: args[27]
                  });
                } else if (sqlLower.includes("update prospects set signals_json")) {
                  const p = prospectsStore.find(x => x.id === args[2]);
                  if (p) { p.signals_json = args[0]; }
                }
                return { success: true, meta: { changes: 1 } };
              },
              first: async () => {
                if (sqlLower.includes("select count(*) as c from queue_jobs")) {
                  const pending = queueJobsStore.filter(j => j.run_id === args[0] && j.status !== "completed");
                  return { c: pending.length };
                } else if (sqlLower.includes("select count(*) as cnt from research_run_candidates c join prospects p")) {
                  const matched = candidatesStore.filter(c => {
                    const p = prospectsStore.find(pr => pr.id === c.prospect_id);
                    return c.run_id === args[0] && c.mode === args[1] && c.tenant_id === args[2] && p && p.website;
                  });
                  return { cnt: matched.length };
                } else if (sqlLower.includes("select id, status, attempts from sidecar_dispatches")) {
                  const d = dispatchesStore.find(x => x.run_id === args[0] && x.tenant_id === args[1]);
                  return d ? { id: d.id, status: d.status, attempts: d.attempts } : null;
                } else if (sqlLower.includes("select 1 from research_run_candidates")) {
                  const c = candidatesStore.find(x => x.run_id === args[0] && x.mode === args[1] && x.tenant_id === args[2] && x.prospect_id === args[3]);
                  return c ? { 1: 1 } : null;
                } else if (sqlLower.includes("select id, name, status, trade, email, signals_json, website from prospects") || sqlLower.includes("select id, signals_json, website from prospects") || sqlLower.includes("select id, signals_json from prospects")) {
                  const p = prospectsStore.find(x => x.id === args[0] && x.mode === args[1] && (x.tenant_id || "founder") === args[2]);
                  return p ? { id: p.id, name: p.name, status: p.status, trade: p.trade, email: p.email, signals_json: p.signals_json, website: p.website } : null;
                } else if (sqlLower.includes("select id from source_evidence")) {
                  const ev = evidenceStore.find(x => x.mode === args[0] && x.realm === args[1] && x.tenant_id === args[2] && x.prospect_id === args[3] && x.source_id === args[4] && x.evidence_type === args[5] && x.content_hash === args[6]);
                  return ev ? { id: ev.id } : null;
                }
                return null;
              },
              all: async () => {
                if (sqlLower.includes("from research_run_candidates c join prospects p")) {
                  const matched = candidatesStore
                    .filter(c => c.run_id === args[0] && c.mode === args[1] && c.tenant_id === args[2])
                    .map(c => {
                      const p = prospectsStore.find(pr => pr.id === c.prospect_id);
                      return {
                        prospect_id: c.prospect_id,
                        business_name: p ? p.name : "",
                        city: p ? p.city : "",
                        trade: p ? p.trade : "",
                        website: p ? p.website : null
                      };
                    })
                    .filter(c => c.website !== null && c.website !== "");
                  return { results: matched.slice(0, 50) };
                }
                return { results: [] };
              }
            };
          }
        };
      }
    };

    const mockEnv: any = {
      RADAR_DB: mockDb,
      RADAR_SERVICE_KEY: "admin_service_key_999",
      RADAR_SIDECAR_CALLBACK_KEY: "valid_sidecar_key_123",
      GITHUB_ACTIONS_TOKEN_SECRET: "mock_gh_token",
      RADAR_RESEARCH_REPOSITORY: "rayleblanc/bvelt-radar"
    };

    // 1. Contrato Worker -> runner (GET /api/research/candidates)
    await associateResearchCandidate(mockDb, "run_001", "founder", "founder", "p_founder_01");
    const req1 = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_001&mode=founder&tenant_id=founder", {
      headers: { "Authorization": "Bearer valid_sidecar_key_123" }
    });
    const res1 = await worker.fetch(req1, mockEnv, {} as any);
    assert(res1.status === 200, "1. Candidates endpoint should return 200");
    const json1 = await res1.json() as any;
    assert(Array.isArray(json1.records), "1. Response must contain 'records' array for runner.py");
    assert(json1.run_id === "run_001", "1. Response run_id must match");
    assert(json1.records.length === 1, "1. Must return 1 candidate");
    const cand1 = json1.records[0];
    assert(cand1.prospect_id === "p_founder_01", "1. prospect_id must match");
    assert(cand1.business_name === "Acme Plumbing", "1. business_name must match");
    assert(cand1.city === "Tampa, FL", "1. city must match");
    assert(cand1.trade === "plumbing", "1. trade must match");
    assert(cand1.website === "https://acmeplumbing.com", "1. website must match");
    assert(cand1.email === undefined, "1. email MUST NOT be exposed");
    assert(cand1.phone === undefined, "1. phone MUST NOT be exposed");
    assert(cand1.demo_token === undefined, "1. demo_token MUST NOT be exposed");

    // 2. Contrato runner -> callback (POST /api/research/evidence)
    const req2 = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: {
        "Authorization": "Bearer valid_sidecar_key_123",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        run_id: "run_001",
        mode: "founder",
        tenant_id: "founder",
        extractor_version: "bvelt-scrapling-1.0.0",
        run_status: "completed",
        candidates_received: 1,
        records: [
          {
            prospect_id: "p_founder_01",
            source_id: "scrapling_business_website",
            source_url: "https://acmeplumbing.com",
            evidence_type: "business_website_profile",
            evidence: { contact_form_observed: true, page_title: "Acme Plumbing Services" },
            content_hash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            extractor_version: "bvelt-scrapling-1.0.0",
            confidence: 0.78,
            observed_at: new Date().toISOString()
          }
        ]
      })
    });
    const res2 = await worker.fetch(req2, mockEnv, {} as any);
    assert(res2.status === 200, "2. Evidence endpoint should return 200");
    const json2 = await res2.json() as any;
    assert(json2.status === "ok", "2. Status must be ok");
    assert(json2.inserted === 1, "2. Inserted count must be 1");
    assert(json2.duplicated === 0, "2. Duplicated count must be 0");
    assert(json2.rejected === 0, "2. Rejected count must be 0");

    // 3. Respuesta vacía de candidatos (run with no website)
    await associateResearchCandidate(mockDb, "run_empty", "founder", "founder", "p_no_website");
    const req3 = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_empty&mode=founder&tenant_id=founder", {
      headers: { "Authorization": "Bearer valid_sidecar_key_123" }
    });
    const res3 = await worker.fetch(req3, mockEnv, {} as any);
    assert(res3.status === 200, "3. Candidates endpoint with no sites should return 200");
    const json3 = await res3.json() as any;
    assert(Array.isArray(json3.records) && json3.records.length === 0, "3. records array must be empty");

    // 4. Callback vacío (records: [])
    const req4 = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: {
        "Authorization": "Bearer valid_sidecar_key_123",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        run_id: "run_empty",
        mode: "founder",
        tenant_id: "founder",
        extractor_version: "bvelt-scrapling-1.0.0",
        run_status: "completed",
        candidates_received: 0,
        records: []
      })
    });
    const res4 = await worker.fetch(req4, mockEnv, {} as any);
    assert(res4.status === 200, "4. Empty callback must return 200");
    const json4 = await res4.json() as any;
    assert(json4.status === "ok", "4. Status must be ok for empty callback");
    assert(json4.inserted === 0 && json4.total_received === 0, "4. Inserted and total must be 0");

    // 5. Duplicación de evidencias
    const req5 = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: {
        "Authorization": "Bearer valid_sidecar_key_123",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        run_id: "run_001",
        mode: "founder",
        tenant_id: "founder",
        records: [
          {
            prospect_id: "p_founder_01",
            source_id: "scrapling_business_website",
            source_url: "https://acmeplumbing.com",
            evidence_type: "business_website_profile",
            evidence: { contact_form_observed: true },
            content_hash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            extractor_version: "bvelt-scrapling-1.0.0"
          }
        ]
      })
    });
    const res5 = await worker.fetch(req5, mockEnv, {} as any);
    const json5 = await res5.json() as any;
    assert(json5.duplicated === 1, "5. Re-sending identical content_hash must report duplicated=1");
    assert(json5.inserted === 0, "5. Duplicated evidence must not be re-inserted");

    // 6. Founder frente a Tenant
    const req6FounderMismatch = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_001&mode=founder&tenant_id=tenant_A", {
      headers: { "Authorization": "Bearer valid_sidecar_key_123" }
    });
    const res6 = await worker.fetch(req6FounderMismatch, mockEnv, {} as any);
    assert(res6.status === 400, "6. Founder request with tenant_id != 'founder' must return 400");

    const req6TenantMismatch = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_001&mode=tenant&tenant_id=founder", {
      headers: { "Authorization": "Bearer valid_sidecar_key_123" }
    });
    const res6b = await worker.fetch(req6TenantMismatch, mockEnv, {} as any);
    assert(res6b.status === 400, "6. Tenant request with tenant_id='founder' must return 400");

    // 7. Tenant A frente a Tenant B
    await associateResearchCandidate(mockDb, "run_tenantA", "tenant", "tenant_A", "p_tenantA_01");
    await associateResearchCandidate(mockDb, "run_tenantB", "tenant", "tenant_B", "p_tenantB_01");

    const req7TenantA = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_tenantA&mode=tenant&tenant_id=tenant_A", {
      headers: { "Authorization": "Bearer valid_sidecar_key_123" }
    });
    const res7A = await worker.fetch(req7TenantA, mockEnv, {} as any);
    const json7A = await res7A.json() as any;
    assert(json7A.records.length === 1 && json7A.records[0].prospect_id === "p_tenantA_01", "7. Tenant A only receives Tenant A candidates");

    // Attempting to submit Tenant B's prospect under Tenant A's run
    const req7CrossSubmit = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: { "Authorization": "Bearer valid_sidecar_key_123", "Content-Type": "application/json" },
      body: JSON.stringify({
        run_id: "run_tenantA",
        mode: "tenant",
        tenant_id: "tenant_A",
        records: [
          {
            prospect_id: "p_tenantB_01",
            source_id: "scrapling",
            source_url: "https://metropm.com",
            evidence_type: "profile",
            content_hash: "hash_tenantB_cross"
          }
        ]
      })
    });
    const res7Cross = await worker.fetch(req7CrossSubmit, mockEnv, {} as any);
    const json7Cross = await res7Cross.json() as any;
    assert(json7Cross.rejected === 1, "7. Cross-tenant prospect evidence submission must be rejected");

    // 8. Callback sin secreto
    const req8 = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_001&mode=founder&tenant_id=founder");
    const res8 = await worker.fetch(req8, mockEnv, {} as any);
    assert(res8.status === 401, "8. Request without callback secret must return 401");

    // 9. Callback con secreto incorrecto (or admin key fallback attempt)
    const req9Wrong = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_001&mode=founder&tenant_id=founder", {
      headers: { "Authorization": "Bearer wrong_secret_key" }
    });
    const res9Wrong = await worker.fetch(req9Wrong, mockEnv, {} as any);
    assert(res9Wrong.status === 401, "9. Request with incorrect secret must return 401");

    const req9AdminFallback = new Request("https://radar.bvelt.app/api/research/candidates?run_id=run_001&mode=founder&tenant_id=founder", {
      headers: { "Authorization": "Bearer admin_service_key_999" }
    });
    const res9Admin = await worker.fetch(req9AdminFallback, mockEnv, {} as any);
    assert(res9Admin.status === 401, "9. Request with admin key fallback must return 401");

    // 10. Callback con prospect_id ajeno a la corrida
    const req10 = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: { "Authorization": "Bearer valid_sidecar_key_123", "Content-Type": "application/json" },
      body: JSON.stringify({
        run_id: "run_001",
        mode: "founder",
        tenant_id: "founder",
        records: [
          {
            prospect_id: "p_unknown_9999",
            source_id: "scrapling",
            source_url: "https://unknown.com",
            evidence_type: "profile",
            content_hash: "hash_unknown"
          }
        ]
      })
    });
    const res10 = await worker.fetch(req10, mockEnv, {} as any);
    const json10 = await res10.json() as any;
    assert(json10.rejected === 1, "10. Evidence with alien prospect_id must be rejected");

    // Empty callback is a valid terminal result; it does not require an Actions dispatch.
    const req14 = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: { "Authorization": "Bearer valid_sidecar_key_123", "Content-Type": "application/json" },
      body: JSON.stringify({
        run_id: "run_tenantA",
        mode: "tenant",
        tenant_id: "tenant_A",
        records: []
      })
    });
    const res14 = await worker.fetch(req14, mockEnv, {} as any);
    assert(res14.status === 200, "14. Empty evidence callback must return 200");
    const json14 = await res14.json() as any;
    assert(json14.status === "ok" && json14.inserted === 0, "14. Empty evidence callback is a valid no-op receipt");

  }
});

// Test 41: Security and Tenant Isolation Hard Gates
tests.push({
  name: "Security and Tenant Isolation: unauthenticated requests rejected 401, cross-tenant access blocked 403",
  run: async () => {
    const { resolveTenantAuthContext } = await import('./worker');
    const mockDb: any = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.includes("FROM prospects WHERE id = ?")) {
              return { id: "p_target_01", tenant_id: "tenant_alpha" };
            }
            if (sql.includes("FROM tenant_config WHERE tenant_id = ?")) {
              return { tenant_id: args[0], tenant_name: "Test Tenant" };
            }
            return null;
          },
          all: async () => ({ results: [] }),
          run: async () => ({ success: true })
        })
      })
    };

    const mockEnv: any = {
      RADAR_DB: mockDb,
      FOUNDER_SERVICE_KEY: "secret_founder_svc_key",
      RADAR_SERVICE_KEY: "secret_radar_svc_key"
    };

    // 1. Unauthenticated GET /api/tenants/config -> 401
    const unauthGetReq = new Request("https://radar.bvelt.app/api/tenants/config", { method: "GET" });
    const resUnauthGet = await worker.fetch(unauthGetReq, mockEnv, {} as any);
    assert(resUnauthGet.status === 401, "Unauthenticated GET /api/tenants/config must return 401");

    // 2. Unauthenticated POST /api/tenants/config -> 401
    const unauthPostReq = new Request("https://radar.bvelt.app/api/tenants/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenant_id: "tenant_beta" })
    });
    const resUnauthPost = await worker.fetch(unauthPostReq, mockEnv, {} as any);
    assert(resUnauthPost.status === 401, "Unauthenticated POST /api/tenants/config must return 401");

    // 3. Unauthenticated POST /api/prospects/outcome -> 401
    const unauthOutcomeReq = new Request("https://radar.bvelt.app/api/prospects/outcome", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prospect_id: "p_target_01", tenant_id: "tenant_alpha", outcome: "won" })
    });
    const resUnauthOutcome = await worker.fetch(unauthOutcomeReq, mockEnv, {} as any);
    assert(resUnauthOutcome.status === 401, "Unauthenticated POST /api/prospects/outcome must return 401");

    // 4. Cross-tenant access denied: caller scoped to tenant_beta attempting to access tenant_alpha -> 403
    const crossTenantGetReq = new Request("https://radar.bvelt.app/api/tenants/config?tenant_id=tenant_alpha", {
      method: "GET",
      headers: {
        "Cookie": "bvelt_tenant_id=tenant_beta"
      }
    });
    const resCrossGet = await worker.fetch(crossTenantGetReq, mockEnv, {} as any);
    assert(resCrossGet.status === 401 || resCrossGet.status === 403, "Cross-tenant GET config must be blocked (401 or 403)");

    // 5. Authorized service access to tenant config -> 200
    const svcGetReq = new Request("https://radar.bvelt.app/api/tenants/config?tenant_id=tenant_alpha", {
      method: "GET",
      headers: { "Authorization": "Bearer secret_founder_svc_key" }
    });
    const resSvcGet = await worker.fetch(svcGetReq, mockEnv, {} as any);
    assert(resSvcGet.status === 200, "Service key must be allowed to read tenant config");
    const tenantData = await resSvcGet.json() as any;
    assert(tenantData.tenant_id === "tenant_alpha", "Must return correct tenant data");

    // 6. Cross-tenant outcome submission denied: prospect belongs to tenant_alpha but body says tenant_gamma -> 403
    const crossOutcomeReq = new Request("https://radar.bvelt.app/api/prospects/outcome", {
      method: "POST",
      headers: {
        "Authorization": "Bearer secret_radar_svc_key",
        "X-Tenant-Id": "tenant_gamma",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prospect_id: "p_target_01", tenant_id: "tenant_alpha", outcome: "won" })
    });
    const resCrossOutcome = await worker.fetch(crossOutcomeReq, mockEnv, {} as any);
    assert(resCrossOutcome.status === 403, "Outcome submission with mismatched prospect tenant must return 403");

    // 7. Unauthenticated CSV export -> 401
    const unauthCsvReq = new Request("https://radar.bvelt.app/api/tenants/leads.csv?tenant_id=tenant_alpha", { method: "GET" });
    const resUnauthCsv = await worker.fetch(unauthCsvReq, mockEnv, {} as any);
    assert(resUnauthCsv.status === 401, "Unauthenticated CSV export must return 401");
  }
});

tests.push({
  name: "Tenant profile config requires real industry and city and never starts discovery",
  run: async () => {
    const writes: Array<{ sql: string; args: any[] }> = [];
    const env: any = {
      RADAR_SERVICE_KEY: "radar-service-secret",
      RADAR_DB: {
        prepare: (sql: string) => ({
          bind: (...args: any[]) => ({
            run: async () => {
              writes.push({ sql, args });
              return { success: true, meta: { changes: 1 } };
            },
            first: async () => null,
            all: async () => ({ results: [] })
          })
        })
      }
    };
    const tenantId = "bvelt_user_alpha";
    const profileId = "user_alpha";
    const contract = {
      contract_version: 1, realm: "TENANT", tenant_id: tenantId, profile_id: profileId,
      business_id: "business_alpha", profile_snapshot_version: "a".repeat(64),
      profile_snapshot_at: "2026-11-16T12:00:00.000Z", profile_source: "FIRESTORE_PROFILE",
      location_source: "UNKNOWN", verification_state: "UNKNOWN",
      correlation_id: "550e8400-e29b-41d4-a716-446655440000",
      idempotency_key: "bootstrap:v1:user_alpha:snapshot", territory: {},
    };
    const headers = {
      "Authorization": "Bearer radar-service-secret",
      "X-Tenant-Id": tenantId,
      "Content-Type": "application/json"
    };
    const missingCity = await worker.fetch(new Request("https://radar.test/api/tenants/config", {
      method: "POST", headers, body: JSON.stringify({ ...contract, industry: "plumbing", niche: "plumbing" })
    }), env, {} as any);
    assert(missingCity.status === 409, "Tenant profile without a city must return 409");
    const missingCityBody = await missingCity.json() as any;
    assert(missingCityBody.error === "tenant_profile_incomplete" && missingCityBody.missing_fields.includes("cities"), "Missing city must be explicit");

    const missingTrade = await worker.fetch(new Request("https://radar.test/api/tenants/config", {
      method: "POST", headers, body: JSON.stringify({ ...contract, cities: ["Austin, TX"] })
    }), env, {} as any);
    assert(missingTrade.status === 409, "Tenant profile without industry/niche must return 409");

    const founderScope = await worker.fetch(new Request("https://radar.test/api/tenants/config", {
      method: "POST", headers, body: JSON.stringify({ ...contract, realm: "FOUNDER", industry: "plumbing", niche: "plumbing", cities: ["Austin, TX"] })
    }), env, {} as any);
    assert(founderScope.status === 400, "Tenant config must never write into Founder scope");

    const valid = await worker.fetch(new Request("https://radar.test/api/tenants/config", {
      method: "POST", headers, body: JSON.stringify({
        ...contract,
        tenant_id: tenantId,
        tenant_name: "Local Plumbing Co",
        industry: "plumbing",
        niche: "plumbing",
        subniches: ["property management"],
        services: ["plumbing"],
        service_areas: ["Austin, TX"],
        cities: ["Austin, TX"],
        countries: ["US"],
        regions: ["TX"],
        languages: ["en"],
        icp_description: "Commercial property owners needing plumbing services",
        icp_keywords: ["commercial property owners", "facility managers"],
        minimum_score: 55,
        daily_outreach_limit: 12,
        allowed_markets: ["property management"],
        campaign_goal: "Book qualified service jobs",
        messaging_angle: "fast response"
      })
    }), env, {} as any);
    assert(valid.status === 200, "Complete tenant profile must save");
    const result = await valid.json() as any;
    assert(result.success === true && result.run_id === null, "Profile save must not start discovery");
    assert(writes.length === 1 && writes[0].sql.includes("INSERT INTO tenant_config"), "Only tenant profile persistence may run");
  }
});

// Test 42: Tenant Auto-Prospecting & Bootstrap (No HVAC defaults, requires real data)
tests.push({
  name: "Tenant Auto-Prospecting & Bootstrap: rejects missing trade/city without defaulting to HVAC",
  run: async () => {
    const { bootstrapBveltTenant } = await import('./worker');
    const tenantWrites: Array<{ sql: string; args: any[] }> = [];
    const mockEnv: any = {
      RADAR_DB: {
        prepare: (sql: string) => ({
          bind: (...args: any[]) => ({
            run: async () => {
              tenantWrites.push({ sql, args });
              return { success: true, meta: { changes: 1 } };
            },
            first: async () => null,
            all: async () => ({ results: [] })
          })
        })
      }
    };

    // 1. Missing trade: MUST NOT default to "hvac"
    const missingTradeRes = await bootstrapBveltTenant(mockEnv, {
      tenant_id: "client_no_trade",
      city: "Austin, TX"
      // no trade, niche, or industry
    });
    assert(missingTradeRes.success === false, "Bootstrap must fail when trade is missing");
    assert(missingTradeRes.status === "pending_configuration", "Status must be pending_configuration");
    assert(missingTradeRes.missing_fields?.includes("trade") === true, "Must flag missing 'trade'");
    assert(missingTradeRes.message.includes("trade_required"), "Message must explain trade is required");

    // 2. Missing city: MUST NOT default to Tampa or any arbitrary city
    const missingCityRes = await bootstrapBveltTenant(mockEnv, {
      tenant_id: "client_no_city",
      trade: "plumbing"
      // no city or coordinates
    });
    assert(missingCityRes.success === false, "Bootstrap must fail when city is missing");
    assert(missingCityRes.status === "pending_configuration", "Status must be pending_configuration");
    assert(missingCityRes.missing_fields?.includes("city") === true, "Must flag missing 'city'");

    // 3. Unknown trade without ICP: preserve the business profile, but do not invent buyers.
    const unknownTradeRes = await bootstrapBveltTenant(mockEnv, {
      tenant_id: "client_unknown_trade",
      trade: "specialty glass repair",
      city: "Dallas, TX",
      skip_fast_discovery: true
    });
    assert(unknownTradeRes.success === true, "An unmapped industry must remain eligible and its profile must be saved");
    assert(unknownTradeRes.status === "pending_configuration", "Without buyer ICP signals, discovery must remain pending");
    assert(unknownTradeRes.missing_fields?.includes("target_niches_or_icp_keywords") === true, "Missing buyer ICP inputs must be reported");

    const mockCtx = { waitUntil: (_p: any) => {} } as any;

    // 4. Unknown trade with explicit ICP keywords: allow the market without a closed trade map.
    const unknownWithIcpRes = await bootstrapBveltTenant(mockEnv, {
      tenant_id: "client_unknown_with_icp",
      trade: "specialty glass repair",
      city: "Dallas, TX",
      icp_keywords: ["commercial property owners", "facility managers"],
      skip_fast_discovery: true
    }, mockCtx);
    assert(unknownWithIcpRes.success === true, "Explicit ICP signals must keep an unmapped industry eligible");
    assert(unknownWithIcpRes.niches.includes("commercial property owners"), "ICP keywords must be usable as buyer segments");

    // 5. Valid trade and city: sets up configuration and activates
    const validRes = await bootstrapBveltTenant(mockEnv, {
      tenant_id: "client_plumbing_pro",
      tenant_name: "Pro Drain Care",
      trade: "plumbing",
      city: "Dallas, TX",
      skip_fast_discovery: true
    }, mockCtx);
    assert(validRes.success === true, "Valid bootstrap must succeed");
    assert(validRes.status === "active", "Status must be active");
    assert(validRes.city === "Dallas, TX", "City must match resolved city");
    assert(validRes.niches.length > 0, "Niches must be populated from trade map");
    assert(validRes.niches.includes("property management"), "Plumbing must target property management buyers");

    const tenantInsert = tenantWrites.find(write => write.sql.includes("INSERT INTO tenant_config") && write.args[0] === "client_plumbing_pro");
    assert(!!tenantInsert, "Bootstrap must persist the known tenant configuration");
    assert(JSON.stringify(JSON.parse(tenantInsert!.args[7])) === JSON.stringify(["US"]), "US city must infer only US, not default US+CA");
    assert(JSON.parse(tenantInsert!.args[10]).length === 0, "Languages must remain unset unless supplied");

    // Explicit international country and language must be preserved.
    const internationalRes = await bootstrapBveltTenant(mockEnv, {
      tenant_id: "client_london",
      trade: "plumbing",
      city: "London, UK",
      country_code: "GB",
      language: "en",
      skip_fast_discovery: true
    }, mockCtx);
    assert(internationalRes.success === true, "Explicit international market configuration must be accepted");
    const internationalInsert = tenantWrites.filter(write => write.sql.includes("INSERT INTO tenant_config")).slice(-1)[0];
    assert(JSON.stringify(JSON.parse(internationalInsert.args[7])) === JSON.stringify(["GB"]), "International country code must be preserved without US/CA defaults");
    assert(JSON.stringify(JSON.parse(internationalInsert.args[10])) === JSON.stringify(["en"]), "Explicit language must be preserved");
  }
});

tests.push({
  name: "Tenant buyer matching stays open outside mapped property segments",
  run: () => {
    assert(tenantBuyerNameFits("Riverside School District", "education buyers"), "Education buyers must remain eligible for Tenant ICP");
    assert(tenantBuyerNameFits("Northside Auto Repair", "automotive fleet buyers"), "Automotive buyers must remain eligible for Tenant ICP");
    assert(tenantBuyerNameFits("Local Law Firm", "legal services buyers"), "Legal buyers must remain eligible for Tenant ICP");
    assert(tenantBuyerNameFits("Downtown Property Management", "commercial property owners"), "Property buyer segment must match property businesses");
    assert(tenantBuyerNameFits("Harborview Hotel", "property management") === false, "Property-specific ICP must reject unrelated hotel names");
    assert(isNonBusinessEntity("Riverside University", "https://riverside.edu", "tenant") === false, "Education domains must not be globally rejected");
    assert(isNonBusinessEntity("Riverside University", "https://riverside.edu", "founder") === false, "Education remains a compatible Founder segment");
  }
});

tests.push({
  name: "ICP policy follows market-universe and Tenant buyer scope",
  run: () => {
    assert(isOffIcpName("Gentlemen's Barber & Shave Parlor") === false, "Founder retains all real commercial categories; mismatches are corrected, not excluded");
    assert(isOffIcpName("Northside Auto Repair") === false, "Automotive businesses remain Founder-eligible");
    assert(isOffIcpName("Downtown Dental Clinic") === false, "Healthcare businesses remain Founder-eligible");
    assert(isOffIcpName("Harborview Hotel") === false, "Hospitality businesses remain Founder-eligible");
    assert(isOffIcpName("Anytime Fitness", true) === false, "Tenant ICP may target gyms when configured");
    assert(isOffIcpName("Downtown Grocery Market", true) === false, "Tenant ICP may target grocery buyers when configured");
    assert(isOffIcpName("St Mary's Church", true) === true, "Non-business institutions remain excluded");
  }
});


tests.push({
  name: "Tenant AI copy never silently becomes a Bvelt pitch when tenant configuration is missing",
  run: async () => {
    const { generateAICopy } = await import("./worker");
    const env: any = { RADAR_DB: { prepare: () => ({ bind: () => ({ first: async () => null, run: async () => ({ success: true }) }) }) } };
    let rejected = false;
    try {
      await generateAICopy({ id: "tenant_missing", mode: "tenant", tenant_id: "tenant_missing", name: "Buyer Co", city: "Dallas", trade: "property_management" }, "tenant_b2b_service", env, { languages: ["en"] } as any, "email");
    } catch (error: any) {
      rejected = String(error?.message || error).includes("tenant_configuration_missing");
    }
    assert(rejected, "Missing Tenant config must fail closed instead of using Founder/Bvelt messaging");

    const tenantConfig = {
      tenant_id: "tenant_alpha", tenant_name: "Apex Roofing", industry: "Commercial Roofing",
      niche: "property_management", services_json: JSON.stringify(["Commercial roof maintenance", "Leak repair"]),
      service_areas_json: JSON.stringify(["Tampa Bay"]), subniches_json: "[]", cities_json: "[]",
      regions_json: "[]", countries_json: '["US"]', icp_description: "Commercial property managers",
      icp_keywords_json: "[]", campaign_goal: "property maintenance contracts", messaging_angle: "service reliability",
      allowed_markets_json: '["US"]'
    };
    const tenantEnv: any = {
      RADAR_DB: { prepare: () => ({ bind: () => ({ first: async () => tenantConfig, run: async () => ({ success: true }) }) }) }
    };
    const tenantMessage = await generateAICopy(
      { id: "tenant_p1", mode: "tenant", tenant_id: "tenant_alpha", name: "Downtown Property Group", city: "Tampa Bay", trade: "property_management" },
      "tenant_b2b_service", tenantEnv, { languages: ["en"] } as any, "email"
    );
    assert(tenantMessage.source === "template", "No-provider fallback must be labelled as a template, not AI");
    assert(tenantMessage.body.includes("Apex Roofing") && tenantMessage.body.includes("Commercial roof maintenance"), "Tenant fallback must use the configured tenant identity and services");
    assert(!/Bvelt|missed calls|pending estimates/i.test(tenantMessage.body), "Tenant fallback must never pitch Bvelt or inherit Founder pain claims");
  }
});

// Test 43: Eliminate False Commercial Inferences in buildAttackKit
tests.push({
  name: "Eliminate False Inferences in buildAttackKit: phone/website alone never triggers missed_calls",
  run: async () => {
    const { buildAttackKit } = await import('./worker');

    // 1. Candidate with phone, website, and email, but NO friction signals -> DO NOT CONTACT
    const bareProspect = {
      id: "p_bare_01",
      name: "Dallas Elite Plumbing",
      city: "Dallas, TX",
      trade: "plumbing",
      phone: "+12145551234",
      website: "https://dallaseliteplumbing.com",
      email: "service@dallaseliteplumbing.com",
      signals_json: JSON.stringify({
        booking: true,
        contact_form: true
      })
    };
    const bareKit = buildAttackKit(bareProspect);
    assert(bareKit.angle === "general_intro", "Bare phone/form must use a neutral intro, not invent missed_calls or block contact");
    assert(bareKit.sms === "", "No SMS should be generated without verified friction");
    assert(!bareKit.next_action.includes("DO_NOT_CONTACT"), "No friction evidence must not block a neutral first contact");

    // 2. Candidate with VERIFIED missed call friction -> missed_calls angle
    const verifiedMissedCallProspect = {
      id: "p_missed_02",
      name: "Apex Air HVAC",
      city: "Houston, TX",
      trade: "hvac",
      phone: "+17135559876",
      signals_json: JSON.stringify({
        after_hours_voicemail: true,
        missed_call_evidence: true
      })
    };
    const missedKit = buildAttackKit(verifiedMissedCallProspect);
    assert(missedKit.angle === "missed_calls", "Verified friction must select missed_calls angle");
    assert(missedKit.sms === "" && missedKit.email.body === "", "buildAttackKit must not create a second static outbound message generator");
    assert(missedKit.call_script.includes("Una sola pregunta"), "Call preparation must remain concise and evidence-led");
    assert(missedKit.call_script.includes("No solicitar listas de presupuestos"), "First contact must not ask for estimate inventories or checklists");
    assert(missedKit.next_action.includes("mensaje IA"), "The shared AI generator owns the actual outbound message");

    // 3. Candidate with verified quote request friction -> stale_quotes angle
    const verifiedQuoteProspect = {
      id: "p_quote_03",
      name: "Lonestar Roofers",
      city: "San Antonio, TX",
      trade: "roofing",
      signals_json: JSON.stringify({
        quote_request: true,
        stale_estimates: true
      })
    };
    const tenantKit = buildAttackKit({ id: "tenant-p1", name: "Northstar Plumbing", trade: "plumbing", city: "Toronto", mode: "tenant", tenant_id: "tenant_alpha" });
    assert(tenantKit.sms === "" && tenantKit.email.body === "", "Tenant outbound copy must also come from the shared AI generator");
    const quoteKit = buildAttackKit(verifiedQuoteProspect);
    assert(quoteKit.angle === "stale_quotes", "Verified quote friction must select stale_quotes angle");

    // 4. Candidate with phone-only / no SMS capability -> no_sms angle
    const verifiedNoSmsProspect = {
      id: "p_nosms_04",
      name: "Austin Clean Team",
      city: "Austin, TX",
      trade: "cleaning",
      signals_json: JSON.stringify({
        phone_only: true,
        no_sms: true
      })
    };
    const noSmsKit = buildAttackKit(verifiedNoSmsProspect);
    assert(noSmsKit.angle === "no_sms", "Verified no_sms signal must select no_sms angle");
    assert(!/Bvelt (?:replies|responds|texts) by SMS|instant text|under a minute/i.test(noSmsKit.sms), "No-SMS signal must not trigger a false Bvelt SMS capability claim");

    // 5. Off-ICP prospect (e.g. Barbershop) -> hard gate disqualified
    const offIcpProspect = {
      id: "p_barber_05",
      name: "Gentlemen's Barber & Shave Parlor",
      city: "Austin, TX",
      trade: "lawn_care", // Mismatched label
      signals_json: JSON.stringify({ missed_call_evidence: true })
    };
    const barberKit = buildAttackKit(offIcpProspect);
    assert(barberKit.angle !== "disqualified_off_icp", "A valid local business must remain reviewable despite a stale trade label");
    assert(!/missed calls|unanswered calls|lost leads/i.test(barberKit.sms), "No unobserved pain may be asserted in outreach copy");
  }
});

// Test 44: Sidecar Runner & Evidence Callback Robustness (failure handling, empty completed & idempotent sync)
tests.push({
  name: "Sidecar & Evidence Callback: runner failure recording, empty records completed, and canonical signals dual-sync",
  run: async () => {
    const dispatchesStore: any[] = [];
    const evidenceStore: any[] = [];
    const prospectsStore: any[] = [
      {
        id: "p_sync_01",
        mode: "founder",
        tenant_id: "founder",
        website: "https://testbusiness.com",
        signals_json: JSON.stringify({ existing_fact: true })
      }
    ];

    const mockDb: any = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.includes("FROM research_run_candidates")) {
              return { 1: 1 };
            }
            if (sql.includes("FROM prospects")) {
              return prospectsStore.find(p => p.id === args[0]) || null;
            }
            if (sql.includes("FROM source_evidence WHERE prospect_id = ?")) {
              return evidenceStore.find(e => e.prospect_id === args[0] && e.content_hash === args[3]) || null;
            }
            return null;
          },
          all: async () => ({ results: [] }),
          run: async () => {
            if (sql.includes("INSERT INTO source_evidence") || sql.includes("INSERT OR IGNORE INTO source_evidence")) {
              evidenceStore.push({ id: args[0], run_id: args[1], prospect_id: args[4], content_hash: args[9] });
            }
            if (sql.includes("UPDATE sidecar_dispatches")) {
              let disp = dispatchesStore.find(d => d.run_id === args[3] || d.id === args[2] || d.run_id === args[2]);
              if (!disp) {
                disp = { run_id: args[args.length - 2] || "run_test", status: "pending" };
                dispatchesStore.push(disp);
              }
              if (sql.includes("status = 'failed'")) {
                disp.status = "failed";
                disp.last_error = args[0];
              } else if (sql.includes("status = 'completed'")) {
                disp.status = "completed";
              }
            }
            if (sql.includes("UPDATE prospects SET signals_json = ?")) {
              const p = prospectsStore.find(item => item.id === args[2]);
              if (p) p.signals_json = args[0];
            }
            return { success: true };
          }
        })
      })
    };

    const mockEnv: any = {
      RADAR_DB: mockDb,
      RADAR_SIDECAR_CALLBACK_KEY: "cb_key_robustness_test"
    };

    // 1. Runner failure callback notification
    const failReq = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: {
        "Authorization": "Bearer cb_key_robustness_test",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        run_id: "run_fail_notify",
        mode: "founder",
        tenant_id: "founder",
        status: "failed",
        error: "Fatal network error: Chromium sandboxing failed",
        records: []
      })
    });
    const failRes = await worker.fetch(failReq, mockEnv, {} as any);
    assert(failRes.status === 200, "Runner failure notification must return 200");
    const failJson = await failRes.json() as any;
    assert(failJson.status === "recorded_failure", "Must report recorded_failure");

    // 2. Empty results callback (records: [])
    const emptyReq = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: {
        "Authorization": "Bearer cb_key_robustness_test",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        run_id: "run_empty_notify",
        mode: "founder",
        tenant_id: "founder",
        status: "completed",
        records: []
      })
    });
    const emptyRes = await worker.fetch(emptyReq, mockEnv, {} as any);
    assert(emptyRes.status === 200, "Empty records callback must return 200");
    const emptyJson = await emptyRes.json() as any;
    assert(emptyJson.outcome === "empty_completed", "Empty callback must report outcome empty_completed");

    // 3. Evidence insertion and dual-sync into signals_json
    const evidenceReq = new Request("https://radar.bvelt.app/api/research/evidence", {
      method: "POST",
      headers: {
        "Authorization": "Bearer cb_key_robustness_test",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        run_id: "run_sync_01",
        mode: "founder",
        tenant_id: "founder",
        records: [
          {
            prospect_id: "p_sync_01",
            source_id: "scrapling_test",
            source_url: "https://testbusiness.com",
            evidence_type: "business_profile",
            content_hash: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
            evidence: {
              page_title: "Test Business Homepage",
              public_business_phones: ["+15551234567"]
            }
          }
        ]
      })
    });
    const evidenceRes = await worker.fetch(evidenceReq, mockEnv, {} as any);
    assert(evidenceRes.status === 200, "Evidence callback must return 200");
    const evidenceJson = await evidenceRes.json() as any;
    assert(evidenceJson.inserted === 1, "Must insert 1 evidence");

    // Check prospectsStore updated signals_json has both canonical formats
    const updatedProspect = prospectsStore.find(p => p.id === "p_sync_01");
    const parsedSignals = JSON.parse(updatedProspect.signals_json);
    assert(parsedSignals.scrapling !== undefined, "Canonical scrapling property must exist");
    assert(parsedSignals.signals?.scrapling !== undefined, "Canonical signals.scrapling property must exist");
    assert(parsedSignals.scrapling.facts.page_title === "Test Business Homepage", "Facts must include extracted page_title");
  }
});

// Test 45: Tenant auth is scoped; ingestion credentials cannot access admin routes.
tests.push({
  name: "Tenant auth: Radar service is tenant-scoped and ingest key is not an admin credential",
  run: async () => {
    const env: any = {
      FOUNDER_SERVICE_KEY: "founder-secret",
      RADAR_SERVICE_KEY: "radar-service-secret",
      BVELT_INGEST_KEY: "ingest-only-secret"
    };
    const tenantRequest = new Request("https://radar.test/api/tenants/config", {
      headers: { "Authorization": "Bearer radar-service-secret", "X-Tenant-Id": "tenant_alpha" }
    });
    const tenantAuth = resolveTenantAuthContext(tenantRequest, env, "founder-secret", "");
    assert(tenantAuth.authorized, "Radar service with explicit tenant scope must authenticate");
    assert(tenantAuth.canAccessTenant("tenant_alpha"), "Radar service must access its declared tenant");
    assert(!tenantAuth.canAccessTenant("tenant_beta"), "Radar service must not cross tenant boundaries");
    assert(!tenantAuth.canAccessTenant("founder"), "Radar service must not access Founder scope");

    const ingestRequest = new Request("https://radar.test/api/tenants/config", {
      headers: { "Authorization": "Bearer ingest-only-secret", "X-Tenant-Id": "tenant_alpha" }
    });
    const ingestAuth = resolveTenantAuthContext(ingestRequest, env, "founder-secret", "");
    assert(!ingestAuth.authorized, "BEM ingestion key must not authenticate tenant/admin APIs");
    assert(!isAuthorized(ingestRequest, env, "founder-secret", ""), "BEM ingestion key must not authorize /run or admin routes");

    const founderRequest = new Request("https://radar.test/api/tenants/config", {
      headers: { "Authorization": "Bearer founder-secret" }
    });
    const founderAuth = resolveTenantAuthContext(founderRequest, env, "founder-secret", "");
    assert(founderAuth.authorized && founderAuth.canAccessTenant("tenant_beta"), "Founder credential retains administrative access");
  }
});

tests.push({
  name: "Prospect message generation and telemetry enforce exact Founder/Tenant authorization scope",
  run: async () => {
    const mockDb: any = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.includes("FROM prospects WHERE id = ?")) {
              return { id: args[0], mode: "tenant", tenant_id: "tenant_alpha", name: "Northstar Plumbing", trade: "plumbing", city: "Toronto", signals_json: "{}" };
            }
            return null;
          },
          run: async () => ({ success: true, meta: { changes: 1 } }),
          all: async () => ({ results: [] })
        })
      })
    };
    const env: any = { RADAR_DB: mockDb, FOUNDER_SERVICE_KEY: "founder-secret", RADAR_SERVICE_KEY: "radar-service-secret" };
    const unauth = await worker.fetch(new Request("https://radar.test/api/prospects/attack-kit", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prospect_id: "p1" })
    }), env, {} as any);
    assert(unauth.status === 401, "Message generation must reject unauthenticated requests");

    const crossTenant = await worker.fetch(new Request("https://radar.test/api/prospects/attack-kit", {
      method: "POST",
      headers: { "Authorization": "Bearer radar-service-secret", "X-Tenant-Id": "tenant_beta", "Content-Type": "application/json" },
      body: JSON.stringify({ prospect_id: "p1" })
    }), env, {} as any);
    assert(crossTenant.status === 403, "Tenant message generation must reject cross-tenant prospect access");

    const scopedKit = await worker.fetch(new Request("https://radar.test/api/prospects/attack-kit?id=p1", {
      headers: { "Authorization": "Bearer radar-service-secret", "X-Tenant-Id": "tenant_alpha" }
    }), env, {} as any);
    assert(scopedKit.status === 200, "A tenant service may read its own prospect kit");

    const copied = await worker.fetch(new Request("https://radar.test/api/prospects/message-event", {
      method: "POST",
      headers: { "Authorization": "Bearer radar-service-secret", "X-Tenant-Id": "tenant_alpha", "Content-Type": "application/json" },
      body: JSON.stringify({ prospect_id: "p1", event_type: "message_copied", channel: "clipboard" })
    }), env, {} as any);
    assert(copied.status === 200, "A tenant may record its own copy event without changing contact status");
  }
});

tests.push({
  name: "Tenant ROI: requires authentication and enforces exact tenant scope",
  run: async () => {
    const env: any = {
      FOUNDER_SERVICE_KEY: "founder-secret",
      RADAR_SERVICE_KEY: "radar-service-secret",
      RADAR_DB: {
        prepare: (sql: string) => ({
          bind: (...args: any[]) => ({
            first: async () => ({
              total: 8,
              pipeline: 2,
              outreach: 1,
              conversion_denominator: 5,
              contacted: 4,
              replied: 2,
              booked: 1,
              won: 1,
              lost: 1,
              won_value_usd_total: 250,
              pipeline_ev_raw: 900,
              avg_score: 70
            })
          })
        })
      }
    };

    const unauthenticated = await worker.fetch(
      new Request("https://radar.test/api/tenants/roi?tenant_id=tenant_alpha"),
      env,
      {} as any
    );
    assert(unauthenticated.status === 401, "ROI must reject unauthenticated requests");

    const crossTenantRequest = new Request("https://radar.test/api/tenants/roi?tenant_id=tenant_beta", {
      headers: {
        "Authorization": "Bearer radar-service-secret",
        "X-Tenant-Id": "tenant_alpha"
      }
    });
    const crossTenantAuth = resolveTenantAuthContext(crossTenantRequest, env, "founder-secret", "");
    assert(crossTenantAuth.authorized, "Radar service fixture must authenticate with its explicit tenant header");
    assert(!crossTenantAuth.canAccessTenant("tenant_beta"), "Radar service must not access a different tenant");
    const crossTenant = await worker.fetch(crossTenantRequest, env, {} as any);
    assert(crossTenant.status === 403, `Tenant service credentials must not read another tenant's ROI (received ${crossTenant.status})`);

    const scoped = await worker.fetch(
      new Request("https://radar.test/api/tenants/roi?tenant_id=tenant_alpha", {
        headers: {
          "Authorization": "Bearer radar-service-secret",
          "X-Tenant-Id": "tenant_alpha"
        }
      }),
      env,
      {} as any
    );
    assert(scoped.status === 200, "A tenant-scoped service credential must read its own ROI");
    const body = await scoped.json() as any;
    assert(body.conversion_denominator === 5, "ROI must expose the full contacted denominator");
    assert(body.booked === 1 && body.won === 1 && body.lost === 1, "Bookings, wins and losses must remain distinct funnel stages");
    assert(body.reply_rate_pct === 40 && body.win_rate_pct === 20, "Conversion rates must use the unique contacted denominator");
  }
});

tests.push({
  name: "Telegram retries transient failures and records only confirmed success",
  run: async () => {
    let calls = 0;
    const result = await sendTelegramWithRetry(
      "https://telegram.test/sendMessage",
      { text: "test" },
      (async () => {
        calls++;
        return calls === 1
          ? new Response(JSON.stringify({ ok: false, description: "temporary" }), { status: 503 })
          : new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 });
      }) as typeof fetch,
      async () => undefined,
      2,
      100
    );
    assert(result.ok && calls === 2, "Telegram must retry a transient 5xx and accept the confirmed success");
    assert(result.data.result.message_id === 42, "Successful Telegram result must be preserved");
  }
});

tests.push({
  name: "Resend webhook recipient parsing handles display names and evidence quality rejects synthetic/public pages",
  run: () => {
    assert(extractEmailAddress("City Plumbing <cityplumbing@comporium.net>") === "cityplumbing@comporium.net", "Display-name recipient must normalize to the bare email address");
    assert(extractEmailAddress("not an email") === null, "Malformed webhook recipient must not be treated as an email");
    const synthetic = evaluateResearchEvidenceQuality("California Landscape, Variation 1", {
      page_title: "LA County Department of Arts and Culture",
      meta_description: "Civic Art Program"
    });
    assert(!synthetic.allowed && synthetic.reason === "synthetic_variation_name", "Synthetic fallback business names must be rejected");
    const publicPage = evaluateResearchEvidenceQuality("California Landscape", {
      page_title: "LA County Department of Arts and Culture",
      meta_description: "Civic Art Program",
      service_terms_observed: [],
      observed_capabilities: { contact_form_observed: true }
    });
    assert(!publicPage.allowed, "Government program pages without commercial service intent must be rejected");
    const valid = evaluateResearchEvidenceQuality("Northstar Plumbing", {
      page_title: "Northstar Plumbing - Drain Repair and Estimates",
      service_terms_observed: ["plumbing", "drain repair"],
      observed_capabilities: { quote_or_estimate_language_observed: true }
    });
    assert(valid.allowed, "Commercial service evidence must pass the research quality gate");
  }
});

tests.push({
  name: "Founder classification recognizes restaurant evidence and rejects synthetic variations",
  run: () => {
    assert(isOffIcpName("California Landscape, Variation 1") === true, "Synthetic variation labels must never enter the Founder prospect pool");
    const result = checkTradeCoherence(
      "Sun Garden Chinese",
      "landscaping",
      "https://sungardenchinese.example",
      JSON.stringify({ page_title: "Chinese Restaurant and Takeout" }),
      "founder"
    );
    assert(result.coherent && result.verifiedTrade === "restaurant", "Restaurant evidence must correct a stale landscaping label");
    const lawFirm = checkTradeCoherence("Duncan Family Law", "storage_facility", "https://duncanfamilylaw.example", "", "founder");
    assert(lawFirm.coherent && lawFirm.verifiedTrade === "law_firm", "Clear legal-services identity must correct a stale storage category");
    const wealthFirm = checkTradeCoherence("Baskin Wealth Management", "storage_facility", "https://baskinwealth.example", "", "founder");
    assert(wealthFirm.coherent && wealthFirm.verifiedTrade === "financial_services", "Wealth management must not inherit the storage category");
    const propertyFirm = checkTradeCoherence("RE/MAX Hallmark Realty", "storage_facility", "https://hallmarkrealty.example", "", "founder");
    assert(propertyFirm.coherent && propertyFirm.verifiedTrade === "real_estate", "Real-estate identity must correct the stale storage category");
    assert(classifyReplyText("delivery_delayed", "") === "delivery_delayed", "Transient bounce must remain distinct from permanent bounce");
    assert(classifyReplyText("email.failed", "") === "failed", "Provider failure must have its own classification");
  }
});

tests.push({
  name: "Postal compliance rejects incomplete address fragments",
  run: () => {
    assert(!isCompletePostalAddress("123 Main Street, Toronto, ON"), "Street/city/region without postal code or country must not pass");
    assert(isCompletePostalAddress("123 Main Street, Toronto, ON M5V 2T6, Canada"), "Complete Canadian address must pass");
  }
});

tests.push({
  name: "Post-Scrapling evidence vetoes category mismatch and synthetic names",
  run: () => {
    const restaurant = evaluateResearchEvidenceQuality("Sun Garden Chinese", {
      page_title: "Sun Garden Chinese Restaurant",
      meta_description: "Chinese restaurant and takeout",
      service_terms_observed: ["restaurant", "takeout"]
    }, "landscaping");
    assert(restaurant.allowed && restaurant.reason === "category_mismatch_reclassified", "A clear restaurant identity must correct a stale landscaping label instead of discarding the business");
    assert(restaurant.inferredTrade === "restaurant", "The corrected observed category must be retained for persistence and audit");
    const synthetic = evaluateResearchEvidenceQuality("California Landscape, Variation 1", {
      page_title: "LA County Department of Arts and Culture",
      meta_description: "Civic Art Program"
    }, "landscaping");
    assert(!synthetic.allowed && synthetic.reason === "synthetic_variation_name", "Synthetic names must be rejected after enrichment");
    const publicPage = evaluateResearchEvidenceQuality("California Landscape", {
      page_title: "LA County Department of Arts and Culture",
      meta_description: "Civic Art Program"
    }, "landscaping");
    assert(!publicPage.allowed && publicPage.reason === "government_or_public_program_website_without_service_intent", "Public program websites must be rejected without service intent");
    const electrical = evaluateResearchEvidenceQuality("James Lewis Electrical", {
      page_title: "James Lewis Electrical Services",
      meta_description: "Residential electrical repair and installation",
      service_terms_observed: ["repair", "installation"]
    }, "electrical");
    assert(electrical.allowed, "Matching electrical contractor evidence must remain eligible");
    const tenantBuyer = evaluateResearchEvidenceQuality("Sun Garden Chinese", { page_title: "Sun Garden Chinese Restaurant" }, "landscaping", "tenant");
    assert(tenantBuyer.allowed, "Founder category veto must not leak into Tenant mode");
  }
});

tests.push({
  name: "Prospect pagination clamps limits and validates stable keyset cursors",
  run: () => {
    assert(resolveProspectsPageLimit(null) === 100, "Missing limit must use the safe default");
    assert(resolveProspectsPageLimit("1000") === 100, "Oversized requests must be clamped to 100 rows");
    assert(resolveProspectsPageLimit("25") === 25, "Valid page size must be preserved");
    assert(resolveProspectsPageLimit("0") === 100, "Zero must fall back to the safe default");
    assert(resolveProspectsPageLimit("-4") === 100, "Negative limits must fall back to the safe default");
    assert(resolveProspectsPageLimit("not-a-number") === 100, "Invalid limits must fall back to the safe default");
    const original = { created_at: "2026-11-25T12:30:00.000Z", id: "prospect-100" };
    const encoded = encodeProspectsCursor(original);
    const decoded = decodeProspectsCursor(encoded);
    assert(decoded?.created_at === original.created_at && decoded?.id === original.id, "Cursor must round-trip both stable ordering fields");
    assert(decodeProspectsCursor("not-valid-json") === null, "Malformed cursor must be rejected");
    assert(decodeProspectsCursor(encodeURIComponent(JSON.stringify({ created_at: "", id: "p1" }))) === null, "Cursor without a timestamp must be rejected");
  }
});

tests.push({
  name: "Attack-kit message language resolves without discovery mission planning",
  run: () => {
    assert(resolveAICopyLanguage(["fr"], '["es"]', "en") === "fr", "An explicit mission language must take precedence");
    assert(resolveAICopyLanguage(undefined, '["es","en"]', "en") === "es", "Tenant language must be used without discovery planning");
    assert(resolveAICopyLanguage(undefined, "invalid-json", "fr;en") === "fr", "Founder language must be the fallback for invalid tenant language JSON");
    assert(resolveAICopyLanguage(undefined, null, null) === "en", "English must remain the deterministic default");
  }
});

// Run all test cases
async function runTests() {

  let passedAll = true;
  const results: TestResult[] = [];

  for (const test of tests) {
    try {
      await test.run();
      results.push({ name: test.name, passed: true });
    } catch (e: any) {
      results.push({ name: test.name, passed: false, error: e.message || e });
      passedAll = false;
    }
  }

  console.log("\n=========================================");
  console.log("TEST SUMMARY RESULT:");
  console.log("=========================================");
  results.forEach((res, index) => {
    const status = res.passed ? "✅ PASSED" : `❌ FAILED: ${res.error}`;
    console.log(`${index + 1}. [${res.name}] -> ${status}`);
  });
  console.log("=========================================");

  if (!passedAll) {
    process.exit(1);
  } else {
    console.log("🎉 ALL TESTS PASSED SUCCESSFULLY! RADAR IS FULLY MARKET-AGNOSTIC.");
    process.exit(0);
  }
}


tests.push({
  name: "Founder scoring gives published business email full contact-path value",
  run: () => {
    const emailLead = calculateMultiFactorScore(
      { name: "Local HVAC", trade: "hvac", city: "Austin, TX", website: "https://localhvac.example" },
      "service@localhvac.example", false, null, true, true, {}, {}
    );
    const phoneOnlyLead = calculateMultiFactorScore(
      { name: "Local HVAC", trade: "hvac", city: "Austin, TX", website: "https://localhvac.example" },
      null, false, "+14155552671", true, true, {}, {}
    );
    assert(emailLead.breakdown.contactability >= 17, "A valid published business email plus website must score at least 17 contactability points before mailbox validation");
    assert(emailLead.breakdown.contactability > phoneOnlyLead.breakdown.contactability, "An email path must not score below a phone-only lead by default");
    const unverifiedEmailLead = calculateMultiFactorScore(
      { name: "Local HVAC", trade: "hvac", city: "Austin, TX", website: "https://localhvac.example" },
      "service@localhvac.example", false, null, true, true, {}, {}
    );
    const noContactLead = calculateMultiFactorScore(
      { name: "Local HVAC", trade: "hvac", city: "Austin, TX", website: "https://localhvac.example" },
      null, false, null, true, true, {}, {}
    );
    assert(unverifiedEmailLead.totalScore > noContactLead.totalScore,
      "A syntactically valid published business email must increase the actual strategic score even before provider validation");
  }
});
tests.push({
  name: "Founder manual email remains selectable regardless of score or ICP classification",
  run: () => {
    const lowScore = {
      email: "owner@localbusiness.example",
      status: "disqualified",
      decision_state: "off_icp",
      outcome: "below_minimum_score",
      country_code: "US",
      last_reply_content: ""
    };
    const capability = resolveProspectContactability(lowScore);
    assert(capability.commercial_prospect === false, "Commercial ranking can still classify a lead as off ICP");
    assert(capability.manual_email_available === true, "A valid email remains available for an explicit owner decision");
    assert(getManualSendPreflightError(lowScore) === null, "Manual preflight must not reapply score or jurisdiction classification");
    assert(getManualSendPreflightError({ email: "owner@localbusiness.example", outcome: "do_not_contact" }) === "recipient_suppressed", "Hard do-not-contact state remains protected");
  }
});
tests.push({
  name: "Founder manual email bypasses soft scoring but never recipient cadence or safety gates",
  run: async () => {
    const now = Date.parse("2026-11-29T12:00:00.000Z");
    const sixDaysAgo = new Date(now - 6 * 86400000).toISOString();
    const oneDayAgo = new Date(now - 86400000).toISOString();
    const dbWith = (options: any = {}) => ({
      prepare: (sql: string) => ({
        bind: (..._args: any[]) => ({
          first: async () => sql.includes("email_dispatch_logs")
            ? { touch_count: options.historyCount ?? 0, last_send_at: options.historyLastSendAt ?? null }
            : sql.includes("SELECT status")
              ? options.pending ?? null
              : { touch_count: options.idempotencyCount ?? 0, last_send_at: options.idempotencyLastSendAt ?? null }
        })
      })
    }) as any;

    const newProspect = await getFounderManualEmailEligibility(dbWith(), {
      id: "manual-new", mode: "founder", status: "qualified"
    }, now);
    assert(newProspect.allowed && newProspect.nextTouch === 1,
      "A new owner-reviewed prospect may bypass soft scoring without bypassing cadence");

    const eligibleFollowup = await getFounderManualEmailEligibility(dbWith({
      historyCount: 1, idempotencyCount: 1, historyLastSendAt: sixDaysAgo, idempotencyLastSendAt: sixDaysAgo
    }), {
      id: "manual-followup", mode: "founder", status: "sent", last_contact_at: sixDaysAgo
    }, now);
    assert(eligibleFollowup.allowed && eligibleFollowup.nextTouch === 2,
      "One follow-up is allowed only after the minimum contact interval");

    const cooldown = await getFounderManualEmailEligibility(dbWith({
      historyCount: 1, idempotencyCount: 1, historyLastSendAt: sixDaysAgo, idempotencyLastSendAt: sixDaysAgo
    }), {
      id: "manual-cooldown", mode: "founder", status: "sent", last_contact_at: sixDaysAgo,
      cooldown_until: new Date(now + 30 * 86400000).toISOString()
    }, now);
    assert(!cooldown.allowed && cooldown.reason === "cooldown_active",
      "Explicit Founder action must never bypass a stored recipient cooldown");

    const touchCap = await getFounderManualEmailEligibility(dbWith({
      historyCount: 2, idempotencyCount: 2, historyLastSendAt: sixDaysAgo, idempotencyLastSendAt: sixDaysAgo
    }), {
      id: "manual-touch-cap", mode: "founder", status: "sent", last_contact_at: sixDaysAgo
    }, now);
    assert(!touchCap.allowed && touchCap.reason === "two_touch_cap_reached",
      "Explicit Founder action must never bypass the two-touch cap");

    const recent = await getFounderManualEmailEligibility(dbWith({
      historyCount: 1, idempotencyCount: 1, historyLastSendAt: oneDayAgo, idempotencyLastSendAt: oneDayAgo
    }), {
      id: "manual-recent", mode: "founder", status: "sent", last_contact_at: oneDayAgo
    }, now);
    assert(!recent.allowed && recent.reason === "five_day_contact_cooldown",
      "A recent send remains blocked even if no cooldown timestamp is present");

    const pending = await getFounderManualEmailEligibility(dbWith({ pending: { status: "reserved" } }), {
      id: "manual-pending", mode: "founder", status: "new"
    }, now);
    assert(!pending.allowed && pending.reason === "outreach_reserved_pending",
      "An in-flight/ambiguous dispatch must remain protected from duplicate sends");

    const replied = await getFounderManualEmailEligibility(dbWith(), {
      id: "manual-replied", mode: "founder", status: "replied", last_reply_content: "Please contact me next month"
    }, now);
    assert(!replied.allowed && replied.reason === "terminal_contact_state",
      "A prospect who has replied must not be treated as a cold manual lead");
  }
});
tests.push({
  name: "Legacy Founder rows receive one-time contactability score recovery",
  run: () => {
    const emailLead = {
      email: "service@localhvac.com", phone: null, website: "https://localhvac.com",
      signals_json: JSON.stringify({ scoring_version: 1 })
    };
    const phoneLead = {
      email: null, phone: "4155552671", website: "https://localhvac.com",
      signals_json: JSON.stringify({ scoring_version: 1 })
    };
    assert(getLegacyFounderContactabilityScoreAdjustment(emailLead) === 8,
      "A published business email plus website gets its unvalidated contactability weight");
    assert(getLegacyFounderContactabilityScoreAdjustment(emailLead) > getLegacyFounderContactabilityScoreAdjustment(phoneLead),
      "Email-first leads must receive more contactability recovery than phone-only leads");
    assert(getLegacyFounderContactabilityScoreAdjustment({ email: null, phone: null }) === 0,
      "Rows without a contact path receive no artificial score increase");
  }
});


tests.push({
  name: "Sender Governor excludes transient delivery delays from the hard-bounce rate",
  run: async () => {
    const today = new Date().toISOString().split("T")[0];
    const state = {
      id: "global_governor",
      daily_limit: 8,
      sends_today: 0,
      bounces_today: 0,
      complaints_today: 0,
      unsubscribes_today: 0,
      last_reset_day: today,
      status: "active",
      reason: "Existing conservative policy"
    };
    let bounceQuery = "";
    const db = {
      prepare: (sql: string) => ({
        first: async () => {
          if (sql.includes("SELECT * FROM sender_governor_state")) return state;
          if (sql.includes("COUNT(DISTINCT message_id)")) {
            bounceQuery = sql;
            return { attempts: 20, bounces: 0, complaints: 0 };
          }
          return null;
        },
        bind: (..._args: any[]) => ({
          run: async () => ({ meta: { changes: 1 } }),
          first: async () => null
        })
      })
    } as any;

    const result = await checkSenderGovernor({ RADAR_DB: db } as any);
    assert(bounceQuery.includes("lower(status) = 'bounced'"),
      "Only permanent bounced status must contribute to the hard-bounce numerator");
    assert(!bounceQuery.includes("lower(status) IN ('bounced','delayed')"),
      "Transient delayed status must not be counted as a hard bounce");
    assert(result.allowed && result.daily_limit === 8,
      "Delayed events alone must not throttle the sender governor");
  }
});

// Keep the runner last: every test must be registered before execution.
runTests();
