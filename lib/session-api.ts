import { apiRequest, asRecord, readApiPayload, firstString } from "@/lib/api-client"
import { apiUrl } from "@/lib/api"
import type { AuthUser, WorkspaceRole } from "@/lib/fastapi-auth"

export const SESSION_ENDPOINT = apiUrl("/api/v1/users/me")

function normalizeRole(value: unknown): WorkspaceRole {
  const normalized = typeof value === "string" ? value.trim().toLowerCase().replace(/[\s-]+/g, "_") : ""
  if (normalized === "viewer") return "viewer"
  if (normalized === "analyst" || normalized === "ml_analyst") return "ml_analyst"
  if (normalized === "admin" || normalized === "workspace_admin") return "workspace_admin"
  return "unassigned"
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  let response = await apiRequest("/api/v1/users/me")
  if (response.status === 404) response = await apiRequest("/api/v1/auth/me")
  if (response.status === 401 || response.status === 403) return null
  const payload = await readApiPayload(response)
  if (!response.ok) throw new Error(`The account service returned an error (${response.status}).`)
  const root = asRecord(payload) ?? {}
  const data = asRecord(root.data) ?? {}
  const user = asRecord(root.user) ?? asRecord(data.user) ?? data
  const email = firstString(user.email)
  if (!email) return null
  const permissionValues = Array.isArray(user.permissions) ? user.permissions : Array.isArray(root.permissions) ? root.permissions : undefined
  return {
    id: firstString(user.id, user.user_id),
    email,
    name: firstString(user.name, user.display_name),
    full_name: firstString(user.full_name, user.name),
    organization: firstString(user.organization),
    organization_name: firstString(user.organization_name, user.workspace_name),
    workspace: firstString(user.workspace),
    workspace_name: firstString(user.workspace_name, user.organization_name),
    role: normalizeRole(user.role),
    permissions: permissionValues?.filter((permission): permission is string => typeof permission === "string"),
  }
}
