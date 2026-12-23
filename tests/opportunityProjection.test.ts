import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTenantOpportunityMetrics, projectProspectOpportunity } from "../src/opportunityProjection";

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

