export type OpportunityProjection = {
  strategic_score: number;
  fit_score: number | null;
  intent_score: number | null;
  pain_score: number | null;
  ability_to_pay_score: number | null;
  contactability_score: number | null;
  timing_score: number | null;
  evidence_score: number | null;
  signal_freshness_score: number | null;
  expected_value: number | null;
  decision_state: string;
  why_now_json: string | null;
  priority_tier: "high" | "medium" | "low";
};

function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Projects an already-scored prospect into the Opportunity table without
 * manufacturing missing buyer metrics. A zero expected value is treated as
 * unavailable: it is not evidence of a zero-dollar opportunity.
 */
export function projectProspectOpportunity(prospect: Record<string, any>): OpportunityProjection | null {
  const strategic = finiteNumber(prospect.score) ?? finiteNumber(prospect.opportunity_score);
  if (strategic === null) return null;

  const boundedScore = Math.max(0, Math.min(100, Math.round(strategic)));
  const expectedValue = finiteNumber(prospect.expected_value);
  const decisionState = typeof prospect.decision_state === "string" && prospect.decision_state.trim()
    ? prospect.decision_state.trim()
    : "identified";
  const whyNow = typeof prospect.why_now_json === "string" && prospect.why_now_json.trim()
    ? prospect.why_now_json
    : null;

  return {
    strategic_score: boundedScore,
    fit_score: finiteNumber(prospect.fit_score),
    intent_score: finiteNumber(prospect.intent_score),
    pain_score: finiteNumber(prospect.pain_score),
    ability_to_pay_score: finiteNumber(prospect.ability_to_pay_score),
    contactability_score: finiteNumber(prospect.contactability_score),
    timing_score: finiteNumber(prospect.timing_score),
    evidence_score: finiteNumber(prospect.evidence_score),
    signal_freshness_score: finiteNumber(prospect.signal_freshness_score),
    expected_value: expectedValue !== null && expectedValue > 0 ? expectedValue : null,
    decision_state: decisionState,
    why_now_json: whyNow,
    priority_tier: boundedScore >= 80 ? "high" : boundedScore >= 55 ? "medium" : "low",
  };
}
