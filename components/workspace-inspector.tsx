"use client"

import { useMemo, useState } from "react"
import { ArrowDownToLine, CheckCircle2, FileCode2, FileText, Search, ShieldCheck, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AnalysisResult, DataRow } from "@/lib/workspace-data"
import styles from "./workspace.module.css"

type InspectorTab = "pipeline" | "parameters" | "report"

type WorkspaceInspectorProps = {
  analysis: AnalysisResult | null
  downloading: boolean
  canDownload: boolean
  mobileOpen: boolean
  onClose: () => void
  onDownload: () => void
}

function RowsTable({ rows, emptyText }: { rows: DataRow[]; emptyText: string }) {
  if (rows.length === 0) return <p className={styles.inspectorEmptyNote}>{emptyText}</p>
  return (
    <div className={styles.tableScroller}>
      <table className={styles.attributeTable}>
        <thead><tr><th scope="col">Name</th><th scope="col">Value</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row"><span>{row.name}</span>{row.detail && <small>{row.detail}</small>}</th>
              <td><code>{row.value}</code></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function WorkspaceInspector({ analysis, downloading, canDownload, mobileOpen, onClose, onDownload }: WorkspaceInspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>("pipeline")
  const [search, setSearch] = useState("")
  const filteredParameters = useMemo(() => {
    if (!analysis) return []
    const query = search.trim().toLowerCase()
    const rows = [...analysis.parameters, ...analysis.attributes]
    if (!query) return rows
    return rows.filter((row) => `${row.name} ${row.value} ${row.detail ?? ""}`.toLowerCase().includes(query))
  }, [analysis, search])

  return (
    <aside className={`${styles.inspector} ${mobileOpen ? styles.inspectorOpen : ""}`} aria-label="Pipeline inspector">
      <header className={styles.inspectorHeader}>
        <div><p className={styles.eyebrow}>INSPECTOR</p><h2>Analysis details</h2></div>
        <button className={`${styles.iconButton} ${styles.mobileClose}`} type="button" onClick={onClose} aria-label="Close inspector"><X /></button>
      </header>

      {analysis ? (
        <>
          <div className={styles.inspectorModel}>
            <span className={styles.inspectorModelIcon}><FileCode2 aria-hidden="true" /></span>
            <div><strong>{analysis.modelName}</strong><small>{analysis.modelType}</small></div>
            <Badge variant="outline" className={styles.inspectorReady}><CheckCircle2 data-icon="inline-start" /> Ready</Badge>
          </div>

          <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as InspectorTab)} className={styles.inspectorTabs}>
            <TabsList className={styles.inspectorTabList}>
              <TabsTrigger value="pipeline" className={styles.inspectorTabTrigger}>Pipeline</TabsTrigger>
              <TabsTrigger value="parameters" className={styles.inspectorTabTrigger}>Attributes</TabsTrigger>
              <TabsTrigger value="report" className={styles.inspectorTabTrigger}>Report</TabsTrigger>
            </TabsList>

            <TabsContent value="pipeline" className={styles.inspectorTabContent}>
              <div className={styles.inspectorSectionHeading}><div><span className={styles.cardEyebrow}>ORDERED STAGES</span><h3>Pipeline graph</h3></div><span className={styles.stepCount}>{analysis.pipeline.length} steps</span></div>
              {analysis.pipeline.length ? (
                <ol className={styles.pipelineGraph}>
                  {analysis.pipeline.map((step, index) => (
                    <li className={styles.pipelineGraphStep} key={`${step.title}-${index}`}>
                      <span className={styles.graphNode}>{String(index + 1).padStart(2, "0")}</span>
                      <div className={styles.graphStepContent}>
                        <strong>{step.title}</strong>
                        <p>{step.detail}</p>
                        {step.evidence && <span className={styles.evidenceTag}><ShieldCheck aria-hidden="true" /> {step.evidence}</span>}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : <p className={styles.inspectorEmptyNote}>No ordered pipeline stages were included in this analysis.</p>}
              {analysis.claims.length > 0 && <div className={styles.inspectorEvidence}><span className={styles.cardEyebrow}>SUPPORTING CLAIMS</span>{analysis.claims.slice(0, 4).map((claim, index) => <div className={styles.evidenceRow} key={`${claim.title}-${index}`}><span>{claim.title}</span>{claim.confidence !== undefined && <strong>{claim.confidence}%</strong>}</div>)}</div>}
            </TabsContent>

            <TabsContent value="parameters" className={styles.inspectorTabContent}>
              <div className={styles.inspectorSectionHeading}><div><span className={styles.cardEyebrow}>MODEL DETAILS</span><h3>Parameters &amp; attributes</h3></div></div>
              <label className={styles.searchField} htmlFor="attribute-search"><Search aria-hidden="true" /><Input id="attribute-search" type="search" placeholder="Search names or values" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
              <div className={styles.attributeGroup}><h4>Hyperparameters</h4><RowsTable rows={filteredParameters.filter((row) => analysis.parameters.some((parameter) => parameter.name === row.name))} emptyText="No matching hyperparameters were returned." /></div>
              <div className={styles.attributeGroup}><h4>Fitted attributes</h4><RowsTable rows={filteredParameters.filter((row) => analysis.attributes.some((attribute) => attribute.name === row.name))} emptyText="No matching fitted attributes were returned." /></div>
            </TabsContent>

            <TabsContent value="report" className={styles.inspectorTabContent}>
              <div className={styles.reportPanel}>
                <span className={styles.reportIcon}><FileText aria-hidden="true" /></span>
                <span className={styles.cardEyebrow}>EXPORT ANALYSIS</span>
                <h3>Take the findings with you</h3>
                <p>Download the Word report generated for this analysis, including its pipeline summary and evidence.</p>
                {analysis.reportFilename ? <div className={styles.reportFilename}><FileText aria-hidden="true" /><code>{analysis.reportFilename}</code></div> : <p className={styles.inspectorEmptyNote}>The analysis response did not include a report filename.</p>}
                <Button type="button" className={styles.downloadButton} onClick={onDownload} disabled={!analysis.reportFilename || !canDownload || downloading}>
                  {downloading ? <ArrowDownToLine data-icon="inline-start" className={styles.spin} /> : <ArrowDownToLine data-icon="inline-start" />}
                  {downloading ? "Preparing report…" : "Download Word report"}
                </Button>
                  {!canDownload && <p className={styles.permissionHint}>Sign in with report access to download this file.</p>}
              </div>
            </TabsContent>
          </Tabs>
        </>
      ) : (
        <div className={styles.inspectorEmpty}>
          <span><FileCode2 aria-hidden="true" /></span>
          <h3>Inspector is ready</h3>
          <p>Run an upload, approved path, or sample model to see its pipeline and fitted attributes.</p>
          <div><ShieldCheck aria-hidden="true" /> Evidence remains linked to the analysis response.</div>
        </div>
      )}
    </aside>
  )
}
