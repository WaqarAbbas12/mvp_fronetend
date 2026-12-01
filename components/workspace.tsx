"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { ArrowUpRight, FileCode2, Menu, PanelLeftOpen } from "lucide-react"
import { AgentMark } from "@/components/serodeep-landing"
import { WorkspaceComposer } from "@/components/workspace-composer"
import { WorkspaceSidebar } from "@/components/workspace-sidebar"
import { WorkspaceThread } from "@/components/workspace-thread"
import { apiUrl } from "@/lib/api"
import { apiError, apiRequest, readApiPayload } from "@/lib/api-client"
import { AuthUser, displayName, fetchCurrentUser, permissionIsActive, permissions, SESSION_ENDPOINT } from "@/lib/fastapi-auth"
import { AnalysisResult, asRecord, fallbackSamples, FOLLOW_UP_ENDPOINT, normalizeAnalysis, normalizeSamples, SampleModel, suggestedQuestionsFor, WorkspaceMessage } from "@/lib/workspace-data"
import { cn } from "@/lib/utils"
import styles from "./workspace-shell.module.css"

type BusyState = "analysis" | "follow-up" | null

type AnalysisRequest = {
  name: string
  message: string
  attachment?: { name: string; size: number }
  request: () => Promise<Response>
}

function pathIsApproved(payload: unknown): boolean {
  const record = asRecord(payload)
  if (!record) return true
  for (const key of ["valid", "is_valid", "approved", "exists"]) {
    if (typeof record[key] === "boolean") return record[key] as boolean
  }
  const status = typeof record.status === "string" ? record.status.toLowerCase() : ""
  return !["invalid", "rejected", "blocked", "denied"].includes(status)
}

async function fetchHealth(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { cache: "no-store" })
    return response.ok
  } catch {
    return false
  }
}

async function fetchSamples(path: string): Promise<SampleModel[]> {
  const response = await apiRequest(path)
  if (!response.ok) throw new Error("The sample catalog is unavailable.")
  return normalizeSamples(await readApiPayload(response))
}

function hasPermission(user: AuthUser | null | undefined, key: string): boolean {
  if (!user) return false
  const permission = permissions.find((item) => item.key === key)
  return permission ? permissionIsActive(user, permission) : false
}

