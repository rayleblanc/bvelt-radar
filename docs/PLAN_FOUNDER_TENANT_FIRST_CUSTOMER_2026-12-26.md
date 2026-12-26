# Bvelt Radar — Founder/Tenant release checklist for first Bvelt customer

**Checkpoint:** 2026-12-26  
**State:** Runtime active; Founder/Tenant commercial acceptance NOT CERTIFIED.  
**Related canonical app plan:** LocalFlowPro `docs/RELEASE_GATES_FIRST_PAID_CUSTOMER_2026-12-26.md`.

## Runtime and repository checkpoint

- Radar main documentation checkpoint parent: `a4964f66db8144b37ab33fc00cbc5a6741106402`; current HEAD after this plan update: `ac2ef1e22c8ba53e403dd036e104a19f96819a3b`; 0 open PRs.
- Active Worker deployment: `11488df4-f75b-4483-8041-018e8537b990`; version `439e7539-5eb1-4e9b-912a-7ea4421253e1`; 100% traffic; 2026-12-23 14:19:48 UTC.
- Current main has only documentation commits after the deployed runtime code. No code deploy is required for the Open UI documentation update.
- Radar CI workflow intentionally runs on PR or `workflow_dispatch`, not on push to main. No workflow run is associated with current main SHA in this checkpoint. Do not claim exact-main CI PASS; latest runtime validation evidence remains the successful PR checks before merge.
- Founder auto-outreach: `false`. Paid Gemini tier confirmation: `false`. No live outreach, paid AI call or production ingest test was initiated.

## Non-negotiable product separation

- **Founder:** identifies professional businesses that may become Bvelt users.
- **Tenant:** helps an authenticated Bvelt professional find end customers.
- Separate identity, realm, result sets, scoring, actions, contact channels, budgets, permissions, audit trail and metrics. A Founder prospect is never a Tenant lead or customer.
- Market signal ≠ buyer intent; permit/POI presence ≠ verified demand; heuristic score ≠ measured outcome/revenue.

## Acceptance gates

| Order | Test | Pass condition | State |
|---:|---|---|---|
| R0-1 | Founder discovery freshness | Refresh mission/ranking; inspect evidence and stale signals; confirm candidate is actionable, not merely analyzing | NOT TESTED on current live cohort |
| R0-2 | Founder manual approval | Preflight verifies identity, business relevance, deliverable contact, suppression, cooldown, sender budget and message; owner explicitly approves each send | NOT TESTED end-to-end; auto-send remains OFF |
| R0-3 | Founder→BEM observation | Valid authenticated receipt and read-back; global Founder data only, no Tenant scope | NOT TESTED |
| R0-4 | Tenant auth contract | Valid Firebase identity resolves canonical Bvelt Tenant realm and ownership; unauthorized/missing identity denied | NOT TESTED end-to-end |
| R0-5 | Tenant discovery/value | Authenticated Tenant receives niche-consistent candidates, evidence and honest uncertainty; no Founder prospect leakage | NOT TESTED end-to-end |
| R0-6 | Tenant→BEM ingest | Canonical `bvelt_...` tenant ID, separate tenant endpoint/key, server receipt and read-back under same tenant/business | NOT TESTED |
| R0-7 | Queue/retry integrity | Idempotent enqueue, retry/backoff, DLQ, terminal run state and recovery are observable | Code-level tests exist; live end-to-end NOT TESTED |
| R0-8 | Outreach safety | Resend webhook signature, delivery reconciliation, suppression and pause switch verified with authorized test recipient | NOT TESTED end-to-end |

## Credential and data-flow risks

- Founder global ingest uses `BVELT_INGEST_URL` with legacy `RADAR_SERVICE_KEY` fallback; Bvelt receiver authenticates against its `RADAR_SERVICE_KEY`. Secret values and equality have not been read or verified.
- Tenant ingest remains separate: Radar `BVELT_TENANT_INGEST_URL/KEY` → Bvelt `RADAR_TENANT_INGEST_KEY`, with `X-Bvelt-Tenant-Id` and canonical tenant scope.
- `RADAR_SERVICE_KEY` currently serves both Bvelt→Radar service calls and Founder ingest fallback. A dedicated Founder-ingest credential requires a dual-key migration with receiver support and rollback plan; do not rotate or split ad hoc.
- Do not test ingest by writing production data. Use isolated D1 or a non-production receiver and validate receipt/read-back before enabling automation.

## Execution order

1. Refresh Founder mission and candidate evidence; choose one professional prospect for manual review, not automated send.
2. Prove Founder manual approval/preflight with a test recipient and no live outreach.
3. Prove Tenant auth + isolation using two controlled accounts.
4. Prove separate Founder and Tenant BEM receipts/read-backs in isolated storage.
5. Verify queue/DLQ and Resend signed webhook/reconciliation in test conditions.
6. Only after evidence is green, enable a manually approved first Founder acquisition cohort or first Tenant customer journey. Auto-outreach stays off until separately authorized.

Do not mark the Radar work complete merely because the Worker is deployed. Completion requires acceptance evidence for the specific Founder or Tenant flow.


## Product capability caveat

- Manual click-to-chat, where surfaced in UI, is a user handoff. It is not proof of Bvelt server-side WhatsApp delivery. Do not advertise automated email/WhatsApp or Founder auto-outreach while server routes and consent controls remain disabled.
- Keep the first Founder acquisition cohort manually reviewed. Keep Tenant discovery/CRM separate. Never use a successful deploy as evidence that a live send or BEM receipt succeeded.


### Documentation reconciliation
- Current Radar main after this plan update: `ac2ef1e22c8ba53e403dd036e104a19f96819a3b`; this commit contains only documentation, no runtime code. Active Worker version remains `439e7539` at 100%; no deploy required.
- No open PRs. No current-main CI run; workflow is PR/workflow_dispatch only.


### Final documentation checkpoint
- Radar main HEAD after the last docs-only reconciliation: `19646c24b79eb15b607310140f9466365a759932`. No Worker code or deployment changed; active version `439e7539` remains at 100%.
- 0 open PRs. Current-main CI remains unverified because the workflow requires PR or manual dispatch.
