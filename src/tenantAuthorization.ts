export type TenantAuthorizationLike = {
  authorized: boolean;
  tenantId: string | null;
  canAccessTenant: (targetTenantId: string | null | undefined) => boolean;
};

export type TenantScopeResult =
  | { ok: true; tenantId: string }
  | { ok: false; status: 400 | 401 | 403; error: "tenant_id_required" | "unauthorized" | "tenant_scope_forbidden" };

/**
 * Resolve a caller-owned tenant scope. A query/body tenant_id is never trusted
 * until canAccessTenant confirms it belongs to the authenticated principal.
 */
export function resolveTenantScope(
  auth: TenantAuthorizationLike,
  requestedTenantId?: unknown,
): TenantScopeResult {
  if (!auth?.authorized) return { ok: false, status: 401, error: "unauthorized" };
  const requested = requestedTenantId == null ? "" : String(requestedTenantId).trim();
  const tenantId = requested || String(auth.tenantId || "").trim();
  if (!tenantId) return { ok: false, status: 400, error: "tenant_id_required" };
  if (!auth.canAccessTenant(tenantId)) return { ok: false, status: 403, error: "tenant_scope_forbidden" };
  return { ok: true, tenantId };
}
/** Routes whose handlers perform exact caller-tenant authorization themselves. */
export function isTenantOpportunityRoute(method: unknown, path: unknown): boolean {
  const verb = String(method || "").toUpperCase();
  const pathname = String(path || "");
  if (verb === "GET") {
    return [
      "/opportunities", "/api/opportunities",
      "/missions", "/api/missions",
      "/api/settings", "/radar_settings", "/api/radar-settings"
    ].includes(pathname)
      || pathname.startsWith("/opportunities/")
      || pathname.startsWith("/api/opportunities/");
  }
  if (verb === "POST") {
    return [
      "/opportunities/backfill", "/api/opportunities/backfill",
      "/missions", "/api/missions",
      "/api/settings", "/radar_settings", "/api/radar-settings"
    ].includes(pathname);
  }
  return false;
}

