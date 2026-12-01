"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Activity, ArrowDownToLine, ArrowRight, Check, ChevronDown, CircleAlert, Clock3, FileText, Filter, Search, ShieldCheck, Sparkles, Workflow } from "lucide-react"
import { AgentMark } from "@/components/serodeep-landing"
import { apiUrl } from "@/lib/api"
import { AuthUser, fetchCurrentUser, permissionIsActive, permissions, roleLabel, SESSION_ENDPOINT } from "@/lib/fastapi-auth"
import { asRecord } from "@/lib/workspace-data"
import styles from "./reports-page.module.css"

type Provenance = { detected: number; reconstructed: number; inferred: number }
type Report = {
  filename: string
  name: string
  modelType: string
  wrapperStatus: string
  confidence?: number
  provenance: Provenance
  timestamp?: string
}

const REPORTS_ENDPOINT = apiUrl("/api/v1/backtrack/reports")
const REPORTS_PERMISSION = permissions.find((permission) => permission.key === "download_reports")!

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim()
}

function countValue(...values: unknown[]): number {
  const value = values.find((item) => typeof item === "number" || typeof item === "string")
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseInt(value, 10) : 0
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function percentValue(...values: unknown[]): number | undefined {
  const value = values.find((item) => typeof item === "number" || typeof item === "string")
  if (value === undefined) return undefined
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseFloat(value.replace("%", "")) : Number.NaN
  if (!Number.isFinite(parsed)) return undefined
  return Math.max(0, Math.min(100, Math.round(parsed <= 1 && !(typeof value === "string" && value.includes("%")) ? parsed * 100 : parsed)))
}

function normalizeReport(value: unknown): Report | null {
  const record = asRecord(value)
  if (!record) return null
  const summary = asRecord(record.provenance_summary ?? record.provenance ?? record.claim_counts) ?? {}
  const filename = firstString(record.report_filename, record.filename, record.report_file, record.file_name)
  if (!filename) return null
  const name = firstString(record.artifact_name, record.model_name, record.filename, record.file_name) ?? filename
  const rawStatus = record.pipeline_wrapper_status ?? record.wrapper_status ?? record.pipeline_status ?? record.wrapper_detected
  const wrapperStatus = typeof rawStatus === "boolean" ? rawStatus ? "Detected" : "Not detected" : firstString(rawStatus) ?? "Not reported"

  return {
    filename,
    name,
    modelType: firstString(record.model_type, record.modelType, record.estimator, record.algorithm) ?? "Model analysis",
    wrapperStatus,
    confidence: percentValue(record.meta_model_confidence_percent, record.meta_model_confidence, record.average_meta_model_confidence, record.confidence),
    provenance: {
      detected: countValue(summary.detected, summary.detected_count, record.detected_count, record.detected),
      reconstructed: countValue(summary.reconstructed, summary.reconstructed_count, record.reconstructed_count, record.reconstructed),
      inferred: countValue(summary.inferred, summary.inferred_count, record.inferred_count, record.inferred),
    },
    timestamp: firstString(record.created_at, record.timestamp, record.generated_at, record.completed_at),
  }
}

async function fetchReports(url: string): Promise<Report[]> {
  const response = await fetch(url, { credentials: "include", cache: "no-store" })
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "Sign in with an account that can view reports." : "Report history is temporarily unavailable.")
  const payload: unknown = await response.json()
  const root = asRecord(payload)
  const nested = asRecord(root?.data)
  const list = Array.isArray(payload) ? payload : Array.isArray(root?.reports) ? root.reports : Array.isArray(root?.items) ? root.items : Array.isArray(nested?.reports) ? nested.reports : Array.isArray(nested?.items) ? nested.items : []
  return list.map(normalizeReport).filter((report): report is Report => report !== null)
}

function formatDate(value?: string): string {
  if (!value) return "Time not provided"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date)
}

function wrapperTone(status: string): string {
  const normalized = status.toLowerCase()
  if (normalized.includes("not") || normalized.includes("none")) return styles.wrapperNone
  if (normalized.includes("detect") || normalized.includes("wrapped") || normalized.includes("present")) return styles.wrapperDetected
  if (normalized.includes("infer") || normalized.includes("unknown") || normalized.includes("partial")) return styles.wrapperCaution
  return styles.wrapperReady
}

function provenanceTotal(report: Report): number {
  return report.provenance.detected + report.provenance.reconstructed + report.provenance.inferred
}

