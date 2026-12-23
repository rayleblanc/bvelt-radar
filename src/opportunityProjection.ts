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
  const isTenant = String(prospect.mode || "").toLowerCase() === "tenant"
    || (typeof prospect.tenant_id === "string" && prospect.tenant_id.trim() !== "" && prospect.tenant_id.trim() !== "founder");
  const decisionState = typeof prospect.decision_state === "string" && prospect.decision_state.trim()
    ? prospect.decision_state.trim()
    : "identified";
  const whyNow = typeof prospect.why_now_json === "string" && prospect.why_now_json.trim()
    ? prospect.why_now_json
    : null;

  // Legacy Tenant expected values and dimension scores have no trustworthy metric-version marker.
  // Do not copy them during an auto-heal; a current score job writes the versioned Tenant projection.
  if (isTenant) {
    return {
      strategic_score: boundedScore,
      fit_score: null,
      intent_score: null,
      pain_score: null,
      ability_to_pay_score: null,
      contactability_score: null,
      timing_score: null,
      evidence_score: null,
      signal_freshness_score: null,
      expected_value: null,
      decision_state: "identified",
      why_now_json: JSON.stringify({ tenant_metrics_version: 0, status: "UNKNOWN", source: "legacy_projection" }),
      priority_tier: boundedScore >= 75 ? "high" : boundedScore >= 50 ? "medium" : "low",
    };
  }

  const expectedValue = finiteNumber(prospect.expected_value);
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
export type TenantOpportunityMetricInput = {
  strategicScore: unknown;
  buyerFitPoints: unknown;
  contactPoints: unknown;
  observedEvidenceCount: number;
  hasWebsite: boolean;
  hasRecentPermitEvidence: boolean;
};

/**
 * Tenant buyer discovery does not measure purchase intent, buyer pain,
 * financial capacity or general signal freshness. Keep those dimensions
 * UNKNOWN; the separate market-signal points stay in the explanation JSON.
 */
export type TenantOpportunityMetrics = OpportunityProjection & { commercial_value_band: "unknown" };

export function buildTenantOpportunityMetrics(input: TenantOpportunityMetricInput): TenantOpportunityMetrics | null {
  const strategic = finiteNumber(input.strategicScore);
  if (strategic === null) return null;
  const boundedScore = Math.max(0, Math.min(100, Math.round(strategic)));
  const buyerFitPoints = finiteNumber(input.buyerFitPoints) ?? 0;
  const contactPoints = finiteNumber(input.contactPoints) ?? 0;
  const evidenceCount = Number.isFinite(input.observedEvidenceCount)
    ? Math.max(0, Math.floor(input.observedEvidenceCount))
    : 0;
  const evidenceScore = evidenceCount > 0 || input.hasWebsite
    ? Math.min(100, evidenceCount * 20 + (input.hasWebsite ? 20 : 0))
    : null;

  return {
    strategic_score: boundedScore,
    fit_score: Math.max(0, Math.min(100, Math.round((buyerFitPoints / 40) * 100))),
    intent_score: null,
    pain_score: null,
    ability_to_pay_score: null,
    contactability_score: Math.max(0, Math.min(100, Math.round((contactPoints / 25) * 100))),
    timing_score: input.hasRecentPermitEvidence ? 100 : null,
    evidence_score: evidenceScore,
    signal_freshness_score: null,
    expected_value: null,
    decision_state: "identified",
    why_now_json: null,
    priority_tier: boundedScore >= 75 ? "high" : boundedScore >= 50 ? "medium" : "low",
    commercial_value_band: "unknown",
  };
}
/**
 * Legacy Tenant opportunities were written before per-field metric versioning.
 * Keep strategic priority visible, but suppress unversioned buyer/economic metrics
 * in API responses until a current score job writes tenant_metrics_version=1.
 */
