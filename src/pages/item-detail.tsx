import { useState } from "react";
import { useParams, useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { useAuth } from "@/lib/auth-context";
import { api, ApiRequestError, uuid } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type {
  Item,
  ApprovalRequest,
  AuditLog,
  WorkflowTransition,
  TenantMember,
  SingleResponse,
  ListResponse,
  PaginatedResponse,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

export default function ItemDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { tenantId } = useTenant();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [voteComment, setVoteComment] = useState("");
  const [voteDialogOpen, setVoteDialogOpen] = useState(false);
  const [selectedApproval, setSelectedApproval] = useState<ApprovalRequest | null>(null);
  const [voteDecision, setVoteDecision] = useState<"APPROVED" | "REJECTED">("APPROVED");
  const [assigneeDialogOpen, setAssigneeDialogOpen] = useState(false);
  const [selectedTransitionId, setSelectedTransitionId] = useState<string | null>(null);
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);

  const itemId = id as string;

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: queryKeys.items.detail(tenantId!, itemId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.items.approvals(tenantId!, itemId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.items.audit(tenantId!, itemId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.items.all(tenantId!) });
  }

  const { data: itemData, isLoading, error: itemError } = useQuery({
    queryKey: queryKeys.items.detail(tenantId!, itemId),
    queryFn: () =>
      api<SingleResponse<Item>>(`/items/${itemId}`, { tenantId: tenantId! }),
    enabled: !!tenantId && !!itemId,
    retry: (failureCount, error) => {
      if (error instanceof ApiRequestError && (error.status === 403 || error.status === 404)) return false;
      return failureCount < 2;
    },
  });

  const itemLoaded = !!itemData?.data;

  const { data: approvalsData } = useQuery({
    queryKey: queryKeys.items.approvals(tenantId!, itemId),
    queryFn: () =>
      api<ListResponse<ApprovalRequest>>(
        `/items/${itemId}/approval-requests`,
        { tenantId: tenantId! },
      ),
    enabled: !!tenantId && !!itemId && itemLoaded,
  });

  const { data: auditData } = useQuery({
    queryKey: queryKeys.items.audit(tenantId!, itemId),
    queryFn: () =>
      api<PaginatedResponse<AuditLog>>(`/items/${itemId}/audit-logs`, {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId && !!itemId && itemLoaded,
  });

  const { data: membersData } = useQuery({
    queryKey: queryKeys.tenants.members(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<TenantMember>>(
        `/tenants/${tenantId}/members?limit=100`,
        { tenantId: tenantId! },
      ),
    enabled: !!tenantId && assigneeDialogOpen,
  });

  const transitionMutation = useMutation({
    mutationFn: (body: { transitionId: string; version: number }) =>
      api(`/items/${itemId}/transitions`, {
        method: "POST",
        body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      invalidateAll();
      toast.success("Transition executed");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const requestApprovalMutation = useMutation({
    mutationFn: (body: { transitionId: string; assigneeIds: string[] }) =>
      api(`/items/${itemId}/approval-requests`, {
        method: "POST",
        body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      invalidateAll();
      setAssigneeDialogOpen(false);
      setSelectedAssigneeIds([]);
      setSelectedTransitionId(null);
      toast.success("Approval requested");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const voteMutation = useMutation({
    mutationFn: (body: {
      approvalRequestId: string;
      decision: "APPROVED" | "REJECTED";
      comment?: string;
    }) =>
      api(`/approval-requests/${body.approvalRequestId}/vote`, {
        method: "POST",
        body: { decision: body.decision, comment: body.comment || undefined },
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      setVoteDialogOpen(false);
      setVoteComment("");
      toast.success("Vote submitted");
      // After voting the approval may resolve, causing the APPROVER to lose
      // access to this item. Invalidate the list and try to refresh the detail;
      // if the detail fetch 403s, the error handler will show a message.
      invalidateAll();
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const item = itemData?.data;
  const approvals = approvalsData?.data ?? [];
  const audits = auditData?.data ?? [];
  const approverMembers = (membersData?.data ?? []).filter(
    (m) => m.role === "APPROVER" || m.role === "ADMIN",
  );

  if (isLoading) return <p className="text-muted-foreground p-4">Loading...</p>;
  if (itemError instanceof ApiRequestError && itemError.status === 403) {
    return (
      <div className="space-y-4 p-4">
        <p className="text-muted-foreground">You do not have access to this item. You may only view items with pending approvals assigned to you.</p>
        <Button variant="outline" onClick={() => navigate("/items")}>Back to Items</Button>
      </div>
    );
  }
  if (!item) return <p className="text-muted-foreground p-4">Item not found</p>;

  function openAssigneeDialog(transitionId: string) {
    setSelectedTransitionId(transitionId);
    setSelectedAssigneeIds([]);
    setAssigneeDialogOpen(true);
  }

  function toggleAssignee(userId: string) {
    setSelectedAssigneeIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  }

  function handleTransition(t: WorkflowTransition) {
    if (t.requiresApproval) {
      const approved = approvals.find(
        (a) => a.transitionId === t.id && a.status === "APPROVED",
      );
      if (approved) {
        transitionMutation.mutate({
          transitionId: t.id,
          version: item!.version,
        });
      } else {
        const pending = approvals.find(
          (a) => a.transitionId === t.id && a.status === "PENDING",
        );
        if (!pending) {
          openAssigneeDialog(t.id);
        }
      }
    } else {
      transitionMutation.mutate({
        transitionId: t.id,
        version: item!.version,
      });
    }
  }

  function openVoteDialog(
    approval: ApprovalRequest,
    decision: "APPROVED" | "REJECTED",
  ) {
    setSelectedApproval(approval);
    setVoteDecision(decision);
    setVoteDialogOpen(true);
  }

  function hasVoted(approval: ApprovalRequest) {
    // User voted directly
    if (approval.votes.some((v) => v.userId === user?.id)) return true;
    // A delegate voted on behalf of this user
    if (approval.votes.some((v) => v.delegatedFrom === user?.id)) return true;
    return false;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" onClick={() => navigate("/items")}>
          Back
        </Button>
        <h1 className="text-2xl font-bold">{item.title}</h1>
        <Badge variant="secondary">
          {item.currentState?.name ?? "Unknown"}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex gap-8">
            <div>
              <span className="text-muted-foreground">Workflow:</span>{" "}
              {item.workflow?.name ?? "—"} {item.workflow?.version != null && `v${item.workflow.version}`}
            </div>
            <div>
              <span className="text-muted-foreground">Version:</span>{" "}
              {item.version}
            </div>
            <div>
              <span className="text-muted-foreground">Created:</span>{" "}
              {new Date(item.createdAt).toLocaleString()}
            </div>
          </div>
          {item.description && (
            <div>
              <span className="text-muted-foreground">Description:</span>{" "}
              {item.description}
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="transitions">
        <TabsList>
          <TabsTrigger value="transitions">Transitions</TabsTrigger>
          <TabsTrigger value="approvals">
            Approvals ({approvals.length})
          </TabsTrigger>
          <TabsTrigger value="audit">Audit Log ({audits.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="transitions" className="space-y-4">
          {item.availableTransitions && item.availableTransitions.length > 0 ? (
            <div className="grid gap-3">
              {item.availableTransitions.map((t) => {
                const pendingApproval = approvals.find(
                  (a) => a.transitionId === t.id && a.status === "PENDING",
                );
                const approvedApproval = approvals.find(
                  (a) => a.transitionId === t.id && a.status === "APPROVED",
                );

                return (
                  <Card key={t.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base">{t.name}</CardTitle>
                        <div className="flex gap-2 items-center">
                          {t.requiresApproval && (
                            <Badge variant="outline">
                              Requires Approval ({t.approvalStrategy}
                              {t.approvalStrategy === "QUORUM"
                                ? ` ${t.approvalQuorum}`
                                : ""}
                              )
                            </Badge>
                          )}
                        </div>
                      </div>
                      <CardDescription>
                        {t.fromState?.name ?? "?"} → {t.toState?.name ?? "?"}
                        {t.requiresApproval && t.rejectToState && (
                          <> | Reject → {t.rejectToState.name}</>
                        )}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex gap-2">
                        {t.requiresApproval && !approvedApproval && !pendingApproval && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openAssigneeDialog(t.id)}
                            disabled={requestApprovalMutation.isPending}
                          >
                            Request Approval
                          </Button>
                        )}
                        {pendingApproval && (
                          <Badge variant="secondary">Approval Pending</Badge>
                        )}
                        {approvedApproval && (
                          <Button
                            size="sm"
                            onClick={() => handleTransition(t)}
                            disabled={transitionMutation.isPending}
                          >
                            Execute Transition (Approved)
                          </Button>
                        )}
                        {!t.requiresApproval && (
                          <Button
                            size="sm"
                            onClick={() => handleTransition(t)}
                            disabled={transitionMutation.isPending}
                          >
                            Execute Transition
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <p className="text-muted-foreground">
              No transitions available from current state
            </p>
          )}
        </TabsContent>

        <TabsContent value="approvals" className="space-y-4">
          {approvals.length === 0 ? (
            <p className="text-muted-foreground">No approval requests</p>
          ) : (
            approvals.map((approval) => (
              <Card key={approval.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">
                      {approval.transition?.name ?? "Transition"}
                    </CardTitle>
                    <Badge
                      variant={
                        approval.status === "APPROVED"
                          ? "default"
                          : approval.status === "REJECTED"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {approval.status}
                    </Badge>
                  </div>
                  <CardDescription>
                    {approval.transition?.fromState?.name ?? "?"} →{" "}
                    {approval.transition?.toState?.name ?? "?"}
                    {" | "}
                    Strategy: {approval.transition?.approvalStrategy ?? "—"}
                    {approval.transition?.approvalStrategy === "QUORUM" &&
                      ` (${approval.transition?.approvalQuorum})`}
                  </CardDescription>
                  {approval.assignees && approval.assignees.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      <span className="text-xs text-muted-foreground">Assignees:</span>
                      {approval.assignees.map((a) => (
                        <Badge key={a.id} variant="outline" className="text-xs">
                          {a.user.displayName}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardHeader>
                <CardContent className="space-y-3">
                  {approval.votes.length > 0 && (
                    <>
                      <Separator />
                      <div className="space-y-1">
                        <p className="text-sm font-medium">Votes:</p>
                        {approval.votes.map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center gap-2 text-sm"
                          >
                            <Badge
                              variant={
                                v.decision === "APPROVED"
                                  ? "default"
                                  : "destructive"
                              }
                              className="text-xs"
                            >
                              {v.decision}
                            </Badge>
                            <span>{v.voter?.displayName ?? v.userId}</span>
                            {v.delegator && (
                              <span className="text-muted-foreground text-xs">
                                (on behalf of {v.delegator.displayName})
                              </span>
                            )}
                            {v.comment && (
                              <span className="text-muted-foreground">
                                - {v.comment}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {approval.status === "PENDING" && !hasVoted(approval) && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => openVoteDialog(approval, "APPROVED")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => openVoteDialog(approval, "REJECTED")}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="audit">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audits.map((log) => (
                <TableRow key={log.id}>
                  <TableCell>
                    <Badge variant="outline">{log.action}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {log.entityType}
                  </TableCell>
                  <TableCell className="text-sm">
                    {log.actor?.displayName ?? log.actorId}
                  </TableCell>
                  <TableCell className="text-sm">
                    {new Date(log.createdAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))}
              {audits.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-muted-foreground"
                  >
                    No audit logs
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TabsContent>
      </Tabs>

      <Dialog open={voteDialogOpen} onOpenChange={setVoteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {voteDecision === "APPROVED" ? "Approve" : "Reject"} Request
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedApproval) return;
              voteMutation.mutate({
                approvalRequestId: selectedApproval.id,
                decision: voteDecision,
                comment: voteComment,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label>Comment (optional)</Label>
              <Textarea
                value={voteComment}
                onChange={(e) => setVoteComment(e.target.value)}
                placeholder="Add a comment..."
              />
            </div>
            {voteMutation.error && (
              <p className="text-sm text-destructive">
                {voteMutation.error.message}
              </p>
            )}
            <Button
              type="submit"
              disabled={voteMutation.isPending}
              variant={voteDecision === "REJECTED" ? "destructive" : "default"}
            >
              {voteMutation.isPending
                ? "Submitting..."
                : voteDecision === "APPROVED"
                  ? "Approve"
                  : "Reject"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={assigneeDialogOpen} onOpenChange={setAssigneeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select Approvers</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Choose which users should approve this request.
            </p>
            {approverMembers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No approvers or admins found in this tenant.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-2">
                {approverMembers.map((member) => (
                  <label
                    key={member.userId}
                    className="flex items-center gap-3 rounded-md border p-3 cursor-pointer hover:bg-accent"
                  >
                    <Checkbox
                      checked={selectedAssigneeIds.includes(member.userId)}
                      onCheckedChange={() => toggleAssignee(member.userId)}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {member.user.displayName}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {member.user.email}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-xs shrink-0">
                      {member.role}
                    </Badge>
                  </label>
                ))}
              </div>
            )}
            {requestApprovalMutation.error && (
              <p className="text-sm text-destructive">
                {requestApprovalMutation.error.message}
              </p>
            )}
            <Button
              className="w-full"
              disabled={
                selectedAssigneeIds.length === 0 ||
                requestApprovalMutation.isPending
              }
              onClick={() => {
                if (!selectedTransitionId) return;
                requestApprovalMutation.mutate({
                  transitionId: selectedTransitionId,
                  assigneeIds: selectedAssigneeIds,
                });
              }}
            >
              {requestApprovalMutation.isPending
                ? "Requesting..."
                : `Request Approval (${selectedAssigneeIds.length} selected)`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
