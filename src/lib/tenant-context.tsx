import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type { TenantRole } from "./types";

interface TenantContextValue {
  tenantId: string | null;
  tenantRole: TenantRole | null;
  setTenant: (id: string | null, role?: TenantRole | null) => void;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export function TenantProvider({ children }: { children: ReactNode }) {
  const [tenantId, setTenantIdState] = useState<string | null>(
    () => localStorage.getItem("tenantId"),
  );
  const [tenantRole, setTenantRoleState] = useState<TenantRole | null>(
    () => localStorage.getItem("tenantRole") as TenantRole | null,
  );

  const setTenant = useCallback((id: string | null, role?: TenantRole | null) => {
    if (id) {
      localStorage.setItem("tenantId", id);
    } else {
      localStorage.removeItem("tenantId");
    }
    if (role) {
      localStorage.setItem("tenantRole", role);
    } else {
      localStorage.removeItem("tenantRole");
    }
    setTenantIdState(id);
    setTenantRoleState(role ?? null);
  }, []);

  return (
    <TenantContext.Provider value={{ tenantId, tenantRole, setTenant }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within TenantProvider");
  return ctx;
}
