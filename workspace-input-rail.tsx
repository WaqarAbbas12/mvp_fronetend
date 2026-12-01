"use client"

import Link from "next/link"
import type { KeyboardEvent } from "react"
import { ArrowRight, BadgeCheck, CheckCircle2, FileCode2, FileUp, FolderKey, LoaderCircle, Play, ShieldCheck, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SampleModel } from "@/lib/workspace-data"
import styles from "./workspace.module.css"

export type WorkspaceSource = "upload" | "path" | "samples"
export type PathState = "idle" | "validating" | "valid" | "invalid" | "running"

type WorkspaceInputRailProps = {
  source: WorkspaceSource
  onSourceChange: (source: WorkspaceSource) => void
  samples: SampleModel[]
  samplesLoading: boolean
  samplesError: boolean
  canUpload: boolean
  canValidatePath: boolean
  canRunPath: boolean
  canRunSamples: boolean
  sessionPending: boolean
  sessionAvailable: boolean
  role: string
  activeModel: string | null
  analysisReady: boolean
  busy: boolean
  serverPath: string
  pathState: PathState
  pathError: string | null
  onServerPathChange: (value: string) => void
  onValidatePath: () => void
  onRunPath: () => void
  onRunSample: (sample: SampleModel) => void
  onNewAnalysis: () => void
  mobileOpen: boolean
  onClose: () => void
}

const tabs: { id: WorkspaceSource; label: string; icon: typeof FileUp }[] = [
  { id: "upload", label: "Upload", icon: FileUp },
  { id: "path", label: "Server path", icon: FolderKey },
  { id: "samples", label: "Samples", icon: Sparkles },
]

