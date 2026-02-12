import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { api, uuid } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type {
  ApprovalDelegation,
  TenantMember,
  Workflow,
  ListResponse,
  PaginatedResponse,
  SingleResponse,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

export default function DelegationsPage() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [delegateId, setDelegateId] = useState("");
  const [delegationWorkflowId, setDelegationWorkflowId] = useState("");
  const [validUntil, setValidUntil] = useState("");

  const { data: givenData, isLoading: givenLoading } = useQuery({
    queryKey: queryKeys.delegations.given(tenantId!),
    queryFn: () =>
      api<ListResponse<ApprovalDelegation>>("/approval-delegations?direction=given", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const { data: receivedData, isLoading: receivedLoading } = useQuery({
    queryKey: queryKeys.delegations.received(tenantId!),
    queryFn: () =>
      api<ListResponse<ApprovalDelegation>>("/approval-delegations?direction=received", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const { data: membersData } = useQuery({
    queryKey: queryKeys.tenants.members(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<TenantMember>>(`/tenants/${tenantId}/members?limit=100`, {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const { data: workflowsData } = useQuery({
    queryKey: queryKeys.workflows.all(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<Workflow>>("/workflows?limit=50", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const createMutation = useMutation({
    mutationFn: (body: {
      delegateId: string;
      workflowId?: string;
      validUntil?: string;
    }) =>
      api<SingleResponse<ApprovalDelegation>>("/approval-delegations", {
        method: "POST",
        body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.delegations.given(tenantId!) });
      setCreateOpen(false);
      setDelegateId("");
      setDelegationWorkflowId("");
      setValidUntil("");
      toast.success("Delegation created");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      api(`/approval-delegations/${id}`, {
        method: "DELETE",
        tenantId: tenantId!,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.delegations.given(tenantId!) });
      toast.success("Delegation revoked");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const givenDelegations = givenData?.data ?? [];
  const receivedDelegations = receivedData?.data ?? [];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Approval Delegations</h1>

      <Tabs defaultValue="given">
        <TabsList>
          <TabsTrigger value="given">Given ({givenDelegations.length})</TabsTrigger>
          <TabsTrigger value="received">Received ({receivedDelegations.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="given" className="space-y-4">
          <div className="flex justify-end">
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button>Create Delegation</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Delegation</DialogTitle>
                </DialogHeader>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!delegateId) return;
                    const body: {
                      delegateId: string;
                      workflowId?: string;
                      validUntil?: string;
                    } = { delegateId };
                    if (delegationWorkflowId && delegationWorkflowId !== "any") {
                      body.workflowId = delegationWorkflowId;
                    }
                    if (validUntil) {
                      body.validUntil = new Date(validUntil).toISOString();
                    }
                    createMutation.mutate(body);
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <Label>Delegate To</Label>
                    <Select value={delegateId} onValueChange={setDelegateId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select member" />
                      </SelectTrigger>
                      <SelectContent>
                        {membersData?.data.map((m) => (
                          <SelectItem key={m.userId} value={m.userId}>
                            {m.user.displayName} ({m.user.email})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Workflow (optional)</Label>
                    <Select value={delegationWorkflowId} onValueChange={setDelegationWorkflowId}>
                      <SelectTrigger>
                        <SelectValue placeholder="All workflows" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="any">All workflows</SelectItem>
                        {workflowsData?.data.map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name} (v{w.version})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Expires (optional)</Label>
                    <Input
                      type="datetime-local"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                    />
                  </div>
                  {createMutation.error && (
                    <p className="text-sm text-destructive">
                      {createMutation.error.message}
                    </p>
                  )}
                  <Button type="submit" disabled={createMutation.isPending || !delegateId}>
                    {createMutation.isPending ? "Creating..." : "Create Delegation"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {givenLoading && <p className="text-muted-foreground">Loading...</p>}

          <div className="grid gap-3">
            {givenDelegations.map((d) => (
              <Card key={d.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">
                      → {d.delegate?.displayName ?? d.delegateId}
                    </CardTitle>
                    <div className="flex gap-2 items-center">
                      <Badge variant={d.isActive ? "default" : "secondary"}>
                        {d.isActive ? "Active" : "Inactive"}
                      </Badge>
                      {d.isActive && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          onClick={() => revokeMutation.mutate(d.id)}
                          disabled={revokeMutation.isPending}
                        >
                          Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                  <CardDescription>
                    Workflow: {d.workflow?.name ?? "All"} | Since: {new Date(d.validFrom).toLocaleDateString()}
                    {d.validUntil && ` | Expires: ${new Date(d.validUntil).toLocaleDateString()}`}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
            {givenDelegations.length === 0 && (
              <p className="text-muted-foreground text-center py-8">
                No delegations given
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="received" className="space-y-4">
          {receivedLoading && <p className="text-muted-foreground">Loading...</p>}

          <div className="grid gap-3">
            {receivedDelegations.map((d) => (
              <Card key={d.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">
                      ← {d.delegator?.displayName ?? d.delegatorId}
                    </CardTitle>
                    <Badge variant={d.isActive ? "default" : "secondary"}>
                      {d.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <CardDescription>
                    Workflow: {d.workflow?.name ?? "All"} | Since: {new Date(d.validFrom).toLocaleDateString()}
                    {d.validUntil && ` | Expires: ${new Date(d.validUntil).toLocaleDateString()}`}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
            {receivedDelegations.length === 0 && (
              <p className="text-muted-foreground text-center py-8">
                No delegations received
              </p>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