export function sanitizeTenantOpportunityForResponse<T extends Record<string, any>>(row: T): T {
  const isTenant = String(row.mode || "").toLowerCase() === "tenant"
    || (typeof row.tenant_id === "string" && row.tenant_id.trim() !== "" && row.tenant_id.trim() !== "founder");
  if (!isTenant) return row;

  let metadata: Record<string, any> = {};
  try {
    const parsed = typeof row.why_now_json === "string" ? JSON.parse(row.why_now_json) : row.why_now_json;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) metadata = parsed;
  } catch {
    metadata = {};
  }
  if (Number(metadata.tenant_metrics_version) === 1) return row;

  const terminalStates = new Set(["closed_won", "closed_discarded", "actionable_replied", "in_demo", "dispatched"]);
  const nextDecisionState = terminalStates.has(String(row.decision_state || "")) ? row.decision_state : "identified";
  const sanitized: Record<string, any> = {
    ...row,
    fit_score: null,
    intent_score: null,
    pain_score: null,
    ability_to_pay_score: null,
    contactability_score: null,
    timing_score: null,
    evidence_score: null,
    signal_freshness_score: null,
    expected_value: null,
    commercial_value_band: "unknown",
    confidence_score: null,
    decision_state: nextDecisionState,
    why_now_json: JSON.stringify({
      ...metadata,
      tenant_metrics_version: 0,
      metrics_status: "UNKNOWN",
      score_semantics: "tenant_market_priority_heuristic",
      legacy_signal_tags_unverified: Array.isArray(metadata.signals),
      buyer_intent_status: "UNKNOWN",
      buyer_pain_status: "UNKNOWN",
      ability_to_pay_status: "UNKNOWN",
      expected_value_status: "UNKNOWN"
    })
  };
  if ("score_breakdown" in row) {
    sanitized.score_breakdown = JSON.stringify({
      tenant_metrics_version: 0,
      status: "UNKNOWN",
      score_semantics: "tenant_market_priority_heuristic"
    });
  }
  if ("pain_hypothesis_json" in row) {
    sanitized.pain_hypothesis_json = JSON.stringify({
      mode: "tenant_buyer",
      buyer_fit_status: "UNVERIFIED",
      buyer_intent_status: "UNKNOWN",
      buyer_pain_status: "UNKNOWN",
      ability_to_pay_status: "UNKNOWN"
    });
  }
  return sanitized as T;
}
export type TenantEvidenceBreakdownInput = {
  recentPermitCount: number;
  hasContactForm: boolean;
  hasLeadCapture: boolean;
  hasQuoteRequest: boolean;
  hasMultipleAreas: boolean;
  hasValidatedEmail: boolean;
  hasPhone: boolean;
  hasWebsiteUrl: boolean;
  matchesBuyerSegment: boolean;
  distanceKm: number | null;
};

/** Keep source observations separate from entity-name and distance inferences. */
export function buildTenantEvidenceBreakdown(input: TenantEvidenceBreakdownInput): {
  observedFacts: string[];
  inferences: string[];
} {
  const observedFacts: string[] = [];
  const inferences: string[] = [];
  if (Number.isFinite(input.recentPermitCount) && input.recentPermitCount >= 3) {
    observedFacts.push(`${Math.floor(input.recentPermitCount)} public permit records were found in the last 90 days`);
  }
  if (input.hasContactForm) observedFacts.push("A public website contact form was detected");
  if (input.hasLeadCapture) observedFacts.push("A public website lead-capture element was detected");
  if (input.hasQuoteRequest) observedFacts.push("A public website quote/estimate request signal was detected");
  if (input.hasMultipleAreas) observedFacts.push("The public website lists multiple service areas");
  if (input.hasValidatedEmail) observedFacts.push("A direct email address passed the configured validation check");
  if (input.hasPhone) observedFacts.push("A phone number is listed in the candidate record; ownership is not independently verified");
  if (input.hasWebsiteUrl) observedFacts.push("A website URL is present in the candidate record; reachability is not confirmed");
  if (input.matchesBuyerSegment) inferences.push("The entity name/trade resembles the configured buyer segment; buyer role and relationship are unverified");
  if (input.distanceKm !== null && Number.isFinite(input.distanceKm)) {
    inferences.push(`Approximate distance of ${input.distanceKm} km is derived from available coordinates`);
  }
  return { observedFacts, inferences };
}
export function buildOpportunitySignalEvidence(input: {
  isTenant: boolean;
  fact: string;
  freshnessScore?: unknown;
}): {
  signal_type: "tenant_observed_fact" | "observed_signal";
  observed_evidence: string;
  inferred_reasoning: null;
  confidence: null;
  freshness_score: number | null;
} {
  return {
    signal_type: input.isTenant ? "tenant_observed_fact" : "observed_signal",
    observed_evidence: String(input.fact || "").slice(0, 500),
    inferred_reasoning: null,
    confidence: null,
    freshness_score: input.isTenant ? null : finiteNumber(input.freshnessScore),
  };
}

