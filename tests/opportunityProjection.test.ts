import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";

const workerSource = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
import { buildOpportunitySignalEvidence, buildTenantEvidenceBreakdown, buildTenantOpportunityMetrics, projectProspectOpportunity, sanitizeTenantOpportunityForResponse } from "../src/opportunityProjection";

describe("projectProspectOpportunity", () => {
  it("keeps absent buyer metrics unknown instead of deriving them from strategic score", () => {
    const projected = projectProspectOpportunity({ score: 67, expected_value: 0 });
    assert.ok(projected);
    assert.equal(projected.strategic_score, 67);
    assert.equal(projected.fit_score, null);
    assert.equal(projected.intent_score, null);
    assert.equal(projected.pain_score, null);
    assert.equal(projected.ability_to_pay_score, null);
    assert.equal(projected.contactability_score, null);
    assert.equal(projected.timing_score, null);
    assert.equal(projected.evidence_score, null);
    assert.equal(projected.signal_freshness_score, null);
    assert.equal(projected.expected_value, null);
  });

  it("preserves measured zero scores and a positive modeled value", () => {
    const projected = projectProspectOpportunity({
      score: 81,
      fit_score: 0,
      intent_score: 0,
      pain_score: 0,
      ability_to_pay_score: 42,
      contactability_score: 0,
      timing_score: 0,
      evidence_score: 75,
      signal_freshness_score: 90,
      expected_value: 1250,
      decision_state: "analyzing",
      why_now_json: "{\"observed_facts\":[]}",
    });
    assert.ok(projected);
    assert.equal(projected.fit_score, 0);
    assert.equal(projected.intent_score, 0);
    assert.equal(projected.pain_score, 0);
    assert.equal(projected.contactability_score, 0);
    assert.equal(projected.expected_value, 1250);
    assert.equal(projected.priority_tier, "high");
  });

  it("refuses to create a projection without a persisted strategic score", () => {
    assert.equal(projectProspectOpportunity({ fit_score: 99, expected_value: 5000 }), null);
    assert.equal(projectProspectOpportunity({ score: "not-a-number" }), null);
  });

  it("does not turn zero expected value into a monetary assertion", () => {
    const projected = projectProspectOpportunity({ score: 45, expected_value: 0 });
    assert.ok(projected);
    assert.equal(projected.expected_value, null);
  });
});


  it("does not backfill legacy Tenant metrics or expected value without a version marker", () => {
    const projected = projectProspectOpportunity({
      mode: "tenant",
      tenant_id: "tenant_custom_01",
      score: 88,
      fit_score: 90,
      intent_score: 80,
      pain_score: 70,
      ability_to_pay_score: 60,
      contactability_score: 75,
      timing_score: 100,
      evidence_score: 85,
      signal_freshness_score: 95,
      expected_value: 2200,
      decision_state: "actionable",
    });
    assert.ok(projected);
    assert.equal(projected.strategic_score, 88);
    assert.equal(projected.fit_score, null);
    assert.equal(projected.intent_score, null);
    assert.equal(projected.pain_score, null);
    assert.equal(projected.ability_to_pay_score, null);
    assert.equal(projected.contactability_score, null);
    assert.equal(projected.timing_score, null);
    assert.equal(projected.evidence_score, null);
    assert.equal(projected.signal_freshness_score, null);
    assert.equal(projected.expected_value, null);
    assert.equal(projected.decision_state, "identified");
    assert.match(String(projected.why_now_json), /tenant_metrics_version/);
  });

