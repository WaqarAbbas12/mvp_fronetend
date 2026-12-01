"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import useSWR from "swr"
import { ArrowDownToLine, ArrowRight, CircleAlert, FileText, Info, LoaderCircle, ShieldCheck } from "lucide-react"
import { AppShell } from "@/components/app-shell"
import { downloadReport, saveBlob } from "@/lib/analysis-api"
import { type AuthUser } from "@/lib/fastapi-auth"
import { fetchCurrentUser, SESSION_ENDPOINT } from "@/lib/session-api"
import styles from "./report-center.module.css"

export function ReportCenter({ initialReportId = "" }: { initialReportId?: string }) {
  const { data: user } = useSWR<AuthUser | null>(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false, revalidateOnFocus: true })
  const [reportId, setReportId] = useState(initialReportId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = reportId.trim()
    if (!id || busy) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const result = await downloadReport(id)
      saveBlob(result.blob, result.filename)
      setMessage("Your report download has started.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The report could not be downloaded.")
    } finally {
      setBusy(false)
    }
  }

  return <AppShell active="reports" user={user}>
    <main className={styles.main}>
      <header className={styles.heading}><div><p className={styles.eyebrow}><span /> REPORTS / DOWNLOADS</p><h1>Generated reports</h1><p>Download a Word report by its report ID, or generate one from a completed analysis.</p></div><Link className={styles.action} href="/workspace">New analysis <ArrowRight /></Link></header>
      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="download-title"><div className={styles.cardHead}><span className={styles.icon}><ArrowDownToLine /></span><div><h2 id="download-title">Download a report</h2><p>Uses <code>GET /api/v1/reports/&#123;report_id&#125;/download</code></p></div></div><form id="report-download-form" onSubmit={submit}><label htmlFor="report-id">Report ID</label><input id="report-id" value={reportId} onChange={(event) => setReportId(event.target.value)} placeholder="Paste a report ID" required autoComplete="off" /><button type="submit" disabled={!reportId.trim() || busy}>{busy ? <><LoaderCircle className={styles.spin} /> Preparing download…</> : <><ArrowDownToLine /> Download .docx</>}</button></form>{error && <p className={styles.error} role="alert"><CircleAlert />{error}</p>}{message && <p className={styles.success} role="status"><ShieldCheck />{message}</p>}</section>
        <section className={styles.infoCard}><span className={styles.infoIcon}><Info /></span><div><h2>The documented API has no report-list route</h2><p>The API contract shown supports creating reports for an analysis and downloading each report by ID, but does not include a “list my reports” route. This screen avoids showing invented history.</p><p>After creating a report in the workspace, use its report ID here or follow the link provided after generation.</p><Link href="/workspace">Open workspace <ArrowRight /></Link></div></section>
      </div>
      {reportId && <section className={styles.reportCard}><span className={styles.fileIcon}><FileText /></span><div><span className={styles.kicker}>READY TO RETRIEVE</span><h2>Report {reportId}</h2><p>The API will verify access and return the report file.</p></div><button type="button" onClick={() => document.querySelector<HTMLFormElement>("#report-download-form")?.requestSubmit()}><ArrowDownToLine /> Download</button></section>}
      {!user && <p className={styles.signInNote}><CircleAlert /> Sign in before downloading a protected report. <Link href="/login">Sign in <ArrowRight /></Link></p>}
      <footer className={styles.footer}><ShieldCheck /> Report access is checked by your FastAPI service on every download.</footer>
    </main>
  </AppShell>
}
