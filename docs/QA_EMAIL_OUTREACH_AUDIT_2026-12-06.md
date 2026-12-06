# Radar outbound email audit — 2026-12-06

**Scope:** read-only production diagnosis of the zero-outbound symptom shown in the Founder Telegram digest. No email was sent, no webhook replayed, no D1 rows changed, no secret read/rotated, and no deployment performed.

## Executive result

The primary blocker is a confirmed application-state deadlock, not a Resend transport outage:

1. With `FOUNDER_AUTO_OUTREACH=false`, the Worker intentionally prepares Founder drafts for manual approval and stores them with `prospects.status='queued'` (interactive approval path in `src/worker.ts`, around line 8071).
2. The same code's `evaluateFounderOutreachEligibility()` treats `queued` as `outreach_pending_or_held` (around line 11098).
3. Manual Founder dispatch calls `getFounderManualEmailEligibility()`, which delegates to `getFounderOutreachEligibility()`; absent an active idempotency reservation, a draft waiting for owner approval is still rejected solely because its prospect status is `queued`.
4. `src/test_radar.ts` explicitly asserts that a prospect with status `queued` is blocked (around line 870), so the regression is locked into the test suite.

This conflates **waiting for human approval** with **an actual in-flight/ambiguous provider dispatch**. The code already checks `outreach_idempotency` for `reserved`, `queued`, `scheduled`, and `provider_unknown`; the status-only `queued` block duplicates that protection and blocks the manual approval workflow.

## Production evidence (Cloudflare D1, read-only)

- Founder prospects updated 2026-12-03 through 2026-12-06: **169**.
- Those records include **76** with an email address; only **2** have `signals_json.is_email_validated=true`.
- **17** are `status='queued'` with an email; **15** of those have no `dispatch_status`.
- Hunter enrichment outcomes in the same recent window: **155** records with HTTP **429 / rate_limited**; **12** with `domain_unavailable`; only 2 without a recorded Hunter failure.
- `outreach_idempotency` currently contains 64 rows, all `status='sent'`; no active pending/reserved rows appeared in the aggregate read.
- The recent Founder queue is processing: 5,445 completed jobs, 1,165 completed-zero-prospect jobs, 11 completed-source-degraded jobs, and one historical failed discovery job from 2026-11-09. No current queued/running backlog appeared in the aggregate.

## Why the Telegram reason codes appear

- `outreach_pending_or_held`: directly explained by the `queued` state collision above; a queued manual-approval draft can be rejected even without an active idempotency reservation.
- `email_policy_owner_review`: country inferred as GB/UK but `recipient_type` is absent or not classified as corporate. The current policy deliberately requires review for unclassified UK subscriber types.
- `email_policy_consent_required`: Canada/Australia/New Zealand records do not carry the required documented basis plus public-source and role-relevance evidence. Do not bypass this.
- `email_policy_unknown`: country cannot be inferred from the current top-level country fields or the supported city suffixes. Example formats such as `Johannesburg, Gauteng` and `Cape Town, Western Cape` are not currently mapped by the resolver.
- US records whose city ends with a recognized state can pass the country gate, but still encounter the queued-state deadlock and all remaining sender, suppression, idempotency, cooldown, and owner-confirmation gates.

The current resolver's country inference is limited to US state abbreviations, Canadian province abbreviations, UK region names, and Australian state/territory abbreviations. It does not currently infer South Africa from Gauteng or Western Cape.

## Provider and deployment cross-check

- Resend API is reachable: latest account usage read returned **0/100 daily** and **0/3,000 monthly** emails; no quota exhaustion is indicated.
- Resend has an enabled webhook at `https://bvelt-radar.raybg.workers.dev/webhook/resend` for delivered/bounced/complained/delayed/failed/suppressed events.
- Prior QA evidence (2026-11-29) records `bvelt.app` verified for sending, with SPF/DKIM/MX verified and 39 bounce suppressions. Keep all bounce/complaint suppressions; do not clear them to force sends.
- Resend's latest listed `POST /emails` calls were on 2026-11-30 and were **Bvelt free-audit lead notifications to the owner**, not Founder prospect outreach.
- Radar `email_dispatch_logs` latest record is 2026-11-29 12:07 UTC (four delivered Founder emails that day); there are no later provider dispatch rows in D1.
- Current Worker deployment is still version `074e298d-7f88-48ee-84a4-a18be3d1030e` at 100% traffic, deployment `b1fe6c4c-f3d9-4465-af06-b76c250ee352`, created 2026-11-29 18:59 UTC.
- Current Worker bindings show `FOUNDER_AUTO_OUTREACH=false`, `RESEND_API_KEY` present as a secret binding, sender `Bvelt <bvelt@bvelt.app>`, and `SENDER_POSTAL_ADDRESS` present as a secret binding. Secret values were not read, so the completeness of the postal address remains unverified.
- Main branch at audit time: `8b0a0b39e3aecf51f9705aa1ee31ede6f33b9145`. No push-triggered workflow run was returned for this exact SHA. Latest visible Radar CI run was PR #92 run #905 and failed in both `test:radar` and sidecar dependency installation; PR #92 was closed unmerged. Do not treat that PR as a production fix.

## Additional acquisition-quality issue

