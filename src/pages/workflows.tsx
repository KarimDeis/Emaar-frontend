import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { api, uuid } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { Workflow, PaginatedResponse, SingleResponse, ListResponse } from "@/lib/types";
import { RoleGuard } from "@/components/role-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  Card,
  CardContent,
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
import { toast } from "sonner";

interface StateInput {
  name: string;
  stateType: "INITIAL" | "INTERMEDIATE" | "TERMINAL";
}

interface TransitionInput {
  name: string;
  fromStateName: string;
  toStateName: string;
  requiresApproval: boolean;
  approvalStrategy: "SINGLE" | "ALL" | "QUORUM" | "";
  approvalQuorum: number | "";
  allowedRoles: string[];
  rejectToStateName: string;
}

interface WorkflowPayload {
  name: string;
  states: { name: string; stateType: string; position: number }[];
  transitions: {
    name: string;
    fromStateName: string;
    toStateName: string;
    requiresApproval: boolean;
    approvalStrategy?: string;
    approvalQuorum?: number;
    allowedRoles: string[];
    rejectToStateName?: string;
  }[];
}

const ROLES = ["ADMIN", "MEMBER", "APPROVER"] as const;

function emptyState(): StateInput {
  return { name: "", stateType: "INTERMEDIATE" };
}

function emptyTransition(): TransitionInput {
  return {
    name: "",
    fromStateName: "",
    toStateName: "",
    requiresApproval: false,
    approvalStrategy: "",
    approvalQuorum: "",
    allowedRoles: [],
    rejectToStateName: "",
  };
}

function defaultStates(): StateInput[] {
  return [
    { name: "", stateType: "INITIAL" },
    { name: "", stateType: "INTERMEDIATE" },
    { name: "", stateType: "TERMINAL" },
  ];
}

function buildPayload(
  workflowName: string,
  states: StateInput[],
  transitions: TransitionInput[],
): WorkflowPayload {
  return {
    name: workflowName,
    states: states.map((s, i) => ({
      name: s.name,
      stateType: s.stateType,
      position: i,
    })),
    transitions: transitions.map((t) => ({
      name: t.name,
      fromStateName: t.fromStateName,
      toStateName: t.toStateName,
      requiresApproval: t.requiresApproval,
      ...(t.requiresApproval && t.approvalStrategy
        ? { approvalStrategy: t.approvalStrategy }
        : {}),
      ...(t.requiresApproval &&
      t.approvalStrategy === "QUORUM" &&
      t.approvalQuorum !== ""
        ? { approvalQuorum: Number(t.approvalQuorum) }
        : {}),
      ...(t.requiresApproval && t.rejectToStateName
        ? { rejectToStateName: t.rejectToStateName }
        : {}),
      allowedRoles: t.allowedRoles,
    })),
  };
}

