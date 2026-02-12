export const queryKeys = {
  tenants: {
    all: ["tenants"] as const,
    members: (tenantId: string) => ["tenants", tenantId, "members"] as const,
  },
  workflows: {
    all: (tenantId: string) => ["workflows", tenantId] as const,
    detail: (tenantId: string, id: string) => ["workflows", tenantId, id] as const,
    versions: (tenantId: string, id: string) => ["workflows", tenantId, id, "versions"] as const,
  },
  items: {
    all: (tenantId: string) => ["items", tenantId] as const,
    list: (tenantId: string, filters: Record<string, unknown>) => ["items", tenantId, "list", filters] as const,
    detail: (tenantId: string, id: string) => ["items", tenantId, id] as const,
    transitions: (tenantId: string, id: string) => ["items", tenantId, id, "transitions"] as const,
    approvals: (tenantId: string, id: string) => ["items", tenantId, id, "approvals"] as const,
    audit: (tenantId: string, id: string) => ["items", tenantId, id, "audit"] as const,
    myItems: (filters: Record<string, unknown>) => ["items", "cross-tenant", "list", filters] as const,
  },
  audit: {
    all: (tenantId: string) => ["audit", tenantId] as const,
    list: (tenantId: string, filters: Record<string, unknown>) => ["audit", tenantId, "list", filters] as const,
  },
  sla: {
    rules: (tenantId: string) => ["sla-rules", tenantId] as const,
    ruleDetail: (tenantId: string, id: string) => ["sla-rules", tenantId, id] as const,
    breaches: (tenantId: string) => ["sla-breaches", tenantId] as const,
  },
  delegations: {
    given: (tenantId: string) => ["delegations", tenantId, "given"] as const,
    received: (tenantId: string) => ["delegations", tenantId, "received"] as const,
  },
};
