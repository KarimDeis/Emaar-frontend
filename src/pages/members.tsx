import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { api, uuid } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { TenantMember, PaginatedResponse } from "@/lib/types";
import { RoleGuard } from "@/components/role-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

const ROLES = ["ADMIN", "MEMBER", "APPROVER"] as const;

export default function MembersPage() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<string>("MEMBER");

  const [editOpen, setEditOpen] = useState(false);
  const [editMember, setEditMember] = useState<TenantMember | null>(null);
  const [editRole, setEditRole] = useState<string>("");

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.tenants.members(tenantId!),
    queryFn: () =>
      api<PaginatedResponse<TenantMember>>(`/tenants/${tenantId}/members?limit=100`, {
        tenantId: tenantId!,
      }),
    enabled: !!tenantId,
  });

  const addMutation = useMutation({
    mutationFn: (body: { email: string; role: string }) =>
      api(`/tenants/${tenantId}/members`, {
        method: "POST",
        body,
        tenantId: tenantId!,
        idempotencyKey: uuid(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tenants.members(tenantId!) });
      setAddOpen(false);
      setNewEmail("");
      setNewRole("MEMBER");
      toast.success("Member added");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: (vars: { userId: string; role: string }) =>
      api(`/tenants/${tenantId}/members/${vars.userId}`, {
        method: "PATCH",
        body: { role: vars.role },
        tenantId: tenantId!,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tenants.members(tenantId!) });
      setEditOpen(false);
      setEditMember(null);
      toast.success("Role updated");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  function openEditDialog(member: TenantMember) {
    setEditMember(member);
    setEditRole(member.role);
    setEditOpen(true);
  }

  const members = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Members</h1>
        <RoleGuard allowed={["ADMIN"]}>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button>Add Member</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Member</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addMutation.mutate({ email: newEmail, role: newRole });
                }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="user@example.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select value={newRole} onValueChange={setNewRole}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {addMutation.error && (
                  <p className="text-sm text-destructive">
                    {addMutation.error.message}
                  </p>
                )}
                <Button type="submit" disabled={addMutation.isPending}>
                  {addMutation.isPending ? "Adding..." : "Add Member"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </RoleGuard>
      </div>

      {isLoading && <p className="text-muted-foreground">Loading...</p>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Joined</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="font-medium">
                {m.user.displayName}
              </TableCell>
              <TableCell>{m.user.email}</TableCell>
              <TableCell>
                <Badge
                  variant={m.role === "ADMIN" ? "default" : "secondary"}
                >
                  {m.role}
                </Badge>
              </TableCell>
              <TableCell>
                {new Date(m.createdAt).toLocaleDateString()}
              </TableCell>
              <TableCell>
                <RoleGuard allowed={["ADMIN"]}>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditDialog(m)}
                  >
                    Change Role
                  </Button>
                </RoleGuard>
              </TableCell>
            </TableRow>
          ))}
          {members.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={5}
                className="text-center text-muted-foreground"
              >
                No members
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditMember(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Change Role - {editMember?.user.displayName}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editMember) return;
              updateRoleMutation.mutate({
                userId: editMember.userId,
                role: editRole,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label>Current Role</Label>
              <Badge variant="outline">{editMember?.role}</Badge>
            </div>
            <div className="space-y-2">
              <Label>New Role</Label>
              <Select value={editRole} onValueChange={setEditRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {updateRoleMutation.error && (
              <p className="text-sm text-destructive">
                {updateRoleMutation.error.message}
              </p>
            )}
            <Button
              type="submit"
              disabled={
                updateRoleMutation.isPending || editRole === editMember?.role
              }
            >
              {updateRoleMutation.isPending ? "Updating..." : "Update Role"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
