import type { Metadata } from "next"
import { ReportCenter } from "@/components/report-center"

export const metadata: Metadata = {
  title: "Reports | SeroDeep AI",
  description: "Download reports generated from completed SeroDeep AI model analyses.",
}

export default async function Page({ searchParams }: { searchParams: Promise<{ report_id?: string }> }) {
  const { report_id: reportId } = await searchParams
  return <ReportCenter initialReportId={reportId ?? ""} />
}
