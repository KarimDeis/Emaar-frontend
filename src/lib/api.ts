const API_BASE = import.meta.env.VITE_API_BASE || "/api";

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  tenantId?: string;
  idempotencyKey?: string;
}

interface ApiError {
  error: { code: string; message: string; details?: unknown };
  meta?: { requestId: string };
}

export class ApiRequestError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, details?: unknown) {
    super(`${code}`);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getTokens() {
  const raw = localStorage.getItem("auth");
  if (!raw) return null;
  return JSON.parse(raw) as {
    accessToken: string;
    refreshToken: string;
  };
}

export function setTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem("auth", JSON.stringify({ accessToken, refreshToken }));
}

export function clearTokens() {
  localStorage.removeItem("auth");
}

async function refreshAccessToken(): Promise<string | null> {
  const tokens = getTokens();
  if (!tokens?.refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    setTokens(data.data.accessToken, data.data.refreshToken);
    return data.data.accessToken;
  } catch {
    return null;
  }
}

export async function api<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, tenantId, idempotencyKey, ...init } = options;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string>),
  };

  const tokens = getTokens();
  if (tokens?.accessToken) {
    headers["Authorization"] = `Bearer ${tokens.accessToken}`;
  }

  if (tenantId) {
    headers["X-Tenant-ID"] = tenantId;
  }

  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  let res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  // Auto-refresh on 401
  if (res.status === 401 && tokens?.refreshToken) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers["Authorization"] = `Bearer ${newToken}`;
      res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
    }
  }

  if (!res.ok) {
    const err: ApiError = await res.json().catch(() => ({
      error: { code: "UNKNOWN", message: res.statusText },
    }));
    throw new ApiRequestError(res.status, err.error.message, err.error.details);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export function uuid() {
  return crypto.randomUUID();
}
