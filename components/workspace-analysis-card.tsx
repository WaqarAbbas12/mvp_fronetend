"use client"

import { useState } from "react"
import { Activity, ArrowDownToLine, Braces, Check, Fingerprint, LoaderCircle, Workflow } from "lucide-react"
import type { AnalysisResult, ClaimKind } from "@/lib/workspace-data"
import { cn } from "@/lib/utils"
import styles from "./workspace-shell.module.css"

type Tab = "pipeline" | "evidence" | "facts" | "raw"

const claimLabel: Record<ClaimKind, string> = {
  detected: "Detected",
  reconstructed: "Reconstructed",
  inferred: "Inferred",
  verified: "Verified",
  unclassified: "Unclassified",
}

function percent(value?: number): number | null {
  if (value === undefined || !Number.isFinite(value)) return null
  return Math.round(value <= 1 ? value * 100 : value)
}

type AnalysisCardProps = {
  analysis: AnalysisResult
  canDownload: boolean
  downloading: boolean
  onDownload: () => void
}

export function WorkspaceAnalysisCard({ analysis, canDownload, downloading, onDownload }: AnalysisCardProps) {
  const [tab, setTab] = useState<Tab>(analysis.pipeline.length ? "pipeline" : analysis.claims.length ? "evidence" : "facts")
  const confidence = percent(analysis.confidence)
  const facts = [...analysis.parameters, ...analysis.attributes]
  const tabs: { id: Tab; label: string; count?: number; icon: typeof Workflow }[] = [
    { id: "pipeline", label: "Pipeline", count: analysis.pipeline.length, icon: Workflow },
    { id: "evidence", label: "Evidence", count: analysis.claims.length, icon: Fingerprint },
    { id: "facts", label: "Model facts", count: facts.length, icon: Activity },
    { id: "raw", label: "Raw JSON", icon: Braces },
  ]

  return (
    <article className={styles.analysisCard}>
      <header className={styles.analysisHead}>
        <div className={styles.analysisTitle}>
          <span className={styles.kicker}>ANALYSIS RESULT</span>
          <h3>{analysis.modelName}</h3>
          <p>{analysis.modelType}</p>
        </div>
        <div className={styles.confidence} style={{ ["--value" as string]: confidence ?? 0 }} aria-label={confidence === null ? "Confidence not reported" : `Confidence ${confidence}%`}>
          <span>{confidence === null ? "—" : `${confidence}%`}</span>
          <small>conf.</small>
        </div>
      </header>

      <div className={styles.statRow}>
        <div><span>Pipeline steps</span><strong>{analysis.pipeline.length || "—"}</strong></div>
        <div><span>Evidence claims</span><strong>{analysis.claims.length || "—"}</strong></div>
        <div><span>Model facts</span><strong>{facts.length || "—"}</strong></div>
        <div><span>Status</span><strong className={styles.statOk}><Check aria-hidden="true" /> Complete</strong></div>
      </div>

      {analysis.summary && <p className={styles.analysisSummary}>{analysis.summary}</p>}

      <div className={styles.tabs} role="tablist" aria-label="Analysis details">
        {tabs.map(({ id, label, count, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={cn(styles.tab, tab === id && styles.tabActive)} onClick={() => setTab(id)}>
            <Icon aria-hidden="true" />{label}{count !== undefined && <span className={styles.tabCount}>{count}</span>}
          </button>
        ))}
      </div>

      <div className={styles.tabPanel} role="tabpanel">
        {tab === "pipeline" && (analysis.pipeline.length ? (
          <ol className={styles.pipelineList}>
            {analysis.pipeline.map((step, index) => (
              <li key={`${step.title}-${index}`}>
                <span className={styles.pipelineIndex}>{String(index + 1).padStart(2, "0")}</span>
                <div><strong>{step.title}</strong>{step.detail && <p>{step.detail}</p>}{step.evidence && <code>{step.evidence}</code>}</div>
              </li>
            ))}
          </ol>
        ) : <p className={styles.emptyPanel}>No pipeline steps were returned for this model.</p>)}

        {tab === "evidence" && (analysis.claims.length ? (
          <div className={styles.claimGrid}>
            {analysis.claims.map((claim, index) => (
              <div className={styles.claim} key={`${claim.title}-${index}`}>
                <div className={styles.claimTop}>
                  <span className={cn(styles.claimTag, styles[`claim_${claim.kind}`])}>{claimLabel[claim.kind]}</span>
                  {claim.confidence !== undefined && <span className={styles.claimConf}>{percent(claim.confidence)}%</span>}
                </div>
                <strong>{claim.title}</strong>
                {claim.detail && <p>{claim.detail}</p>}
              </div>
            ))}
          </div>
        ) : <p className={styles.emptyPanel}>No provenance claims were returned.</p>)}

        {tab === "facts" && (facts.length ? (
          <dl className={styles.factTable}>
            {facts.slice(0, 24).map((fact, index) => (
              <div key={`${fact.name}-${index}`}><dt>{fact.name}</dt><dd>{fact.value}</dd></div>
            ))}
          </dl>
        ) : <p className={styles.emptyPanel}>No parameters or attributes were returned.</p>)}

        {tab === "raw" && <pre className={styles.rawJson}>{JSON.stringify(analysis.raw, null, 2)}</pre>}
      </div>

      {analysis.reportFilename && (
        <footer className={styles.analysisFoot}>
          <code>{analysis.reportFilename}</code>
          <button type="button" className={styles.downloadButton} onClick={onDownload} disabled={!canDownload || downloading} title={canDownload ? undefined : "Your role cannot download reports"}>
            {downloading ? <LoaderCircle className={styles.spin} aria-hidden="true" /> : <ArrowDownToLine aria-hidden="true" />}
            Download report
          </button>
        </footer>
      )}
    </article>
  )
}
