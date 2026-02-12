import { Outlet, NavLink, useNavigate } from "react-router";
import { useAuth } from "@/lib/auth-context";
import { useTenant } from "@/lib/tenant-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { Tenant, ListResponse } from "@/lib/types";

export default function Layout() {
  const { user, logout } = useAuth();
  const { tenantId, tenantRole, setTenant } = useTenant();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: tenantsData } = useQuery({
    queryKey: queryKeys.tenants.all,
    queryFn: () => api<ListResponse<Tenant>>("/tenants"),
  });

  const currentTenant = tenantsData?.data.find((t) => t.id === tenantId);

  function handleLogout() {
    queryClient.clear();
    setTenant(null);
    logout();
    navigate("/login");
  }

  function handleSwitchTenant() {
    queryClient.clear();
    setTenant(null);
    navigate("/tenants");
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded text-sm font-medium transition-colors ${
      isActive
        ? "bg-primary text-primary-foreground"
        : "text-muted-foreground hover:text-foreground hover:bg-muted"
    }`;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b">
        <div className="container mx-auto px-4 flex items-center justify-between h-14">
          <div className="flex items-center gap-6">
            <span className="font-bold text-lg">Emaar</span>
            <nav className="flex items-center gap-1">
              <NavLink to="/tenants" className={linkClass}>
                Tenants
              </NavLink>
              <NavLink to="/items" className={linkClass}>
                Items
              </NavLink>
              {tenantId && (
                <>
                  <NavLink to="/workflows" className={linkClass}>
                    Workflows
                  </NavLink>
                  <NavLink to="/members" className={linkClass}>
                    Members
                  </NavLink>
                  {tenantRole && ["APPROVER", "ADMIN"].includes(tenantRole) && (
                    <NavLink to="/delegations" className={linkClass}>
                      Delegations
                    </NavLink>
                  )}
                  <NavLink to="/sla" className={linkClass}>
                    SLA
                  </NavLink>
                  {tenantRole === "ADMIN" && (
                    <NavLink to="/audit" className={linkClass}>
                      Audit
                    </NavLink>
                  )}
                </>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {currentTenant && (
              <Button variant="ghost" size="sm" onClick={handleSwitchTenant}>
                <Badge variant="secondary" className="mr-2">
                  {tenantRole}
                </Badge>
                {currentTenant.name}
              </Button>
            )}
            <span className="text-sm text-muted-foreground">
              {user?.displayName}
            </span>
            <Button variant="outline" size="sm" onClick={handleLogout}>
              Logout
            </Button>
          </div>
        </div>
      </header>
      <main className="container mx-auto px-4 py-6 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
