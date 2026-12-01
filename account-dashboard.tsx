"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR, { mutate as mutateCache } from "swr"
import { ArrowRight, Check, CircleAlert, KeyRound, LockKeyhole, LogOut, RefreshCw, ShieldCheck, Trash2, UserRound, Users } from "lucide-react"
import { AppShell } from "@/components/app-shell"
import { apiRequest } from "@/lib/api-client"
import { apiError, asRecord, firstString, readApiPayload, clearTokens } from "@/lib/api-client"
import { type AuthUser } from "@/lib/fastapi-auth"
import { fetchCurrentUser, SESSION_ENDPOINT } from "@/lib/session-api"
import styles from "./account-dashboard.module.css"

type Session = { id: string; label: string; detail: string; current: boolean }
type AdminUser = { id: string; email: string; name: string; role: string; active: boolean }

function listFrom(payload: unknown, keys: string[]): unknown[] {
  if (Array.isArray(payload)) return payload
  const root = asRecord(payload)
  const data = asRecord(root?.data)
  for (const record of [root, data]) for (const key of keys) if (Array.isArray(record?.[key])) return record[key] as unknown[]
  return []
}

function normalizeSessions(payload: unknown): Session[] {
  return listFrom(payload, ["sessions", "items", "results"]).flatMap((value) => {
    const row = asRecord(value)
    if (!row) return []
    const id = firstString(row.session_id, row.id)
    if (!id) return []
    return [{
      id,
      label: firstString(row.device, row.user_agent, row.label) ?? "Signed-in session",
      detail: [firstString(row.ip_address, row.ip), firstString(row.last_used_at, row.created_at)].filter(Boolean).join(" · ") || "Session details not provided",
      current: Boolean(row.is_current ?? row.current),
    }]
  })
}

function normalizeAdminUsers(payload: unknown): AdminUser[] {
  return listFrom(payload, ["users", "items", "results"]).flatMap((value) => {
    const row = asRecord(value)
    if (!row) return []
    const id = firstString(row.user_id, row.id)
    const email = firstString(row.email)
    if (!id || !email) return []
    return [{ id, email, name: firstString(row.full_name, row.name, row.display_name) ?? email.split("@")[0], role: firstString(row.role) ?? "unassigned", active: Boolean(row.is_active ?? row.active ?? true) }]
  })
}

async function fetchEndpointList(path: string): Promise<unknown> {
  const response = await apiRequest(path)
  const payload = await readApiPayload(response)
  if (!response.ok) throw new Error(apiError(payload, `Could not load data (${response.status}).`))
  return payload
}

