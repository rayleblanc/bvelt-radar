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


## 13. P0 — Resend webhook signature helper exists but is not wired into the active Worker

### RADAR-QA-011 — public webhook accepts provider-shaped JSON without Svix verification
**Severity:** P0 — production data-integrity/security gate.
**Evidence:**
- Active route `POST /webhook/resend` in `src/worker.ts` reads `request.text()`, parses JSON and immediately processes provider events. The route reads `svix-id` only as an event ID; it does not read/verify `svix-timestamp` or `svix-signature`.
- Repository search of the active `src/worker.ts` found no references to `verifySvixWebhookSignature`, `RESEND_WEBHOOK_SIGNING_SECRET`, `RESEND_WEBHOOK_SECRET`, `svix-signature` or `svix-timestamp`.
- The helper `src/resendWebhookSecurity.ts::verifySvixWebhookSignature` exists and its unit test validates exact raw-body HMAC and timestamp tolerance, but the active Worker does not import or call it.
- Cloudflare Radar settings contain `RESEND_WEBHOOK_SIGNING_SECRET` as a secret binding, but the active Worker does not use it. `RESEND_API_KEY` is also present. Secret values were not read.
- Resend webhook is enabled and points to the Radar Worker. Its recent event delivery attempts all returned success; this only proves the endpoint returned 2xx, not that it authenticated the provider.
- The handler maps inbound `email.received` events to `replied` using the supplied `data.from` and can fall back to the supplied subject when the Resend API fetch fails. It then records the event against a dispatch receipt selected by recipient email. Without signature verification, a caller who knows a prospect email can forge a provider-shaped reply event and poison CRM state. Delivery events can likewise be forged if a valid provider message ID is known.
- `tests/resendWebhookSecurity.test.ts` tests the helper in isolation and checks tenant-scoped receipt mapping, but does not assert that the active `/webhook/resend` route rejects missing/invalid/stale signatures. This is why the helper tests do not protect the runtime.

**Required fix before any production acceptance:** verify the exact raw body with `verifySvixWebhookSignature(rawText, request.headers, env.RESEND_WEBHOOK_SIGNING_SECRET)` before JSON parsing or any side effect; return 401/400 on failure; make the signature guard mandatory for `/webhook/resend` only, and keep other providers behind their own authenticated/signature checks. Add route-level tests for valid, missing, invalid, tampered-body and stale-timestamp signatures. No test event should be posted to production.


## 14. P0 — legacy event routes are public write endpoints without tenant authentication

### RADAR-QA-012 — unauthenticated event API can mutate prospect state by ID/email
**Severity:** P0 — cross-tenant data-integrity/authentication gate.
**Evidence:**
- The active Worker groups `POST /api/events`, `/events`, `/api/reply`, `/webhook/events`, `/webhook/resend` and `/webhook/brevo` in one route branch. The branch parses JSON and calls `handleProspectEvent` without a Firebase ID-token guard or provider signature check for the generic paths.
- For `provider_source !== "resend"`, `handleProspectEvent` loads a prospect with `SELECT * FROM prospects WHERE id = ?` or by email, without tenant scope or owner identity.
- The event body controls `event_type` and `content`; supported classifications can update status/outcome, create events, change cooldown/suppression state and send Telegram notifications for some event types.
- The Resend path does use tenant-scoped dispatch receipts, but the missing Svix signature allows forged provider events to reach that mapping.
- The repository has a legacy `server.ts` handler for generic event paths, but the active `worker.ts` route remains exposed. No production mutation was attempted.

**Required fix:** remove/deprecate unused generic event aliases or require Firebase auth and verify owner/tenant before resolving prospect IDs; provider-specific webhook routes must verify their own signature and bind events to dispatch receipts. Never let a public body choose a prospect ID and write across tenants. Add negative route tests for missing auth, wrong tenant, forged provider events and valid owner-scoped events.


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
