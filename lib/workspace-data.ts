export const FOLLOW_UP_ENDPOINT = "/api/v1/backtrack/follow-up"

export type SampleModel = {
  id: string
  name: string
  description: string
  file: string
  model_type?: string
}

export type ClaimKind = "detected" | "reconstructed" | "inferred" | "verified" | "unclassified"

export type EvidenceClaim = {
  title: string
  detail: string
  kind: ClaimKind
  confidence?: number
}

export type PipelineStep = {
  title: string
  detail: string
  evidence?: string
}

export type DataRow = {
  name: string
  value: string
  detail?: string
}

export type AnalysisResult = {
  modelName: string
  modelType: string
  summary: string
  reportFilename?: string
  analysisId?: string
  confidence?: number
  pipeline: PipelineStep[]
  parameters: DataRow[]
  attributes: DataRow[]
  claims: EvidenceClaim[]
  raw: unknown
}

export type WorkspaceMessage = {
  id: string
  role: "user" | "assistant" | "system"
  text: string
  attachment?: { name: string; size: number }
  analysis?: AnalysisResult
  suggestedQuestions?: string[]
  isError?: boolean
}

export const fallbackSamples: SampleModel[] = [
  { id: "sklearn-pipeline-standard-scaler", name: "Scaled pipeline", description: "StandardScaler → LogisticRegression", file: "pipeline.pkl", model_type: "Pipeline" },
  { id: "random-forest-joblib", name: "Forest, no wrapper", description: "RandomForestClassifier · 240 trees", file: "forest.joblib", model_type: "Random Forest" },
  { id: "deep-decision-tree", name: "Deep decision tree", description: "DecisionTreeRegressor · max depth 18", file: "tree.pkl", model_type: "Decision Tree" },
  { id: "unscaled-linear-regression", name: "Unscaled baseline", description: "LinearRegression · no preprocessing", file: "linear.pkl", model_type: "Linear Regression" },
]

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim()
}

export function formatValue(value: unknown): string {
  if (typeof value === "string") return value
  if (value === undefined) return "—"
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

function normalizeRows(value: unknown): DataRow[] {
  if (Array.isArray(value)) {
    return value.map((item, index) => {
      const row = asRecord(item)
      if (!row) return { name: `Item ${index + 1}`, value: formatValue(item) }
      return {
        name: firstString(row.name, row.key, row.parameter, row.attribute, row.label) ?? `Item ${index + 1}`,
        value: formatValue(row.value ?? row.current_value ?? row.setting ?? row),
        detail: firstString(row.description, row.detail, row.source),
      }
    })
  }

  const record = asRecord(value)
  if (!record) return []
  return Object.entries(record).map(([name, item]) => {
    const row = asRecord(item)
    return {
      name,
      value: formatValue(row ? row.value ?? row.current_value ?? row.setting ?? row : item),
      detail: row ? firstString(row.description, row.detail, row.source) : undefined,
    }
  })
}

function normalizePipeline(value: unknown): PipelineStep[] {
  const pipelineRecord = asRecord(value)
  const list = Array.isArray(value)
    ? value
    : Array.isArray(pipelineRecord?.steps)
      ? pipelineRecord.steps
      : typeof value === "string"
        ? [value]
        : []

  return list.map((item, index) => {
    if (typeof item === "string") return { title: item, detail: "Pipeline stage returned by the analysis service." }
    const step = asRecord(item)
    return {
      title: firstString(step?.name, step?.title, step?.step, step?.component, step?.estimator) ?? `Pipeline step ${index + 1}`,
      detail: firstString(step?.description, step?.detail, step?.summary, step?.type) ?? "Pipeline stage returned by the analysis service.",
      evidence: firstString(step?.evidence, step?.attribute, step?.source),
    }
  })
}

function normalizeKind(value: unknown): ClaimKind {
  if (typeof value !== "string") return "unclassified"
  const normalized = value.toLowerCase()
  if (normalized.includes("detect") || normalized.includes("observ")) return "detected"
  if (normalized.includes("reconstruct") || normalized.includes("known")) return "reconstructed"
  if (normalized.includes("verif") || normalized.includes("safe")) return "verified"
  if (normalized.includes("infer") || normalized.includes("hypoth")) return "inferred"
  return "unclassified"
}

function normalizeClaims(value: unknown): EvidenceClaim[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => {
    const claim = asRecord(item)
    if (!claim) return { title: String(item), detail: "", kind: "unclassified" }
    const rawConfidence = claim.confidence_percent ?? claim.confidence ?? claim.score
    let confidence: number | undefined
    if (typeof rawConfidence === "number" && Number.isFinite(rawConfidence)) {
      confidence = Math.round(rawConfidence <= 1 ? rawConfidence * 100 : rawConfidence)
    } else if (typeof rawConfidence === "string") {
      const parsed = Number.parseFloat(rawConfidence.replace("%", ""))
      if (Number.isFinite(parsed)) confidence = Math.round(parsed <= 1 && !rawConfidence.includes("%") ? parsed * 100 : parsed)
    }

    return {
      title: firstString(claim.title, claim.claim, claim.label, claim.name, claim.statement) ?? "Analysis claim",
      detail: firstString(claim.description, claim.detail, claim.evidence, claim.rationale) ?? "",
      kind: normalizeKind(claim.kind ?? claim.type ?? claim.status ?? claim.source),
      confidence: confidence === undefined ? undefined : Math.max(0, Math.min(100, confidence)),
    }
  })
}

