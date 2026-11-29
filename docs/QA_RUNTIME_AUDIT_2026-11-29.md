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
