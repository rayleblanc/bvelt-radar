# Radar runtime audit — Bvelt Radar
**Date:** 2026-11-29  
**Scope:** read-only inspection of current D1 state and static Tenant/Founder request paths. No queue jobs, outreach, emails, Telegram actions or D1 writes were triggered.

## 1. Current production D1 snapshot
Database: `bvelt-radar-db` (D1). Queries were SELECT/PRAGMA only.

### Tenant contract state
- `tenant_config`: 2 rows.
- Both rows: `realm=TENANT`, `contract_version=0`, `verification_state=UNKNOWN`.
- Neither row has `profile_id` or `business_id`.
- These are legacy rows, not valid current Bvelt-connected tenant profiles and not evidence of a working customer account.
- A legacy scope `tenant_custom_01` has 47 prospect rows (31 qualified, 8 identified, 7 hold, 1 disqualified). This dataset does not prove a current tenant contract.

**Result:** Tenant authenticated E2E is BLOCKED until an isolated QA tenant/profile is available. Do not promote or mutate legacy rows.

### Queue health
- `queue_jobs`: 4,208 completed, 4 completed_source_degraded, 1,158 completed_zero_prospects, 1 failed.
- No queued or running jobs appeared in the aggregate snapshot.
- The single failed row was created 2026-11-09 20:42:28 UTC, job type `discovery`, error: `Cannot read properties of undefined (reading 'toLowerCase')`.
- This failure is historical (20 days old at the time of this snapshot), not a current backlog. It remains a regression candidate because it indicates a malformed/missing value reached discovery normalization.

### Founder scope and sender safety
- Founder and Tenant rows are separated by `mode` and `tenant_id` in D1; this is static/data evidence, not proof of full endpoint isolation.
- Founder records include historic sent/delivered/bounced/queued states. These are prospect-outreach events, not paid Bvelt customers or inbox-placement proof.
- `FOUNDER_AUTO_OUTREACH=false`.
- Founder email governor limit: 2/day.
- `GITHUB_ACTIONS_TOKEN` binding exists as plain text but is empty; no usable token is present there.
- `RADAR_OUTREACH_PAUSE`, `RADAR_DB`, `RADAR_QUEUE`, `BVELT_TENANT_INGEST_URL` and `BVELT_TENANT_INGEST_KEY` bindings are present. Only binding presence was checked; secret values were not read.

## 2. Tenant pipeline — static security/contract review
- Bvelt client obtains Firebase ID token; request does not submit authoritative UID/tenant/niche/city.
- Bvelt Worker verifies Firebase token, reads `profiles/<uid>` from Firestore and builds the Tenant contract.
- Radar requires contract v1, realm TENANT, FIRESTORE_PROFILE source, matching `bvelt_<uid>` profile ID, snapshot hash/time, correlation ID and idempotency key.
- Radar's tenant config route uses `resolveTenantAuthContext` and `canAccessTenant`; duplicate snapshot/idempotency returns an explicit duplicate acknowledgement, stale snapshots are rejected.
- Saving profile config does not start discovery.
- Explicit/activity search derives the tenant from the verified UID in Bvelt and then passes the exact `bvelt_<uid>` to Radar.
- Radar's leads endpoint resolves auth again and enforces `canAccessTenant(tenantId)` before selecting prospects.
- Tenant observation sync uses dedicated Bvelt Tenant ingest URL/key; it excludes Founder scope, requires application-level acknowledgement with matching tenant/count, and only then writes deduplicated history. HTTP 2xx alone is not accepted.

## 3. UX/observability risks
- Bvelt's `fetchRadarTenantLeads` returns an empty array for auth failure, non-2xx, malformed payload or network error, just as it does for a legitimate zero-lead result. The UI can mislabel an upstream outage as “no opportunities” unless it consumes a separate status.
- Radar's search endpoint can return `success:true` for a discovery run while `sync.ok=false`; UI must inspect the nested sync acknowledgement before claiming BEM has been updated.
- No authenticated E2E was run because there is no separate staging Worker and no verified QA tenant profile in D1.

## 4. Regression and safety checks to add/run in isolated QA
1. Tenant profile sync: missing profile fields → pending configuration, no invented niche/city.
2. Tenant ID tampering: UID A cannot configure, search, read leads or submit outcomes for UID B.
3. Duplicate snapshot/idempotency: second identical sync is a no-op with explicit duplicate receipt.
4. Older profile snapshot: rejected as stale.
5. Discovery throttles: activity trigger within six hours is throttled; manual trigger has short guard.
6. BEM sync: wrong tenant/count/missing acknowledgement → sync failure, no observation history write.
7. Lead fetch: distinguish zero leads from 401/403/429/5xx/network.
8. Founder and Tenant isolation: no Founder prospect appears in Tenant results and vice versa.
9. Outreach: verify approval, suppression, consent, pause, idempotency and 2/day governor in test mode only; do not dispatch real messages.

## 5. Execution status
- D1 reads and Worker binding metadata only; no D1 mutations.
- No production outreach, email, Telegram notifications, webhook replay, queue enqueue, or deploy.
- No test runner was available through the connected GitHub/Cloudflare tools; test files were inspected but not executed.
- No functional code fixes have been applied.


## 6. BEM Tenant storage cross-check
A read-only query against Bvelt's `BEM_DB` and Radar's `RADAR_DB` confirmed:
- Radar `tenant_observation_events`: 0 rows, 0 tenants.
- Bvelt `radar_tenant_observations`: 0 rows, 0 tenants.
- Bvelt `radar_tenant_observation_events`: 0 rows, 0 tenants.

The dedicated ingest endpoint and exact application-level acknowledgement exist in code, but no Tenant sync has been recorded in production. This is consistent with the absence of a valid canonical Tenant profile in `tenant_config`. Do not mark the pipeline E2E complete.

## 7. Current main-code safeguards and UI contract gaps
- `startProspectingRun` now normalizes target arrays, discards non-string/blank city/trade values, rejects incomplete city+trade pairs and returns `no_buyer_segments`/ `no_targets` before enqueueing. The historical 2026-11-09 failure is a regression fixture, not a current queue backlog.
- The Bvelt UI activity trigger treats `search.success === true` as accepted but does not require `search.sync.ok === true`; Radar can return a successful discovery response with a failed/skipped nested BEM sync. Keep “Radar discovery started” separate from “BEM synchronized”.
- Bvelt `fetchRadarTenantLeads` currently returns `[]` on auth, upstream, malformed response and network failures. UI must distinguish error from legitimate zero results and offer a retry.
- The BEM endpoint returns an exact accepted-count ACK but has no separate authenticated GET receipt/read-back path for the Tenant batch. A staging round-trip is still required.

## 8. Main references and limits
- This document is a read-only QA record, not a new roadmap or permission to mutate production.
- Current active Worker version/traffic must be rechecked against Cloudflare deployments before release acceptance; a prior deployment note in this document is historical and must not override live metadata.


## 9. Live deployment metadata rechecked — 2026-11-29 16:35 UTC
- Radar Worker `bvelt-radar`: deployment `ba2f0bd8-49d2-48b4-912c-96447f4d5de9`, version `d7ea6cd9-0f7f-4779-926f-b6c38b5b156c`, 100% traffic, created 15:06:59 UTC.
- This supersedes the older 11:43 UTC deployment note in `AGENTS.md`; the older `b1c4faa8` version is historical, not active.
- Bvelt Worker `bvelt`: deployment `7d1b504b-9606-41d1-b59d-dcc937799084`, version `8cb5b49d-1002-4d06-8673-c10151df97bd`, 100% traffic, created 15:49:49 UTC.
- Deployment metadata confirms active version/traffic, not exact Git SHA provenance. Do not infer exact-SHA build association from the version IDs alone.


