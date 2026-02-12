import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/lib/tenant-context";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { AuditLog, PaginatedResponse } from "@/lib/types";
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
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ENTITY_TYPES = ["ITEM", "WORKFLOW", "DELEGATION", "MEMBERSHIP", "TENANT", "SLA_RULE", "SLA_BREACH"];
const ACTIONS = ["ITEM_CREATED", "ITEM_SUBMITTED", "ITEM_APPROVED", "ITEM_REJECTED", "STATE_TRANSITION", "APPROVAL_REQUESTED", "APPROVAL_VOTE_APPROVED", "APPROVAL_VOTE_REJECTED", "APPROVAL_FULFILLED", "APPROVAL_DENIED", "DELEGATION_CREATED", "DELEGATION_REVOKED", "WORKFLOW_CREATED", "WORKFLOW_UPDATED", "TENANT_CREATED", "MEMBER_ADDED", "MEMBER_ROLE_CHANGED", "SLA_RULE_CREATED", "SLA_RULE_UPDATED", "SLA_RULE_DELETED", "SLA_BREACH_DETECTED", "SLA_BREACH_RESOLVED"];

export default function AuditPage() {
  const { tenantId } = useTenant();
  const [cursor, setCursor] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  // Filters
  const [filterEntityType, setFilterEntityType] = useState("");
  const [filterAction, setFilterAction] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");

  const filters: Record<string, unknown> = {
    entityType: filterEntityType || undefined,
    action: filterAction || undefined,
    from: filterFrom || undefined,
    to: filterTo || undefined,
    cursor,
  };

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.audit.list(tenantId!, filters),
    queryFn: () => {
      const params = new URLSearchParams();
      params.set("limit", "30");
      if (cursor) params.set("cursor", cursor);
      if (filterEntityType) params.set("entityType", filterEntityType);
      if (filterAction) params.set("action", filterAction);
      if (filterFrom) params.set("from", new Date(filterFrom).toISOString());
      if (filterTo) params.set("to", new Date(filterTo).toISOString());
      return api<PaginatedResponse<AuditLog>>(
        `/audit-logs?${params.toString()}`,
        { tenantId: tenantId! },
      );
    },
    enabled: !!tenantId,
  });

  function clearFilters() {
    setFilterEntityType("");
    setFilterAction("");
    setFilterFrom("");
    setFilterTo("");
    setCursor(null);
  }

  const hasFilters = filterEntityType || filterAction || filterFrom || filterTo;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Audit Logs</h1>

      {/* Filter bar */}
      <div className="flex items-end gap-3 flex-wrap">
        <div className="space-y-1">
          <Label className="text-xs">Entity Type</Label>
          <Select
            value={filterEntityType}
            onValueChange={(v) => {
              setFilterEntityType(v === "all" ? "" : v);
              setCursor(null);
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue placeholder="All Entities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Entities</SelectItem>
              {ENTITY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>{t}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Action</Label>
          <Select
            value={filterAction}
            onValueChange={(v) => {
              setFilterAction(v === "all" ? "" : v);
              setCursor(null);
            }}
          >
            <SelectTrigger className="w-52">
              <SelectValue placeholder="All Actions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              {ACTIONS.map((a) => (
                <SelectItem key={a} value={a}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">From</Label>
          <Input
            type="date"
            value={filterFrom}
            onChange={(e) => {
              setFilterFrom(e.target.value);
              setCursor(null);
            }}
            className="w-40"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">To</Label>
          <Input
            type="date"
            value={filterTo}
            onChange={(e) => {
              setFilterTo(e.target.value);
              setCursor(null);
            }}
            className="w-40"
          />
        </div>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear Filters
          </Button>
        )}
      </div>

      {isLoading && <p className="text-muted-foreground">Loading...</p>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Action</TableHead>
            <TableHead>Entity Type</TableHead>
            <TableHead>Entity ID</TableHead>
            <TableHead>Actor</TableHead>
            <TableHead>Time</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.data.map((log) => (
            <TableRow key={log.id}>
              <TableCell>
                <Badge variant="outline">{log.action}</Badge>
              </TableCell>
              <TableCell className="text-sm">{log.entityType}</TableCell>
              <TableCell className="text-sm font-mono text-xs">
                {log.entityId.slice(0, 8)}...
              </TableCell>
              <TableCell className="text-sm">
                {log.actor?.displayName ?? log.actorId.slice(0, 8) + "..."}
              </TableCell>
              <TableCell className="text-sm">
                {new Date(log.createdAt).toLocaleString()}
              </TableCell>
              <TableCell>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedLog(log)}
                >
                  Details
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {data?.data.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={6}
                className="text-center text-muted-foreground"
              >
                No audit logs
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

      <Dialog
        open={!!selectedLog}
        onOpenChange={(open) => !open && setSelectedLog(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Audit Log Detail</DialogTitle>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-muted-foreground">Action:</span>{" "}
                  {selectedLog.action}
                </div>
                <div>
                  <span className="text-muted-foreground">Entity:</span>{" "}
                  {selectedLog.entityType} / {selectedLog.entityId}
                </div>
                <div>
                  <span className="text-muted-foreground">Actor:</span>{" "}
                  {selectedLog.actor?.displayName ?? selectedLog.actorId}
                </div>
                <div>
                  <span className="text-muted-foreground">Time:</span>{" "}
                  {new Date(selectedLog.createdAt).toLocaleString()}
                </div>
              </div>
              {selectedLog.oldValue != null && (
                <div>
                  <p className="font-medium mb-1">Old Value:</p>
                  <pre className="bg-muted p-2 rounded text-xs overflow-auto">
                    {JSON.stringify(selectedLog.oldValue, null, 2)}
                  </pre>
                </div>
              )}
              {selectedLog.newValue != null && (
                <div>
                  <p className="font-medium mb-1">New Value:</p>
                  <pre className="bg-muted p-2 rounded text-xs overflow-auto">
                    {JSON.stringify(selectedLog.newValue, null, 2)}
                  </pre>
                </div>
              )}
              {selectedLog.metadata != null && (
                <div>
                  <p className="font-medium mb-1">Metadata:</p>
                  <pre className="bg-muted p-2 rounded text-xs overflow-auto">
                    {JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
