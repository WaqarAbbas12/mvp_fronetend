"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowDown, ArrowRight, ArrowUpRight, BrainCircuit, Check, CircleHelp, CloudUpload, Cpu, FileCode2, FileLock2, GitBranch, Layers3, LoaderCircle, Network, Sparkles, Workflow, X } from "lucide-react"
import { apiUrl } from "@/lib/api"

type Sample = { id: string; name: string; description: string; file: string; filename?: string; model_type?: string }
const fallbackSamples: Sample[] = [
  { id: "sklearn-pipeline-standard-scaler", name: "Scaled pipeline", description: "StandardScaler → LogisticRegression", file: "pipeline.pkl", model_type: "Pipeline" },
  { id: "random-forest-joblib", name: "Forest, no wrapper", description: "RandomForestClassifier · 240 trees", file: "forest.joblib", model_type: "Random Forest" },
  { id: "deep-decision-tree", name: "Deep decision tree", description: "DecisionTreeRegressor · max depth 18", file: "tree.pkl", model_type: "Decision Tree" },
  { id: "unscaled-linear-regression", name: "Unscaled baseline", description: "LinearRegression · no preprocessing", file: "linear.pkl", model_type: "Linear Regression" },
]
const steps = [
  ["01", "Restricted deserialization", "Safely inspect serialized artifacts."],
  ["02", "Model type detection", "Identify estimators and their family."],
  ["03", "Parameter extraction", "Read learned attributes and settings."],
  ["04", "Preprocessing detection", "Find scalers, encoders, and pipeline steps."],
  ["05", "Rule-based reconstruction", "Build the pipeline from known evidence."],
  ["06", "Meta-model inference", "Predict likely missing training choices."],
  ["07", "GenAI explanation", "Turn technical evidence into a clear story."],
  ["08", "Confidence & provenance", "Tag every claim with source and certainty."],
  ["09", "Report generation", "Deliver a readable report and diagram."],
]

export function AgentMark({ large = false }: { large?: boolean }) {
  return <span className={`agent-mark${large ? " agent-mark-large" : ""}`} role="img" aria-label="Animated SeroDeep AI neural network logo">
    <BrainCircuit className="agent-art agent-body" strokeWidth={1.7} aria-hidden="true" />
    <svg className="agent-circuit" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M13 12h7M16 12V8h3M16 12v4h3" />
      <circle className="agent-neuron" cx="13" cy="12" r="1.15">
        <animateMotion className="agent-neuron-motion" dur="2.8s" repeatCount="indefinite" path="M13 12h7" />
      </circle>
    </svg>
    <span className="agent-mark-pulse" aria-hidden="true" />
  </span>
}