## 10. Founder manual-send cooldown policy mismatch — P1

### RADAR-QA-009 — explicit Founder approval bypasses recipient cooldown/touch caps
**Evidence:**
- `src/App.tsx` classifies Founder prospects as `READY` when `manual_email_available` is true before evaluating generic `hold`/cooldown status. The comment explicitly says previous touch, policy hold and cooldown do not hide a usable email.
- `getFounderManualEmailEligibility()` in `src/worker.ts` explicitly documents and implements bypass of soft two-touch and `cooldown_until` limits. It counts previous touches only to generate the next idempotency key.
- `getManualSendPreflightError()` does not check `cooldown_until`; `handleDecision()` relies on the Founder manual eligibility helper, suppression lookup and idempotency key for the current touch.
- `verifyTrustStackGate()` currently reports `LOCAL_SAFETY_OK: Trust-Stack disabled; bounce/email checks only`; it is not an independent cooldown guard.
- `src/test_radar.ts` explicitly asserts that a Founder manual action bypasses soft two-touch and cooldown limits.
- This conflicts with the canonical `AGENTS.md` rule: Founder manual may bypass only automated daily quota; it must not bypass cooldown, idempotency, reputation circuit breaker, suppression or per-tenant limits.
- Production D1 contains active future `cooldown_until` values on Founder rows (read-only aggregate). Some rows also have suppression entries; the exact set that would be unsuppressed at dispatch time was not established, so no claim is made that a specific live contact can currently be resent.

**Risk:** an owner-confirmed repeat send can be allowed despite a stored cooldown if the composite suppression record is missing/expired/mismatched. The UI may also present a cooldown-held record as ready because the manual-email branch precedes the generic hold/cooldown branch.

**Required correction after diagnostic round:** restore the canonical recipient cooldown/touch-cap guard to Founder manual dispatch; if a deliberate one-off override is retained, it needs a separate explicit policy decision, bounded override, audit event and test, not a blanket bypass. Keep the approved exception to automated daily campaign quota separate from recipient safety limits. Do not send any real messages during QA.


## 10. Telemetry cross-check — last seven days
- Radar `POST /decision` returned several HTTP 409 responses with `level=info` and `outcome=ok`. The current handler intentionally uses 409 for missing owner manual-send confirmation, failed preflight, or an already-processed touch. Do not classify these automatically as Worker failures; preserve reason-code distinctions in UI.
- Radar `GET /prospects` produced two historical HTTP 503 responses with `outcome=exceededCpu` on 2026-11-24. No further 503 for this route appeared in the latest six-hour window. The current route performs a paginated query and lazy Founder scoring migration with per-row updates; D1 has 1,007 prospects (960 Founder, 47 Tenant), and 945 Founder rows remain below scoring_version 2. Query plan uses the scoped identity index but requires a temporary B-tree for the requested ordering. Review migration placement and add an order-compatible index during the grouped fixes; do not change production during diagnosis.
- `POST /api/radar-bootstrap` 401 responses are recorded in Bvelt telemetry, not Radar. The endpoint's Firebase auth gate is the next integration diagnostic; no valid Tenant E2E is established.
- Worker `bvelt-radar` currently has 100% traffic on `d7ea6cd9-0f7f-4779-926f-b6c38b5b156c`; this metadata does not prove the deployed artifact's exact Git SHA.
- Both repositories have zero open PRs at the time of the QA inventory. No workflows or production mutations were initiated.


## 11. Resend deliverability and webhook audit — read-only, 2026-11-29

### Sender domain and webhook
- Resend domain `bvelt.app`: verified; sending and receiving enabled; DKIM, SPF and MX records report verified. No DNS values or secrets were copied into this report.
- One enabled webhook targets the Radar Worker and subscribes to `email.received`, `email.delivered`, `email.complained`, `email.bounced`, `email.delivery_delayed`, `email.failed`, and `email.suppressed`.
- Resend lists 85 webhook events: 62 `email.delivered`, 21 `email.bounced`, 2 `email.received`; all 85 show webhook delivery status `success`. The list reports top-level event types only; Resend bounce payloads carry a subtype, and the Radar handler maps transient `email.bounced` subtypes to `delivery_delayed`. One sampled bounce was permanent; all bounce subtypes were not aggregated in this audit. Reconcile per-message subtype and D1 state before treating the 20 delayed metric as missing webhook events.

### Provider-level metrics
- Last 14 days (Nov 15–29 UTC): 58 sent, 39 delivered, 19 bounced, 20 delivery-delayed, 0 complaints, 0 failed; Resend reports 67.24% delivery rate and 32.76% bounce rate.
- Spike is concentrated on Nov 19–20: Nov 19 had 33 sent / 18 delivered / 15 bounced / 8 delayed; Nov 20 had 3 sent / 0 delivered / 3 bounced / 12 delayed.
- Last 7 days (Nov 23–29 UTC): 14 sent, 14 delivered, 0 bounced, 0 delayed, 0 complaints, 0 failed. This is encouraging but remains a small sample; “delivered” is not proof of inbox placement.
- Resend suppression list: 39 entries, all origin `bounce`. Do not remove these suppressions to retry.
- Account usage: 4/100 daily emails and 92/3000 monthly emails; one verified domain. No emails were sent during this audit.

### RADAR-QA-010 — D1 governor telemetry and provider metrics need reconciliation
**Severidad provisional:** P2 — sender-governor observability.
- Resend account metrics for the last 14 days: 58 sent / 19 bounced / 20 delayed.
- Radar `email_dispatch_logs` D1 snapshot for the last 14 days: 52 unique provider messages — 33 delivered, 16 bounced, 3 delayed; 4 message IDs were created today.
- Persisted `sender_governor_state` currently has `last_reset_day=2026-11-19`, `daily_limit=2`, `sends_today=2`; that stored row is stale and must not be presented as today's account-wide count. The D1 dispatch ledger shows 4 messages today.
- `checkSenderGovernor()` calculates its rolling risk ratio from D1 and currently counts `delayed` together with `bounced` in the numerator, even though the event state machine explicitly treats `delivery_delayed` as transient and not a hard bounce. This is conservative but mislabels/inflates the hard-bounce rate.
- Resend and D1 totals differ by 6 provider messages and have different delivered/bounced/delayed splits. Possible causes include sends outside Radar or event reconciliation gaps; this audit did not attribute the difference to a specific sender.
**Required correction:** keep hard bounces, transient delays, complaints and provider failures as separate metrics; reconcile webhook events by provider message ID; show the computed rolling governor state and timestamp, not a stale row. Preserve the current conservative cap until the provider/D1 discrepancy is understood.

### Sending policy
- The 14-day bounce rate is still high even though the latest seven-day sample is clean. Keep automated outreach conservative, preserve all bounce suppressions, do not raise the cap, and do not run bulk sends. Manual Founder sends must still obey recipient suppression/cooldown policy documented in RADAR-QA-009.


