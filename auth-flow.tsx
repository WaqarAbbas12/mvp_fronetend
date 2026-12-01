"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR, { mutate } from "swr"
import { ArrowLeft, ArrowRight, Check, KeyRound, LockKeyhole, Mail, ShieldCheck } from "lucide-react"
import { AgentMark } from "@/components/serodeep-landing"
import { apiRequest, apiError, readApiPayload, storeTokens } from "@/lib/api-client"
import { fetchCurrentUser, SESSION_ENDPOINT } from "@/lib/session-api"
import styles from "./auth-flow.module.css"

type AuthMode = "login" | "signup"
type FlowMode = AuthMode | "verify" | "forgot" | "reset"

export function AuthFlow({ mode, googleAuthError = false }: { mode: AuthMode; googleAuthError?: boolean }) {
  const router = useRouter()
  const { data: user, isLoading: checkingSession } = useSWR(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false })
  const [flow, setFlow] = useState<FlowMode>(mode)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [workspace, setWorkspace] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState(googleAuthError ? "Sign-in could not be completed. Please try again." : "")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  const heading = flow === "signup" ? "Create your account" : flow === "verify" ? "Verify your email" : flow === "forgot" ? "Reset your password" : flow === "reset" ? "Choose a new password" : "Welcome back"

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setNotice("")
    try {
      if (flow === "login") {
        const response = await apiRequest("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email: email.trim(), password }) })
        const payload = await readApiPayload(response)
        if (!response.ok) throw new Error(apiError(payload, "Sign-in failed. Check your email and password."))
        storeTokens(payload)
        await mutate(SESSION_ENDPOINT)
        router.replace("/workspace")
        router.refresh()
        return
      }

      if (flow === "signup") {
        const response = await apiRequest("/api/v1/auth/register", { method: "POST", body: JSON.stringify({ email: email.trim(), password, workspace_name: workspace.trim() }) })
        const payload = await readApiPayload(response)
        if (!response.ok) throw new Error(apiError(payload, "Account registration failed."))
        storeTokens(payload)
        const root = payload && typeof payload === "object" ? payload as Record<string, unknown> : {}
        if (root.access_token || (root.data && typeof root.data === "object" && "access_token" in root.data)) {
          await mutate(SESSION_ENDPOINT)
          router.replace("/workspace")
          router.refresh()
          return
        }
        setFlow("verify")
        setNotice("Account created. Enter the verification code sent to your email.")
        return
      }

      if (flow === "verify") {
        let response = await apiRequest("/api/v1/auth/verify-email", { method: "POST", body: JSON.stringify({ email: email.trim(), token: code.trim() }) })
        let payload = await readApiPayload(response)
        if (response.status === 422) {
          response = await apiRequest("/api/v1/auth/verify-email", { method: "POST", body: JSON.stringify({ email: email.trim(), code: code.trim() }) })
          payload = await readApiPayload(response)
        }
        if (!response.ok) throw new Error(apiError(payload, "Email verification failed. Check the code and try again."))
        storeTokens(payload)
        setFlow("login")
        setNotice("Email verified. Sign in to continue.")
        return
      }

      if (flow === "forgot") {
        const response = await apiRequest("/api/v1/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: email.trim() }) })
        const payload = await readApiPayload(response)
        if (!response.ok) throw new Error(apiError(payload, "Could not start the password reset."))
        setFlow("reset")
        setNotice("If the account exists, a reset code has been sent. Enter it below.")
        return
      }

      const response = await apiRequest("/api/v1/auth/reset-password", { method: "POST", body: JSON.stringify({ email: email.trim(), token: code.trim(), new_password: password }) })
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, "Password reset failed. Check the reset code and try again."))
      setPassword("")
      setCode("")
      setFlow("login")
      setNotice("Password updated. Sign in with your new password.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The authentication service is unavailable.")
    } finally {
      setBusy(false)
    }
  }

  async function resendCode() {
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const response = await apiRequest("/api/v1/auth/resend-verification", { method: "POST", body: JSON.stringify({ email: email.trim() }) })
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, "Could not resend the verification code."))
      setNotice("A new verification code has been sent if this email is registered.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not resend the code.")
    } finally {
      setBusy(false)
    }
  }

  return <main className={styles.page}>
    <header className={styles.header}><Link className={styles.brand} href="/workspace"><AgentMark /><span>SeroDeep<span> AI</span></span></Link><Link className={styles.backLink} href="/workspace"><ArrowLeft /> Back to workspace</Link></header>
    <div className={styles.layout}>
      <section className={styles.story}>
        <p className={styles.eyebrow}><span /> SECURE MODEL WORKSPACES</p>
        <h1>Reconstruct the model.<br /><span>Keep the evidence.</span></h1>
        <p className={styles.storyCopy}>A focused workspace for understanding how scikit-learn artifacts were likely trained, with provenance attached to each claim.</p>
        <div className={styles.trustList}><div><span><ShieldCheck /></span><p><strong>Evidence-first analysis</strong><small>Inspect detection, reconstruction, and inference separately.</small></p></div><div><span><LockKeyhole /></span><p><strong>Protected workspace</strong><small>Your API enforces access for every protected request.</small></p></div></div>
      </section>
      <section className={styles.card} aria-labelledby="auth-heading">
        <div className={styles.cardMark}><AgentMark large /></div>
        <div className={styles.session} role="status"><span className={user ? styles.onlineDot : styles.dot} />{checkingSession ? "Checking session" : user ? `Signed in as ${user.email}` : "Secure account access"}</div>
        <h2 id="auth-heading">{heading}</h2>
        <p className={styles.intro}>{flow === "signup" ? "Create an account to start analyzing model artifacts." : flow === "verify" ? "Confirm the address used when registering." : flow === "forgot" ? "Request a one-time code to reset your password." : flow === "reset" ? "Use the code sent to your email to set a new password." : "Sign in to upload models and view protected analysis results."}</p>
        {user ? <div className={styles.signedIn}><span><Check /></span><div><strong>You&apos;re already signed in</strong><small>{user.email}</small></div><Link href="/workspace">Open workspace <ArrowRight /></Link></div> : <>
          {(flow === "login" || flow === "signup") && <div className={styles.tabs}><button type="button" className={flow === "login" ? styles.activeTab : ""} onClick={() => { setFlow("login"); setError(""); setNotice("") }}>Sign in</button><button type="button" className={flow === "signup" ? styles.activeTab : ""} onClick={() => { setFlow("signup"); setError(""); setNotice("") }}>Create account</button></div>}
          <form className={styles.form} onSubmit={submit}>
            {flow === "signup" && <label className={styles.field}><span>Workspace name</span><input autoComplete="organization" value={workspace} onChange={(event) => setWorkspace(event.target.value)} placeholder="Research team" maxLength={120} required /></label>}
            {flow !== "reset" && <label className={styles.field}><span>Email address</span><span className={styles.inputWrap}><Mail /><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" required maxLength={254} /></span></label>}
            {(flow === "verify" || flow === "reset") && <label className={styles.field}><span>{flow === "verify" ? "Verification code" : "Password reset code"}</span><span className={styles.inputWrap}><KeyRound /><input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" inputMode="numeric" required maxLength={256} placeholder="Enter the code from your email" /></span></label>}
            {(flow === "login" || flow === "signup" || flow === "reset") && <label className={styles.field}><span>{flow === "reset" ? "New password" : "Password"}</span><span className={styles.inputWrap}><LockKeyhole /><input type="password" autoComplete={flow === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} placeholder={flow === "login" ? "Enter your password" : "At least 8 characters"} /></span></label>}
            {error && <p className={styles.error} role="alert">{error}</p>}{notice && <p className={styles.notice} role="status">{notice}</p>}
            <button className={styles.submit} type="submit" disabled={busy}>{busy ? "Please wait…" : flow === "login" ? "Sign in" : flow === "signup" ? "Create account" : flow === "verify" ? "Verify email" : flow === "forgot" ? "Send reset code" : "Update password"}<ArrowRight /></button>
          </form>
          {flow === "verify" && <button type="button" className={styles.resend} onClick={() => void resendCode()} disabled={busy}>Resend verification code</button>}
          {flow === "login" && <button type="button" className={styles.textAction} onClick={() => { setFlow("forgot"); setError(""); setNotice("") }}>Forgot password?</button>}
          {flow === "forgot" && <button type="button" className={styles.textAction} onClick={() => { setFlow("login"); setError(""); setNotice("") }}>Back to sign in</button>}
          {flow === "reset" && <button type="button" className={styles.textAction} onClick={() => { setFlow("forgot"); setError(""); setNotice("") }}>Request another reset code</button>}
        </>}
        <p className={styles.footnote}><LockKeyhole /> Access tokens remain in this browser tab; the API is the authority for session permissions.</p>
      </section>
    </div>
  </main>
}
