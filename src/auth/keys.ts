import { hashKey, type KeyRecord } from "./context.js";

/**
 * Demo key registry. In production these records would come from a secrets
 * manager or database; only hashes are kept in memory either way.
 */
export const demoKeys: KeyRecord[] = [
  {
    keyHash: hashKey("demo-advisor-key"),
    principalId: "user_adv_01",
    tenantId: "tenant_northwind",
    role: "advisor",
    advisorId: "adv_01",
    scopes: ["clients:read", "portfolio:read"],
  },
  {
    keyHash: hashKey("demo-compliance-key"),
    principalId: "user_cmp_01",
    tenantId: "tenant_northwind",
    role: "compliance",
    scopes: ["clients:read", "portfolio:read", "pii:read"],
  },
  {
    keyHash: hashKey("demo-assistant-key"),
    principalId: "svc_assistant",
    tenantId: "tenant_bluepeak",
    role: "assistant",
    scopes: ["clients:read"],
  },
];