## 12. Founder workbench — canonical queue counts, not score labels
Read-only D1 query matching the Worker workbench aggregation:
- Total Founder records in the active workbench scope: 949.
- `pending_email=0`: no currently approved, verified-email, unsuppressed, cooldown-clear email items in the canonical pending-email queue.
- `whatsapp_drafts=31`: 31 records in `status='notified'` and `outcome='whatsapp_manual_ready'`; these are manual drafts/handoffs, not messages sent or delivered.
- `contacted=74`; `replied=1`.
- The 41 records with `decision_state='actionable'` are not 41 fresh email prospects: their current statuses are 12 sent, 10 delivered, 9 hold, 5 queued, 3 bounced, 1 discarded and 1 notified. The UI's workbench categories and canonical status filters must be used for sales-ready counts, not `decision_state` alone.
- 5 records have `outcome='manual_review_ready'` in the current Founder snapshot. They require human review and must not be treated as automatic send candidates.

**Commercial implication:** the immediate Founder pipeline has 31 manual WhatsApp drafts but zero canonical pending-email candidates. Replenish/research fresh, high-quality prospects and inspect the 31 drafts for fit before any manual outreach. Do not send them during QA.


## 11. Founder manual email — policy mismatch confirmed

### RADAR-OUTREACH-QA-001 — manual email bypasses recipient cooldown/touch cap
**Severidad:** P1 — riesgo de repetición/no-spam policy.
- `getFounderManualEmailEligibility()` permite un envío manual Founder aunque el prospect ya tenga varios contactos y `cooldown_until` futuro; solo bloquea estados terminales/reply, suppression (comprobada después), y dispatch pendiente/ambiguo.
- `handleDecision` usa esa función cuando `isFounderManualDispatch(...)` es true; después ejecuta suppression, sender readiness, lawful-basis acknowledgement, Trust-Stack, idempotency y circuit breaker. El botón requiere confirmación explícita del propietario.
- `src/test_radar.ts` contiene un test que espera que un prospect con 4/5 contactos históricos y cooldown 2099 siga siendo elegible (`nextTouch=6`), confirmando que el bypass es intencional en código/test, no un accidente de un if.
- Esto contradice la política canónica de `AGENTS.md` que permite a Founder manual omitir solo automated daily quota, pero nunca cooldown, idempotency, suppression ni reputation controls. La idempotencia bloquea el mismo touch, pero `nextTouch` incrementado permite generar un nuevo idempotency key y repetir contacto.
- `FOUNDER_AUTO_OUTREACH=false` reduce riesgo automático; no elimina el riesgo de repetición manual.
**Criterio de fix:** restaurar `evaluateFounderOutreachEligibility` para cooldown/touch cap también en manual Founder, permitiendo override solo del score/ICP/jurisdiction soft gates que la política autorice. Mantener confirmación explícita y hard guards. Test: contactado hace 1 día, 4 touches, cooldown activo → bloqueado; prospect nuevo → permitido; reply/suppression/pending → bloqueado. No enviar outreach real en QA.


## 13. Resend webhook signature guard — wired in active source, exact deploy SHA pending

### RADAR-QA-011 — static PASS for Svix verification; route-level test gap remains
**Corrected severity:** no confirmed P0 in current source.
**Evidence:**
- The active `src/worker.ts` computes `resendSigningSecret = env.RESEND_WEBHOOK_SIGNING_SECRET` and, for `POST /webhook/resend`, calls `verifySvixWebhookSignature(await request.clone().text(), request.headers, resendSigningSecret)` before accepting the webhook.
- `webhookOk` requires the signature result when the dedicated secret binding is present; only if that binding is absent does it fall back to the shared webhook token in the URL.
- Cloudflare settings contain `RESEND_WEBHOOK_SIGNING_SECRET` as a secret binding. Its value was not read.
- Resend's configured webhook endpoint has no `token` query parameter, while the recent webhook event attempts all returned `success`; together with the secret binding and active Svix guard, this is consistent with the dedicated signature path being used. The secret value itself was not read.
- A global authorization gate rejects requests unless `isAuthorized`, `webhookOk`, or an explicitly tenant-scoped authenticated route applies.
- `src/resendWebhookSecurity.ts` and `tests/resendWebhookSecurity.test.ts` cover raw-body HMAC and timestamp tolerance. No dedicated route-level test was found proving that `/webhook/resend` rejects missing, invalid, tampered and stale signatures.
- The latest live Radar deployment re-read is version `442a6156-0968-4f0d-a51b-7e0e14ed542b`, 100% traffic, created 2026-11-29 16:44:26 UTC. Its metadata source is Wrangler and does not expose a Git SHA. Current source includes the guard; exact source-to-deployment provenance remains unproven.

**Required validation:** add route-level negative tests and verify the dedicated secret is non-empty without exposing it; use staging or a local fixture, never post test events to production. Do not keep the previous “unsigned webhook” P0 claim as a confirmed current-source finding.

## 14. Generic event aliases — authenticated, but legacy scope is broad

### RADAR-QA-012 — generic event writes rely on a shared secret/service authorization
**Corrected severity:** P2 design-hardening concern, not a public unauthenticated write.
**Evidence:**
- The global Worker authorization gate runs before the event handler.
- `/api/events`, `/events`, `/api/reply`, `/webhook/events` and `/webhook/brevo` require either an authorized service/session request or the configured shared webhook token in the query string. They are not accepted as anonymous requests.
- For `provider_source !== "resend"`, `handleProspectEvent` can resolve a prospect by ID/email without tenant scoping. That path is reachable only after the global authorization/webhook-token gate.
- The Resend-specific path uses the signed Svix contract and provider dispatch-receipt mapping.
**Risk:** a leaked shared webhook token or service key could invoke legacy unscoped event mutation across scopes. This is a privileged-secret blast-radius concern, not an unauthenticated Internet write.
**Hardening:** deprecate unused aliases; restrict generic event tokens to Founder scope; require provider-specific signatures and tenant-scoped receipts for any tenant event. Add negative tests for missing token, wrong token, cross-tenant receipt and authorized Founder event.

## 15. P2 — public health endpoint exposes tenant and operational diagnostics

### RADAR-QA-013 — `GET /health?tenant_id=...` has no authentication
**Evidence:**
- Active Worker routes `GET /health` directly to `handleHealth(env, corsHeaders, tenantId)` with `tenant_id` taken from the query string or defaulting to Founder.
- The response includes prospect totals/by-status for the supplied tenant ID, unique-today counts, queue pending/completed/degraded/failed counts, latest provider error/diagnostics, Telegram configured/last-success state, suppression count, circuit-breaker state/reason and sidecar counts.
- No Firebase ID-token or service-key guard is applied at the route.
**Risk:** a caller can enumerate a known tenant ID and read operational counts, and public callers can inspect global pipeline health/error details.
**Fix:** make the public health route return only generic liveness/version; expose tenant and operational diagnostics only after verified service/tenant authorization. Add tests for no-token, wrong-tenant and service-token cases.


## 12. Founder prospect and sender snapshot — re-read only

