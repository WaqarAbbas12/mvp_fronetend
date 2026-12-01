import { apiRequest, asRecord, firstString, readApiPayload } from "@/lib/api-client"
import { AnalysisResult, normalizeAnalysis } from "@/lib/workspace-data"

const ANALYSES_ENDPOINT = "/api/v1/analyses"
const POLL_DELAY_MS = 1500
const MAX_POLL_ATTEMPTS = 80

function unwrap(value: unknown): Record<string, unknown> {
  const root = asRecord(value) ?? {}
  return asRecord(root.data) ?? root
}

function analysisIdFrom(value: unknown): string | undefined {
  const root = asRecord(value)
  const data = asRecord(root?.data)
  return firstString(root?.analysis_id, root?.id, data?.analysis_id, data?.id)
}

function statusFrom(value: unknown): string {
  const root = asRecord(value)
  const data = asRecord(root?.data)
  return (firstString(root?.status, data?.status, root?.state, data?.state) ?? "").toLowerCase()
}

function errorFrom(value: unknown, fallback: string): string {
  const root = asRecord(value)
  const detail = asRecord(root?.detail)
  return firstString(root?.message, root?.error, detail?.message, typeof root?.detail === "string" ? root.detail : undefined) ?? fallback
}

function isComplete(status: string): boolean {
  return ["completed", "complete", "succeeded", "success", "done", "ready"].includes(status)
}

function isFailed(status: string): boolean {
  return ["failed", "failure", "error", "cancelled", "canceled", "rejected"].includes(status)
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds))
}

function toAnalysis(payload: unknown, filename: string, id?: string): AnalysisResult {
  const root = asRecord(payload) ?? {}
  const nested = asRecord(root.result) ?? asRecord(root.analysis_result) ?? asRecord(root.data)
  const candidate = nested ?? root
  const normalized = normalizeAnalysis(candidate, filename)
  return {
    ...normalized,
    modelName: firstString(candidate.filename, candidate.file_name, candidate.model_name, candidate.name, normalized.modelName) ?? filename,
    modelType: firstString(candidate.model_type, candidate.algorithm, candidate.estimator, normalized.modelType) ?? "Model analysis",
    summary: firstString(candidate.summary, candidate.executive_summary, candidate.description, candidate.message, normalized.summary) ?? normalized.summary,
    analysisId: id ?? analysisIdFrom(payload) ?? normalized.analysisId,
    raw: payload,
  }
}

async function uploadLegacy(file: File): Promise<AnalysisResult> {
  const form = new FormData()
  form.append("file", file)
  const response = await apiRequest("/api/v1/backtrack/upload", { method: "POST", body: form })
  const payload = await readApiPayload(response)
  if (!response.ok) throw new Error(errorFrom(payload, `Model upload failed (${response.status}).`))
  return toAnalysis(payload, file.name)
}

export async function uploadAndAnalyze(file: File, onProgress: (label: string) => void): Promise<AnalysisResult> {
  const form = new FormData()
  form.append("file", file)
  onProgress("Uploading model artifact")
  const createResponse = await apiRequest(ANALYSES_ENDPOINT, { method: "POST", body: form })

  if (createResponse.status === 404) {
    onProgress("Using the compatible backtracking endpoint")
    return uploadLegacy(file)
  }

  const createdPayload = await readApiPayload(createResponse)
  if (!createResponse.ok) throw new Error(errorFrom(createdPayload, `Analysis request failed (${createResponse.status}).`))

  const analysisId = analysisIdFrom(createdPayload)
  if (!analysisId) return toAnalysis(createdPayload, file.name)

  let latestStatus = statusFrom(createdPayload)
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt += 1) {
    if (isFailed(latestStatus)) throw new Error(errorFrom(createdPayload, "The analysis could not be completed."))
    if (isComplete(latestStatus)) break
    onProgress(firstString(asRecord(createdPayload)?.current_step, asRecord(createdPayload)?.message) ?? "Reconstructing the training pipeline")
    await delay(POLL_DELAY_MS)

    const statusResponse = await apiRequest(`${ANALYSES_ENDPOINT}/${encodeURIComponent(analysisId)}`)
    const statusPayload = await readApiPayload(statusResponse)
    if (!statusResponse.ok) throw new Error(errorFrom(statusPayload, `Could not check analysis status (${statusResponse.status}).`))
    latestStatus = statusFrom(statusPayload)
    if (isFailed(latestStatus)) throw new Error(errorFrom(statusPayload, "The analysis could not be completed."))
    if (isComplete(latestStatus)) break
    if (attempt === MAX_POLL_ATTEMPTS - 1) throw new Error("The analysis is still processing. You can return to this workspace and check again later.")
  }

  onProgress("Loading the completed analysis")
  const resultResponse = await apiRequest(`${ANALYSES_ENDPOINT}/${encodeURIComponent(analysisId)}/result`)
  const resultPayload = await readApiPayload(resultResponse)
  if (!resultResponse.ok) {
    if (isComplete(latestStatus)) throw new Error(errorFrom(resultPayload, `Analysis result is not available (${resultResponse.status}).`))
    return toAnalysis(createdPayload, file.name, analysisId)
  }
  return toAnalysis(resultPayload, file.name, analysisId)
}

export type CreatedReport = {
  id: string
  filename?: string
  raw: unknown
}

export async function createAnalysisReport(analysisId: string): Promise<CreatedReport> {
  const response = await apiRequest(`${ANALYSES_ENDPOINT}/${encodeURIComponent(analysisId)}/reports`, {
    method: "POST",
    body: JSON.stringify({ format: "docx" }),
  })
  const payload = await readApiPayload(response)
  if (!response.ok) throw new Error(errorFrom(payload, `Report creation failed (${response.status}).`))
  const root = asRecord(payload) ?? {}
  const data = asRecord(root.data) ?? root
  const id = firstString(data.report_id, data.id, data.reportId)
  if (!id) throw new Error("The report was generated, but the API response did not include a report ID.")
  return { id, filename: firstString(data.filename, data.file_name, data.report_filename), raw: payload }
}

export async function downloadReport(reportId: string): Promise<{ blob: Blob; filename: string }> {
  let response = await apiRequest(`/api/v1/reports/${encodeURIComponent(reportId)}/download`)
  if (response.status === 404) response = await apiRequest(`/api/v1/backtrack/report/${encodeURIComponent(reportId)}`)
  if (!response.ok) {
    const payload = await readApiPayload(response)
    throw new Error(errorFrom(payload, `Report download failed (${response.status}).`))
  }
  const disposition = response.headers.get("content-disposition") ?? ""
  const encodedFilename = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  const plainFilename = disposition.match(/filename="?([^";]+)"?/i)?.[1]
  const filename = encodedFilename ? decodeURIComponent(encodedFilename) : plainFilename ?? `serodeep-report-${reportId}.docx`
  return { blob: await response.blob(), filename }
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function normalizeAnalysisResult(payload: unknown, fallbackName: string): AnalysisResult {
  return toAnalysis(payload, fallbackName)
}

export function rawRecord(payload: unknown): Record<string, unknown> {
  return unwrap(payload)
}