export function SeroDeepLanding() {
  const [health, setHealth] = useState<"checking" | "online" | "offline">("checking")
  const [samples, setSamples] = useState(fallbackSamples)
  const [loading, setLoading] = useState<string | null>(null)
  const [result, setResult] = useState<{ title: string; body: string; kind: string } | null>(null)

  const checkHealth = useCallback(async () => {
    try {
      const response = await fetch(apiUrl("/api/v1/health"), { cache: "no-store" })
      setHealth(response.ok ? "online" : "offline")
    } catch { setHealth("offline") }
  }, [])
  useEffect(() => {
    void checkHealth()
    const interval = window.setInterval(checkHealth, 30000)
    void fetch(apiUrl("/api/v1/backtrack/sample-models"), { cache: "no-store" })
      .then(async (r) => { if (!r.ok) return; const data = await r.json(); const list = Array.isArray(data) ? data : data.models; if (Array.isArray(list) && list.length) setSamples(list.map((s: Sample) => ({ ...s, name: s.name ?? s.model_type ?? s.id, description: s.description ?? s.model_type ?? "scikit-learn model", file: s.file ?? s.filename ?? "model.pkl" }))) })
      .catch(() => undefined)
    return () => window.clearInterval(interval)
  }, [checkHealth])

  async function trySample(sample: Sample) {
    setLoading(sample.id); setResult(null)
    try {
      const response = await fetch(apiUrl(`/api/v1/backtrack/sample/${encodeURIComponent(sample.id)}`), { method: "POST" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message ?? data.detail ?? `Request failed (${response.status})`)
      setResult({ title: sample.name, body: typeof data === "string" ? data : JSON.stringify(data, null, 2), kind: "success" })
    } catch (error) {
      setResult({ title: sample.name, body: error instanceof Error ? error.message : "The sample service could not be reached.", kind: "error" })
    } finally { setLoading(null) }
  }
  return <main>
    <header className="site-header"><a className="brand" href="#top" aria-label="SeroDeep AI home"><AgentMark/><span>SeroDeep<span className="brand-ai"> AI</span></span></a>
      <nav className="main-nav" aria-label="Main navigation"><Link href="/workspace">Workspace</Link><Link href="/reports">Reports</Link></nav>
      <div className="header-actions"><div className={`health-pill health-${health}`} title="Live service status"><i/><span>{health === "checking" ? "Checking service" : health === "online" ? "Service online" : "Service offline"}</span></div><a className="sign-in" href="/login">Sign in</a><a className="button button-small button-coral" href="/signup">Get started <ArrowUpRight size={15}/></a></div>
    </header>

    <section className="hero" id="top">
      <div className="hero-kicker"><span className="kicker-dot"/> MODEL FORENSICS, MADE EXPLAINABLE <span className="kicker-line"/></div>
      <AgentMark large/>
      <h1>Every model has a<br/><span>story behind it.</span></h1>
      <p className="hero-copy">Trace the training decisions hidden inside your scikit-learn models. SeroDeep AI backtracks likely pipelines from <code>.pkl</code> and <code>.joblib</code> files—with evidence you can inspect.</p>
      <div className="hero-actions" id="workspace"><Link className="button button-coral" href="/workspace"><CloudUpload size={17}/> Analyze a model <ArrowRight size={16}/></Link><a className="button button-outline" href="#samples">Try a sample <ArrowDown size={15}/></a></div>
      <p className="upload-note"><FileLock2 size={13}/> scikit-learn artifacts <span>·</span> restricted deserialization <span>·</span> provenance-first results</p>
      <div className="claim-legend"><span><i className="claim-dot detected"/><b>Detected</b> directly observed</span><span><i className="claim-dot reconstructed"/><b>Reconstructed</b> evidence-linked</span><span><i className="claim-dot inferred"/><b>Inferred</b> confidence-scored</span></div>
      {result && <div className={`result-banner result-${result.kind}`} role="status"><div><strong>{result.title}</strong><p>{result.body}</p></div><button aria-label="Dismiss result" onClick={() => setResult(null)}><X size={17}/></button></div>}
    </section>

    <section className="samples-section" id="samples"><div className="section-heading"><div><span className="eyebrow">A FIRST LOOK</span><h2>Start with a sample model</h2><p>See what a serialized estimator can tell you about its training path.</p></div></div>
      <div className="sample-grid">{samples.slice(0, 4).map((sample, index) => <button className="sample-card" key={sample.id} onClick={() => void trySample(sample)} disabled={loading !== null}><div className={`sample-icon sample-icon-${index}`}><FileCode2 size={19}/></div><div className="sample-card-copy"><span className="sample-type">{sample.model_type ?? ["PIPELINE", "RANDOM FOREST", "DECISION TREE", "LINEAR MODEL"][index]}</span><strong>{sample.name}</strong><p>{sample.description}</p></div><div className="sample-bottom"><code>{sample.file}</code><span>{loading === sample.id ? <LoaderCircle className="spin" size={16}/> : <ArrowUpRight size={16}/>}</span></div></button>)}</div>
      <div className="sample-foot"><span><i className="green-dot"/> Samples are analyzed securely in your workspace.</span></div>
    </section>

    <section className="pipeline-section" id="reports"><div className="pipeline-intro"><span className="eyebrow">FROM BINARY TO BACKSTORY</span><h2>Nine steps.<br/><span>One explainable pipeline.</span></h2><p>Each stage adds context without blurring the line between what the artifact shows and what the system infers.</p><a className="text-link" href="#workspace">Explore the workspace <ArrowRight size={16}/></a><div className="pipeline-side-note"><Network size={16}/> Evidence → reconstruction → explanation</div></div>
      <div className="pipeline-list">{steps.map(([number, title, desc], index) => <article className="pipeline-row" key={number}><span className={`step-number step-tone-${index % 3}`}>{number}</span><div className="step-copy"><h3>{title}</h3><p>{desc}</p></div>{index < steps.length - 1 && <span className="step-connector"/>}<ArrowRight className="step-arrow" size={15}/></article>)}</div></section>

    <section className="proof-section"><div className="proof-heading"><span className="eyebrow">BUILT FOR TRACEABILITY</span><h2>Useful answers. Honest uncertainty.</h2></div><div className="proof-carousel" aria-label="SeroDeep AI capabilities, moving carousel"><div className="proof-carousel-track"><article><div className="proof-icon proof-blue"><Cpu size={19}/></div><h3>Built for sklearn</h3><p>Linear and logistic regression, decision trees, random forests, and composed pipelines.</p></article><article><div className="proof-icon proof-teal"><GitBranch size={19}/></div><h3>Evidence stays visible</h3><p>Keep extracted attributes, reconstruction logic, and model-generated hypotheses distinct.</p></article><article><div className="proof-icon proof-amber"><Sparkles size={19}/></div><h3>Confidence has context</h3><p>Inferred claims come with confidence scores—not dressed up as observed facts.</p></article><article aria-hidden="true"><div className="proof-icon proof-blue"><Cpu size={19}/></div><h3>Built for sklearn</h3><p>Linear and logistic regression, decision trees, random forests, and composed pipelines.</p></article><article aria-hidden="true"><div className="proof-icon proof-teal"><GitBranch size={19}/></div><h3>Evidence stays visible</h3><p>Keep extracted attributes, reconstruction logic, and model-generated hypotheses distinct.</p></article><article aria-hidden="true"><div className="proof-icon proof-amber"><Sparkles size={19}/></div><h3>Confidence has context</h3><p>Inferred claims come with confidence scores—not dressed up as observed facts.</p></article></div></div></section>

    <section className="closing-cta"><div className="closing-orb"><Workflow size={25}/></div><div><span className="eyebrow">YOUR MODEL IS THE STARTING POINT</span><h2>Make the invisible legible.</h2><p>Open a workspace to reconstruct the path behind your next model.</p></div><div className="closing-actions"><Link className="button button-coral" href="/workspace">Open workspace <ArrowRight size={16}/></Link><a className="closing-link" href="mailto:hello@serodeep.ai">Talk to our team <ArrowUpRight size={15}/></a></div></section>
    <footer className="site-footer"><a className="brand footer-brand" href="#top"><AgentMark/><span>SeroDeep<span className="brand-ai"> AI</span></span></a><span>Model provenance, without the guesswork.</span><span className="footer-right">Made for the curious <CircleHelp size={14}/></span></footer>
  </main>
}
