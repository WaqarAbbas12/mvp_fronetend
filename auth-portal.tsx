"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR, { mutate } from "swr"
import { ArrowRight, Check, Fingerprint, LockKeyhole, Mail } from "lucide-react"
import { AuthHeader } from "@/components/auth-header"
import { AgentMark } from "@/components/serodeep-landing"
import { fetchCurrentUser, postAuthRequest, SESSION_ENDPOINT, workspaceName } from "@/lib/fastapi-auth"
import styles from "./auth-pages.module.css"

type AuthMode = "login" | "signup"
const AUTH_PROVIDERS_ENDPOINT = "/api/v1/auth/providers"

export function AuthPortal({ mode, googleAuthError = false }: { mode: AuthMode; googleAuthError?: boolean }) {
  const isSignup = mode === "signup"
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [workspace, setWorkspace] = useState("")
  const [errorMessage, setErrorMessage] = useState<string | null>(googleAuthError ? "Google sign-in could not be completed. Please try again or use your email and password." : null)
  const [submitting, setSubmitting] = useState(false)
  const { data: currentUser, isLoading: checkingSession } = useSWR(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false })
  const { data: authProviders } = useSWR<{ google: boolean }>(AUTH_PROVIDERS_ENDPOINT, async (url) => {
    const response = await fetch(url, { cache: "no-store" })
    if (!response.ok) return { google: false }
    return response.json()
  }, { shouldRetryOnError: false, revalidateOnFocus: false })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setSubmitting(true)
    try {
      await postAuthRequest(isSignup ? "register" : "login", isSignup
        ? { email: email.trim(), password, workspace_name: workspace.trim() }
        : { email: email.trim(), password })
      await mutate(SESSION_ENDPOINT)
      router.push("/account")
      router.refresh()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to complete sign in. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={styles.page}>
      <AuthHeader />
      <main className={styles.authMain}>
        <section className={styles.story} aria-labelledby="auth-story-title">
          <span className={styles.eyebrow}><span className={styles.eyebrowDot} /> SECURE MODEL WORKSPACES</span>
          <h1 id="auth-story-title">Clarity for your models.<br /> <span>Control for your team.</span></h1>
          <p className={styles.storyCopy}>Trace how models were built, then make sure every action stays in the right hands.</p>
          <div className={styles.trustList}>
            <div><span className={styles.trustIcon}><LockKeyhole /></span><span><strong>Private by default</strong><small>Workspace access is role-aware.</small></span></div>
            <div><span className={styles.trustIcon}><Fingerprint /></span><span><strong>Evidence, not guesswork</strong><small>Model insights stay tied to provenance.</small></span></div>
          </div>
          <div className={styles.storyFoot}><span className={styles.liveDot} /> Restricted deserialization. Explicit permissions.</div>
        </section>

        <section className={styles.authCard} aria-labelledby="auth-title">
          <div className={styles.cardMark}><AgentMark large /></div>
          <div className={styles.sessionLine} role="status" aria-live="polite">
            <span className={currentUser ? styles.sessionDotActive : styles.sessionDot} />
            {checkingSession ? "Checking session" : currentUser ? `Signed in · ${workspaceName(currentUser)}` : "Secure workspace access"}
          </div>
          <h2 id="auth-title">{isSignup ? "Create your workspace" : <>Welcome to SeroDeep <span className={styles.brandAccent}>AI</span></>}</h2>
          <p className={styles.cardIntro}>{isSignup ? "Start with a secure account for your team." : "Sign in to continue to your model workspace."}</p>

          <div className={styles.tabs} role="tablist" aria-label="Authentication">
            <Link href="/login" role="tab" aria-selected={!isSignup} className={!isSignup ? styles.tabActive : styles.tab}>Sign in</Link>
            <Link href="/signup" role="tab" aria-selected={isSignup} className={isSignup ? styles.tabActive : styles.tab}>Create account</Link>
          </div>

          {currentUser ? (
            <div className={styles.alreadySignedIn}>
              <span className={styles.successIcon}><Check /></span>
              <div><strong>You&apos;re already signed in</strong><p>{currentUser.email}</p></div>
              <Link className={styles.primaryButton} href="/account">Go to account <ArrowRight /></Link>
            </div>
          ) : (
            <>
              {authProviders?.google && <>
                <a className={styles.googleButton} href="/api/v1/auth/google/start">
                  <img src="https://thesvg.org/icons/google/default.svg" alt="" aria-hidden="true" />
                  Continue with Google
                </a>
                <div className={styles.divider} aria-hidden="true"><span />or continue with email<span /></div>
              </>}
              <form className={styles.form} onSubmit={handleSubmit}>
              {isSignup && <label className={styles.field}>
                <span>Organization or workspace</span>
                <input autoComplete="organization" value={workspace} onChange={(event) => setWorkspace(event.target.value)} placeholder="Research team" required maxLength={120} />
              </label>}
              <label className={styles.field}>
                <span>Email address</span>
                <span className={styles.inputWrap}><Mail aria-hidden="true" /><input autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" required maxLength={254} /></span>
              </label>
              <label className={styles.field}>
                <span>Password <small>{isSignup ? "12 characters minimum" : ""}</small></span>
                <span className={styles.inputWrap}><LockKeyhole aria-hidden="true" /><input autoComplete={isSignup ? "new-password" : "current-password"} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isSignup ? "Create a password" : "Enter your password"} required minLength={12} /></span>
              </label>
              {errorMessage && <p className={styles.formError} role="alert">{errorMessage}</p>}
              <button className={styles.primaryButton} type="submit" disabled={submitting}>
                {submitting ? "Please wait…" : isSignup ? "Create secure account" : "Sign in securely"}<ArrowRight aria-hidden="true" />
              </button>
                          </form>
            </>
          )}
          <p className={styles.cardFooter}>
{isSignup ? "Already have an account? " : "New to SeroDeep AI? "}<Link href={isSignup ? "/login" : "/signup"}>{isSignup ? "Sign in" : "Create an account"}</Link></p>
          <p className={styles.cardSecurity}><LockKeyhole aria-hidden="true" /> Google identity is verified server-side; sessions use secure HTTP-only cookies.</p>
        </section>
      </main>
    </div>
  )
}
