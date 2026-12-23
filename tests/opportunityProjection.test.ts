import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { projectProspectOpportunity } from "../src/opportunityProjection";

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
