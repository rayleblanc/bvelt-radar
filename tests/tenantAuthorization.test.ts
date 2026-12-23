import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveTenantScope } from "../src/tenantAuthorization";

describe("resolveTenantScope", () => {
  it("rejects unauthenticated callers even when they request Founder", () => {
    const result = resolveTenantScope({ authorized: false, tenantId: null, canAccessTenant: () => false }, "founder");
    assert.deepEqual(result, { ok: false, status: 401, error: "unauthorized" });
  });

  it("defaults to the authenticated tenant and rejects another tenant", () => {
    const auth = { authorized: true, tenantId: "tenant_a", canAccessTenant: (id: string | null | undefined) => id === "tenant_a" };
    assert.deepEqual(resolveTenantScope(auth), { ok: true, tenantId: "tenant_a" });
    assert.deepEqual(resolveTenantScope(auth, "tenant_b"), { ok: false, status: 403, error: "tenant_scope_forbidden" });
  });

  it("allows Founder authority to access an explicitly requested tenant", () => {
    const auth = { authorized: true, tenantId: "founder", canAccessTenant: (id: string | null | undefined) => Boolean(id) };
    assert.deepEqual(resolveTenantScope(auth, "tenant_a"), { ok: true, tenantId: "tenant_a" });
  });

  it("requires a scope when an authenticated principal has no tenant identity", () => {
    const auth = { authorized: true, tenantId: null, canAccessTenant: (id: string | null | undefined) => Boolean(id) };
    assert.deepEqual(resolveTenantScope(auth), { ok: false, status: 400, error: "tenant_id_required" });
  });
});