export function normalizeSamples(payload: unknown): SampleModel[] {
  const root = asRecord(payload)
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(root?.samples)
      ? root.samples
      : Array.isArray(root?.models)
        ? root.models
        : Array.isArray(root?.items)
          ? root.items
          : []

  return list.flatMap((item, index) => {
    const sample = asRecord(item)
    if (!sample) return []
    const id = firstString(sample.id, sample.model_id, sample.slug)
    if (!id) return []
    const name = firstString(sample.name, sample.model_type, sample.title) ?? id
    return [{
      id,
      name,
      description: firstString(sample.description, sample.summary) ?? "A curated serialized model sample.",
      file: firstString(sample.file, sample.filename, sample.file_name) ?? `sample-${index + 1}.pkl`,
      model_type: firstString(sample.model_type, sample.type),
    }]
  })
}

export function normalizeAnalysis(payload: unknown, fallbackModelName: string): AnalysisResult {
  const root = asRecord(payload)
  const data = asRecord(root?.data) ?? root ?? {}
  const model = asRecord(data.model)
  const metadata = asRecord(data.file_metadata) ?? {}
  const detected = asRecord(data.detected) ?? {}
  const reconstructed = asRecord(data.reconstructed) ?? {}
  const narrative = asRecord(data.genai_narrative) ?? {}
  const graph = asRecord(data.graph)
  const report = asRecord(data.report)
  const reportUrl = firstString(root?.docx_download_url, data.docx_download_url, data.report_url)
  const reportUrlFilename = reportUrl?.split(/[?#]/, 1)[0].split("/").at(-1)
  const inferred = Array.isArray(data.inferred)
    ? data.inferred.map((claim) => ({ ...(asRecord(claim) ?? {}), type: "inferred" }))
    : undefined
  const graphClaims = Array.isArray(graph?.nodes)
    ? graph.nodes.map((node) => {
        const record = asRecord(node) ?? {}
        return { ...record, type: record.provenance }
      })
    : undefined
  const rawPipeline = reconstructed.pipeline_order ?? data.pipeline ?? data.reconstructed_pipeline ?? data.pipeline_steps ?? data.steps
  const rawClaims = data.claims ?? data.evidence_claims ?? data.findings ?? inferred ?? graphClaims
  const modelType = firstString(data.model_type, data.estimator, data.algorithm, model?.type, model?.model_type) ?? "Model analysis"
  const confidenceScore = data.confidence_score
  const confidence = typeof confidenceScore === "number" && Number.isFinite(confidenceScore)
    ? Math.max(0, Math.min(100, Math.round(confidenceScore * 100)))
    : undefined

  return {
    modelName: firstString(data.model_name, data.filename, data.file_name, metadata.file_name, model?.name, model?.filename) ?? fallbackModelName,
    modelType,
    summary: firstString(narrative.executive_summary, data.executive_summary, data.summary, data.overview, data.message, root?.message) ?? "Analysis complete. Review the evidence and confidence labels returned by the backtracking service.",
    reportFilename: firstString(data.report_filename, data.report_file, report?.filename, report?.report_filename, reportUrlFilename),
    analysisId: firstString(data.analysis_id, data.id, root?.analysis_id),
    confidence,
    pipeline: normalizePipeline(rawPipeline),
    parameters: normalizeRows(detected.hyperparameters ?? data.hyperparameters ?? data.parameters ?? data.params),
    attributes: normalizeRows(detected.fitted_attributes ?? data.fitted_attributes ?? data.learned_attributes ?? data.attributes),
    claims: normalizeClaims(rawClaims),
    raw: payload,
  }
}

export function suggestedQuestionsFor(analysis: AnalysisResult): string[] {
  const prompts = [
    "Which attributes support this reconstruction?",
    "What parts of this pipeline were inferred?",
    "How should I interpret the confidence scores?",
  ]
  return analysis.reportFilename ? prompts : prompts.slice(0, 2)
}