function createMessage(role: WorkspaceMessage["role"], text: string, additions: Partial<WorkspaceMessage> = {}): WorkspaceMessage {
  return { id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`, role, text, ...additions }
}

export function Workspace() {
  const { data: user, isLoading: sessionPending } = useSWR<AuthUser | null>(SESSION_ENDPOINT, fetchCurrentUser, { shouldRetryOnError: false, revalidateOnFocus: true })
  const { data: apiOnline, isLoading: apiPending } = useSWR(apiUrl("/api/v1/health"), fetchHealth, { refreshInterval: 30_000, revalidateOnFocus: true, shouldRetryOnError: false })
  const { data: samples } = useSWR("/api/v1/backtrack/sample-models", fetchSamples, { fallbackData: fallbackSamples, revalidateOnFocus: false, shouldRetryOnError: false })

  const [messages, setMessages] = useState<WorkspaceMessage[]>([])
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [busy, setBusy] = useState<BusyState>(null)
  const [downloading, setDownloading] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const sessionUser = user ?? null
  const canUpload = hasPermission(sessionUser, "upload_models")
  const canUsePath = hasPermission(sessionUser, "validate_server_paths") && hasPermission(sessionUser, "run_server_paths")
  const canRunSamples = hasPermission(sessionUser, "run_sample_models")
  const canDownload = hasPermission(sessionUser, "download_reports")
  const hasThread = messages.length > 0 || busy !== null

  useEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: "smooth" })
  }, [messages, busy])

  const appendMessage = useCallback((message: WorkspaceMessage) => {
    setMessages((current) => [...current, message])
  }, [])

  const runAnalysis = useCallback(async ({ name, message, attachment, request }: AnalysisRequest) => {
    setMobileOpen(false)
    appendMessage(createMessage("user", message, attachment ? { attachment } : {}))
    setBusy("analysis")
    try {
      const response = await request()
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, `Analysis request failed (${response.status}).`))
      const result = normalizeAnalysis(payload, name)
      setAnalysis(result)
      appendMessage(createMessage("assistant", "Backtrack complete. Detected evidence is kept separate from reconstructed and inferred claims below.", {
        analysis: result,
        suggestedQuestions: suggestedQuestionsFor(result),
      }))
    } catch (cause) {
      appendMessage(createMessage("assistant", cause instanceof Error ? cause.message : "The analysis service could not be reached.", { isError: true }))
    } finally {
      setBusy(null)
    }
  }, [appendMessage])

  function handleUpload(file: File) {
    if (!/\.(pkl|pickle|joblib)$/i.test(file.name)) {
      appendMessage(createMessage("assistant", "Choose a scikit-learn .pkl, .pickle, or .joblib artifact.", { isError: true }))
      return
    }
    if (!canUpload) {
      appendMessage(createMessage("assistant", sessionUser ? "Your role cannot upload model artifacts. Ask a workspace administrator for ML Analyst or Workspace Admin access." : "Sign in to upload model artifacts.", { isError: true }))
      return
    }
    const form = new FormData()
    form.append("file", file)
    void runAnalysis({
      name: file.name,
      message: `Backtrack the training pipeline for ${file.name}`,
      attachment: { name: file.name, size: file.size },
      request: () => apiRequest("/api/v1/backtrack/upload", { method: "POST", body: form }),
    })
  }

  function handleRunPath(path: string) {
    if (!canUsePath || busy) return
    void runAnalysis({
      name: path.split(/[\\/]/).filter(Boolean).at(-1) ?? "Server path model",
      message: `Analyze approved server path: ${path}`,
      request: async () => {
        const validation = await apiRequest("/api/v1/input/validate-path", { method: "POST", body: JSON.stringify({ path }) })
        const validationPayload = await readApiPayload(validation)
        if (!validation.ok) throw new Error(apiError(validationPayload, `Path validation failed (${validation.status}).`))
        if (!pathIsApproved(validationPayload)) throw new Error(apiError(validationPayload, "The server did not approve this path."))
        return apiRequest("/api/v1/backtrack/file-path", { method: "POST", body: JSON.stringify({ path }) })
      },
    })
  }

  function handleRunSample(sample: SampleModel) {
    if (busy) return
    if (!canRunSamples) {
      appendMessage(createMessage("assistant", "Sign in to run sample models.", { isError: true }))
      return
    }
    void runAnalysis({
      name: sample.name,
      message: `Run sample model: ${sample.name} · ${sample.file}`,
      request: () => apiRequest(`/api/v1/backtrack/sample/${encodeURIComponent(sample.id)}`, { method: "POST" }),
    })
  }

  async function handleAsk(question: string) {
    const trimmed = question.trim()
    if (!trimmed || busy) return
    if (!analysis || !sessionUser) {
      appendMessage(createMessage("user", trimmed))
      appendMessage(createMessage("assistant", !sessionUser ? "Sign in to ask follow-up questions." : "Run an analysis first, then ask about its evidence.", { isError: true }))
      return
    }
    appendMessage(createMessage("user", trimmed))
    setBusy("follow-up")
    try {
      const context = {
        model_type: analysis.modelType,
        summary: analysis.summary.slice(0, 1500),
        confidence: analysis.confidence,
        pipeline: analysis.pipeline.slice(0, 30),
        parameters: analysis.parameters.slice(0, 30).map((row) => ({ ...row, value: row.value.slice(0, 500) })),
        attributes: analysis.attributes.slice(0, 30).map((row) => ({ ...row, value: row.value.slice(0, 500) })),
        claims: analysis.claims.slice(0, 30).map((claim) => ({ ...claim, detail: claim.detail.slice(0, 500) })),
      }
      const response = await apiRequest(FOLLOW_UP_ENDPOINT, { method: "POST", body: JSON.stringify({ question: trimmed, context }) })
      const payload = await readApiPayload(response)
      if (!response.ok) throw new Error(apiError(payload, `Follow-up request failed (${response.status}).`))
      const root = asRecord(payload)
      const nested = asRecord(root?.data)
      const answer = [root?.answer, root?.response, root?.message, root?.text, nested?.answer, nested?.response, nested?.message]
        .find((value): value is string => typeof value === "string" && value.trim().length > 0)
      appendMessage(createMessage("assistant", answer ?? (typeof payload === "string" ? payload : JSON.stringify(payload, null, 2))))
    } catch (cause) {
      appendMessage(createMessage("assistant", cause instanceof Error ? cause.message : "The follow-up service could not be reached.", { isError: true }))
    } finally {
      setBusy(null)
    }
  }

  async function handleDownloadReport() {
    if (!analysis?.reportFilename || !canDownload || downloading) return
    setDownloading(true)
    try {
      const response = await apiRequest(`/api/v1/backtrack/report/${encodeURIComponent(analysis.reportFilename)}`)
      if (!response.ok) throw new Error(apiError(await readApiPayload(response), `Report download failed (${response.status}).`))
      const blob = await response.blob()
      const downloadUrl = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = downloadUrl
      link.download = analysis.reportFilename.toLowerCase().endsWith(".docx") ? analysis.reportFilename : `${analysis.reportFilename}.docx`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
    } catch (cause) {
      appendMessage(createMessage("assistant", cause instanceof Error ? cause.message : "Unable to download the report.", { isError: true }))
    } finally {
      setDownloading(false)
    }
  }

  function handleNewAnalysis() {
    if (busy) return
    setMessages([])
    setAnalysis(null)
    setMobileOpen(false)
  }

  const composer = (
    <WorkspaceComposer
      hasAnalysis={Boolean(analysis)}
      busy={busy !== null}
      canUpload={canUpload}
      canUsePath={canUsePath}
      signedIn={Boolean(sessionUser) || sessionPending}
      onUpload={handleUpload}
      onRunPath={handleRunPath}
      onAsk={(question) => void handleAsk(question)}
    />
  )

  return (
    <div className={styles.shell}>
      <WorkspaceSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        user={sessionUser}
        sessionPending={sessionPending}
        apiOnline={apiOnline}
        apiPending={apiPending}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        onCloseMobile={() => setMobileOpen(false)}
        onNewAnalysis={handleNewAnalysis}
      />

      <main className={styles.main}>
        <header className={styles.topbar}>
          <button type="button" className={cn(styles.iconButton, styles.mobileOnly)} onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu aria-hidden="true" /></button>
          {collapsed && <button type="button" className={cn(styles.iconButton, styles.desktopOnly)} onClick={() => setCollapsed(false)} aria-label="Expand sidebar"><PanelLeftOpen aria-hidden="true" /></button>}
          <div className={styles.sessionTitle}>
            <span className={styles.sessionLabel}>{analysis ? analysis.modelName : hasThread ? "Running analysis" : "New analysis"}</span>
            {analysis && <span className={styles.sessionType}>{analysis.modelType}</span>}
          </div>
          <div className={styles.topbarActions}>
            <span className={cn(styles.statusPill, apiOnline && styles.statusPillOn)}>
              <i className={cn(styles.dot, apiOnline ? styles.dotOn : apiPending ? styles.dotBusy : styles.dotOff)} />
              {apiPending ? "Checking API" : apiOnline ? "API online" : "API offline"}
            </span>
            <a href="/docs" target="_blank" rel="noreferrer" className={styles.docsLink}>API docs <ArrowUpRight aria-hidden="true" /></a>
          </div>
        </header>

        {hasThread ? (
          <>
            <div className={styles.scroll} ref={scrollRef}>
              <WorkspaceThread messages={messages} busy={busy} canDownload={canDownload} downloading={downloading} onDownload={() => void handleDownloadReport()} onAsk={(question) => void handleAsk(question)} />
            </div>
            <div className={styles.dock}>
              {composer}
              <p className={styles.disclaimer}>SeroDeep separates detected evidence from inferred claims. Verify inferences before acting on them.</p>
            </div>
          </>
        ) : (
          <div className={styles.scroll}>
            <section className={styles.empty} aria-labelledby="workspace-greeting">
              <div className={styles.emptyMark}><AgentMark large /></div>
              <span className={styles.emptyKicker}><i /> ANALYSIS WORKSPACE · 9-LAYER ENGINE</span>
              <h1 id="workspace-greeting">{sessionUser ? <>Welcome back, <span>{displayName(sessionUser)}</span></> : <>What model should we <span>backtrack</span>?</>}</h1>
              <p>Attach a serialized scikit-learn model and SeroDeep will reconstruct its likely training pipeline, with provenance for every claim.</p>
              <div className={styles.emptyComposer}>{composer}</div>
              <div className={styles.samplesHead}><span>Or start with a sample model</span></div>
              <div className={styles.sampleRow}>
                {(samples?.length ? samples : fallbackSamples).slice(0, 4).map((sample) => (
                  <button key={sample.id} type="button" className={styles.sampleChip} onClick={() => handleRunSample(sample)} disabled={busy !== null}>
                    <FileCode2 aria-hidden="true" />
                    <span><strong>{sample.name}</strong><small>{sample.file}</small></span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
