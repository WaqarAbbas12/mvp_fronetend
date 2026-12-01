import { Cpu, FileText, Gauge, GitBranch, MessageSquareText, ShieldCheck, type LucideIcon } from "lucide-react"
import styles from "./feature-carousel.module.css"

type Feature = { title: string; description: string; tag: string; metric: string; icon: LucideIcon; tone: "gold" | "green" | "violet" }

const features: Feature[] = [
  { title: "Built for scikit-learn", description: "Linear and logistic regression, decision trees, random forests, and composed pipelines.", tag: "COVERAGE", metric: "4 model families", icon: Cpu, tone: "gold" },
  { title: "Evidence stays visible", description: "Extracted attributes, reconstruction logic, and model-generated hypotheses stay distinct.", tag: "PROVENANCE", metric: "3 claim classes", icon: GitBranch, tone: "green" },
  { title: "Confidence has context", description: "Inferred claims come with confidence scores, not dressed up as observed facts.", tag: "CERTAINTY", metric: "per-claim scoring", icon: Gauge, tone: "violet" },
  { title: "Restricted deserialization", description: "Artifacts are opened by an allow-listed loader, so untrusted pickles can't execute code.", tag: "SECURITY", metric: "sandboxed loading", icon: ShieldCheck, tone: "green" },
  { title: "Ask follow-up questions", description: "Interrogate the analysis in plain language and get answers grounded in the evidence.", tag: "GENAI", metric: "context-aware Q&A", icon: MessageSquareText, tone: "gold" },
  { title: "Report-ready output", description: "Download a Word report with the reconstructed pipeline diagram and every provenance tag.", tag: "DELIVERY", metric: ".docx + diagram", icon: FileText, tone: "violet" },
]

function FeatureCard({ feature, hidden }: { feature: Feature; hidden?: boolean }) {
  const Icon = feature.icon
  return (
    <article className={styles.card} aria-hidden={hidden || undefined}>
      <div className={styles.cardTop}>
        <span className={`${styles.icon} ${styles[feature.tone]}`}><Icon aria-hidden="true" /></span>
        <span className={styles.tag}>{feature.tag}</span>
      </div>
      <h3>{feature.title}</h3>
      <p>{feature.description}</p>
      <div className={styles.metric}><i aria-hidden="true" />{feature.metric}</div>
    </article>
  )
}

function Row({ items, slow }: { items: Feature[]; slow?: boolean }) {
  return (
    <div className={styles.viewport}>
      <div className={`${styles.track} ${slow ? styles.trackSlow : ""}`}>
        {items.map((feature) => <FeatureCard key={feature.title} feature={feature} />)}
        {items.map((feature) => <FeatureCard key={`${feature.title}-loop`} feature={feature} hidden />)}
      </div>
    </div>
  )
}

export function FeatureCarousel() {
  return (
    <section className={styles.section} aria-labelledby="features-title">
      <div className={styles.heading}>
        <span className="eyebrow">WHAT SERODEEP AI OFFERS</span>
        <h2 id="features-title">Useful answers. Honest uncertainty.</h2>
        <p>Hover over a row to pause it.</p>
      </div>
      <div className={styles.rows} role="region" aria-label="SeroDeep AI features, scrolling right to left">
        <Row items={features} />
        <Row items={[...features.slice(3), ...features.slice(0, 3)]} slow />
      </div>
    </section>
  )
}