export function ReportsPage() {
  const { data: user, isLoading: sessionLoading } = useSWR<AuthUser | null>(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false, revalidateOnFocus: true })
  const { data: reports = [], error, isLoading, mutate } = useSWR<Report[]>(REPORTS_ENDPOINT, fetchReports, { shouldRetryOnError: false, revalidateOnFocus: true })
  const [query, setQuery] = useState("")
  const [modelFilter, setModelFilter] = useState("all")
  const [wrapperFilter, setWrapperFilter] = useState("all")
  const [downloading, setDownloading] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState("")
  const canDownload = Boolean(user && permissionIsActive(user, REPORTS_PERMISSION))
  const modelTypes = useMemo(() => [...new Set(reports.map((report) => report.modelType))].sort(), [reports])
  const filteredReports = useMemo(() => {
    const search = query.trim().toLowerCase()
    return reports.filter((report) => {
      const matchesQuery = !search || `${report.name} ${report.modelType} ${report.filename}`.toLowerCase().includes(search)
      const matchesModel = modelFilter === "all" || report.modelType === modelFilter
      const matchesWrapper = wrapperFilter === "all" || (wrapperFilter === "detected" ? wrapperTone(report.wrapperStatus) === styles.wrapperDetected : wrapperTone(report.wrapperStatus) !== styles.wrapperDetected)
      return matchesQuery && matchesModel && matchesWrapper
    })
  }, [modelFilter, query, reports, wrapperFilter])
  const averageConfidence = useMemo(() => {
    const values = reports.flatMap((report) => report.confidence === undefined ? [] : [report.confidence])
    return values.length ? `${Math.round(values.reduce((total, value) => total + value, 0) / values.length)}%` : "—"
  }, [reports])
  const docxCount = reports.filter((report) => report.filename.toLowerCase().endsWith(".docx")).length
  const role = user ? roleLabel(user.role) : sessionLoading ? "Checking access" : "Sign in required"

  async function downloadReport(report: Report) {
    if (!canDownload || downloading) return
    setDownloading(report.filename)
    setDownloadError("")
    try {
      const response = await fetch(apiUrl(`/api/v1/backtrack/report/${encodeURIComponent(report.filename)}`), { credentials: "include", cache: "no-store" })
      if (!response.ok) throw new Error("This report could not be downloaded. Check your access and try again.")
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = objectUrl
      link.download = report.filename.toLowerCase().endsWith(".docx") ? report.filename : `${report.filename}.docx`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (cause) {
      setDownloadError(cause instanceof Error ? cause.message : "The report could not be downloaded.")
    } finally {
      setDownloading(null)
    }
  }

  return <main className={styles.page}>
    <header className={styles.header}>
      <Link className={styles.brand} href="/" aria-label="SeroDeep AI home"><AgentMark/><span>SeroDeep<span className={styles.brandAccent}> AI</span></span></Link>
      <nav className={styles.nav} aria-label="Main navigation"><Link href="/workspace">Workspace</Link><Link className={styles.navActive} href="/reports" aria-current="page">Reports</Link><Link href="/account">Account</Link></nav>
      <Link className={styles.accountChip} href={user ? "/account" : "/login"}><span className={styles.avatar}>{user?.name?.slice(0, 1).toUpperCase() ?? "S"}</span><span>{user?.name ?? user?.email ?? "Sign in"}<small>{role}</small></span><ChevronDown aria-hidden="true"/></Link>
    </header>

    <div className={styles.content}>
      <section className={styles.pageIntro}>
        <div className={styles.introCopy}><div className={styles.eyebrow}><span/> MODEL FORENSICS / AUDIT TRAIL</div><h1>Reports &amp; audit history</h1><p>Every backtrack, clearly sourced. Review model evidence and revisit generated reports.</p></div>
        <Link className={styles.primaryAction} href="/workspace"><Sparkles aria-hidden="true"/> New backtrack <ArrowRight aria-hidden="true"/></Link>
      </section>

      <section className={styles.kpiGrid} aria-label="Report history summary">
        <article className={styles.kpiCard}><div className={styles.kpiIcon + " " + styles.kpiBlue}><Activity aria-hidden="true"/></div><div><span>Total models backtracked</span><strong>{isLoading ? "—" : reports.length.toLocaleString()}</strong><small>Across your accessible history</small></div></article>
        <article className={styles.kpiCard}><div className={styles.kpiIcon + " " + styles.kpiTeal}><ShieldCheck aria-hidden="true"/></div><div><span>Avg. meta-model confidence</span><strong>{averageConfidence}</strong><small>From reports with confidence data</small></div></article>
        <article className={styles.kpiCard}><div className={styles.kpiIcon + " " + styles.kpiEmerald}><FileText aria-hidden="true"/></div><div><span>.docx reports generated</span><strong>{isLoading ? "—" : docxCount.toLocaleString()}</strong><small>Available for download</small></div></article>
        <article className={styles.kpiCard}><div className={styles.kpiIcon + " " + styles.kpiCoral}><Workflow aria-hidden="true"/></div><div><span>Current role access</span><strong className={styles.roleValue}>{role}</strong><small>{canDownload ? "Report downloads enabled" : "Sign in to access reports"}</small></div></article>
      </section>

      <section className={styles.historySection} aria-labelledby="history-title">
        <div className={styles.historyHeading}><div><div className={styles.sectionEyebrow}>YOUR AUDIT TRAIL</div><h2 id="history-title">Backtrack history <span>{reports.length}</span></h2><p>Search and filter model reports by type and wrapper status.</p></div><button type="button" className={styles.refreshButton} onClick={() => void mutate()}><Activity aria-hidden="true"/> Refresh</button></div>
        <div className={styles.filters}>
          <label className={styles.searchField}><Search aria-hidden="true"/><span className={styles.srOnly}>Search reports</span><input type="search" placeholder="Search artifacts or model types" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
          <label className={styles.selectField}><Filter aria-hidden="true"/><span className={styles.srOnly}>Filter by model type</span><select value={modelFilter} onChange={(event) => setModelFilter(event.target.value)}><option value="all">All model types</option>{modelTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select><ChevronDown aria-hidden="true"/></label>
          <label className={styles.selectField}><Workflow aria-hidden="true"/><span className={styles.srOnly}>Filter by wrapper status</span><select value={wrapperFilter} onChange={(event) => setWrapperFilter(event.target.value)}><option value="all">All wrapper states</option><option value="detected">Detected</option><option value="not-detected">Not detected / other</option></select><ChevronDown aria-hidden="true"/></label>
        </div>

        {downloadError && <div className={styles.inlineError} role="alert"><CircleAlert aria-hidden="true"/>{downloadError}</div>}
        {error ? <div className={styles.emptyState} role="status"><div className={styles.emptyIcon}><CircleAlert aria-hidden="true"/></div><h3>History isn&apos;t available right now</h3><p>{error.message}</p><button type="button" className={styles.retryButton} onClick={() => void mutate()}>Try again <ArrowRight aria-hidden="true"/></button></div> : isLoading ? <div className={styles.loadingState} aria-live="polite"><span className={styles.spinner}/><span>Loading your report history…</span></div> : filteredReports.length === 0 ? <div className={styles.emptyState}><div className={styles.emptyIcon}><FileText aria-hidden="true"/></div><h3>{reports.length ? "No reports match these filters" : "Your audit trail starts here"}</h3><p>{reports.length ? "Try a different search or clear one of the filters." : "Run a model backtrack in the workspace and completed reports will appear here."}</p>{reports.length ? <button type="button" className={styles.retryButton} onClick={() => { setQuery(""); setModelFilter("all"); setWrapperFilter("all") }}>Clear filters <ArrowRight aria-hidden="true"/></button> : <Link className={styles.retryButton} href="/workspace">Open workspace <ArrowRight aria-hidden="true"/></Link>}</div> : <div className={styles.reportList}>
          {filteredReports.map((report) => <article className={styles.reportCard} key={report.filename}>
            <div className={styles.reportTop}><div className={styles.reportIdentity}><div className={styles.reportIcon}><FileText aria-hidden="true"/></div><div className={styles.reportTitle}><h3 title={report.name}>{report.name}</h3><p>{report.modelType}</p></div></div><span className={styles.wrapperBadge + " " + wrapperTone(report.wrapperStatus)}><span/>{report.wrapperStatus}</span></div>
            <div className={styles.reportDetails}>
              <div className={styles.detailBlock}><span className={styles.detailLabel}>PROVENANCE SUMMARY</span><div className={styles.provenance}><span className={styles.detected}><i/>{report.provenance.detected} detected</span><span className={styles.reconstructed}><i/>{report.provenance.reconstructed} reconstructed</span><span className={styles.inferred}><i/>{report.provenance.inferred} inferred</span></div><small>{provenanceTotal(report)} claims analyzed</small></div>
              <div className={styles.detailBlock}><span className={styles.detailLabel}>META-MODEL CONFIDENCE</span><strong className={styles.confidence}>{report.confidence === undefined ? "Not reported" : `${report.confidence}%`}</strong>{report.confidence !== undefined && <div className={styles.confidenceTrack}><span style={{ width: `${report.confidence}%` }}/></div>}</div>
              <div className={styles.detailBlock}><span className={styles.detailLabel}>COMPLETED</span><span className={styles.timestamp}><Clock3 aria-hidden="true"/>{formatDate(report.timestamp)}</span></div>
            </div>
            <div className={styles.reportFooter}><span className={styles.filename}>{report.filename}</span><div className={styles.actions}><Link className={styles.workspaceButton} href="/workspace"><ArrowRight aria-hidden="true"/> Open in Workspace</Link><button className={styles.downloadButton} type="button" onClick={() => void downloadReport(report)} disabled={!canDownload || downloading !== null} title={!canDownload ? "Sign in with a report-enabled role to download" : undefined}>{downloading === report.filename ? <span className={styles.spinnerSmall}/> : <ArrowDownToLine aria-hidden="true"/>}{downloading === report.filename ? "Preparing…" : "Download .docx"}</button></div></div>
          </article>)}
        </div>}
        {!error && !isLoading && filteredReports.length > 0 && <div className={styles.resultsNote}><Check aria-hidden="true"/> Showing {filteredReports.length} of {reports.length} reports</div>}
      </section>

      <footer className={styles.footer}><span><ShieldCheck aria-hidden="true"/> Provenance is preserved with each report</span><Link href="/workspace">Back to workspace <ArrowRight aria-hidden="true"/></Link></footer>
    </div>
  </main>
}