export function WorkspaceInputRail({
  source,
  onSourceChange,
  samples,
  samplesLoading,
  samplesError,
  canUpload,
  canValidatePath,
  canRunPath,
  canRunSamples,
  sessionPending,
  sessionAvailable,
  role,
  activeModel,
  analysisReady,
  busy,
  serverPath,
  pathState,
  pathError,
  onServerPathChange,
  onValidatePath,
  onRunPath,
  onRunSample,
  onNewAnalysis,
  mobileOpen,
  onClose,
}: WorkspaceInputRailProps) {
  function handleTabKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
    event.preventDefault()
    const currentIndex = tabs.findIndex((tab) => tab.id === source)
    const direction = event.key === "ArrowRight" ? 1 : -1
    const next = tabs[(currentIndex + direction + tabs.length) % tabs.length]
    onSourceChange(next.id)
    document.getElementById(`source-tab-${next.id}`)?.focus()
  }

  const pathLabel = pathState === "validating"
    ? "Checking path"
    : pathState === "valid"
      ? "Path approved"
      : pathState === "invalid"
        ? "Needs review"
        : pathState === "running"
          ? "Analyzing path"
          : "Not checked"

  return (
    <aside className={`${styles.sourceRail} ${mobileOpen ? styles.sourceRailOpen : ""}`} aria-label="Analysis inputs">
      <div className={styles.railHeader}>
        <div>
          <p className={styles.eyebrow}>INPUTS</p>
          <h2>New analysis</h2>
        </div>
        <button className={`${styles.iconButton} ${styles.mobileClose}`} type="button" onClick={onClose} aria-label="Close input panel"><X /></button>
      </div>

      <div className={styles.sourceTabs} role="tablist" aria-label="Choose a model source" onKeyDown={handleTabKeys}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            id={`source-tab-${id}`}
            key={id}
            type="button"
            role="tab"
            aria-selected={source === id}
            aria-controls={source === id ? `source-panel-${id}` : undefined}
            tabIndex={source === id ? 0 : -1}
            className={`${styles.sourceTab} ${source === id ? styles.sourceTabActive : ""}`}
            onClick={() => onSourceChange(id)}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className={styles.railContent}>
        {source === "upload" && (
          <section id="source-panel-upload" role="tabpanel" aria-labelledby="source-tab-upload" className={styles.sourcePanel}>
            <div className={styles.sourceIntroIcon}><FileCode2 aria-hidden="true" /></div>
            <h3>Analyze a model file</h3>
            <p>Drop a serialized estimator into the center panel or browse for a file.</p>
            <div className={styles.fileTypes}><span>.pkl</span><span>.pickle</span><span>.joblib</span></div>
            <div className={styles.permissionNote}>
              <ShieldCheck aria-hidden="true" />
              <span>{canUpload ? `Upload enabled · ${role}` : sessionPending ? "Checking your access…" : "ML Analyst or Workspace Admin access required"}</span>
            </div>
            {!sessionPending && !sessionAvailable && <Link className={styles.railInlineLink} href="/login">Sign in to upload <ArrowRight aria-hidden="true" /></Link>}
          </section>
        )}

        {source === "path" && (
          <section id="source-panel-path" role="tabpanel" aria-labelledby="source-tab-path" className={styles.sourcePanel}>
            <div className={styles.sourceIntroIcon}><FolderKey aria-hidden="true" /></div>
            <h3>Approved server path</h3>
            <p>Validate a model already stored in an approved server location.</p>
            <label className={styles.fieldLabel} htmlFor="server-model-path">Model path</label>
            <input
              id="server-model-path"
              className={styles.textField}
              value={serverPath}
              onChange={(event) => onServerPathChange(event.target.value)}
              placeholder="/srv/models/model.pkl"
              autoComplete="off"
              spellCheck={false}
              disabled={!canValidatePath || busy}
              maxLength={1024}
            />
            <div className={`${styles.pathStatus} ${pathState === "valid" ? styles.pathStatusValid : pathState === "invalid" ? styles.pathStatusInvalid : ""}`} role="status">
              {pathState === "validating" || pathState === "running" ? <LoaderCircle className={styles.spin} aria-hidden="true" /> : pathState === "valid" ? <CheckCircle2 aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
              <span>{pathError ?? pathLabel}</span>
            </div>
            <div className={styles.pathActions}>
              <Button type="button" variant="outline" size="sm" onClick={onValidatePath} disabled={!canValidatePath || busy || !serverPath.trim()}>
                {pathState === "validating" ? <LoaderCircle className={styles.spin} data-icon="inline-start" /> : <BadgeCheck data-icon="inline-start" />}
                Validate
              </Button>
              <Button type="button" size="sm" onClick={onRunPath} disabled={!canRunPath || busy || !serverPath.trim()}>
                {pathState === "running" ? <LoaderCircle className={styles.spin} data-icon="inline-start" /> : <Play data-icon="inline-start" />}
                Run analysis
              </Button>
            </div>
            {!sessionPending && !sessionAvailable && <Link className={styles.railInlineLink} href="/login">Sign in to validate a path <ArrowRight aria-hidden="true" /></Link>}
            <p className={styles.securityHint}>Server paths are checked against approved locations before analysis.</p>
          </section>
        )}

        {source === "samples" && (
          <section id="source-panel-samples" role="tabpanel" aria-labelledby="source-tab-samples" className={styles.sourcePanel}>
            <div className={styles.sourceIntroIcon}><Sparkles aria-hidden="true" /></div>
            <h3>Sample models</h3>
            <p>Run a curated estimator to explore the evidence-first report format.</p>
            <div className={styles.sampleList}>
              {samples.map((sample) => (
                <button key={sample.id} type="button" className={styles.sampleItem} onClick={() => onRunSample(sample)} disabled={!canRunSamples || busy}>
                  <span className={styles.sampleItemIcon}><FileCode2 aria-hidden="true" /></span>
                  <span className={styles.sampleItemCopy}><strong>{sample.name}</strong><small>{sample.description}</small><code>{sample.file}</code></span>
                  {busy ? <LoaderCircle className={`${styles.sampleChevron} ${styles.spin}`} aria-hidden="true" /> : <ArrowRight className={styles.sampleChevron} aria-hidden="true" />}
                </button>
              ))}
            </div>
            {samplesLoading && <p className={styles.helperText} role="status">Refreshing sample catalog…</p>}
            {samplesError && <p className={styles.helperText}>Showing the starter catalog; the live sample API is unavailable.</p>}
            {!canRunSamples && !sessionPending && <Link className={styles.railInlineLink} href="/login">Sign in to run samples <ArrowRight aria-hidden="true" /></Link>}
          </section>
        )}
      </div>

      <div className={styles.railFooter}>
        <div className={styles.activeModelCard}>
          <div className={styles.activeModelHead}><span className={analysisReady ? styles.activeModelDot : styles.idleDot} /><span>{analysisReady ? "ACTIVE MODEL" : "READY FOR INPUT"}</span></div>
          <strong>{activeModel ?? "No model selected"}</strong>
          <small>{analysisReady ? "Analysis result attached to this session" : "Upload, validate a path, or choose a sample"}</small>
        </div>
        <Button type="button" variant="ghost" className={styles.newAnalysisButton} onClick={onNewAnalysis} disabled={busy}>
          <FileUp data-icon="inline-start" /> New analysis
        </Button>
        <p className={styles.railFootnote}>Every protected action is checked by FastAPI.</p>
      </div>
    </aside>
  )
}
