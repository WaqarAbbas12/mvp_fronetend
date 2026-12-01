"use client"

import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Activity, ArrowDownToLine, ArrowRight, Check, CircleAlert, Clock3, FileBarChart2, FilePlus2, FileUp, Fingerprint, Home, LayoutDashboard, LoaderCircle, LockKeyhole, RefreshCw, Settings2, ShieldCheck, Trash2, Workflow } from "lucide-react"
import { AppShell } from "@/components/app-shell"
import { apiUrl } from "@/lib/api"
import { apiRequest, apiError, readApiPayload } from "@/lib/api-client"
import { createAnalysisReport, downloadReport, saveBlob, uploadAndAnalyze } from "@/lib/analysis-api"
import { fetchCurrentUser, SESSION_ENDPOINT, type AuthUser } from "@/lib/fastapi-auth"
import type { AnalysisResult } from "@/lib/workspace-data"
import styles from "./analysis-console.module.css"

async function checkHealth(): Promise<boolean> {
  try {
    const response = await fetch(apiUrl("/api/v1/health"), { cache: "no-store" })
    return response.ok
  } catch {
    return false
  }
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

function displayConfidence(value?: number): string {
  if (value === undefined || !Number.isFinite(value)) return "Not reported"
  return `${Math.round(value <= 1 ? value * 100 : value)}%`
}

export function AnalysisConsole() {
  const fileRef = useRef<HTMLInputElement>(null)
  const { data: user, isLoading: sessionLoading, error: sessionError } = useSWR<AuthUser | null>(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false, revalidateOnFocus: true })
  const { data: apiOnline, isLoading: healthLoading } = useSWR<boolean>(apiUrl("/api/v1/health"), checkHealth, { refreshInterval: 30_000, revalidateOnFocus: true, shouldRetryOnError: false })
  const [file, setFile] = useState<File | null>(null)
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [analysisId, setAnalysisId] = useState("")
  const [progress, setProgress] = useState("")
  const [analysisError, setAnalysisError] = useState("")
  const [running, setRunning] = useState(false)
  const [reportId, setReportId] = useState("")
  const [reportBusy, setReportBusy] = useState(false)
  const [actionMessage, setActionMessage] = useState("")
  const statusLabel = healthLoading ? "Checking API" : apiOnline ? "API online" : "API unavailable"

  function chooseFile(value?: File) {
    if (!value) return
    setAnalysisError("")
    setActionMessage("")
    if (!/\.(pkl|pickle|joblib)$/i.test(value.name)) {
      setFile(null)
      setAnalysisError("Choose a scikit-learn .pkl, .pickle, or .joblib model file.")
      return
    }
    setFile(value)
  }

  async function submitAnalysis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || !user || running) return
    setRunning(true)
    setAnalysisError("")
    setActionMessage("")
    setAnalysis(null)
    setAnalysisId("")
    setReportId("")
    try {
      const result = await uploadAndAnalyze(file, setProgress)
      setAnalysis(result)
      setAnalysisId(result.analysisId ?? "")
      setProgress("Analysis complete")
    } catch (cause) {
      setAnalysisError(cause instanceof Error ? cause.message : "The analysis request could not be completed.")
      setProgress("")
    } finally {
      setRunning(false)
    }
  }

  async function generateReport() {
    if (!analysisId || reportBusy) return
    setReportBusy(true)
    setActionMessage("")
    setAnalysisError("")
    try {
      const report = await createAnalysisReport(analysisId)
      setReportId(report.id)
      setActionMessage("Report generated. Download it now or return to it from Reports.")
    } catch (cause) {
      setAnalysisError(cause instanceof Error ? cause.message : "The report could not be generated.")
    } finally {
      setReportBusy(false)
    }
  }

  async function handleDownloadReport(id: string) {
    setReportBusy(true)
    setAnalysisError("")
    try {
      const fileResult = await downloadReport(id)
      saveBlob(fileResult.blob, fileResult.filename)
      setActionMessage("Your report download has started.")
    } catch (cause) {
      setAnalysisError(cause instanceof Error ? cause.message : "The report download failed.")
    } finally {
      setReportBusy(false)
    }
  }

  async function deleteAnalysis() {
    if (!analysisId || running) return
    setAnalysisError("")
    const response = await apiRequest(`/api/v1/analyses/${encodeURIComponent(analysisId)}`, { method: "DELETE" })
    const payload = await readApiPayload(response)
    if (!response.ok) {
      setAnalysisError(apiError(payload, `Could not delete this analysis (${response.status}).`))
      return
    }
    setAnalysis(null)
    setAnalysisId("")
    setReportId("")
    setProgress("")
    setActionMessage("Analysis deleted.")
  }

  function resetWorkspace() {
    setFile(null)
    setAnalysis(null)
    setAnalysisId("")
    setReportId("")
    setProgress("")
    setAnalysisError("")
    setActionMessage("")
    if (fileRef.current) fileRef.current.value = ""
  }

  return <AppShell active="workspace" user={user}>
    <main className={styles.main}>
      <section className={styles.intro}>
        <div><div className={styles.eyebrow}><span /> SERO DEEP / ANALYSIS WORKSPACE</div><h1>Model forensics, <span>with receipts.</span></h1><p>Upload a serialized scikit-learn model and inspect its analysis, provenance, and downloadable report.</p></div>
        <div className={styles.health}><span className={apiOnline ? styles.healthDot : styles.healthDotOff} /><span>{statusLabel}</span><code>GET /api/v1/health</code></div>
      </section>

      <div className={styles.grid}>
        <aside className={styles.rail} aria-label="Workspace sidebar">
          <nav className={styles.workspaceNav} aria-label="Workspace pages">
            <span className={styles.navEyebrow}>NAVIGATION</span>
            <Link href="/" className={styles.workspaceNavLink}><Home aria-hidden="true" /><span>Home</span><ArrowRight aria-hidden="true" /></Link>
            <Link href="/workspace" className={styles.workspaceNavActive} aria-current="page"><LayoutDashboard aria-hidden="true" /><span>Workspace</span><ArrowRight aria-hidden="true" /></Link>
            <Link href="/reports" className={styles.workspaceNavLink}><FileBarChart2 aria-hidden="true" /><span>Reports</span><ArrowRight aria-hidden="true" /></Link>
            <Link href="/account" className={styles.workspaceNavLink}><Settings2 aria-hidden="true" /><span>Account & access</span><ArrowRight aria-hidden="true" /></Link>
          </nav>
          <div className={styles.railHeading}><span className={styles.railIcon}><Workflow /></span><div><span className={styles.kicker}>WORKSPACE</span><h2>Analysis run</h2></div></div>
          <div className={styles.railDivider} />
          <div className={styles.step}><span className={running ? styles.stepActive : styles.stepDone}>{running ? <LoaderCircle /> : <Check />}</span><div><strong>Upload artifact</strong><small>{file ? file.name : "Choose a model file"}</small></div></div>
          <div className={styles.step}><span className={running ? styles.stepActive : analysis ? styles.stepDone : styles.stepIdle}>{analysis ? <Check /> : running ? <LoaderCircle /> : <span>02</span>}</span><div><strong>Reconstruct pipeline</strong><small>{running ? progress || "Processing" : analysis ? "Analysis ready" : "Waiting for upload"}</small></div></div>
          <div className={styles.step}><span className={analysis ? styles.stepActive : styles.stepIdle}>{analysis ? <Fingerprint /> : <span>03</span>}</span><div><strong>Review evidence</strong><small>{analysis ? "Inspect results and provenance" : "Evidence will appear here"}</small></div></div>
          {analysisId && <div className={styles.runId}><span>ANALYSIS ID</span><code title={analysisId}>{analysisId}</code></div>}
          <div className={styles.railNote}><LockKeyhole /><p>Model artifacts are sent only to your configured FastAPI service. Access checks and processing are enforced by the API.</p></div>
          {analysis && <button type="button" className={styles.newRun} onClick={resetWorkspace}><RefreshCw /> Start another analysis</button>}
        </aside>

        <section className={styles.content} aria-label="Model analysis">
          {!analysis && <form className={styles.uploadCard} onSubmit={submitAnalysis}>
            <div className={styles.cardTop}><div><span className={styles.kicker}>NEW ANALYSIS</span><h2>Upload a model artifact</h2><p>Accepted formats: pickle and joblib files from scikit-learn.</p></div><span className={styles.uploadIcon}><FileUp /></span></div>
            <label className={styles.dropzone} htmlFor="model-file">
              <input ref={fileRef} id="model-file" type="file" accept=".pkl,.pickle,.joblib,application/octet-stream" onChange={(event) => chooseFile(event.currentTarget.files?.[0])} />
              <span className={styles.dropIcon}><FileUp /></span>
              <strong>{file ? file.name : "Select a model file"}</strong>
              <span>{file ? `${formatBytes(file.size)} · Ready to analyze` : "Browse to choose a .pkl, .pickle, or .joblib file"}</span>
              <small>Artifacts are uploaded directly to your configured API.</small>
            </label>
            {!user && !sessionLoading && <div className={styles.authNotice}><LockKeyhole /><span>{sessionError ? "Could not verify your session." : "Sign in is required to submit protected analyses."}</span><Link href="/login">Sign in <ArrowRight /></Link></div>}
            {analysisError && <div className={styles.error} role="alert"><CircleAlert />{analysisError}</div>}
            <button className={styles.primaryButton} type="submit" disabled={!file || !user || running || !apiOnline}>
              {running ? <><LoaderCircle className={styles.spin} /> {progress || "Analyzing model"}</> : <><Activity /> Analyze model <ArrowRight /></>}
            </button>
            <p className={styles.endpointHint}>POST <code>/api/v1/analyses</code><span>·</span> results are polled from the analysis status endpoint</p>
          </form>}

          {running && <section className={styles.progressCard} role="status" aria-live="polite"><span className={styles.progressIcon}><LoaderCircle className={styles.spin} /></span><div><span className={styles.kicker}>ANALYSIS IN PROGRESS</span><h2>{progress || "Reconstructing the model pipeline"}</h2><p>FastAPI is processing the artifact. This view will update when the result is ready.</p><div className={styles.progressTrack}><span /></div></div></section>}

          {analysis && <>
            <article className={styles.resultCard}>
              <div className={styles.resultHeading}><div><span className={styles.kicker}>ANALYSIS RESULT</span><h2>{analysis.modelName}</h2><p>{analysis.modelType}</p></div><span className={styles.complete}><Check /> Complete</span></div>
              <div className={styles.resultStats}><div><span>Confidence</span><strong>{displayConfidence(analysis.confidence)}</strong></div><div><span>Pipeline steps</span><strong>{analysis.pipeline.length || "—"}</strong></div><div><span>Evidence claims</span><strong>{analysis.claims.length || "—"}</strong></div></div>
              <section className={styles.summary}><h3>Executive summary</h3><p>{analysis.summary}</p></section>
              {analysis.pipeline.length > 0 && <section className={styles.resultSection}><div className={styles.sectionTitle}><Workflow /><h3>Reconstructed pipeline</h3><span>{analysis.pipeline.length} steps</span></div><ol className={styles.pipeline}>{analysis.pipeline.map((step, index) => <li key={`${step.title}-${index}`}><span className={styles.pipelineIndex}>{String(index + 1).padStart(2, "0")}</span><div><strong>{step.title}</strong><p>{step.detail}</p>{step.evidence && <small>{step.evidence}</small>}</div></li>)}</ol></section>}
              {analysis.claims.length > 0 && <section className={styles.resultSection}><div className={styles.sectionTitle}><Fingerprint /><h3>Provenance claims</h3><span>{analysis.claims.length} claims</span></div><div className={styles.claims}>{analysis.claims.map((claim, index) => <article className={styles.claim} key={`${claim.title}-${index}`}><div><span className={`${styles.claimTag} ${claim.kind === "detected" ? styles.detected : claim.kind === "reconstructed" ? styles.reconstructed : styles.inferred}`}>{claim.kind}</span>{claim.confidence !== undefined && <span className={styles.claimConfidence}>{claim.confidence}% confidence</span>}</div><strong>{claim.title}</strong>{claim.detail && <p>{claim.detail}</p>}</article>)}</div></section>}
              {(analysis.parameters.length > 0 || analysis.attributes.length > 0) && <section className={styles.resultSection}><div className={styles.sectionTitle}><Activity /><h3>Model facts</h3></div><div className={styles.facts}>{[...analysis.parameters, ...analysis.attributes].slice(0, 16).map((fact, index) => <div key={`${fact.name}-${index}`}><span>{fact.name}</span><code>{fact.value}</code></div>)}</div></section>}
              <details className={styles.raw}><summary>View raw API result</summary><pre>{JSON.stringify(analysis.raw, null, 2)}</pre></details>
              <div className={styles.actions}>
                {analysisId && <button className={styles.primaryButton} type="button" onClick={() => void generateReport()} disabled={reportBusy}>{reportBusy ? <LoaderCircle className={styles.spin} /> : <FilePlus2 />}{reportBusy ? "Creating report…" : "Generate Word report"}</button>}
                {(reportId || analysis.reportFilename) && <button className={styles.secondaryButton} type="button" onClick={() => void handleDownloadReport(reportId || analysis.reportFilename!)} disabled={reportBusy}><ArrowDownToLine /> Download report</button>}
                {reportId && <Link className={styles.secondaryButton} href={`/reports?report_id=${encodeURIComponent(reportId)}`}>Open Reports <ArrowRight /></Link>}
                {analysisId && <button className={styles.iconAction} type="button" onClick={() => void deleteAnalysis()} aria-label="Delete this analysis" title="Delete analysis"><Trash2 /></button>}
              </div>
              {analysisError && <div className={styles.error} role="alert"><CircleAlert />{analysisError}</div>}
              {actionMessage && <div className={styles.success} role="status"><Check />{actionMessage}</div>}
            </article>
            <p className={styles.resultFoot}><ShieldCheck /> Interpret inferred claims with their confidence and evidence; the backend remains the source of truth.</p>
          </>}

          {!analysis && !running && <div className={styles.workflowNote}><span><Clock3 /></span><div><strong>One upload, one traceable result.</strong><p>Analysis status, result retrieval, report creation, and report downloads follow the API contract shown in your documentation.</p></div><Link href="/reports">Reports <ArrowRight /></Link></div>}
        </section>
      </div>
    </main>
  </AppShell>
}
