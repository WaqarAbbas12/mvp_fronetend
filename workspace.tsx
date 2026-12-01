"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { ArrowRight, CircleHelp, UserRound } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { AgentMark } from "@/components/serodeep-landing"
import { WorkspaceChat } from "@/components/workspace-chat"
import { PathState, WorkspaceInputRail, WorkspaceSource } from "@/components/workspace-input-rail"
import { WorkspaceInspector } from "@/components/workspace-inspector"
import { apiUrl } from "@/lib/api"
import { AuthUser, fetchCurrentUser, permissionIsActive, permissions, roleLabel, SESSION_ENDPOINT } from "@/lib/fastapi-auth"
import { AnalysisResult, asRecord, fallbackSamples, FOLLOW_UP_ENDPOINT, normalizeAnalysis, normalizeSamples, SampleModel, suggestedQuestionsFor, WorkspaceMessage } from "@/lib/workspace-data"
import { cn } from "@/lib/utils"
import styles from "./workspace.module.css"

type BusyAction = "upload" | "sample" | "path" | "follow-up" | null

type AnalysisRequest = {
  name: string
  message: string
  action: Exclude<BusyAction, null>
  attachment?: { name: string; size: number }
  request: () => Promise<Response>
}

async function readPayload(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function payloadError(payload: unknown, fallback: string): string {
  const record = asRecord(payload)
  const nested = asRecord(record?.detail)
  const candidate = record?.message ?? record?.detail ?? record?.error ?? nested?.message
  if (typeof candidate === "string" && candidate.trim()) return candidate.trim()
  if (typeof payload === "string" && payload.trim()) return payload.trim().slice(0, 320)
  return fallback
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

async function fetchSamples(url: string): Promise<SampleModel[]> {
  const response = await fetch(url, { credentials: "include", cache: "no-store" })
  if (!response.ok) throw new Error("The sample catalog is unavailable.")
  return normalizeSamples(await readPayload(response))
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
  const { data: user, isLoading: sessionPending, error: sessionError } = useSWR<AuthUser | null>(SESSION_ENDPOINT, fetchCurrentUser, {
    shouldRetryOnError: false,
    revalidateOnFocus: true,
  })
  const { data: isApiOnline, isLoading: healthPending } = useSWR(apiUrl("/api/v1/health"), fetchHealth, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  })
  const { data: samples, isLoading: samplesLoading, error: samplesError } = useSWR(apiUrl("/api/v1/backtrack/sample-models"), fetchSamples, {
    fallbackData: fallbackSamples,
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })

  const [source, setSource] = useState<WorkspaceSource>("upload")
  const [messages, setMessages] = useState<WorkspaceMessage[]>([])
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [activeModel, setActiveModel] = useState<string | null>(null)
  const [busy, setBusy] = useState<BusyAction>(null)
  const [downloading, setDownloading] = useState(false)
  const [serverPath, setServerPath] = useState("")
  const [pathState, setPathState] = useState<PathState>("idle")
  const [pathError, setPathError] = useState<string | null>(null)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(false)

  const sessionUser = user ?? null
  const canUpload = hasPermission(sessionUser, "upload_models")
  const canValidatePath = hasPermission(sessionUser, "validate_server_paths")
  const canRunPath = hasPermission(sessionUser, "run_server_paths")
  const canRunSamples = hasPermission(sessionUser, "run_sample_models")
  const canDownload = hasPermission(sessionUser, "download_reports")
  const canFollowUp = Boolean(sessionUser && analysis)
  const apiStatus = healthPending ? "Checking API" : isApiOnline ? "API online" : "API offline"

  const appendMessage = useCallback((message: WorkspaceMessage) => {
    setMessages((current) => [...current, message])
  }, [])

  const runAnalysis = useCallback(async ({ name, message, action, attachment, request }: AnalysisRequest) => {
    setSourcesOpen(false)
    setInspectorOpen(false)
    setMessages((current) => [...current, createMessage("user", message, attachment ? { attachment } : {})])
    setBusy(action)
    setPathError(null)
    try {
      const response = await request()
      const payload = await readPayload(response)
      if (!response.ok) throw new Error(payloadError(payload, `Analysis request failed (${response.status}).`))
      const result = normalizeAnalysis(payload, name)
      setAnalysis(result)
      setActiveModel(result.modelName)
      appendMessage(createMessage("assistant", "Analysis complete. The report below separates returned evidence from reconstructed and inferred claims.", {
        analysis: result,
        suggestedQuestions: suggestedQuestionsFor(result),
      }))
      setPathState(action === "path" ? "valid" : "idle")
    } catch (cause) {
      const messageText = cause instanceof Error ? cause.message : "The analysis service could not be reached."
      appendMessage(createMessage("assistant", messageText, { isError: true }))
      if (action === "path") setPathState("invalid")
    } finally {
      setBusy(null)
    }
  }, [appendMessage])

  function handleFile(file: File) {
    if (!/\.(pkl|pickle|joblib)$/i.test(file.name)) {
      appendMessage(createMessage("assistant", "Choose a scikit-learn .pkl, .pickle, or .joblib artifact.", { isError: true }))
      return
    }
    if (!canUpload) {
      appendMessage(createMessage("assistant", "Your current session does not have permission to upload model artifacts. Ask a workspace administrator to grant ML Analyst or Workspace Admin access.", { isError: true }))
      return
    }

    const form = new FormData()
    form.append("file", file)
    void runAnalysis({
      name: file.name,
      message: `Analyze model file: ${file.name}`,
      action: "upload",
      attachment: { name: file.name, size: file.size },
      request: () => fetch(apiUrl("/api/v1/backtrack/upload"), {
        method: "POST",
        credentials: "include",
        body: form,
      }),
    })
  }

  async function validatePathRequest(pathValue: string): Promise<unknown> {
    const response = await fetch(apiUrl("/api/v1/input/validate-path"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathValue }),
    })
    const payload = await readPayload(response)
    if (!response.ok) throw new Error(payloadError(payload, `Path validation failed (${response.status}).`))
    if (!pathIsApproved(payload)) throw new Error(payloadError(payload, "The server did not approve this path."))
    return payload
  }

  async function handleValidatePath() {
    const value = serverPath.trim()
    if (!value || !canValidatePath || busy) return
    setPathState("validating")
    setPathError(null)
    try {
      await validatePathRequest(value)
      setPathState("valid")
    } catch (cause) {
      setPathState("invalid")
      setPathError(cause instanceof Error ? cause.message : "Unable to validate this server path.")
    }
  }

  function handleRunPath() {
    const value = serverPath.trim()
    if (!value || !canRunPath || !canValidatePath || busy) return
    setPathState("validating")
    void runAnalysis({
      name: value.split(/[\\/]/).filter(Boolean).at(-1) ?? "Server path model",
      message: `Analyze approved server path: ${value}`,
      action: "path",
      request: async () => {
        await validatePathRequest(value)
        setPathState("running")
        return fetch(apiUrl("/api/v1/backtrack/file-path"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: value }),
        })
      },
    })
  }

  function handleRunSample(sample: SampleModel) {
    if (!canRunSamples || busy) return
    setSource("samples")
    void runAnalysis({
      name: sample.name,
      message: `Run sample model: ${sample.name} · ${sample.file}`,
      action: "sample",
      request: () => fetch(apiUrl(`/api/v1/backtrack/sample/${encodeURIComponent(sample.id)}`), {
        method: "POST",
        credentials: "include",
      }),
    })
  }

  async function handleFollowUp(question: string) {
    const trimmed = question.trim()
    if (!trimmed || !analysis || !sessionUser || busy) return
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
      const body = { question: trimmed, context }
      const response = await fetch(apiUrl(FOLLOW_UP_ENDPOINT), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const payload = await readPayload(response)
      if (!response.ok) throw new Error(payloadError(payload, `Follow-up request failed (${response.status}).`))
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
      const response = await fetch(apiUrl(`/api/v1/backtrack/report/${encodeURIComponent(analysis.reportFilename)}`), {
        credentials: "include",
        cache: "no-store",
      })
      if (!response.ok) {
        const payload = await readPayload(response)
        throw new Error(payloadError(payload, `Report download failed (${response.status}).`))
      }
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
    setMessages([])
    setAnalysis(null)
    setActiveModel(null)
    setBusy(null)
    setServerPath("")
    setPathState("idle")
    setPathError(null)
    setSource("upload")
    setSourcesOpen(false)
    setInspectorOpen(false)
  }

  return (
    <main className={styles.workspace}>
      <header className={styles.topbar}>
        <Link href="/" className={styles.workspaceBrand} aria-label="SeroDeep AI home">
          <span className={styles.brandMark}><AgentMark /></span>
          <span>SeroDeep<span className={styles.brandAccent}> AI</span></span>
          <span className={styles.brandDivider} />
          <span className={styles.brandSection}>Workspace</span>
        </Link>
        <div className={styles.topbarActions}>
          <Badge variant="outline" className={cn(styles.apiStatus, isApiOnline ? styles.apiStatusOnline : "")} title="Live service status" aria-label={apiStatus}>
            <span className={cn(styles.statusDot, isApiOnline ? styles.statusDotReady : healthPending ? styles.statusDotBusy : "")} />
            <span className={styles.apiStatusFull}>{apiStatus}</span>
            <span className={styles.apiStatusCompact}>{healthPending ? "…" : isApiOnline ? "On" : "Off"}</span>
          </Badge>
          {sessionUser ? (
            <Link href="/account" className={styles.accountLink}><span className={styles.accountAvatar}><UserRound aria-hidden="true" /></span><span className={styles.accountName}>{sessionUser.name ?? sessionUser.full_name ?? sessionUser.email.split("@")[0]}<small>{roleLabel(sessionUser.role)}</small></span></Link>
          ) : (
            <Link href="/login" className={styles.accountLink}><span className={styles.accountAvatar}><UserRound aria-hidden="true" /></span><span className={styles.accountName}>Sign in<small>{sessionError ? "Session unavailable" : "Secure access"}</small></span></Link>
          )}
          <Link href="/account" className={styles.helpLink} aria-label="View account access"><CircleHelp aria-hidden="true" /></Link>
        </div>
      </header>

      <div className={styles.workspaceMain}>
        <WorkspaceInputRail
          source={source}
          onSourceChange={setSource}
          samples={samples?.length ? samples : fallbackSamples}
          samplesLoading={samplesLoading}
          samplesError={Boolean(samplesError)}
          canUpload={canUpload}
          canValidatePath={canValidatePath}
          canRunPath={canRunPath}
          canRunSamples={canRunSamples}
          sessionPending={sessionPending}
          sessionAvailable={Boolean(sessionUser)}
          role={sessionUser ? roleLabel(sessionUser.role) : "guest session"}
          activeModel={activeModel}
          analysisReady={Boolean(analysis)}
          busy={Boolean(busy)}
          serverPath={serverPath}
          pathState={pathState}
          pathError={pathError}
          onServerPathChange={(value) => { setServerPath(value); setPathState("idle"); setPathError(null) }}
          onValidatePath={() => void handleValidatePath()}
          onRunPath={handleRunPath}
          onRunSample={handleRunSample}
          onNewAnalysis={handleNewAnalysis}
          mobileOpen={sourcesOpen}
          onClose={() => setSourcesOpen(false)}
        />

        <WorkspaceChat
          messages={messages}
          analysis={analysis}
          source={source}
          activeModel={activeModel}
          busy={Boolean(busy)}
          canUpload={canUpload}
          canFollowUp={canFollowUp}
          onFile={handleFile}
          onSend={(question) => void handleFollowUp(question)}
          onOpenSources={() => { setSourcesOpen(true); setInspectorOpen(false) }}
          onOpenInspector={() => { setInspectorOpen(true); setSourcesOpen(false) }}
        />

        <WorkspaceInspector
          analysis={analysis}
          downloading={downloading}
          canDownload={canDownload}
          mobileOpen={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          onDownload={() => void handleDownloadReport()}
        />
      </div>
    </main>
  )
}
