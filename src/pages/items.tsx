import { useState } from "react";
import { useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { useAuth } from "@/lib/auth-context";
import { RoleGuard } from "@/components/role-guard";
import { api, uuid } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { Item, Workflow, PaginatedResponse, SingleResponse } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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

export default function ItemsPage() {
  const { tenantId, tenantRole } = useTenant();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [selectedWorkflowId, setSelectedWorkflowId] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);

  // Filters (single-tenant mode only)
  const [filterWorkflowId, setFilterWorkflowId] = useState("");
  const [myItemsOnly, setMyItemsOnly] = useState(false);

  const crossTenant = !tenantId;
  const isApprover = tenantRole === "APPROVER";

  const filters: Record<string, unknown> = {
    workflowId: filterWorkflowId || undefined,
    createdBy: myItemsOnly ? user?.id : undefined,
    cursor,
  };

  const { data: workflowsData } = useQuery({
    queryKey: queryKeys.workflows.all(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<Workflow>>("/workflows?limit=50", {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  // Single-tenant query
  const singleTenantQuery = useQuery({
    queryKey: queryKeys.items.list(tenantId!, filters),
    queryFn: () => {
      const params = new URLSearchParams();
      params.set("limit", "20");
      if (cursor) params.set("cursor", cursor);
      if (filterWorkflowId) params.set("workflowId", filterWorkflowId);
      if (myItemsOnly && user?.id) params.set("createdBy", user.id);
      return api<PaginatedResponse<Item>>(`/items?${params.toString()}`, {
        tenantId: tenantId!,
      });
    },
    enabled: !!tenantId,
  });

  // Cross-tenant query
  const crossTenantFilters: Record<string, unknown> = { cursor };
  const crossTenantQuery = useQuery({
    queryKey: queryKeys.items.myItems(crossTenantFilters),
    queryFn: () => {
      const params = new URLSearchParams();
      params.set("limit", "20");
      if (cursor) params.set("cursor", cursor);
      return api<PaginatedResponse<Item>>(`/items?${params.toString()}`);
    },
    enabled: crossTenant,
  });

  const data = crossTenant ? crossTenantQuery.data : singleTenantQuery.data;
  const isLoading = crossTenant ? crossTenantQuery.isLoading : singleTenantQuery.isLoading;

  const createMutation = useMutation({
    mutationFn: (body: { title: string; workflowId: string; description: string }) =>
      api<SingleResponse<Item>>("/items", {
        method: "POST",
        body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.items.all(tenantId!) });
      setDialogOpen(false);
      setNewTitle("");
      setNewDescription("");
      setSelectedWorkflowId("");
      toast.success("Item created");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  function stateColor(type?: string) {
    switch (type) {
      case "INITIAL":
        return "secondary" as const;
      case "TERMINAL":
        return "destructive" as const;
      default:
        return "default" as const;
    }
  }

  function clearFilters() {
    setFilterWorkflowId("");
    setMyItemsOnly(false);
    setCursor(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            {crossTenant
              ? "My Items"
              : isApprover
                ? "Assigned Items"
                : "Items"}
          </h1>
          {crossTenant && (
            <p className="text-sm text-muted-foreground">
              Showing your items across all tenants
            </p>
          )}
          {!crossTenant && isApprover && (
            <p className="text-sm text-muted-foreground">
              Showing items assigned to you in this tenant
            </p>
          )}
        </div>
        {!crossTenant && (
          <RoleGuard allowed={["ADMIN", "MEMBER"]}>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>Create Item</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Item</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createMutation.mutate({
                    title: newTitle,
                    workflowId: selectedWorkflowId,
                    description: newDescription,
                  });
                }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label>Workflow</Label>
                  <Select
                    value={selectedWorkflowId}
                    onValueChange={setSelectedWorkflowId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select workflow" />
                    </SelectTrigger>
                    <SelectContent>
                      {workflowsData?.data
                        .filter((w) => w.isActive)
                        .map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name} (v{w.version})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Optional description"
                    rows={3}
                  />
                </div>
                {createMutation.error && (
                  <p className="text-sm text-destructive">
                    {createMutation.error.message}
                  </p>
                )}
                <Button
                  type="submit"
                  disabled={createMutation.isPending || !selectedWorkflowId}
                >
                  {createMutation.isPending ? "Creating..." : "Create"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          </RoleGuard>
        )}
      </div>

      {/* Filter bar — single-tenant mode only */}
      {!crossTenant && (
        <div className="flex items-center gap-3">
          <Select
            value={filterWorkflowId}
            onValueChange={(v) => {
              setFilterWorkflowId(v);
              setCursor(null);
            }}
          >
            <SelectTrigger className="w-56">
              <SelectValue placeholder="All Workflows" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Workflows</SelectItem>
              {workflowsData?.data.map((w) => (
                <SelectItem key={w.id} value={w.id}>
                  {w.name} (v{w.version})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!isApprover && (
            <Button
              variant={myItemsOnly ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setMyItemsOnly(!myItemsOnly);
                setCursor(null);
              }}
            >
              My Items
            </Button>
          )}
          {(filterWorkflowId || myItemsOnly) && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          )}
        </div>
      )}

      {isLoading && <p className="text-muted-foreground">Loading...</p>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            {crossTenant && <TableHead>Tenant</TableHead>}
            <TableHead>Workflow</TableHead>
            <TableHead>Current State</TableHead>
            <TableHead>Created</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.data.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="font-medium">{item.title}</TableCell>
              {crossTenant && (
                <TableCell>
                  <Badge variant="outline">{item.tenant?.name ?? "—"}</Badge>
                </TableCell>
              )}
              <TableCell>
                {item.workflow?.name ?? "—"}{" "}
                {item.workflow?.version != null && `v${item.workflow.version}`}
              </TableCell>
              <TableCell>
                <Badge variant={stateColor(item.currentState?.stateType)}>
                  {item.currentState?.name ?? "Unknown"}
                </Badge>
              </TableCell>
              <TableCell>
                {new Date(item.createdAt).toLocaleDateString()}
              </TableCell>
              <TableCell>
                {!crossTenant ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/items/${item.id}`)}
                  >
                    View
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (item.tenant) {
                        navigate(`/items/${item.id}`);
                      }
                    }}
                    disabled={!item.tenant}
                  >
                    View
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
          {data?.data.length === 0 && (
            <TableRow>
              <TableCell colSpan={crossTenant ? 6 : 5} className="text-center text-muted-foreground">
                {crossTenant
                  ? "No items found across your tenants"
                  : isApprover
                    ? "No items assigned to you"
                    : "No items yet"}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {data?.meta.pagination?.hasMore && (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={() => setCursor(data.meta.pagination?.cursor ?? null)}
          >
            Load More
          </Button>
        </div>
      )}
    </div>
  );
}
