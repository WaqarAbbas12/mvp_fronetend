"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR, { mutate } from "swr"
import { ArrowDownToLine, ArrowRight, BadgeCheck, Building2, Check, CloudUpload, FileCheck2, FolderKey, LockKeyhole, LogOut, Network, ShieldAlert, ShieldCheck, UserRound, X } from "lucide-react"
import { AuthHeader } from "@/components/auth-header"
import { fetchCurrentUser, permissionIsActive, permissions, postAuthRequest, roleLabel, SESSION_ENDPOINT, workspaceName } from "@/lib/fastapi-auth"
import styles from "./auth-pages.module.css"

const permissionIcons = [CloudUpload, FileCheck2, FolderKey, Network, ArrowDownToLine]

export function AccountAccessPanel() {
  const router = useRouter()
  const { data: user, isLoading } = useSWR(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false, revalidateOnFocus: true })
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setLogoutError(null)
    setSigningOut(true)
    try {
      await postAuthRequest("logout")
      await mutate(SESSION_ENDPOINT, null, { revalidate: false })
      router.replace("/login")
      router.refresh()
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "Unable to sign out. Please try again.")
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className={styles.page}>
      <AuthHeader />
      <main className={styles.accountMain}>
        <div className={styles.accountHeading}>
          <div>
            <span className={styles.eyebrow}><span className={styles.eyebrowDot} /> ACCOUNT &amp; ACCESS</span>
            <h1>Workspace permissions</h1>
            <p>See what your current role can do. FastAPI remains the source of truth for every request.</p>
          </div>
          {user && <button type="button" className={styles.signOutButton} onClick={handleSignOut} disabled={signingOut}><LogOut aria-hidden="true" /> {signingOut ? "Signing out…" : "Sign out"}</button>}
        </div>

        {isLoading ? (
          <section className={styles.loadingCard} role="status">Checking your secure session…</section>
        ) : !user ? (
          <section className={styles.emptyCard}>
            <span className={styles.emptyIcon}><UserRound /></span>
            <h2>Sign in to view your access</h2>
            <p>Your account role and permissions are shown after FastAPI verifies your session.</p>
            <Link className={styles.primaryButton} href="/login">Sign in <ArrowRight /></Link>
          </section>
        ) : (
          <>
            <section className={styles.accountGrid}>
              <article className={styles.profileCard}>
                <div className={styles.profileTop}>
                  <span className={styles.avatar}>{(user.name ?? user.full_name ?? user.email).slice(0, 1).toUpperCase()}</span>
                  <span className={styles.verifiedBadge}><BadgeCheck aria-hidden="true" /> Session verified</span>
                </div>
                <p className={styles.cardEyebrow}>SIGNED IN AS</p>
                <h2>{user.name ?? user.full_name ?? user.email.split("@")[0]}</h2>
                <p className={styles.userEmail}>{user.email}</p>
                <div className={styles.profileDivider} />
                <div className={styles.detailRow}><span><Building2 aria-hidden="true" /> Workspace</span><strong>{workspaceName(user)}</strong></div>
                <div className={styles.detailRow}><span><ShieldCheck aria-hidden="true" /> Current role</span><strong className={styles.roleBadge}>{roleLabel(user.role)}</strong></div>
                <div className={styles.roleHint}><LockKeyhole aria-hidden="true" /> Permissions are attached to your FastAPI session.</div>
              </article>

              <article className={styles.roleCard}>
                <div className={styles.roleCardTop}><span className={styles.roleIcon}><ShieldCheck aria-hidden="true" /></span><span className={styles.verifiedBadge}><Check aria-hidden="true" /> Active role</span></div>
                <p className={styles.cardEyebrow}>ROLE ACCESS</p>
                <h2>{roleLabel(user.role)}</h2>
                <p>{user.role === "workspace_admin" ? "Manage model analysis, approved server paths, and report access." : user.role === "ml_analyst" ? "Analyze approved model artifacts and inspect sample reports." : user.role === "viewer" ? "Explore sample models and view available reports." : "Your workspace administrator has not assigned a role yet."}</p>
                <div className={styles.roleLegend}><span className={styles.legendGranted} /> Granted by your role <span className={styles.legendRestricted} /> Restricted</div>
              </article>
            </section>

            {logoutError && <p className={styles.formError} role="alert">{logoutError}</p>}

            <section className={styles.permissionsSection} aria-labelledby="permissions-title">
              <div className={styles.sectionTitle}><div><span className={styles.cardEyebrow}>API CAPABILITIES</span><h2 id="permissions-title">Active permissions</h2></div><span className={styles.permissionCount}>{permissions.filter((permission) => permissionIsActive(user, permission)).length} of {permissions.length} enabled</span></div>
              <div className={styles.permissionList}>
                {permissions.map((permission, index) => {
                  const Icon = permissionIcons[index]
                  const active = permissionIsActive(user, permission)
                  return (
                    <article className={styles.permissionRow} key={permission.key}>
                      <span className={active ? styles.permissionIconActive : styles.permissionIcon}><Icon aria-hidden="true" /></span>
                      <div className={styles.permissionCopy}><h3>{permission.title}</h3><p>{permission.description}</p></div>
                      <span className={active ? styles.allowedStatus : styles.restrictedStatus}>{active ? <><Check aria-hidden="true" /> Allowed</> : <><X aria-hidden="true" /> Restricted</>}</span>
                    </article>
                  )
                })}
              </div>
            </section>

            <section className={styles.securityNote} aria-labelledby="security-title">
              <span className={styles.securityIcon}><ShieldAlert aria-hidden="true" /></span>
              <div><h2 id="security-title">Safe model handling</h2><p>FastAPI must never call raw <code>pickle.load()</code> on untrusted files. Use restricted, isolated deserialization, validate provenance, and enforce role checks on every protected action.</p></div>
              <span className={styles.securityTag}>Security note</span>
            </section>
          </>
        )}
        <p className={styles.accountFoot}>The access panel is a convenience view. Every protected operation must be authorized by the FastAPI server.</p>
      </main>
    </div>
  )
}
