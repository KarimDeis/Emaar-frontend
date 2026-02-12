import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { TenantProvider, useTenant } from "@/lib/tenant-context";
import { Toaster } from "@/components/ui/sonner";
import Layout from "@/components/layout";
import { RequireRole } from "@/components/role-guard";
import LoginPage from "@/pages/login";
import TenantsPage from "@/pages/tenants";
import ItemsPage from "@/pages/items";
import ItemDetailPage from "@/pages/item-detail";
import WorkflowsPage from "@/pages/workflows";
import MembersPage from "@/pages/members";
import AuditPage from "@/pages/audit";
import SlaPage from "@/pages/sla";
import DelegationsPage from "@/pages/delegations";
import type { ReactNode } from "react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

function RequireTenant({ children }: { children: ReactNode }) {
  const { tenantId } = useTenant();
  if (!tenantId) return <Navigate to="/tenants" replace />;
  return children;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TenantProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <RequireAuth>
                    <Layout />
                  </RequireAuth>
                }
              >
                <Route path="/tenants" element={<TenantsPage />} />
                <Route path="/items" element={<ItemsPage />} />
                <Route
                  path="/items/:id"
                  element={
                    <RequireTenant>
                      <ItemDetailPage />
                    </RequireTenant>
                  }
                />
                <Route
                  path="/workflows"
                  element={
                    <RequireTenant>
                      <WorkflowsPage />
                    </RequireTenant>
                  }
                />
                <Route
                  path="/members"
                  element={
                    <RequireTenant>
                      <MembersPage />
                    </RequireTenant>
                  }
                />
                <Route
                  path="/delegations"
                  element={
                    <RequireTenant>
                      <RequireRole roles={["APPROVER", "ADMIN"]}>
                        <DelegationsPage />
                      </RequireRole>
                    </RequireTenant>
                  }
                />
                <Route
                  path="/sla"
                  element={
                    <RequireTenant>
                      <SlaPage />
                    </RequireTenant>
                  }
                />
                <Route
                  path="/audit"
                  element={
                    <RequireTenant>
                      <RequireRole roles={["ADMIN"]}>
                        <AuditPage />
                      </RequireRole>
                    </RequireTenant>
                  }
                />
              </Route>
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster />
        </TenantProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