Consulta D1 de solo lectura; los conteos reflejan registros, no clientes ni autorización de envío.
- Prospects: 960 Founder (`tenant_id` vacío) y 47 Tenant legacy/scope rows.
- Founder status: 336 disqualified, 288 identified, 110 scored, 54 hold, 44 delivered, 36 notified, 34 bounced, 21 sent, 14 queued, 9 discarded, 7 held, 4 qualified, 2 blocked y 1 human_review.
- Founder contacts: 431 con email, 707 con teléfono; 395 emails no están en estados terminales, pero no equivalen a direcciones verificadas ni elegibles. 31 `whatsapp_manual_ready`, 5 `manual_review_ready`.
- `tenant_config`: 2 filas `contract_version=0`, `verification_state=UNKNOWN`, sin perfil canónico; no son clientes.
- Sender governor D1 raw snapshot: `daily_limit=2`, `sends_today=2`, `bounces_today=38`, `complaints_today=0`, `last_reset_day=2026-11-19`, `status=active`, reason de 14-day bounce rate 11.1%. El campo `last_reset_day` está atrasado; el código recalcula métricas al consultarse, por lo que este registro D1 bruto no debe interpretarse como estado vivo recalculado. Mantener cap 2 y no bulk.
- `email_dispatch_logs` históricos: 68 delivered, 36 bounced, 4 delayed, 69 dispatched; últimos 7 días 20 eventos y 19 con status sent/delivered/dispatched. No dividir los agregados all-time para producir una tasa de entregabilidad.
- No se hizo envío ni se modificó el governor.


## 16. WhatsApp manual-draft contact quality — aggregate only
Read-only aggregate of the 31 `whatsapp_manual_ready` Founder rows:
- 31/31 have a phone value with 10–15 digits after basic punctuation removal and an explicit international `+` prefix.
- 31/31 distinct normalized phone values and 31 distinct identity keys.
- 28/31 have a website; 8/31 have an email; all 31 have city and trade.
- These checks validate format/completeness only. They do not prove the number belongs to a WhatsApp account, that the contact opted in, or that a message was sent/delivered. No WhatsApp links were opened and no messages were sent.


## 17. CI and release evidence — read-only GitHub audit
- Open PRs: 0.
- Latest GitHub Actions run filtered to `main`: Radar CI push success on 2026-11-17 16:57 UTC, SHA `f6613223...`. No main Actions run appears after Nov 17 in the queried history.
- Current Nov 29 source commits and active Worker deployment metadata are not associated with a verified exact-SHA GitHub Actions result in this audit.
- No workflow was triggered; Actions quota was not consumed. Cloudflare deployment version/traffic is not a substitute for exact-SHA test evidence.


## 18. Cloudflare live version recheck
- Radar Worker latest deployment: `53df4a22-da77-4a45-ac5b-b39e6f953117`, version `442a6156-0968-4f0d-a51b-7e0e14ed542b`, 100% traffic, created 2026-11-29 16:44:26 UTC.
- This supersedes earlier deployment IDs/versions in the historical sections above. Metadata source is Wrangler; exact Git SHA provenance was not available in the version metadata.


## 19. Latest Cloudflare recheck — 2026-11-29 16:50 UTC
- Radar deployment `0aa86a4e-4ba9-4a8f-8027-43c110326caa`, version `c16b168b-34e7-4985-b787-48a47115d729`, 100% traffic, created 16:50:16 UTC.
- This supersedes the 16:44 version `442a6156` as the active deployment. Metadata source remains Wrangler and does not expose a Git SHA.
- Bvelt remains on deployment `7d1b504b-9606-41d1-b59d-dcc937799084`, version `8cb5b49d-1002-4d06-8673-c10151df97bd`, 100% traffic, created 15:49:49 UTC.


## 20. Recheck sender policy and dispatch ledger — 2026-11-29

### Current read-only metrics
- Resend account metrics (14d): 58 sent, 39 delivered, 19 bounced, 20 delivery-delayed, 0 complaints; last 7d: 14 sent / 14 delivered / 0 bounced or delayed.
- Radar D1 dispatch ledger (14d): 52 unique provider message IDs; 33 delivered, 16 bounced, 3 delayed. Last 7d: 19 delivered, 1 bounced. Reconcile by provider message ID and event subtype; aggregate event counters and final D1 dispatch status are not the same unit.
- Founder dispatch touch distribution: 122 prospects with one provider message, 5 with two, 1 with three and 2 with 5+ (maximum six).
- After deduplicating by prospect/message ID, 8 Founder prospects have a repeat message within 25 days; 17 repeat messages with observed intervals from 0.6 to 23.9 days. This is an aggregate risk signal, not proof of which code path caused each repeat.

### RADAR-QA-014 — manual Founder email bypasses recipient cooldown and touch caps
**Severity:** P1 reputation/compliance.
- Active `handleDecision()` calls `getFounderManualEmailEligibility()` for manual Founder dispatch.
- That helper explicitly returns allowed after checking only terminal state, reply content and in-flight idempotency; it does not enforce `cooldown_until` or a soft touch cap. The source comment says manual Founder sends bypass soft scoring, touch caps and cooldowns.
- `src/test_radar.ts` contains a test that expects a Founder manual send with 4–5 previous touches and a future cooldown to be allowed. This test encodes the policy mismatch.
- Manual owner confirmation, suppression, idempotency, Trust-Stack, global pause/circuit breaker and sender postal address still apply, but they do not replace recipient-level cooldown.
**Required correction:** owner approval may bypass automated campaign eligibility/daily mission quota only; it must not bypass recipient cooldown, touch cap, hard suppression, reply stop or idempotency. Add regression tests that assert a future `cooldown_until` and exhausted touch cap block manual Founder email.

### RADAR-QA-015 — governor numerator conflates transient delay with hard bounce
**Severity:** P2 metrics accuracy.
- `checkSenderGovernor()` currently computes its rolling `bounces` count using both `bounced` and `delayed` statuses.
- The webhook event state machine distinguishes transient delivery delay from hard bounce. Separate these categories and compute risk from unique provider message IDs and terminal outcomes.
- Do not run `checkSenderGovernor()` as an audit shortcut; it may update/reset the persisted state. Keep the current conservative cap until the event ledger is reconciled.