The recent discovery set contains a noticeable mix of schools, hotels, restaurants, car rental, and accounting firms alongside target trades such as HVAC, appliance repair, plumbing, and painting. This is not automatically invalid, but it dilutes the first-customer pipeline for Bvelt's local-service-business ICP. Prioritize evidence-rich contractors and home-service operators; do not score generic institutions as strong Bvelt prospects without a specific revenue-recovery fit.

Hunter's 429 rate limiting is a separate enrichment-quality issue. It is not a Resend failure and does not consume the Hunter credit according to the stored `hunter_credit_consumed=false` metadata. Add backoff/cooldown and reduce repeated lookups; do not retry aggressively. Keep unverified addresses clearly marked and avoid bulk sends.

## Required correction and regression coverage

1. Change the eligibility model so `queued` by itself means **awaiting approval**, not **provider dispatch pending**.
2. Continue blocking actual pending/ambiguous reservations using `outreach_idempotency` rows (`reserved`, `queued`, `scheduled`, `provider_unknown`) and preserve `scheduled`, `provider_unknown`, `provider_required` status guards where appropriate.
3. Replace the current test that expects every `queued` prospect to be blocked with tests proving:
   - queued manual-approval draft with no active idempotency reservation can reach the remaining preflight gates;
   - queued prospect with active idempotency reservation is blocked;
   - provider-unknown/scheduled states remain blocked;
   - cooldown, two-touch cap, reply-stop, hard suppression, jurisdiction policy, owner confirmation, Trust-Stack, sender postal address, and circuit breaker remain enforced.
4. Add structured country + recipient-type + lawful-basis + evidence-source + role-relevance capture at discovery/enrichment. Missing evidence must remain a block; do not infer consent from a public email alone.
5. Add a country resolver for target markets only after jurisdiction policy is reviewed and tested. Do not convert `POLICY_UNKNOWN` into `SEND_ALLOWED` by fallback.
6. Add Hunter 429 backoff/circuit-breaker telemetry and improve ICP/category coherence before increasing discovery volume.
7. Consolidate Telegram rejection notifications into a per-run summary with counts and a small sample of reasons; retain full reason detail in D1/logs instead of flooding one chat message per prospect.
8. Verify the actual `SENDER_POSTAL_ADDRESS` secret is a complete, valid sender postal address before any real dispatch.
9. Run exact-SHA CI, deploy only after green, then perform one owner-approved, evidence-compliant manual test send to a controlled recipient. Confirm Resend acceptance and webhook/D1 delivery reconciliation before any prospect outreach.

## Safety decision

Do **not** enable `FOUNDER_AUTO_OUTREACH`, increase the sender cap, clear suppressions, bypass jurisdiction checks, or bulk-send to the current queued list. First correct the queued-state deadlock and the data/evidence gaps, then test one controlled dispatch. No production mutation was made during this audit.

## Implementation checkpoint — 2026-12-06

- Fix merged to `main`: `b896600bd13217a9321e0c3c4c0b3db5052a3225`.
- PR #94: https://github.com/rayleblanc/bvelt-radar/pull/94 (merged).
- `evaluateFounderOutreachEligibility()` no longer treats prospect-level `status='queued'` alone as proof of an active dispatch. It is now allowed to proceed to remaining preflight checks.
- Active D1 idempotency reservations remain independently blocking; `scheduled`, `provider_unknown`, and `provider_required` prospect states remain blocked.
- Regression test changed to cover queued approval drafts and scheduled state.
- Exact-head GitHub Actions run #907: `typescript-build` success (includes npm audit, build and test:radar); `sidecar-tests` success.
- Cloudflare Workers Builds PR preview check: success for exact head `6ec03024fedd7e59000a0281c63e70376aa48ed6`.
- Production deployment has **not** been observed: latest production deployment read still points to version `074e298d-7f88-48ee-84a4-a18be3d1030e`, deployment `b1fe6c4c-f3d9-4465-af06-b76c250ee352`, 100% traffic, created 2026-11-29. Do not describe this code as live until a new production deployment is verified.
- No prospect email was sent and no real recipient/suppression row was changed.
- Policy boundary remains unchanged: Founder manual action does not override consent/lawful-basis requirements, unknown jurisdiction, suppression, replies, cooldown, touch cap, sender readiness, circuit breaker, or idempotency. For UK owner review, capture factual corporate subscriber classification; for CA/AU/NZ, record applicable basis + public source + role relevance before dispatch.

## Owner-review UX checkpoint — 2026-12-06

- PR #95 merged: https://github.com/rayleblanc/bvelt-radar/pull/95
- Merge commit: `31b5f72697584606cdd3abb662f8586302a7a4bb`.
- Founder manual-review UI availability is now independent of jurisdiction classification: a valid listed email can remain selectable for explicit owner review, even when the policy resolver returns `OWNER_REVIEW`, `CONSENT_REQUIRED`, or `POLICY_UNKNOWN`.
- This is UI availability only. The server-side send preflight still rejects those policy states until the required recipient classification or lawful-basis evidence is recorded. Suppression, replies, cooldown and touch cap remain enforced.
- Telegram approval failures now return Spanish next-step guidance for missing lawful basis, unclassified UK recipient, and unknown jurisdiction; callback replies no longer display only opaque internal reason codes.
- Exact PR-head Actions run #909: TypeScript build, npm audit, Radar tests and sidecar tests passed. (Run details: https://github.com/rayleblanc/bvelt-radar/actions/runs/47709895170)
- No real prospect emails sent. No production deployment has been claimed.
