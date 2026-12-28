import { BRAND } from "@/config/brand";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

// In-memory token storage for non-Supabase local fallback / tests.
let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;

export function setAuthTokens(accessToken: string | null, csrfToken: string | null) {
  inMemoryAccessToken = accessToken;
  inMemoryCsrfToken = csrfToken;
}

export async function getActiveAccessToken(): Promise<string | null> {
  if (isSupabaseConfigured) {
    const sb = getSupabase();
    if (sb) {
      const { data } = await sb.auth.getSession();
      if (data.session?.access_token) return data.session.access_token;
    }
  }
  return inMemoryAccessToken;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = await res.json();
    if (body?.error) {
      return new ApiError(
        res.status,
        body.error.code || "api_error",
        body.error.message || "Request failed.",
        body.error.details
      );
    }
  } catch {
    // Non-JSON response
  }
  return new ApiError(res.status, "http_error", res.statusText || "Request failed.");
}

let refreshPromise: Promise<boolean> | null = null;

export async function silentRefresh(): Promise<boolean> {
  if (isSupabaseConfigured) {
    const sb = getSupabase();
    if (!sb) return false;
    const { data } = await sb.auth.getSession();
    if (data.session?.access_token) {
      setAuthTokens(data.session.access_token, null);
      return true;
    }
    return false;
  }
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const csrf = inMemoryCsrfToken || readCookie("crewline_csrf");
    if (!csrf) return false;
    try {
      const res = await fetch(`${BRAND.apiUrl}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRF-Token": csrf },
      });
      if (!res.ok) {
        setAuthTokens(null, null);
        return false;
      }
      const data = await res.json();
      setAuthTokens(data.access_token, data.csrf_token);
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  isRetry?: boolean;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuth = false, isRetry = false, headers: rawHeaders, ...rest } = options;
  const headers = new Headers(rawHeaders);

  if (!(rest.body instanceof FormData) && rest.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!skipAuth) {
    const token = await getActiveAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
      inMemoryAccessToken = token;
    }
  }

  const res = await fetch(`${BRAND.apiUrl}${path}`, {
    credentials: "include",
    ...rest,
    headers,
  });

  if (res.status === 401 && !skipAuth && !isRetry && path !== "/auth/login") {
    if (isSupabaseConfigured) {
      const sb = getSupabase();
      const { data } = (await sb?.auth.refreshSession()) || { data: null };
      if (data?.session?.access_token) {
        setAuthTokens(data.session.access_token, null);
        return apiFetch<T>(path, { ...options, isRetry: true });
      }
    } else {
      const refreshed = await silentRefresh();
      if (refreshed) {
        return apiFetch<T>(path, { ...options, isRetry: true });
      }
    }
  }

  if (!res.ok) {
    throw await parseError(res);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export function formatMoneyMinor(minor: number | null, currency: string | null): string {
  if (minor === null || minor === undefined) return "Quote";
  const code = (currency || BRAND.defaultCurrency).toUpperCase();
  const locale = code === "INR" ? "en-IN" : undefined;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "INR" && minor % 100 === 0 ? 0 : 2,
    }).format(minor / 100);
  } catch {
    return code === "INR" ? `₹${(minor / 100).toFixed(2)}` : `${code} ${(minor / 100).toFixed(2)}`;
  }
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "Not scheduled";
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}