### Deployment recheck
- Bvelt active: deployment `7d1b504b-9606-41d1-b59d-dcc937799084`, version `8cb5b49d-1002-4d06-8673-c10151df97bd`, 100% traffic, 2026-11-29 15:49:49 UTC.
- Radar active: deployment `0aa86a4e-4ba9-4a8f-8027-43c110326caa`, version `c16b168b-34e7-4985-b787-48a47115d729`, 100% traffic, 2026-11-29 16:50:16 UTC.
- Wrangler deployment metadata still does not prove exact Git SHA. No deployment was triggered by this audit.
- Cross-project details: [Bvelt QA Evidence Log](https://github.com/rayleblanc/LocalFlowPro/blob/main/docs/QA_EVIDENCE_LOG_2026-11-29.md).


## 21. WhatsApp manual-ready does not mean recipient opt-in — 2026-11-29
Read-only aggregate of 31 Founder `whatsapp_manual_ready` records:
- 31/31 phone values pass basic international format checks; 31 distinct normalized numbers.
- Only 1/31 has `manual_contact.verification='confirmed_by_founder'`.
- 0/31 have explicit `manual_contact.opt_in.status='confirmed'` and 0/31 have a verifiable opt-in evidence reference.
- The active `recordManualWhatsAppSent` handler requires confirmed account plus explicit opt-in timestamp/source/evidence reference before recording a send.
**Decision:** do not describe these as 31 WhatsApp-authorized leads. They are phone-formatted manual drafts requiring number verification and recipient consent. No WhatsApp links were opened and no messages were sent.


## 22. Founder email jurisdiction policy is classified but not enforced — 2026-11-29
**Severity:** P1 immediate outbound safety gate.
- `resolveFounderEmailPolicy()` returns `CONSENT_REQUIRED` for Canada/Australia/NZ without a documented lawful basis + public source + role relevance, `OWNER_REVIEW` for unconfirmed UK subscriber type and `POLICY_UNKNOWN` for unknown country.
- `getManualSendPreflightError()` does not invoke this helper and explicitly says jurisdiction scoring/review is not a UI kill switch.
- `handleDecision()` stores the computed `email_policy` only in the `message_send_authorized` event metadata; it does not stop dispatch.
- Read-only D1 aggregate: 6 Founder prospects with `CONSENT_REQUIRED` and 9 with `POLICY_UNKNOWN` currently have status `delivered`; 17 `SEND_ALLOWED` are delivered and 16 `SEND_ALLOWED` are bounced. No names, IDs or recipient addresses were read.
- Founder actionable cohort: 41 rows; 0 have recorded lawful basis, 0 role relevance and 0 corporate recipient type; 16 have some public email source. Four actionable rows infer Canada from province suffixes.
**Decision:** the policy helper is not an enforcement control. Do not dispatch further email while `CONSENT_REQUIRED`, `OWNER_REVIEW` or `POLICY_UNKNOWN` can reach the provider. Add server-side fail-closed gate and route-level tests for US, CA, UK, AU/NZ and unknown country. Preserve existing suppressions and do not retry historic messages.


### Scope correction — autonomous gate vs manual Founder dispatch
- The autonomous outreach path does require \`emailTrustPolicy.status === "SEND_ALLOWED"\` in the \`isAutoOutreachEnabled\` predicate.
- The gap is specifically the manual Founder dispatch path: \`handleDecision()\` calls \`getManualSendPreflightError()\`, which does not apply \`resolveFounderEmailPolicy()\`; the result is recorded only as event metadata.
- The 6 \`CONSENT_REQUIRED\` and 9 \`POLICY_UNKNOWN\` delivered records found above have \`message_send_authorized\` events and belong to the manual authorization path; they are not attributed to autonomous dispatch.
- Corrected action: block manual Founder email for \`CONSENT_REQUIRED\`, \`OWNER_REVIEW\` and \`POLICY_UNKNOWN\` until the same fail-closed jurisdiction gate is applied and route tests pass. Do not describe the autonomous path as missing this specific check.


### Policy-intent correction — manual owner attestation is a documented exception
Current AGENTS.md sections 15–16 intentionally distinguish owner-approved manual email from autonomous outreach:
- Manual Founder dispatch may proceed after explicit owner action even if the autonomous jurisdiction classifier returns OWNER_REVIEW, CONSENT_REQUIRED or POLICY_UNKNOWN.
- The UI currently asks the owner to confirm a valid basis and no opt-out, but does not persist a structured basis type, source, evidence reference or jurisdiction-specific rationale.
- The 6 CONSENT_REQUIRED and 9 POLICY_UNKNOWN delivered records are not proof of unlawful sending; they show manual owner actions under this documented exception.
- This remains a P1 auditability gap before scaling outbound. Improve the confirmation into a structured, timestamped owner declaration with lawful-basis category and evidence/source reference; if the owner cannot supply a basis, keep the contact in review.
- Autonomous outreach remains correctly gated by SEND_ALLOWED. Do not remove that gate or silently change the manual policy without updating AGENTS.md and its tests.


## 16. Cloudflare CPU telemetry rechecked — 7-day window, 2026-11-29

Read-only telemetry query confirms five historical CPU-exhaustion responses in the last seven days:
- `GET /api/prospects`: 2 × HTTP 503, outcome `exceededCpu`.
- `GET /prospects`: 2 × HTTP 503, outcome `exceededCpu`.
- `POST /api/prospects/attack-kit`: 1 × HTTP 503, outcome `exceededCpu`.
- All five events occurred in the same short burst on 2026-11-24 UTC; none appeared in the latest six-hour sample reviewed earlier.
- Event wall times were approximately 378–699 ms and reported CPU times 9–57 ms. These event metrics do not by themselves identify the expensive operation; they confirm the runtime outcome and need correlation with the route's D1 query/scoring path.
- The existing code review identifies per-row lazy Founder scoring migration and ordered prospect retrieval as a likely contributor for `/prospects`; this remains a hypothesis until reproduced against a bounded synthetic fixture.
- No production requests, queue work, D1 writes or deployments were generated for this check.

**Next diagnostic before fixes:** profile the read path with a representative synthetic D1 fixture; inspect query plan and rows scanned; benchmark route with migration enabled/disabled; add an index matching the filter/order if it improves the measured plan; ensure migration is bounded and not performed synchronously for every listing request. Keep endpoint response and pagination contract stable.


## 25. Founder manual cadence correction — current source vs production gate
- Re-read current src/worker.ts, src/App.tsx and src/test_radar.ts. The earlier QA finding that current code bypasses cooldown/touch caps is stale: commit 5869118b1f5fd3cf9964bd8982e1b0923efa38fa restores server-side cadence enforcement and aligns UI readiness with API rules.
- Current tests assert the two-touch cap, future cooldown, five-day minimum interval, pending dispatch and reply state all block manual Founder email.
- The historical AGENTS section 17 claimed the opposite and is superseded by new AGENTS section 24. Manual jurisdiction attestation remains a separate auditability gap; this change does not itself resolve it.
- Cloudflare Workers Build 0e41418b-6754-42ca-8295-f64deb4c7b98 for exact commit 5869118b1f5fd3cf9964bd8982e1b0923efa38fa was queued at 17:19:23 UTC when checked. Current active Radar deployment at the prior read-back was still version dce3400b-2560-40e7-99fe-34bb6a3060a1 (16:58:18 UTC); exact-SHA build/deploy is pending.


## 26. Founder manual jurisdiction gate + fail-closed auto flag — 2026-11-29
**Code state on main:** implemented; **production state:** pending exact-SHA build/deploy.

- `getManualSendPreflightError()` now blocks manual Founder email unless `resolveFounderEmailPolicy()` returns `SEND_ALLOWED`. Block reasons distinguish `CONSENT_REQUIRED`, `OWNER_REVIEW` and `POLICY_UNKNOWN` (normalized unknown reason: `email_policy_unknown`).
- `resolveProspectContactability()` now mirrors the same gate through `manual_email_available=false`, preventing the UI from advertising a send that the API will reject.
- Tests cover US allowed; Canada blocked without lawful-basis/source/role evidence; documented Canada allowed; UK corporate allowed; UK unknown subscriber and unknown jurisdiction blocked.
- `isFounderAutoOutreachEnabled()` now recognizes only explicit `true`, `1` or `yes`; missing/empty/false values disable autonomous dispatch. Production binding was read as `FOUNDER_AUTO_OUTREACH=false` and was not changed.
- No outbound email was sent, replayed or retried during this QA pass. Existing suppression rows and historical dispatch records were not mutated.
- Exact main SHA: `a57151cf711bee9f733a2988efcd11150c30898f`. Cloudflare build is queued. Latest observed production deployment is Worker version #360 (`9e5a0b1f-617b-405d-a13f-dcb1c852ec3d`, 17:41 UTC); Cloudflare version metadata exposes no Git SHA, so it cannot be attributed to this main commit. The exact-SHA build/deploy remains required.
- This supersedes the earlier “manual owner attestation exception” section above: owner approval may bypass soft score/ICP and the autonomous daily campaign quota only; it cannot override jurisdiction, lawful-basis or consent requirements.

**Still open:** historical CPU-exhaustion burst from 2026-11-24 needs bounded synthetic reproduction; Resend↔D1 reconciliation remains incomplete. Sender Governor's delayed-vs-bounce classification is corrected in current main but awaits exact-SHA release verification. No bulk email or automatic outreach until the remaining items are resolved.


## 27. QA runtime recheck — 2026-11-29 18:09:47 UTC

### Exact-SHA deployment gate
- Current main SHA is 57d025644ee3515d3d002c0fee79fcba44bb2912. Cloudflare build 26d3bf67-80b2-41d3-a977-22e997b960ad is QUEUED and runs npm run verify:release. Active production deployment remains version 9e5a0b1f-617b-405d-a13f-dcb1c852ec3d at 100%; no exact-SHA deployment proof yet.
- Observability showed zero Radar error-level events in the latest 65-minute sample and zero in the last 24-hour error-level query. Historical five CPU-exhaustion 503s from 2026-11-24 remain a separate profiling task.

### Generated email subject regression fixed in main
- Commits 29e8bf1, 5f004a8 and 57d0256 correct the subject normalizer and queue path. normalizeGeneratedMessage strips repeated Re:/Fwd: prefixes case-insensitively, rejects an empty subject after normalization, and preserves WhatsApp's empty subject contract. The queue now normalizes the generated email before dispatch instead of throwing on a reply/forward prefix.
- TEST X now calls the actual normalizeGeneratedMessage function for Re:, Fwd:, repeated prefixes, regular subjects, prefix-only subjects and empty bodies. The exact-SHA release build is still pending; no dispatch was used as a smoke test.

### Outbound reconciliation and safety
- Four Founder dispatches on 2026-11-29 at 12:07 UTC reconcile across Resend and D1 as delivered. Authorization events are marked explicit_user_action and owner_manual_approval_asserted=true; policy breakdown is three CONSENT_REQUIRED and one POLICY_UNKNOWN. The older production version allowed these manual actions; current main now blocks non-SEND_ALLOWED. This is not a legal conclusion, but the production gate must deploy before any further Founder email. Do not retry those recipients.
- FOUNDER_AUTO_OUTREACH is absent from current Worker settings; current source defaults missing/empty to disabled. RADAR_OUTREACH_PAUSE and RESEND_WEBHOOK_SIGNING_SECRET are present. No autonomous outreach was enabled by this QA.
- P2 remains: checkSenderGovernor() counts status 'delayed' in the rolling bounce numerator, while the delivery_delayed event handler treats it as transient. Fix the query and add a test before relaxing the current cap.

### Tenant state
- Read-only D1 contains two tenant_config rows, both contract_version=0 / verification_state=UNKNOWN; tenant_refresh_log is empty; latest Tenant run is 2026-11-21; radar_bem_sync_state currently has Founder scope only. Five historical Tenant prospects are held for TRUST_STACK_UNAVAILABLE HTTP 530 / error 1016 (2026-11-05). Tenant E2E remains unverified.
- No D1 writes, outbound sends, retries, suppression changes or production dispatches were performed during this recheck.

## 28. Sender Governor and test-runner hardening — 2026-11-29 18:12 UTC

- Commit `aa090962dbc8e58aaefea1f5c73aeead5385d119` changes the 14-day numerator to count only `status='bounced'`; transient `delayed` remains a send attempt in the denominator but no longer counts as a hard bounce. This aligns the risk ratio with the webhook state machine.
- Commit `1ba5a871c2f4dbcbcc5ff8332b642cea15ef4746` moves the single `runTests()` invocation to the end of `src/test_radar.ts`. Before this, several Founder manual cadence/contactability tests appended after the runner were registered too late and never executed.
- Added a regression test with a D1 mock: 20 attempts, 0 hard bounces and delayed events must not throttle the sender. The test also asserts the SQL numerator is based only on `bounced`.
- Verified the test file now has exactly one runner invocation and it is at EOF. The release command includes `npm run test:radar`; the exact-SHA Cloudflare build is the validation gate.
- Current main SHA: `1ba5a871c2f4dbcbcc5ff8332b642cea15ef4746`. Cloudflare build `aaf30bf3-b518-4205-8dc6-92b1b4f62964` is QUEUED; previous builds remain queued/stopped. Production still serves version `9e5a0b1f-617b-405d-a13f-dcb1c852ec3d` at 100%.
- No live sender-governor state, D1 rows, outreach recipients, or provider events were changed. No email was sent.


## Superseding correction — manual Founder email safety gate (2026-11-29 19:05 UTC)
The earlier audit statements that `getManualSendPreflightError()` omits jurisdiction policy and that manual Founder email bypasses recipient cooldown/touch caps are stale. Current source verifies:
- `getManualSendPreflightError()` invokes `resolveFounderEmailPolicy()` and blocks `CONSENT_REQUIRED`, `OWNER_REVIEW`, `POLICY_UNKNOWN` and other non-`SEND_ALLOWED` statuses.
- `getFounderManualEmailEligibility()` delegates to `getFounderOutreachEligibility()`, which blocks pending dispatches, replied/terminal states, two-touch cap, explicit `cooldown_until`, sends younger than five days, and follow-ups older than 45 days.
- Regression tests cover these conditions and passed in exact-SHA build `2a23f31b-4896-415f-b8e4-982af7d9cc62` (custom suite all passed; Node 59/59).
- Deployed Radar version #361 has `FOUNDER_AUTO_OUTREACH=false`. No email was sent during this verification.
A stale inline comment near `getFounderManualEmailEligibility()` still claims manual bypasses jurisdiction review; it is documentation-in-code only and should be corrected in a future isolated cleanup. Do not weaken the working preflight.


## 33. Superseding active-version runtime check — 2026-11-29 19:20 UTC
- Cloudflare read-back: Radar deployment `b1fe6c4c-f3d9-4465-af06-b76c250ee352`, version #361 `074e298d-7f88-48ee-84a4-a18be3d1030e`, 100% traffic.
- Cloudflare Observability query over the previous 24 hours, filtered to this exact version, returned no warning/error events and no HTTP 5xx events. This supersedes the older-version warning sample above for current production status; it does not erase historical provider degradation.
- The visible Abstract API 401, BizData timeouts, London/Melbourne zero-discovery and skip-markSearched events belong to earlier version(s), not active #361. The zero-cache guard explicitly preserved market retry eligibility on infrastructure/ambiguous empty results.
- Exact-SHA code gate for `50db7091bede05952c5e3e306ec439d3796405bd` passed: custom Radar suite all passed, Node 59/59, TypeScript/Vite passed; version #361 is active. Deployment metadata alone does not expose Git SHA.
- Founder automation remains disabled and all manual Founder safety gates remain in force. No production writes, outreach, email, Telegram, WhatsApp, queue dispatch or D1 mutations were performed.

## 34. Superseding live Tenant / Resend state — 2026-11-29 20:00 UTC
- RADAR_DB read-only: tenant_config has 2 rows, both contract_version=0, verification_state=UNKNOWN, realm TENANT, no profile/location/source provenance. tenant_refresh_log has 0 rows. radar_bem_sync_state has Founder scope only. Tenant E2E is not certified.
- Queue last 7 days: 1,175 completed, 5 completed_source_degraded, 11 completed_zero_prospects. Source degradation remains distinct from true zero-prospect completion.
- Resend metrics 15–29 Nov: 58 sent, 39 delivered, 19 bounced (16 permanent, 3 transient), 20 delayed, no complaints or failed sends; bounce rate 32.76%. Recent exact seven-day window 14/14 delivered with zero bounce/delay/complaint/failure. D1 dispatch ledger independently reconciles 14 unique message IDs, all delivered.
- Webhook history: 85 events, all event delivery statuses success. No replay, send, retry or dispatch was triggered by QA.
- Active Radar #361 bindings verified: FOUNDER_AUTO_OUTREACH=false, GEMINI_PAID_TIER_CONFIRMED=false, GITHUB_ACTIONS_TOKEN empty.


## 2026-12-23 revalidation — Tenant opportunity scoring integrity

### Confirmed code defect
Three separate opportunity materialization paths (GET /api/opportunities auto-heal, batch opportunity generation, and scheduled post-discovery self-heal) and the shared upsert helper could synthesize buyer metrics from the strategic score. Examples included intent = 80% of strategic score, pain = 50/70% of score, ability-to-pay = 60, contactability = 70, timing/evidence = 50, freshness = 80, and expected value = strategic score × 25 or finalScore. This was not observed market evidence. A further `||` fallback in scoring-job projection overwrote a legitimate zero pain score and NULL expected_value. The scheduled self-heal queried all prospect realms despite global cron being Founder-only.

### Code correction committed to Radar main
- Added `src/opportunityProjection.ts`: project only an existing finite strategic score; absent dimension scores remain NULL; explicit numeric zeros remain zeros; expected_value of zero/missing becomes NULL; no strategic score means no projection.
- Added `tests/opportunityProjection.test.ts` (4 regression cases) and included it in `npm run test:radar`.
- `upsertOpportunity` now preserves NULL metrics, rejects mismatched tenant scope, uses a tenant+prospect guarded conflict update, and no longer destructively replaces rows in its schema-drift fallback.
- Batch generation and GET auto-heal use the shared projection. Scheduled self-heal is explicitly Founder-only and uses the same projection. Scoring-job writeback no longer substitutes dimension scores or expected value from strategic/final score.
- Security gate initially stopped SHA `11ce14a18ba02fcd3db25ba63fdae330558c7633` before TypeScript/tests because `postcss-selector-parser@6.1.5` was affected by GHSA-67xj-gfww-g738. Updated lockfile to `6.1.6` (integrity verified from npm package lock metadata); removed obsolete `cssesc` lock entry no longer required by 6.1.6. Advisory fixed version is 6.1.6. See https://github.com/advisories/GHSA-67xj-gfww-g738.

### Exact commits / validation status
- `11ce14a18ba02fcd3db25ba63fdae330558c7633` helper.
- `add6a532d016ffc02abefc4b515cc44b0b34dacc` regression tests.
- `ebb9fc8994922589cab0541b918c154e16b94778` Worker projection corrections.
- `e395d0347a86b30a427dd73e990c271242ffd866` tenant-scope guard and non-destructive conflict behavior.
- `9f6260c0941e8b71e338bee473d446eab4d04a09` package test script.
- `9c1306e800bfd4ad7836ca72fcb76575fb7f2f28` lockfile patch to postcss-selector-parser 6.1.6.
- Cloudflare exact-SHA release build `8632a761-57d3-4620-94e4-e8532f65c31e` for `9c1306e...` was queued/running at checkpoint. Prior stale build `ff15babd...` failed at npm audit before tests due 6.1.5; stale builds for intermediate SHAs were cancelled. No tests/build/deploy success is claimed yet.
- Cloudflare read-back before this change: Worker `bvelt-radar`, deployed version `338f84e4-24c9-4f51-bc14-d2b94e244bfc` at 100% traffic, deployment `57d9cf50-c70b-47da-9484-2ccd8666b4ed` (2026-12-06). New code is not confirmed deployed.
- No D1 writes, tenant profile creation, outreach, messages, billing or secret changes were performed.

### Residuals
- Existing historical zero-valued dimension columns may be ambiguous because migrations declared defaults of 0. The new projection preserves explicit stored zeros and does not fabricate new ones, but legacy default-zero records need a read-only audit against score_breakdown/signals/evidence before deciding whether each zero is a real computed value or an unassessed default. Do not bulk-null production data without per-record provenance.
- `calculateStrategicScores` remains a deterministic heuristic. It is not a calibrated probability model; ability-to-pay is a proxy, not verified financial capacity. UI/reporting must preserve these caveats until outcome-based calibration exists.
- E2E Tenant lifecycle, BEM acknowledgement/receipt/read-back and authenticated tenant isolation remain unproven. No deployment or end-to-end readiness claim until exact-SHA build and read-back complete.


## 2026-12-23 — RTA-001 exact-SHA build and production read-back
- Exact SHA `9c1306e800bfd4ad7836ca72fcb76575fb7f2f28` Cloudflare release build `8632a761-57d3-4620-94e4-e8532f65c31e` completed SUCCESS.
- `npm audit --audit-level=moderate`: 0 vulnerabilities after pinning transitive `postcss-selector-parser@6.1.6` in package-lock (GHSA-67xj-gfww-g738 remediation).
- `npm run lint`/TypeScript PASS; `src/test_radar.ts` custom suite **106/106 PASS**; Node tests **63/63 PASS**, including `tests/opportunityProjection.test.ts` four regression cases; production build PASS.
- Deployment read-back confirms Worker version `819a4920-ac94-4b36-aa4c-14278cf51640`, deployment `4686098f-b520-4502-9b63-4817e3c534fc`, 100% traffic. This replaces the prior 2026-12-06 deployed version checkpoint.
- No D1 data migration, bulk correction, queue enqueue, tenant signup, outreach, email, Telegram or other customer-side effect was performed. Code path changed only.
- Follow-up read-only audit required for historical zero-valued metric columns: legacy schema defaults of 0 may not distinguish computed zero from not-assessed default. Do not bulk-null historical records without provenance.
- E2E Tenant onboarding, authenticated isolation, BEM receipt/read-back, live discovery coverage/precision/recall and outcome calibration remain NOT_TESTED.


## 2026-12-23 follow-up — Tenant buyer signal semantics (RTA-001)
- Further code review found the Tenant scoring object itself explicitly wrote `intent_score = senal/15`, `pain_score=0`, `ability_to_pay_score=0`, `timing_score=0`, `signal_freshness_score=0`, and mapped strategic score to `commercial_value_band`. However `senal` is permits activity or a business-name hint, not purchase intent; pain/financial capacity/freshness are not measured; and strategic score is not commercial value.
- New `buildTenantOpportunityMetrics` helper makes buyer fit/contactability explicit, keeps intent/pain/ability/freshness/expected value UNKNOWN, calculates evidence coverage only when signals or a real website exist, and marks timing only for qualifying recent permit evidence. Tenant commercial value band stays `unknown`; decision state stays `identified` pending review.
- Name keyword now yields “potential B2B entity” rather than “recurring B2B client”; evidence summary says potential buyer candidate. The market signal remains in score_breakdown/why_now, not intent_score.
- Regression cases added for unknown intent/economics, permit timing, evidence unknown and commercial value unknown. Release build exact SHA `aa9d30b7ed03439e68391d65f04c0c0114aa4ec2` queued as build `9e39f4e3-5eac-4eae-a175-4a84b8a71487`; pending result.


## 2026-12-23 — Read-only production D1 audit of historical opportunity metrics
- Queried only aggregate counts and schema metadata; **0 rows written**. Current D1 contains 450 Founder opportunities and 36 Tenant opportunities for the one existing Tenant realm. Joined opportunity/prospect modes matched for all linked records; no Founder↔Tenant mode mismatch was observed in this aggregate. One Founder opportunity is orphaned (no matching prospect) with strategic score 50; do not delete without a separate trace.
- Tenant's 36 linked opportunities have no `signals_json.scoring_version`. Their `score_breakdown` reflects mixed historical formats; 12 opportunity rows have all buyer metrics/value zero, while 24 have some non-zero metric values. Because old writers could default these fields and there is no per-field scoring version/provenance, **none of the historical values are bulk-corrected**. The latest Worker now writes explicit UNKNOWN/NULL for unmeasured dimensions on future Tenant score jobs.
- Founder opportunity freshness is 100 for all 450 rows; linked prospect freshness is 100 for 430, 0 for 19 and NULL for 1. The mismatch suggests legacy defaults in some rows; no bulk-null performed. Founder has 33 expected_value=0 rows; several have linked prospect positive/zero/NULL values, so no blanket correction is safe.
- Tenant 36 rows comprise 18 Overpass, 11 Geoapify and 7 bootstrap-origin candidates; 31 prospects qualified, 8 identified, 7 hold and 1 disqualified (prospect table counts are independent of opportunity rows and may include unlinked prospects). The seven bootstrap rows have all-zero prospect metric fields and no scoring version; treat their buyer metrics as UNKNOWN pending provenance.
- Data audit confirms why the fix is code-first and why historical records require record-level provenance before remediation. No D1 updates, deletes, queue actions, tenant profile changes or outreach were performed.


## 2026-12-23 follow-up — Tenant route scope and evidence integrity
- Corrected earlier security suspicion: global Worker gate already blocks unauthenticated callers and Founder-only routes; the actual defect was missing Tenant-scoped route allowlisting for opportunities/missions/settings. Added exact tenant scope resolution to those handlers, scope-equal joins, and removed ownership mutation from GET. Founder-only suppression/seeds remain Founder-only; Resend webhook already verifies Svix signature.
- Tenant opportunity reads now suppress unversioned legacy metrics and expected values; new score jobs stamp `tenant_metrics_version=1`. Tenant ROI no longer sums legacy estimated values: pipeline EV is NULL/NOT_ASSESSED for Tenant. Founder modeled pipeline is labeled MODELED_ESTIMATE.
- Tenant market signal is not purchase intent; pain/ability/freshness/unobserved timing/expected value remain NULL. Candidate name matches are inferences, not observed buyer facts. Opportunity signal rows no longer use hardcoded confidence 0.85 or implicit freshness defaults for Tenant.
- Evidence breakdown helper separates public observations from buyer-segment/distance inferences. BEM handoff now sends `score_semantics=tenant_market_priority_heuristic`; Bvelt receiver is being updated to persist that semantic alongside the numeric score.
- Exact code SHA `90f29b9f1fc3fc83db0f6f4ec5b9cc58ff6d377a` Cloudflare build `08ae2b37-e69c-441c-8d08-58dba5adf178` queued; tests and deployment read-back pending.


## 2026-12-23 — Runtime integration binding metadata
- Cloudflare Worker settings expose configured binding names for Resend webhook signing secret, BEM Tenant ingest URL/key, Radar service key, Founder service key, D1, Queue, Geoapify, Groq and Gemini. Only binding names/types were inspected; secret values were not read.
- This confirms configuration presence, not successful webhook signature validation or Tenant→BEM ingestion. Current D1 Tenant realm observed in aggregate audit is `tenant_custom_01`, not a canonical `bvelt_*` ID; sender intentionally refuses to forward non-canonical realm IDs. No live BEM ingest was triggered.


## 2026-12-23 — Tenant scoring compile regression and repair (release gate OPEN)
- Cloudflare build `91e51aaa-3d0a-42f4-9fd7-6f5b6fa5cdc8` for SHA `4776dced5657e38df6c00174a32a432575ee6b05` reached `npm run verify:release` and failed at TypeScript: `src/worker.ts(7456,56)` and `(7457,100)`, TS2304 `tcRow` not found. `tcRow` was declared inside the Tenant branch but referenced later in the persisted narrative outside that block.
- Code repair: commit `f39b7806482d85e05a89ab9c3c6fc408ae083219` lifts the Tenant niche into a function-scope `tenantNiche` value, populates it from the tenant_config row, and uses that safe value for all later narrative references. It does not change Tenant/Founder data boundaries or prospect ownership.
- Regression: commit `462d31e94b180f899d4aac84da0b04b99f74518c` adds a test ensuring the persisted narrative uses `tenantNiche` and does not reference block-scoped `tcRow`.
- Cloudflare build `4829421c-2675-4c51-9ad8-42257f924746` targets exact main SHA `462d31e94b180f899d4aac84da0b04b99f74518c`. At this checkpoint it is RUNNING, but logs only show environment initialization, clone and dependency-cache restoration; `verify:release` has not yet emitted audit/lint/test/build results. Do not mark this SHA green.
- Deployed Worker read-back still shows deployment `40865fe0-ece3-44a4-9a3e-604bc00894e2`, version `cf563f10-adc7-4469-846d-2c0a5b22831a` at 100%. This is the pre-fix version. No deployment of `f39b780` or `462d31e` is confirmed.
- Release gate remains OPEN until build `4829421c` completes audit, TypeScript, full Radar test suite and build successfully, then Cloudflare deployment/read-back confirms the exact new version.


## 2026-12-26 — Reconciliación de main y runtime Cloudflare (read-only)

- Relectura de `AGENTS.md`: LocalFlowPro mantiene el plan maestro canónico; Radar no crea roadmap paralelo. Founder sigue siendo adquisición interna de profesionales; Tenant sigue buscando compradores para el profesional autenticado. Identidades, señales, scoring, presupuestos, consentimientos y acciones permanecen separados.
- Radar `main` actual: `9c45141dc44132531ca07157d06e1037d437b3c3`. No hay ejecución GitHub Actions `push` asociada a ese SHA; no se declara CI de main validado. 0 PR abiertas.
- Cloudflare architecture read-back 2026-12-26 13:53 UTC: Worker `bvelt-radar`, deployment `11488df4-f75b-4483-8041-018e8537b990`, version `439e7539-5eb1-4e9b-912a-7ea4421253e1`, 100% traffic. Binding D1/Queue/AI y schedule aparecen configurados en producción; metadata no expone Git SHA ni prueba el flujo de negocio E2E.
- No se realizó D1 write, migración, enqueue, tenant signup, dispatch, outreach, email, Telegram, WhatsApp, billing ni cambio de secreto. Founder auto-outreach continúa desactivado según la última verificación documentada; no se ejecutó ningún envío.
- E2E Tenant onboarding, aislamiento autenticado, descubrimiento con precisión/recall medidos, BEM receipt/read-back y calibración con outcomes permanecen NOT_TESTED/OPEN. La presencia de bindings no equivale a integración funcional.
- No se modificó código Radar en este checkpoint; no se desplegó una versión nueva. La versión activa coincide con el último read-back previo.
- Estado: PRs 0 / Worker ACTIVE / current-main CI NOT RUN / Tenant E2E OPEN / Founder automation DISABLED.
