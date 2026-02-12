import { Navigate } from "react-router";
import { useTenant } from "@/lib/tenant-context";
import type { TenantRole } from "@/lib/types";
import type { ReactNode } from "react";

interface RoleGuardProps {
  allowed: TenantRole[];
  children: ReactNode;
}

export function RoleGuard({ allowed, children }: RoleGuardProps) {
  const { tenantRole } = useTenant();
  if (!tenantRole || !allowed.includes(tenantRole)) return null;
  return <>{children}</>;
}

interface RequireRoleProps {
  roles: TenantRole[];
  children: ReactNode;
}

export function RequireRole({ roles, children }: RequireRoleProps) {
  const { tenantRole } = useTenant();
  if (!tenantRole || !roles.includes(tenantRole)) {
    return <Navigate to="/items" replace />;
  }
  return <>{children}</>;
}
