import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { api, setTokens, clearTokens } from "./api";
import type { User, AuthResponse } from "./types";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadUser(): User | null {
  const raw = localStorage.getItem("user");
  if (!raw) return null;
  return JSON.parse(raw);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(loadUser);

  const handleAuthResponse = useCallback((data: AuthResponse["data"]) => {
    setTokens(data.accessToken, data.refreshToken);
    localStorage.setItem("user", JSON.stringify(data.user));
    setUser(data.user);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api<AuthResponse>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      handleAuthResponse(res.data);
    },
    [handleAuthResponse],
  );

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const res = await api<AuthResponse>("/auth/register", {
        method: "POST",
        body: { email, password, displayName },
      });
      handleAuthResponse(res.data);
    },
    [handleAuthResponse],
  );

  const logout = useCallback(() => {
    clearTokens();
    localStorage.removeItem("user");
    localStorage.removeItem("tenantId");
    localStorage.removeItem("tenantRole");
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated: !!user, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
