import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { api, uuid } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { SlaRule, SlaBreach, Workflow, PaginatedResponse, SingleResponse } from "@/lib/types";
import { RoleGuard } from "@/components/role-guard";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

function formatDuration(ms: number): string {
  const minutes = ms / (1000 * 60);
  if (minutes < 60) {
    return `${Math.round(minutes)}m`;
  }
  const hours = minutes / 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remainingHours = Math.round(hours % 24);
    return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
  }
  return `${Math.round(hours)}h`;
}

export default function SlaPage() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  // Create rule dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [ruleWorkflowId, setRuleWorkflowId] = useState("");
  const [ruleStateId, setRuleStateId] = useState("");
  const [ruleDurationHours, setRuleDurationHours] = useState("");
  const [ruleTransitionId, setRuleTransitionId] = useState("");

  const { data: workflowsData } = useQuery({
    queryKey: queryKeys.workflows.all(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<Workflow>>("/workflows?limit=50", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const { data: selectedWorkflowDetail } = useQuery({
    queryKey: queryKeys.workflows.detail(tenantId!, ruleWorkflowId),
    queryFn: () =>
      api<SingleResponse<Workflow>>(`/workflows/${ruleWorkflowId}`, {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId && !!ruleWorkflowId,
    select: (res) => res.data,
  });

  const { data: rulesData, isLoading: rulesLoading } = useQuery({
    queryKey: queryKeys.sla.rules(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<SlaRule>>("/sla-rules?limit=50", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const { data: breachesData, isLoading: breachesLoading } = useQuery({
    queryKey: queryKeys.sla.breaches(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<SlaBreach>>("/sla-breaches?limit=50", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const createRuleMutation = useMutation({
    mutationFn: (body: {
      workflowId: string;
      stateId?: string;
      maxDurationMs: number;
      transitionId: string;
    }) =>
      api<SingleResponse<SlaRule>>("/sla-rules", {
        method: "POST",
        body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sla.rules(tenantId!) });
      setCreateOpen(false);
      setRuleWorkflowId("");
      setRuleStateId("");
      setRuleDurationHours("");
      setRuleTransitionId("");
      toast.success("SLA rule created");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (id: string) =>
      api(`/sla-rules/${id}`, {
        method: "DELETE",
        tenantId: tenantId!,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sla.rules(tenantId!) });
      toast.success("SLA rule deleted");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const checkBreachesMutation = useMutation({
    mutationFn: () =>
      api<SingleResponse<{ breachesDetected: number }>>("/sla-rules/check", {
        method: "POST",
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sla.breaches(tenantId!) });
      toast.success(`Breach check complete: ${data.data.breachesDetected} breaches detected`);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const resolveBreachMutation = useMutation({
    mutationFn: (id: string) =>
      api(`/sla-breaches/${id}/resolve`, {
        method: "PATCH",
        tenantId: tenantId!,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sla.breaches(tenantId!) });
      toast.success("Breach resolved");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const selectedWorkflow = workflowsData?.data.find((w) => w.id === ruleWorkflowId);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">SLA Management</h1>

      <Tabs defaultValue="rules">
        <TabsList>
          <TabsTrigger value="rules">Rules ({rulesData?.data.length ?? 0})</TabsTrigger>
          <TabsTrigger value="breaches">Breaches ({breachesData?.data.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="rules" className="space-y-4">
          <div className="flex items-center justify-between">
            <div />
            <div className="flex gap-2">
              <RoleGuard allowed={["ADMIN"]}>
                <Button
                  variant="outline"
                  onClick={() => checkBreachesMutation.mutate()}
                  disabled={checkBreachesMutation.isPending}
                >
                  {checkBreachesMutation.isPending ? "Checking..." : "Check Breaches"}
                </Button>
                <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                  <DialogTrigger asChild>
                    <Button>Create Rule</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Create SLA Rule</DialogTitle>
                    </DialogHeader>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const hours = parseFloat(ruleDurationHours);
                        if (isNaN(hours) || hours <= 0) return;
                        if (!ruleWorkflowId || !ruleTransitionId) return;

                        createRuleMutation.mutate({
                          workflowId: ruleWorkflowId,
                          ...(ruleStateId ? { stateId: ruleStateId } : {}),
                          maxDurationMs: Math.round(hours * 60 * 60 * 1000),
                          transitionId: ruleTransitionId,
                        });
                      }}
                      className="space-y-4"
                    >
                      <div className="space-y-2">
                        <Label>Workflow</Label>
                        <Select value={ruleWorkflowId} onValueChange={(v) => {
                          setRuleWorkflowId(v);
                          setRuleStateId("");
                          setRuleTransitionId("");
                        }}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select workflow" />
                          </SelectTrigger>
                          <SelectContent>
                            {workflowsData?.data.map((w) => (
                              <SelectItem key={w.id} value={w.id}>
                                {w.name} (v{w.version})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {selectedWorkflow && (
                        <div className="space-y-2">
                          <Label>State (optional)</Label>
                          <Select value={ruleStateId} onValueChange={setRuleStateId}>
                            <SelectTrigger>
                              <SelectValue placeholder="All states" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="any">All states</SelectItem>
                              {selectedWorkflow.states.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {s.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label>Max Duration (hours)</Label>
                        <Input
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={ruleDurationHours}
                          onChange={(e) => setRuleDurationHours(e.target.value)}
                          placeholder="e.g. 24"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Auto-Transition To</Label>
                        {selectedWorkflowDetail?.transitions ? (
                          <Select value={ruleTransitionId} onValueChange={setRuleTransitionId}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select transition" />
                            </SelectTrigger>
                            <SelectContent>
                              {selectedWorkflowDetail.transitions.map((t) => (
                                <SelectItem key={t.id} value={t.id}>
                                  {t.name} ({t.fromState?.name ?? "?"} → {t.toState?.name ?? "?"})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            {ruleWorkflowId ? "Loading transitions..." : "Select a workflow first"}
                          </p>
                        )}
                      </div>
                      {createRuleMutation.error && (
                        <p className="text-sm text-destructive">
                          {createRuleMutation.error.message}
                        </p>
                      )}
                      <Button type="submit" disabled={createRuleMutation.isPending || !ruleWorkflowId || !ruleTransitionId}>
                        {createRuleMutation.isPending ? "Creating..." : "Create Rule"}
                      </Button>
                    </form>
                  </DialogContent>
                </Dialog>
              </RoleGuard>
            </div>
          </div>

          {rulesLoading && <p className="text-muted-foreground">Loading...</p>}

          <div className="grid gap-3">
            {rulesData?.data.map((rule) => (
              <Card key={rule.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">
                      {formatDuration(rule.maxDurationMs)} max duration
                    </CardTitle>
                    <div className="flex gap-2 items-center">
                      <Badge variant="destructive">Auto Transition</Badge>
                      <RoleGuard allowed={["ADMIN"]}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          onClick={() => deleteRuleMutation.mutate(rule.id)}
                          disabled={deleteRuleMutation.isPending}
                        >
                          Delete
                        </Button>
                      </RoleGuard>
                    </div>
                  </div>
                  <CardDescription>
                    Workflow: {rule.workflow?.name ?? "All"} | State: {rule.state?.name ?? "All"}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
            {rulesData?.data.length === 0 && (
              <p className="text-muted-foreground text-center py-8">
                No SLA rules configured
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="breaches" className="space-y-4">
          {breachesLoading && <p className="text-muted-foreground">Loading...</p>}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Current State</TableHead>
                <TableHead>Rule</TableHead>
                <TableHead>Breached At</TableHead>
                <TableHead>Status</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {breachesData?.data.map((breach) => (
                <TableRow key={breach.id}>
                  <TableCell className="font-medium">
                    {breach.item?.title ?? breach.itemId.slice(0, 8) + "..."}
                  </TableCell>
                  <TableCell className="text-sm">
                    {breach.currentState ? (
                      <Badge variant="outline" className="text-xs">
                        {breach.currentState.name}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {breach.slaRule
                      ? formatDuration(breach.slaRule.maxDurationMs)
                      : breach.slaRuleId.slice(0, 8) + "..."}
                  </TableCell>
                  <TableCell className="text-sm">
                    {new Date(breach.breachedAt).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Badge variant={breach.resolved ? "secondary" : "destructive"}>
                      {breach.resolved ? "Resolved" : "Active"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {!breach.resolved && (
                      <RoleGuard allowed={["ADMIN"]}>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => resolveBreachMutation.mutate(breach.id)}
                          disabled={resolveBreachMutation.isPending}
                        >
                          Resolve
                        </Button>
                      </RoleGuard>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {breachesData?.data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No breaches
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TabsContent>
      </Tabs>
    </div>
  );
}