describe("buildTenantOpportunityMetrics", () => {
  it("keeps purchase intent, pain, ability to pay and freshness unknown", () => {
    const metrics = buildTenantOpportunityMetrics({
      strategicScore: 82,
      buyerFitPoints: 30,
      contactPoints: 15,
      observedEvidenceCount: 2,
      hasWebsite: true,
      hasRecentPermitEvidence: false,
    });
    assert.ok(metrics);
    assert.equal(metrics.fit_score, 75);
    assert.equal(metrics.contactability_score, 60);
    assert.equal(metrics.intent_score, null);
    assert.equal(metrics.pain_score, null);
    assert.equal(metrics.ability_to_pay_score, null);
    assert.equal(metrics.timing_score, null);
    assert.equal(metrics.signal_freshness_score, null);
    assert.equal(metrics.expected_value, null);
    assert.equal(metrics.evidence_score, 60);
    assert.equal(metrics.decision_state, "identified");
    assert.equal(metrics.commercial_value_band, "unknown");
  });

  it("records recent permit evidence as timing without converting it into purchase intent", () => {
    const metrics = buildTenantOpportunityMetrics({
      strategicScore: 65,
      buyerFitPoints: 20,
      contactPoints: 0,
      observedEvidenceCount: 1,
      hasWebsite: false,
      hasRecentPermitEvidence: true,
    });
    assert.ok(metrics);
    assert.equal(metrics.timing_score, 100);
    assert.equal(metrics.intent_score, null);
    assert.equal(metrics.pain_score, null);
    assert.equal(metrics.ability_to_pay_score, null);
    assert.equal(metrics.expected_value, null);
    assert.equal(metrics.priority_tier, "medium");
  });

  it("keeps evidence coverage unknown when no evidence or website was observed", () => {
    const metrics = buildTenantOpportunityMetrics({
      strategicScore: 45,
      buyerFitPoints: 0,
      contactPoints: 0,
      observedEvidenceCount: 0,
      hasWebsite: false,
      hasRecentPermitEvidence: false,
    });
    assert.ok(metrics);
    assert.equal(metrics.evidence_score, null);
    assert.equal(metrics.fit_score, 0);
    assert.equal(metrics.contactability_score, 0);
  });
});

describe("sanitizeTenantOpportunityForResponse", () => {
  it("hides unversioned legacy Tenant metrics and synthetic economic values", () => {
    const row = sanitizeTenantOpportunityForResponse({
      id: "opp_legacy",
      mode: "tenant",
      tenant_id: "tenant_a",
      strategic_score: 88,
      fit_score: 90,
      intent_score: 80,
      pain_score: 70,
      ability_to_pay_score: 60,
      contactability_score: 75,
      timing_score: 100,
      evidence_score: 85,
      signal_freshness_score: 95,
      expected_value: 2200,
      commercial_value_band: "premium",
      decision_state: "actionable",
      confidence_score: 85,
      score_breakdown: JSON.stringify({ icp_fit: 90, commercial: 80 }),
      pain_hypothesis_json: JSON.stringify({ mode: "tenant_buyer", icp_match: true }),
      why_now_json: JSON.stringify({ signals: ["active permits"] }),
    });
    assert.equal(row.strategic_score, 88);
    assert.equal(row.fit_score, null);
    assert.equal(row.intent_score, null);
    assert.equal(row.pain_score, null);
    assert.equal(row.ability_to_pay_score, null);
    assert.equal(row.contactability_score, null);
    assert.equal(row.timing_score, null);
    assert.equal(row.evidence_score, null);
    assert.equal(row.signal_freshness_score, null);
    assert.equal(row.expected_value, null);
    assert.equal(row.commercial_value_band, "unknown");
    assert.equal(row.confidence_score, null);
    assert.match(String(row.score_breakdown), /"status":"UNKNOWN"/);
    assert.match(String(row.pain_hypothesis_json), /"buyer_pain_status":"UNKNOWN"/);
    assert.equal(row.decision_state, "identified");
    assert.match(String(row.why_now_json), /tenant_metrics_version/);
  });

  it("preserves current versioned Tenant metrics and terminal outcome state", () => {
    const row = sanitizeTenantOpportunityForResponse({
      mode: "tenant",
      tenant_id: "tenant_a",
      fit_score: 75,
      intent_score: null,
      expected_value: null,
      decision_state: "closed_won",
      why_now_json: JSON.stringify({ tenant_metrics_version: 1 }),
    });
    assert.equal(row.fit_score, 75);
    assert.equal(row.decision_state, "closed_won");
  });

  it("does not alter Founder opportunity metrics", () => {
    const row = sanitizeTenantOpportunityForResponse({
      mode: "founder",
      tenant_id: "founder",
      fit_score: 70,
      expected_value: 1500,
      decision_state: "actionable",
    });
    assert.equal(row.fit_score, 70);
    assert.equal(row.expected_value, 1500);
  });
});

