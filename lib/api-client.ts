import { apiUrl } from "@/lib/api"

const ACCESS_TOKEN_KEY = "serodeep.access-token"
const REFRESH_TOKEN_KEY = "serodeep.refresh-token"

export type ApiRecord = Record<string, unknown>

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null
  try {
    return window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
  } catch {
    return null
  }
}

export function storeTokens(payload: unknown): void {
  if (typeof window === "undefined") return
  const root = asRecord(payload)
  const data = asRecord(root?.data)
  const tokens = asRecord(root?.tokens)
  const accessToken = [root?.access_token, data?.access_token, tokens?.access_token].find((value): value is string => typeof value === "string" && value.length > 0)
  const refreshToken = [root?.refresh_token, data?.refresh_token, tokens?.refresh_token].find((value): value is string => typeof value === "string" && value.length > 0)
  try {
    if (accessToken) window.sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
    if (refreshToken) window.sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  } catch {
    // The API may also establish an HTTP-only cookie session when browser storage is unavailable.
  }
}

export function clearTokens(): void {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.removeItem(ACCESS_TOKEN_KEY)
    window.sessionStorage.removeItem(REFRESH_TOKEN_KEY)
  } catch {
    // The server-side logout remains authoritative if browser storage is unavailable.
  }
}

export async function readApiPayload(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

export function asRecord(value: unknown): ApiRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as ApiRecord : null
}

export function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim()
}

export function apiError(payload: unknown, fallback: string): string {
  const root = asRecord(payload)
  const detail = asRecord(root?.detail)
  const message = [root?.message, root?.detail, root?.error, detail?.message]
    .find((value): value is string => typeof value === "string" && value.trim().length > 0)
  if (message) return message.trim()
  if (typeof payload === "string" && payload.trim()) return payload.trim().slice(0, 320)
  return fallback
}

let refreshPromise: Promise<boolean> | null = null

async function refreshAccessToken(): Promise<boolean> {
  if (typeof window === "undefined") return false
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    let refreshToken: string | null = null
    try {
      refreshToken = window.sessionStorage.getItem(REFRESH_TOKEN_KEY)
    } catch {
      return false
    }
    const headers = new Headers({ Accept: "application/json" })
    const body = refreshToken ? JSON.stringify({ refresh_token: refreshToken }) : undefined
    if (body) headers.set("Content-Type", "application/json")
    try {
      const response = await fetch(apiUrl("/api/v1/auth/refresh"), {
        method: "POST",
        headers,
        body,
        credentials: "include",
        cache: "no-store",
      })
      if (!response.ok) return false
      storeTokens(await readApiPayload(response))
      return Boolean(getAccessToken()) || response.ok
    } catch {
      return false
    }
  })().finally(() => {
    refreshPromise = null
  })
  return refreshPromise
}

async function performRequest(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set("Accept", headers.get("Accept") ?? "application/json")
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  const token = getAccessToken()
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`)
  return fetch(apiUrl(path), {
    ...init,
    headers,
    credentials: init.credentials ?? "include",
    cache: init.cache ?? "no-store",
  })
}

export async function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await performRequest(path, init)
  if (response.status !== 401 || path.endsWith("/auth/refresh") || path.endsWith("/auth/login")) return response
  if (!await refreshAccessToken()) return response
  return performRequest(path, init)
}

export async function requestJson(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await apiRequest(path, init)
  const payload = await readApiPayload(response)
  if (!response.ok) throw new Error(apiError(payload, `Request failed (${response.status}).`))
  return payload
}