export function AccountDashboard() {
  const router = useRouter()
  const { data: user, isLoading, error: sessionError, mutate: refreshUser } = useSWR<AuthUser | null>(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false, revalidateOnFocus: true })
  const { data: sessionPayload, error: sessionsError, mutate: refreshSessions } = useSWR(user ? "/api/v1/auth/sessions" : null, fetchEndpointList, { shouldRetryOnError: false, revalidateOnFocus: true })
  const isAdmin = Boolean(user && ["admin", "workspace_admin"].includes(user.role))
  const { data: adminPayload, error: adminError, mutate: refreshAdmin } = useSWR(isAdmin ? "/api/v1/admin/users" : null, fetchEndpointList, { shouldRetryOnError: false, revalidateOnFocus: true })
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")
  const sessions = normalizeSessions(sessionPayload)
  const adminUsers = normalizeAdminUsers(adminPayload)

  async function submitJson(event: FormEvent<HTMLFormElement>, path: string, success: string, onDone?: () => void) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = Object.fromEntries([...form.entries()].map(([key, value]) => [key, String(value)]))
    setBusy(path)
    setMessage("")
    setError("")
    try {
      const response = await apiRequest(path, { method: "PATCH", body: JSON.stringify(body) })
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, `Update failed (${response.status}).`))
      setMessage(success)
      await refreshUser()
      onDone?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed.")
    } finally {
      setBusy("")
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    await submitJson(event, "/api/v1/auth/change-password", "Password updated.")
  }

  async function signOut(all = false) {
    setBusy(all ? "logout-all" : "logout")
    setError("")
    setMessage("")
    try {
      const response = await apiRequest(`/api/v1/auth/${all ? "logout-all" : "logout"}`, { method: "POST" })
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, "Could not end the session."))
      clearTokens()
      await mutateCache(SESSION_ENDPOINT, null, { revalidate: false })
      router.replace("/login")
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not end the session.")
    } finally {
      setBusy("")
    }
  }

  async function revokeSession(id: string) {
    setBusy(id)
    setError("")
    setMessage("")
    try {
      const response = await apiRequest(`/api/v1/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE" })
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, "Could not revoke that session."))
      setMessage("Session revoked.")
      await refreshSessions()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not revoke that session.")
    } finally {
      setBusy("")
    }
  }

  async function updateRole(id: string, role: string) {
    setBusy(id)
    setError("")
    setMessage("")
    try {
      const response = await apiRequest(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ role }) })
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, "Could not update that user."))
      setMessage("User access updated.")
      await refreshAdmin()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update that user.")
    } finally {
      setBusy("")
    }
  }

  if (isLoading) return <AppShell active="account"><main className={styles.main}><div className={styles.loading}>Checking your secure session…</div></main></AppShell>
  if (!user) return <AppShell active="account"><main className={styles.main}><div className={styles.empty}><span><LockKeyhole /></span><h1>Sign in to manage your account</h1><p>Profile, sessions, and access controls are loaded from your FastAPI service.</p><Link href="/login">Sign in <ArrowRight /></Link>{sessionError && <small>{sessionError.message}</small>}</div></main></AppShell>

  return <AppShell active="account" user={user}>
    <main className={styles.main}>
      <div className={styles.heading}><div><p className={styles.eyebrow}><span /> ACCOUNT / SECURITY</p><h1>Account &amp; access</h1><p>Manage your profile and sessions. The API enforces every permission.</p></div><div className={styles.headingActions}><button type="button" onClick={() => void signOut(false)} disabled={Boolean(busy)}><LogOut /> {busy === "logout" ? "Signing out…" : "Sign out"}</button><button type="button" className={styles.dangerButton} onClick={() => void signOut(true)} disabled={Boolean(busy)}><ShieldCheck /> Sign out all</button></div></div>
      {error && <div className={styles.alert} role="alert"><CircleAlert />{error}</div>}{message && <div className={styles.success} role="status"><Check />{message}</div>}

      <div className={styles.topGrid}>
        <section className={styles.card} aria-labelledby="profile-heading"><div className={styles.sectionHead}><span className={styles.icon}><UserRound /></span><div><h2 id="profile-heading">Profile</h2><p>Your account details returned by <code>GET /api/v1/users/me</code></p></div></div><div className={styles.profileMeta}><span className={styles.avatar}>{(user.name ?? user.full_name ?? user.email).slice(0, 1).toUpperCase()}</span><div><strong>{user.name ?? user.full_name ?? user.email.split("@")[0]}</strong><small>{user.email}</small></div><span className={styles.role}>{user.role.replaceAll("_", " ")}</span></div>
          <form className={styles.form} onSubmit={(event) => void submitJson(event, "/api/v1/users/me", "Profile updated.")}><label>Full name<input name="full_name" defaultValue={user.full_name ?? user.name ?? ""} maxLength={120} /></label><label>Workspace<input name="workspace_name" defaultValue={user.workspace_name ?? user.workspace ?? ""} maxLength={120} /></label><button type="submit" disabled={Boolean(busy)}>{busy === "/api/v1/users/me" ? "Saving…" : "Save profile"} <ArrowRight /></button></form>
        </section>

        <section className={styles.card} aria-labelledby="password-heading"><div className={styles.sectionHead}><span className={styles.iconTeal}><KeyRound /></span><div><h2 id="password-heading">Change password</h2><p>Use your current password to confirm the update.</p></div></div><form className={styles.form} onSubmit={(event) => void changePassword(event)}><label>Current password<input name="current_password" type="password" autoComplete="current-password" required minLength={8} /></label><label>New password<input name="new_password" type="password" autoComplete="new-password" required minLength={8} /></label><button type="submit" disabled={Boolean(busy)}>{busy === "/api/v1/auth/change-password" ? "Updating…" : "Update password"} <ArrowRight /></button></form></section>
      </div>

      <section className={styles.card} aria-labelledby="sessions-heading"><div className={styles.sectionHead}><span className={styles.icon}><RefreshCw /></span><div><h2 id="sessions-heading">Active sessions</h2><p>Review and revoke authenticated sessions.</p></div><button className={styles.iconButton} type="button" aria-label="Refresh sessions" onClick={() => void refreshSessions()}><RefreshCw /></button></div>{sessionsError ? <p className={styles.inlineNote}>{sessionsError.message}</p> : sessions.length === 0 ? <p className={styles.inlineNote}>No session details are available from the API.</p> : <div className={styles.sessionList}>{sessions.map((session) => <article key={session.id}><span className={styles.sessionIcon}><LockKeyhole /></span><div><strong>{session.label}{session.current && <em>Current</em>}</strong><small>{session.detail}</small></div><button type="button" onClick={() => void revokeSession(session.id)} disabled={Boolean(busy) || session.current} aria-label={`Revoke session ${session.id}`} title={session.current ? "Use Sign out to end this session" : "Revoke session"}><Trash2 /></button></article>)}</div>}</section>

      {isAdmin && <section className={styles.card} aria-labelledby="admin-heading"><div className={styles.sectionHead}><span className={styles.iconAmber}><Users /></span><div><h2 id="admin-heading">Workspace administration</h2><p>Users are loaded from <code>GET /api/v1/admin/users</code>. Changes are verified by the API.</p></div></div>{adminError ? <p className={styles.inlineNote}>{adminError.message}</p> : adminUsers.length === 0 ? <p className={styles.inlineNote}>No user rows were returned.</p> : <div className={styles.userTable}><div className={styles.tableHead}><span>Member</span><span>Role</span><span>Update access</span></div>{adminUsers.map((member) => <div className={styles.userRow} key={member.id}><div><strong>{member.name}</strong><small>{member.email}</small></div><span className={styles.role}>{member.role.replaceAll("_", " ")}</span><select value={member.role} onChange={(event) => void updateRole(member.id, event.target.value)} disabled={busy === member.id} aria-label={`Update role for ${member.email}`}><option value="viewer">Viewer</option><option value="ml_analyst">ML Analyst</option><option value="workspace_admin">Workspace Admin</option></select></div>)}</div>}</section>}
      <p className={styles.note}><ShieldCheck /> Keep access tokens in the active tab only. The API remains the authority for role checks, session revocation, and protected data.</p>
    </main>
  </AppShell>
}