function WorkflowForm({
  workflowName,
  setWorkflowName,
  states,
  setStates,
  transitions,
  setTransitions,
  onSubmit,
  isPending,
  error,
  submitLabel,
  onCancel,
}: {
  workflowName: string;
  setWorkflowName: (v: string) => void;
  states: StateInput[];
  setStates: React.Dispatch<React.SetStateAction<StateInput[]>>;
  transitions: TransitionInput[];
  setTransitions: React.Dispatch<React.SetStateAction<TransitionInput[]>>;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
  error: Error | null;
  submitLabel: string;
  onCancel: () => void;
}) {
  function updateState(index: number, field: keyof StateInput, value: string) {
    setStates((prev) =>
      prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)),
    );
  }

  function updateTransition<K extends keyof TransitionInput>(
    index: number,
    field: K,
    value: TransitionInput[K],
  ) {
    setTransitions((prev) =>
      prev.map((t, i) => (i === index ? { ...t, [field]: value } : t)),
    );
  }

  function toggleRole(index: number, role: string) {
    setTransitions((prev) =>
      prev.map((t, i) => {
        if (i !== index) return t;
        const has = t.allowedRoles.includes(role);
        return {
          ...t,
          allowedRoles: has
            ? t.allowedRoles.filter((r) => r !== role)
            : [...t.allowedRoles, role],
        };
      }),
    );
  }

  const stateNames = states.map((s) => s.name).filter(Boolean);

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="wf-name">Workflow Name</Label>
        <Input
          id="wf-name"
          value={workflowName}
          onChange={(e) => setWorkflowName(e.target.value)}
          placeholder="e.g. Document Review"
          required
        />
      </div>

      <Separator />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-base font-semibold">States</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setStates((prev) => [...prev, emptyState()])}
          >
            + Add State
          </Button>
        </div>
        {states.map((state, i) => (
          <div
            key={i}
            className="flex items-end gap-3 p-3 border rounded-md bg-muted/30"
          >
            <div className="flex-1 space-y-1">
              <Label className="text-xs">Name</Label>
              <Input
                value={state.name}
                onChange={(e) => updateState(i, "name", e.target.value)}
                placeholder="e.g. Draft"
                required
              />
            </div>
            <div className="w-44 space-y-1">
              <Label className="text-xs">Type</Label>
              <Select
                value={state.stateType}
                onValueChange={(v) => updateState(i, "stateType", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INITIAL">Initial</SelectItem>
                  <SelectItem value="INTERMEDIATE">Intermediate</SelectItem>
                  <SelectItem value="TERMINAL">Terminal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-16 text-center text-xs text-muted-foreground pb-2">
              Pos: {i}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setStates((prev) => prev.filter((_, j) => j !== i))
              }
              disabled={states.length <= 2}
              className="text-destructive"
            >
              Remove
            </Button>
          </div>
        ))}
      </div>

      <Separator />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-base font-semibold">Transitions</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setTransitions((prev) => [...prev, emptyTransition()])
            }
          >
            + Add Transition
          </Button>
        </div>
        {transitions.map((tr, i) => (
          <div key={i} className="p-3 border rounded-md bg-muted/30 space-y-3">
            <div className="flex items-end gap-3">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Transition Name</Label>
                <Input
                  value={tr.name}
                  onChange={(e) =>
                    updateTransition(i, "name", e.target.value)
                  }
                  placeholder="e.g. Submit for Review"
                  required
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setTransitions((prev) => prev.filter((_, j) => j !== i))
                }
                disabled={transitions.length <= 1}
                className="text-destructive"
              >
                Remove
              </Button>
            </div>

            <div className="flex gap-3">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">From State</Label>
                <Select
                  value={tr.fromStateName}
                  onValueChange={(v) =>
                    updateTransition(i, "fromStateName", v)
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    {stateNames.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-1">
                <Label className="text-xs">To State</Label>
                <Select
                  value={tr.toStateName}
                  onValueChange={(v) =>
                    updateTransition(i, "toStateName", v)
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    {stateNames.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id={`approval-${i}`}
                checked={tr.requiresApproval}
                onCheckedChange={(checked) =>
                  updateTransition(i, "requiresApproval", checked === true)
                }
              />
              <Label htmlFor={`approval-${i}`} className="text-sm">
                Requires Approval
              </Label>
            </div>

            {tr.requiresApproval && (
              <div className="flex gap-3 pl-6 flex-wrap">
                <div className="w-40 space-y-1">
                  <Label className="text-xs">Strategy</Label>
                  <Select
                    value={tr.approvalStrategy}
                    onValueChange={(v) =>
                      updateTransition(
                        i,
                        "approvalStrategy",
                        v as TransitionInput["approvalStrategy"],
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Strategy" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SINGLE">Single</SelectItem>
                      <SelectItem value="ALL">All</SelectItem>
                      <SelectItem value="QUORUM">Quorum</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {tr.approvalStrategy === "QUORUM" && (
                  <div className="w-28 space-y-1">
                    <Label className="text-xs">Quorum Count</Label>
                    <Input
                      type="number"
                      min={1}
                      value={tr.approvalQuorum}
                      onChange={(e) =>
                        updateTransition(
                          i,
                          "approvalQuorum",
                          e.target.value === ""
                            ? ""
                            : Number(e.target.value),
                        )
                      }
                      placeholder="e.g. 2"
                    />
                  </div>
                )}
                <div className="w-44 space-y-1">
                  <Label className="text-xs">Reject To State</Label>
                  <Select
                    value={tr.rejectToStateName}
                    onValueChange={(v) =>
                      updateTransition(i, "rejectToStateName", v)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select state" />
                    </SelectTrigger>
                    <SelectContent>
                      {stateNames.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Allowed Roles</Label>
              <div className="flex gap-4">
                {ROLES.map((role) => (
                  <div key={role} className="flex items-center gap-1.5">
                    <Checkbox
                      id={`role-${i}-${role}`}
                      checked={tr.allowedRoles.includes(role)}
                      onCheckedChange={() => toggleRole(i, role)}
                    />
                    <Label htmlFor={`role-${i}-${role}`} className="text-sm">
                      {role}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <p className="text-sm text-destructive">{error.message}</p>
      )}

      <div className="flex gap-2 justify-end">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}

export default function WorkflowsPage() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createStates, setCreateStates] = useState<StateInput[]>(defaultStates);
  const [createTransitions, setCreateTransitions] = useState<TransitionInput[]>(
    [emptyTransition()],
  );

  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editStates, setEditStates] = useState<StateInput[]>([]);
  const [editTransitions, setEditTransitions] = useState<TransitionInput[]>([]);
  const [editLoading, setEditLoading] = useState(false);

  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versionsWorkflowId, setVersionsWorkflowId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.workflows.all(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<Workflow>>("/workflows?limit=50", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const { data: versionsData } = useQuery({
    queryKey: queryKeys.workflows.versions(tenantId!, versionsWorkflowId ?? ""),
    queryFn: () =>
      api<ListResponse<Workflow>>(`/workflows/${versionsWorkflowId}/versions`, {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId && !!versionsWorkflowId,
  });

  const createMutation = useMutation({
    mutationFn: (body: WorkflowPayload) =>
      api("/workflows", {
        method: "POST",
        body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all(tenantId!) });
      resetCreateForm();
      setCreateOpen(false);
      toast.success("Workflow created");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: { id: string; body: WorkflowPayload }) =>
      api(`/workflows/${vars.id}`, {
        method: "PUT",
        body: vars.body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all(tenantId!) });
      setEditOpen(false);
      setEditId(null);
      toast.success("Workflow updated (new version created)");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  function resetCreateForm() {
    setCreateName("");
    setCreateStates(defaultStates());
    setCreateTransitions([emptyTransition()]);
  }

  async function openEditDialog(wfId: string) {
    setEditId(wfId);
    setEditLoading(true);
    setEditOpen(true);
    try {
      const res = await api<SingleResponse<Workflow>>(`/workflows/${wfId}`, {
        tenantId: tenantId!,
      });
      const wf = res.data;
      setEditName(wf.name);
      setEditStates(
        wf.states
          .sort((a, b) => a.position - b.position)
          .map((s) => ({ name: s.name, stateType: s.stateType })),
      );
      setEditTransitions(
        (wf.transitions ?? []).map((t) => ({
          name: t.name,
          fromStateName: t.fromState?.name ?? "",
          toStateName: t.toState?.name ?? "",
          requiresApproval: t.requiresApproval,
          approvalStrategy: (t.approvalStrategy ?? "") as TransitionInput["approvalStrategy"],
          approvalQuorum: t.approvalQuorum ?? "",
          allowedRoles: (t.allowedRoles ?? []) as string[],
          rejectToStateName: t.rejectToState?.name ?? "",
        })),
      );
    } catch {
      setEditOpen(false);
      setEditId(null);
    } finally {
      setEditLoading(false);
    }
  }

  function openVersionsDialog(wfId: string) {
    setVersionsWorkflowId(wfId);
    setVersionsOpen(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Workflows</h1>
        <RoleGuard allowed={["ADMIN"]}>
          <Dialog
            open={createOpen}
            onOpenChange={(open) => {
              setCreateOpen(open);
              if (!open) resetCreateForm();
            }}
          >
            <DialogTrigger asChild>
              <Button>Create Workflow</Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create Workflow</DialogTitle>
              </DialogHeader>
              <WorkflowForm
                workflowName={createName}
                setWorkflowName={setCreateName}
                states={createStates}
                setStates={setCreateStates}
                transitions={createTransitions}
                setTransitions={setCreateTransitions}
                onSubmit={(e) => {
                  e.preventDefault();
                  createMutation.mutate(
                    buildPayload(createName, createStates, createTransitions),
                  );
                }}
                isPending={createMutation.isPending}
                error={createMutation.error}
                submitLabel="Create Workflow"
                onCancel={() => {
                  resetCreateForm();
                  setCreateOpen(false);
                }}
              />
            </DialogContent>
          </Dialog>
        </RoleGuard>
      </div>

      {isLoading && <p className="text-muted-foreground">Loading...</p>}

      <div className="grid gap-3">
        {data?.data.map((wf) => (
          <Card key={wf.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">{wf.name}</CardTitle>
                <div className="flex gap-2 items-center">
                  <Badge variant="secondary">v{wf.version}</Badge>
                  <Badge variant={wf.isActive ? "default" : "outline"}>
                    {wf.isActive ? "Active" : "Inactive"}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openVersionsDialog(wf.id)}
                  >
                    Versions
                  </Button>
                  <RoleGuard allowed={["ADMIN"]}>
                    {wf.isActive && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditDialog(wf.id)}
                      >
                        Edit
                      </Button>
                    )}
                  </RoleGuard>
                </div>
              </div>
              <CardDescription>
                {wf.states?.length ?? 0} states
                {wf.transitions
                  ? `, ${wf.transitions.length} transitions`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2 flex-wrap">
                {(wf.states ?? [])
                  .sort((a, b) => a.position - b.position)
                  .map((s, i) => (
                    <span
                      key={s.id}
                      className="flex items-center gap-1 text-sm"
                    >
                      <Badge
                        variant={
                          s.stateType === "INITIAL"
                            ? "secondary"
                            : s.stateType === "TERMINAL"
                              ? "destructive"
                              : "outline"
                        }
                        className="text-xs"
                      >
                        {s.name}
                      </Badge>
                      {i < (wf.states?.length ?? 0) - 1 && (
                        <span className="text-muted-foreground">→</span>
                      )}
                    </span>
                  ))}
              </div>
            </CardContent>
          </Card>
        ))}
        {data?.data.length === 0 && (
          <p className="text-muted-foreground text-center py-8">
            No workflows yet. Create one to get started.
          </p>
        )}
      </div>

      {/* Edit Workflow Dialog */}
      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditId(null);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Update Workflow (creates new version)</DialogTitle>
          </DialogHeader>
          {editLoading ? (
            <p className="text-muted-foreground py-4">Loading workflow...</p>
          ) : (
            <WorkflowForm
              workflowName={editName}
              setWorkflowName={setEditName}
              states={editStates}
              setStates={setEditStates}
              transitions={editTransitions}
              setTransitions={setEditTransitions}
              onSubmit={(e) => {
                e.preventDefault();
                if (!editId) return;
                updateMutation.mutate({
                  id: editId,
                  body: buildPayload(editName, editStates, editTransitions),
                });
              }}
              isPending={updateMutation.isPending}
              error={updateMutation.error}
              submitLabel="Update Workflow"
              onCancel={() => {
                setEditOpen(false);
                setEditId(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Versions Dialog */}
      <Dialog
        open={versionsOpen}
        onOpenChange={(open) => {
          setVersionsOpen(open);
          if (!open) setVersionsWorkflowId(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Workflow Versions</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {versionsData?.data.map((v) => (
              <Card key={v.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">{v.name}</CardTitle>
                    <div className="flex gap-2 items-center">
                      <Badge variant="secondary">v{v.version}</Badge>
                      <Badge variant={v.isActive ? "default" : "outline"}>
                        {v.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </div>
                  <CardDescription>
                    {v.states?.length ?? 0} states | Created: {new Date(v.createdAt).toLocaleDateString()}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
            {versionsData?.data.length === 0 && (
              <p className="text-muted-foreground text-center py-4">
                No versions found
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
