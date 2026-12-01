import { apiUrl } from "@/lib/api"

export const SESSION_ENDPOINT = apiUrl("/api/v1/auth/me")
export const AUTH_ENDPOINT = apiUrl("/api/v1/auth")
export type WorkspaceRole = "viewer" | "ml_analyst" | "workspace_admin" | "unassigned"

export type AuthUser = {
  id?: string
  email: string
  name?: string
  full_name?: string
  organization?: string
  organization_name?: string
  workspace?: string
  workspace_name?: string
  role: WorkspaceRole
  permissions?: string[]
}

type PermissionKey =
  | "upload_models"
  | "validate_server_paths"
  | "run_server_paths"
  | "run_sample_models"
  | "download_reports"

export type Permission = {
  key: PermissionKey
  title: string
  description: string
  roles: WorkspaceRole[]
}

export const permissions: Permission[] = [
  {
    key: "upload_models",
    title: "Upload model artifacts",
    description: "Submit .pkl and .joblib files for analysis.",
    roles: ["ml_analyst", "workspace_admin"],
  },
  {
    key: "validate_server_paths",
    title: "Validate approved server paths",
    description: "Check a server-side path before analysis.",
    roles: ["workspace_admin"],
  },
  {
    key: "run_server_paths",
    title: "Run approved server-path analysis",
    description: "Analyze a file from an approved server location.",
    roles: ["workspace_admin"],
  },
  {
    key: "run_sample_models",
    title: "Run sample models",
    description: "Use the curated sample-model catalog.",
    roles: ["viewer", "ml_analyst", "workspace_admin"],
  },
  {
    key: "download_reports",
    title: "Download analysis reports",
    description: "Download reports available to your account.",
    roles: ["viewer", "ml_analyst", "workspace_admin"],
  },
]

function normalizeRole(value: unknown): WorkspaceRole {
  const role = typeof value === "string" ? value.trim().toLowerCase().replace(/[\s-]+/g, "_") : ""
  if (role === "viewer") return "viewer"
  if (role === "ml_analyst" || role === "analyst") return "ml_analyst"
  if (role === "workspace_admin" || role === "admin") return "workspace_admin"
  return "unassigned"
}

function normalizeUser(value: unknown, sessionPermissions?: unknown): AuthUser | null {
  if (!value || typeof value !== "object") return null
  const raw = value as Record<string, unknown>
  if (typeof raw.email !== "string") return null
  const permissionsValue = Array.isArray(raw.permissions)
    ? raw.permissions
    : Array.isArray(sessionPermissions)
      ? sessionPermissions
      : undefined

  return {
    id: typeof raw.id === "string" ? raw.id : undefined,
    email: raw.email,
    name: typeof raw.name === "string" ? raw.name : undefined,
    full_name: typeof raw.full_name === "string" ? raw.full_name : undefined,
    organization: typeof raw.organization === "string" ? raw.organization : undefined,
    organization_name: typeof raw.organization_name === "string" ? raw.organization_name : undefined,
    workspace: typeof raw.workspace === "string" ? raw.workspace : undefined,
    workspace_name: typeof raw.workspace_name === "string" ? raw.workspace_name : undefined,
    role: normalizeRole(raw.role),
    permissions: permissionsValue?.filter((item): item is string => typeof item === "string"),
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  let response: Response
  try {
    response = await fetch(SESSION_ENDPOINT, {
      credentials: "include",
      cache: "no-store",
    })
  } catch {
    throw new Error("The authentication service could not be reached.")
  }

  if (response.status === 401 || response.status === 403) return null
  if (!response.ok) throw new Error("The FastAPI session endpoint is not available.")

  const payload = await response.json().catch(() => null)
  const session = payload && typeof payload === "object" ? payload as Record<string, unknown> : {}
  const user = session.user ?? (session.data && typeof session.data === "object" ? (session.data as Record<string, unknown>).user : undefined) ?? payload
  return normalizeUser(user, session.permissions)
}

export async function postAuthRequest(path: "login" | "register" | "logout", body?: Record<string, string>): Promise<void> {
  let response: Response
  try {
    response = await fetch(`${AUTH_ENDPOINT}/${path}`, {
      method: "POST",
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error("The authentication service could not be reached. Please try again shortly.")
  }

  if (response.ok) return
  if (response.status === 401) throw new Error("Those sign-in details could not be verified.")
  if (response.status === 409 || response.status === 422) throw new Error("Check the details you entered and try again.")
  throw new Error("Authentication is temporarily unavailable. Please try again shortly.")
}

export function roleLabel(role: WorkspaceRole): string {
  if (role === "viewer") return "Viewer"
  if (role === "ml_analyst") return "ML Analyst"
  if (role === "workspace_admin") return "Workspace Admin"
  return "Role pending"
}

export function permissionIsActive(user: AuthUser, permission: Permission): boolean {
  if (user.permissions) return user.permissions.includes(permission.key)
  return permission.roles.includes(user.role)
}

export function workspaceName(user: AuthUser): string {
  return user.workspace_name ?? user.workspace ?? user.organization_name ?? user.organization ?? "Personal workspace"
}

export function displayName(user: AuthUser): string {
  return user.name ?? user.full_name ?? user.email.split("@")[0] ?? "SeroDeep member"
}