describe("buildTenantEvidenceBreakdown", () => {
  it("keeps public observations separate from buyer-segment and distance inferences", () => {
    const result = buildTenantEvidenceBreakdown({
      recentPermitCount: 4,
      hasContactForm: true,
      hasLeadCapture: false,
      hasQuoteRequest: true,
      hasMultipleAreas: false,
      hasValidatedEmail: true,
      hasPhone: true,
      hasWebsiteUrl: true,
      matchesBuyerSegment: true,
      distanceKm: 8.5,
    });
    assert.equal(result.observedFacts.length, 6);
    assert.equal(result.inferences.length, 2);
    assert.ok(result.observedFacts.some((fact) => fact.includes("permit records")));
    assert.ok(result.observedFacts.some((fact) => fact.includes("ownership is not independently verified")));
    assert.ok(result.observedFacts.some((fact) => fact.includes("reachability is not confirmed")));
    assert.ok(result.inferences.some((fact) => fact.includes("buyer segment")));
    assert.ok(result.inferences.some((fact) => fact.includes("derived from available coordinates")));
    assert.ok(!result.observedFacts.some((fact) => fact.includes("buyer segment")));
    assert.ok(!result.observedFacts.some((fact) => fact.includes("distance")));
  });

  it("does not claim any observations when none were supplied", () => {
    const result = buildTenantEvidenceBreakdown({
      recentPermitCount: 0,
      hasContactForm: false,
      hasLeadCapture: false,
      hasQuoteRequest: false,
      hasMultipleAreas: false,
      hasValidatedEmail: false,
      hasPhone: false,
      hasWebsiteUrl: false,
      matchesBuyerSegment: false,
      distanceKm: null,
    });
    assert.deepEqual(result, { observedFacts: [], inferences: [] });
  });
});

describe("Tenant buyer narrative safety", () => {
  it("does not label an unmatched entity as a buyer prospect or recommend outreach", () => {
    const summaryStart = workerSource.indexOf("evidenceSummary = matchesSegment");
    const summaryEnd = workerSource.indexOf("painHypothesis = {", summaryStart);
    assert.ok(summaryStart >= 0 && summaryEnd > summaryStart, "Tenant evidence summary branch exists");
    const summaryBranch = workerSource.slice(summaryStart, summaryEnd);
    assert.ok(summaryBranch.includes("matchesSegment"), "summary branches on tenant buyer-segment match");
    assert.match(summaryBranch, /Entidad detectada en/);
    const stratStart = workerSource.indexOf("const strat = isTenant");
    const whyNowStart = workerSource.indexOf("why_now: {", stratStart);
    const whyNowEnd = workerSource.indexOf("potential_economic_result", whyNowStart);
    assert.ok(stratStart >= 0 && whyNowEnd > whyNowStart, "Tenant why-now narrative exists");
    const whyNowBranch = workerSource.slice(whyNowStart, whyNowEnd);
    assert.match(whyNowBranch, /matchesSegment/);
    assert.match(whyNowBranch, /no iniciar outreach todavía/);
  });
});

describe("buildOpportunitySignalEvidence", () => {
  it("does not invent Tenant signal confidence or freshness", () => {
    const signal = buildOpportunitySignalEvidence({
      isTenant: true,
      fact: "A public permit record was found",
      freshnessScore: 100,
    });
    assert.equal(signal.signal_type, "tenant_observed_fact");
    assert.equal(signal.confidence, null);
    assert.equal(signal.freshness_score, null);
    assert.equal(signal.inferred_reasoning, null);
  });

  it("keeps Founder freshness only when a numeric value was supplied", () => {
    const signal = buildOpportunitySignalEvidence({
      isTenant: false,
      fact: "A public review signal was observed",
      freshnessScore: 72,
    });
    assert.equal(signal.signal_type, "observed_signal");
    assert.equal(signal.confidence, null);
    assert.equal(signal.freshness_score, 72);
  });
});

