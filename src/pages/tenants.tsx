import { useState } from "react";
import { useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { api, uuid } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { Tenant, ListResponse } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export default function TenantsPage() {
  const navigate = useNavigate();
  const { setTenant } = useTenant();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.tenants.all,
    queryFn: () => api<ListResponse<Tenant>>("/tenants"),
  });

  const createMutation = useMutation({
    mutationFn: (body: { name: string; slug: string }) =>
      api("/tenants", {
        method: "POST",
        body,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tenants.all });
      setDialogOpen(false);
      setNewName("");
      setNewSlug("");
      toast.success("Tenant created");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  function selectTenant(tenant: Tenant) {
    const role = tenant.memberships?.[0]?.role ?? "MEMBER";
    setTenant(tenant.id, role);
    navigate("/items");
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Select Tenant</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>Create Tenant</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Tenant</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate({ name: newName, slug: newSlug });
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="slug">Slug</Label>
                <Input
                  id="slug"
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                  required
                  pattern="[a-z0-9-]+"
                />
              </div>
              {createMutation.error && (
                <p className="text-sm text-destructive">
                  {createMutation.error.message}
                </p>
              )}
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Creating..." : "Create"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading && <p className="text-muted-foreground">Loading...</p>}

      <div className="space-y-3">
        {data?.data.map((tenant) => (
          <Card
            key={tenant.id}
            className="cursor-pointer hover:border-primary transition-colors"
            onClick={() => selectTenant(tenant)}
          >
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">{tenant.name}</CardTitle>
                <Badge variant="secondary">
                  {tenant.memberships?.[0]?.role ?? "MEMBER"}
                </Badge>
              </div>
              <CardDescription>{tenant.slug}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Click to select this tenant
              </p>
            </CardContent>
          </Card>
        ))}
        {data?.data.length === 0 && (
          <p className="text-muted-foreground text-center py-8">
            No tenants yet. Create one to get started.
          </p>
        )}
      </div>
    </div>
  );
}
