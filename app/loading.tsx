import { AgentMark } from "@/components/serodeep-landing"

export default function Loading() {
  return (
    <main className="route-loading" role="status" aria-live="polite" aria-label="Loading page">
      <div className="route-loading-card">
        <div className="route-loading-mark"><AgentMark large /></div>
        <span className="route-loading-kicker">SERODEEP AI</span>
        <div className="route-loading-track" aria-hidden="true"><span /></div>
        <span className="route-loading-note">Following the evidence trail</span>
      </div>
    </main>
  )
}
