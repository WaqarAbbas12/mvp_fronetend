import type { LucideIcon } from "lucide-react"
import { Binary, BrainCircuit, FileText, Fingerprint, Layers3, ScanSearch, ShieldCheck, Sparkles, Workflow } from "lucide-react"

export type StageKind = "detected" | "reconstructed" | "inferred" | "explained"

export type PipelineStage = {
  id: string
  title: string
  description: string
  output: string
  kind: StageKind
  icon: LucideIcon
}

export const pipelineStages: PipelineStage[] = [
  { id: "01", title: "Restricted deserialization", description: "Safely inspect serialized artifacts inside an allow-listed unpickler.", output: "sandboxed object graph", kind: "detected", icon: ShieldCheck },
  { id: "02", title: "Model type detection", description: "Identify the estimator class and its algorithm family.", output: "estimator signature", kind: "detected", icon: ScanSearch },
  { id: "03", title: "Parameter extraction", description: "Read learned attributes and hyperparameter settings.", output: "params + fitted attrs", kind: "detected", icon: Binary },
  { id: "04", title: "Preprocessing detection", description: "Find scalers, encoders, and composed pipeline steps.", output: "transform chain", kind: "detected", icon: Layers3 },
  { id: "05", title: "Rule-based reconstruction", description: "Rebuild the training pipeline from known evidence.", output: "pipeline graph", kind: "reconstructed", icon: Workflow },
  { id: "06", title: "Meta-model inference", description: "Predict likely missing training choices with a trained meta-model.", output: "scored hypotheses", kind: "inferred", icon: BrainCircuit },
  { id: "07", title: "GenAI explanation", description: "Turn technical evidence into a clear, readable narrative.", output: "plain-language story", kind: "explained", icon: Sparkles },
  { id: "08", title: "Confidence & provenance", description: "Tag every claim with its source and certainty level.", output: "provenance tags", kind: "explained", icon: Fingerprint },
  { id: "09", title: "Report generation", description: "Deliver a downloadable report with a pipeline diagram.", output: ".docx report", kind: "explained", icon: FileText },
]

export const pipelinePhases = [
  { id: "01", name: "Ingest & inspect", start: 0, end: 3 },
  { id: "02", name: "Reconstruct", start: 3, end: 6 },
  { id: "03", name: "Explain & deliver", start: 6, end: 9 },
]

export const stageKindLabel: Record<StageKind, string> = {
  detected: "Detected",
  reconstructed: "Reconstructed",
  inferred: "Inferred",
  explained: "Explained",
}
