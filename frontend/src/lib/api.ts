/**
 * Small fetch wrapper with JWT handling.
 * - Access/refresh tokens are kept in localStorage.
 * - On a 401 the refresh token is used once, then the request is retried.
 */
const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

const ACCESS = "tup.access";
const REFRESH = "tup.refresh";

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, data: unknown) {
    super(extractMessage(data) ?? `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
}

function extractMessage(data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const d = data as Record<string, unknown>;
  if (Array.isArray(d.errors) && d.errors.length) return d.errors.join(" ");
  if (typeof d.detail === "string") return d.detail;
  const first = Object.entries(d)[0];
  if (first) {
    const [field, val] = first;
    const msg = Array.isArray(val) ? val[0] : val;
    if (typeof msg === "string") return field === "non_field_errors" ? msg : `${field.replace(/_/g, " ")}: ${msg}`;
  }
  return undefined;
}

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS);
  },
  get refresh() {
    return localStorage.getItem(REFRESH);
  },
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS, access);
    if (refresh) localStorage.setItem(REFRESH, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
};

let refreshing: Promise<boolean> | null = null;

async function refreshAccess(): Promise<boolean> {
  if (!tokens.refresh) return false;
  refreshing ??= fetch(`${BASE}/api/auth/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: tokens.refresh }),
  })
    .then(async (r) => {
      if (!r.ok) {
        tokens.clear();
        return false;
      }
      const data = await r.json();
      tokens.set(data.access, data.refresh);
      return true;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

type Options = Omit<RequestInit, "body"> & { body?: unknown; auth?: boolean };

export async function api<T>(path: string, opts: Options = {}, retry = true): Promise<T> {
  const { body, auth = true, headers, ...rest } = opts;
  const isForm = body instanceof FormData;
  const h: Record<string, string> = { Accept: "application/json", ...(headers as Record<string, string>) };
  if (!isForm && body !== undefined) h["Content-Type"] = "application/json";
  if (auth && tokens.access) h.Authorization = `Bearer ${tokens.access}`;

  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: h,
    body: isForm ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth && retry && tokens.refresh) {
    if (await refreshAccess()) return api<T>(path, opts, false);
  }
  if (res.status === 204) return undefined as T;
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : "";
};
