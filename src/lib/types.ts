export interface User {
  id: string;
  email: string;
  displayName: string;
}

export interface AuthResponse {
  data: {
    user: User;
    accessToken: string;
    refreshToken: string;
  };
}

export type TenantRole = "ADMIN" | "MEMBER" | "APPROVER";

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
  memberships: { role: TenantRole }[];
}

export interface TenantMember {
  id: string;
  userId: string;
  tenantId: string;
  role: TenantRole;
  createdAt: string;
  updatedAt: string;
  user: { id: string; email: string; displayName: string };
}

export interface WorkflowState {
  id: string;
  name: string;
  stateType: "INITIAL" | "INTERMEDIATE" | "TERMINAL";
  position: number;
}

export interface WorkflowTransition {
  id: string;
  name: string;
  fromStateId: string;
  toStateId: string;
  rejectToStateId: string | null;
  requiresApproval: boolean;
  approvalStrategy: "SINGLE" | "ALL" | "QUORUM" | null;
  approvalQuorum: number | null;
  allowedRoles: TenantRole[];
  fromState?: WorkflowState;
  toState?: WorkflowState;
  rejectToState?: WorkflowState | null;
}

export interface Workflow {
  id: string;
  name: string;
  groupId: string;
  version: number;
  isActive: boolean;
  states: WorkflowState[];
  transitions: WorkflowTransition[];
  createdAt: string;
  updatedAt: string;
}

export interface Item {
  id: string;
  title: string;
  description: string;
  version: number;
  workflowId: string;
  currentStateId: string;
  tenantId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  currentState?: WorkflowState;
  workflow?: { id: string; name: string; version: number };
  creator?: { id: string; displayName: string; email: string };
  availableTransitions?: WorkflowTransition[];
  tenant?: { id: string; name: string; slug: string };
}

export interface ApprovalAssignee {
  id: string;
  userId: string;
  user: { id: string; displayName: string; email: string };
}

export interface ApprovalRequest {
  id: string;
  itemId: string;
  transitionId: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "CONSUMED";
  createdAt: string;
  resolvedAt: string | null;
  transition?: WorkflowTransition;
  votes: ApprovalVote[];
  assignees?: ApprovalAssignee[];
}

export interface ApprovalVote {
  id: string;
  userId: string;
  decision: "APPROVED" | "REJECTED";
  comment: string | null;
  createdAt: string;
  delegatedFrom: string | null;
  voter?: { id: string; displayName: string; email: string };
  delegator?: { id: string; displayName: string; email: string } | null;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  entityType: string;
  entityId: string;
  action: string;
  actorId: string;
  oldValue: unknown;
  newValue: unknown;
  metadata: unknown;
  createdAt: string;
  actor?: { id: string; displayName: string; email: string };
}

export interface ApprovalDelegation {
  id: string;
  tenantId: string;
  delegatorId: string;
  delegateId: string;
  workflowId: string | null;
  validFrom: string;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
  delegator?: { id: string; displayName: string; email: string };
  delegate?: { id: string; displayName: string; email: string };
  workflow?: { id: string; name: string } | null;
}

export interface SlaRule {
  id: string;
  tenantId: string;
  workflowId: string | null;
  stateId: string | null;
  maxDurationMs: number;
  escalationAction: { type: string; metadata: { transitionId: string } } | null;
  createdAt: string;
  workflow?: { id: string; name: string } | null;
  state?: { id: string; name: string } | null;
}

export interface SlaBreach {
  id: string;
  slaRuleId: string;
  itemId: string;
  breachedAt: string;
  resolved: boolean;
  slaRule?: {
    maxDurationMs: number;
    workflowId: string | null;
    stateId: string | null;
    escalationAction: unknown;
  };
  item?: { id: string; title: string };
  currentState?: { name: string; stateType: string } | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    requestId: string;
    pagination?: {
      cursor: string | null;
      hasMore: boolean;
    };
  };
}

export interface SingleResponse<T> {
  data: T;
  meta: {
    requestId: string;
  };
}

export interface ListResponse<T> {
  data: T[];
  meta: {
    requestId: string;
  };
}
