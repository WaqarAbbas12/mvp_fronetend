import type { Metadata } from "next"
import { AnalysisConsole } from "@/components/analysis-console"

export const metadata: Metadata = {
  title: "Workspace | SeroDeep AI",
  description: "Backtrack a scikit-learn model and inspect its training pipeline, evidence, and report.",
  robots: { index: false, follow: false },
}

export default function WorkspacePage() {
  return <AnalysisConsole />
}
