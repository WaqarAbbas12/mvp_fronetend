"use client"

import { useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react"
import Link from "next/link"
import { ArrowDown, ArrowRight, Bot, FileCode2, FileText, LoaderCircle, Paperclip, Send, ShieldCheck, Sparkles, UploadCloud } from "lucide-react"
import { Attachment, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from "@/components/ui/attachment"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/components/ui/input-group"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import { Message, MessageAvatar, MessageContent, MessageFooter, MessageHeader } from "@/components/ui/message"
import { MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport } from "@/components/ui/message-scroller"
import { AgentMark } from "@/components/serodeep-landing"
import { AnalysisResult, ClaimKind, WorkspaceMessage } from "@/lib/workspace-data"
import { cn } from "@/lib/utils"
import { WorkspaceSource } from "@/components/workspace-input-rail"
import styles from "./workspace.module.css"

type WorkspaceChatProps = {
  messages: WorkspaceMessage[]
  analysis: AnalysisResult | null
  source: WorkspaceSource
  activeModel: string | null
  busy: boolean
  canUpload: boolean
  canFollowUp: boolean
  onFile: (file: File) => void
  onSend: (question: string) => void
  onOpenSources: () => void
  onOpenInspector: () => void
}

const claimNames: Record<ClaimKind, string> = {
  detected: "Detected",
  reconstructed: "Reconstructed",
  inferred: "Inferred",
  verified: "Verified",
  unclassified: "Unclassified",
}

function fileSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function AnalysisCard({ analysis, onAsk }: { analysis: AnalysisResult; onAsk: (question: string) => void }) {
  const claimCounts = analysis.claims.reduce<Record<ClaimKind, number>>((counts, claim) => {
    counts[claim.kind] += 1
    return counts
  }, { detected: 0, reconstructed: 0, inferred: 0, verified: 0, unclassified: 0 })

  return (
    <div className={styles.analysisCard}>
      <div className={styles.analysisCardHeader}>
        <span className={styles.analysisCardIcon}><Sparkles aria-hidden="true" /></span>
        <div className={styles.analysisTitleGroup}>
          <p className={styles.cardEyebrow}>BACKTRACK REPORT</p>
          <h3>{analysis.modelName}</h3>
          <span>{analysis.modelType}</span>
        </div>
        <Badge variant="outline" className={styles.completeBadge}><ShieldCheck data-icon="inline-start" /> Complete</Badge>
      </div>

      <section className={styles.summarySection} aria-labelledby="analysis-summary-title">
        <div className={styles.subsectionHeading}><span className={styles.sectionNumber}>01</span><h4 id="analysis-summary-title">Executive summary</h4></div>
        <p>{analysis.summary}</p>
      </section>

      <section className={styles.claimSection} aria-label="Evidence claim summary">
        <div className={styles.claimLegendInline}>
          {(["detected", "reconstructed", "inferred"] as ClaimKind[]).map((kind) => (
            <span key={kind} className={styles.claimLegendItem}>
              <Badge variant="outline" className={cn(styles.claimBadge, styles[`claim_${kind}`])}>{claimNames[kind]}</Badge>
              <small>{claimCounts[kind]}</small>
            </span>
          ))}
        </div>
        {analysis.claims.length > 0 ? (
          <div className={styles.claimList}>
            {analysis.claims.slice(0, 3).map((claim, index) => (
              <article className={styles.claimRow} key={`${claim.title}-${index}`}>
                <span className={cn(styles.claimDot, styles[`claimDot_${claim.kind}`])} />
                <div><strong>{claim.title}</strong>{claim.detail && <p>{claim.detail}</p>}</div>
                {claim.confidence !== undefined && <span className={styles.confidenceValue}>{claim.confidence}%</span>}
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.quietNote}>The response did not include structured evidence claims. See the inspector for the returned attributes.</p>
        )}
      </section>

      <section className={styles.pipelinePreview} aria-label="Pipeline preview">
        <div className={styles.subsectionHeading}><span className={styles.sectionNumber}>02</span><h4>Reconstructed pipeline</h4><span className={styles.stepCount}>{analysis.pipeline.length} {analysis.pipeline.length === 1 ? "step" : "steps"}</span></div>
        {analysis.pipeline.length > 0 ? (
          <ol className={styles.pipelinePreviewList}>
            {analysis.pipeline.slice(0, 3).map((step, index) => (
              <li key={`${step.title}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{step.title}</strong><small>{step.detail}</small></div></li>
            ))}
            {analysis.pipeline.length > 3 && <li className={styles.moreSteps}>+ {analysis.pipeline.length - 3} more stages in Pipeline Graph</li>}
          </ol>
        ) : (
          <p className={styles.quietNote}>No ordered pipeline stages were included in this response.</p>
        )}
      </section>

      {analysis.reportFilename && <div className={styles.reportReady}><FileText aria-hidden="true" /><span><strong>Report ready</strong><small>{analysis.reportFilename}</small></span></div>}

      <div className={styles.followupPromptRow}>
        {[
          "Which attributes support this reconstruction?",
          "What parts of this pipeline were inferred?",
          "How should I interpret the confidence scores?",
        ].map((question) => (
          <button key={question} type="button" onClick={() => onAsk(question)}>{question}<ArrowRight aria-hidden="true" /></button>
        ))}
      </div>
    </div>
  )
}

function EmptyWorkspace({
  source,
  canUpload,
  busy,
  onFile,
}: {
  source: WorkspaceSource
  canUpload: boolean
  busy: boolean
  onFile: (file: File) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function receiveFile(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files.item(0)
    if (file) onFile(file)
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    receiveFile(event)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    inputRef.current?.click()
  }

  if (source === "upload") {
    return (
      <div className={styles.emptyWorkspace}>
        <div className={cn(styles.emptyAgent, busy && styles.scanningAgent)}><AgentMark large /></div>
        <span className={styles.eyebrow}>MODEL FORENSICS, MADE EXPLAINABLE</span>
        <h2>Start with a model artifact</h2>
        <p>Trace the training decisions inside your scikit-learn model, then inspect the evidence behind every claim.</p>
        <button
          type="button"
          className={cn(styles.uploadDropzone, dragging && styles.uploadDropzoneActive, !canUpload && styles.uploadDropzoneDisabled)}
          onClick={() => canUpload && inputRef.current?.click()}
          onKeyDown={handleKeyDown}
          onDragEnter={(event) => { event.preventDefault(); if (canUpload) setDragging(true) }}
          onDragOver={(event) => { event.preventDefault(); if (canUpload) setDragging(true) }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false) }}
          onDrop={handleDrop}
          disabled={!canUpload || busy}
          aria-label={canUpload ? "Choose or drop a serialized model file" : "Sign in with upload permission to choose a model file"}
        >
          <span className={styles.uploadIcon}><UploadCloud aria-hidden="true" /></span>
          <strong>{busy ? "Backtracking model…" : "Drop your model here"}</strong>
          <span className={styles.dropzoneHint}>or browse for a file</span>
          <span className={styles.fileTypesLarge}><code>.pkl</code><code>.pickle</code><code>.joblib</code></span>
        </button>
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept=".pkl,.pickle,.joblib"
          aria-label="Choose a serialized model file"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            if (file) onFile(file)
            event.currentTarget.value = ""
          }}
        />
        {!canUpload && <Link className={styles.signInHint} href="/login">Sign in with ML Analyst or Workspace Admin access <ArrowRight aria-hidden="true" /></Link>}
        {busy && <div className={styles.scanningLabel} role="status"><LoaderCircle className={styles.spin} aria-hidden="true" /> Restricted inspection in progress</div>}
      </div>
    )
  }

  const isPath = source === "path"
  return (
    <div className={styles.emptyWorkspace}>
      <div className={styles.emptyGlyph}>{isPath ? <ShieldCheck aria-hidden="true" /> : <FileCode2 aria-hidden="true" />}</div>
      <span className={styles.eyebrow}>{isPath ? "SERVER-SIDE MODEL" : "CURATED EXAMPLES"}</span>
      <h2>{isPath ? "Validate a trusted path" : "Choose a sample model"}</h2>
      <p>{isPath ? "Enter an approved server path in the left input rail. FastAPI checks the location before analysis begins." : "Select a model in the left input rail to see the full analysis flow and report structure."}</p>
      <span className={styles.emptyTrust}><ShieldCheck aria-hidden="true" /> Observed, reconstructed, and inferred evidence stay distinct.</span>
    </div>
  )
}

export function WorkspaceChat({
  messages,
  analysis,
  source,
  activeModel,
  busy,
  canUpload,
  canFollowUp,
  onFile,
  onSend,
  onOpenSources,
  onOpenInspector,
}: WorkspaceChatProps) {
  const [draft, setDraft] = useState("")

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = draft.trim()
    if (!question || !canFollowUp || busy) return
    setDraft("")
    onSend(question)
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  }

  return (
    <section className={styles.chatPanel} aria-label="Model analysis conversation">
      <header className={styles.chatHeader}>
        <div className={styles.chatHeaderTitle}>
          <span className={cn(styles.chatHeaderIcon, busy && styles.chatHeaderScanning)}>{busy ? <AgentMark /> : <Bot aria-hidden="true" />}</span>
          <div><p className={styles.eyebrow}>BACKTRACK WORKSPACE</p><h1>{activeModel ?? "Analysis conversation"}</h1></div>
        </div>
        <div className={styles.chatHeaderActions}>
          <Badge variant="outline" className={cn(styles.apiBadge, busy ? styles.apiBadgeBusy : analysis ? styles.apiBadgeReady : "")} aria-label={busy ? "Analyzing" : analysis ? "Analysis ready" : "Awaiting model"}>
            <span className={cn(styles.statusDot, busy ? styles.statusDotBusy : analysis ? styles.statusDotReady : "")} />
            <span className={styles.apiBadgeFull}>{busy ? "Analyzing" : analysis ? "Analysis ready" : "Awaiting model"}</span>
            <span className={styles.apiBadgeCompact}>{busy ? "Working" : analysis ? "Ready" : "Waiting"}</span>
          </Badge>
          <Button type="button" variant="outline" size="sm" className={styles.mobileRailToggle} onClick={onOpenSources} aria-label="Open analysis inputs"><FileCode2 data-icon="inline-start" />Inputs</Button>
          <Button type="button" variant="outline" size="sm" className={styles.mobileRailToggle} onClick={onOpenInspector} aria-label="Open pipeline inspector"><ArrowDown data-icon="inline-start" />Inspector</Button>
        </div>
      </header>

      {messages.length === 0 ? (
        <div className={styles.emptyTranscript}>
          <EmptyWorkspace source={source} canUpload={canUpload} busy={busy} onFile={onFile} />
        </div>
      ) : (
        <MessageScrollerProvider>
          <MessageScroller className={styles.messageScroller} aria-label="Conversation transcript" aria-live="polite">
            <MessageScrollerViewport className={styles.messageViewport}>
              <MessageScrollerContent className={styles.messageContent}>
                {messages.map((message, index) => (
                  <MessageScrollerItem key={message.id} scrollAnchor={index === messages.length - 1}>
                    {message.role === "system" ? (
                      <Marker variant="separator" className={styles.systemMarker}>
                        <MarkerIcon><ShieldCheck /></MarkerIcon><MarkerContent>{message.text}</MarkerContent>
                      </Marker>
                    ) : (
                      <Message align={message.role === "user" ? "end" : "start"} className={styles.messageRow}>
                        {message.role === "assistant" && <MessageAvatar className={styles.assistantAvatar}><AgentMark /></MessageAvatar>}
                        <MessageContent className={styles.messageBody}>
                          <MessageHeader className={styles.messageMeta}>{message.role === "user" ? "You" : "SeroDeep analysis"}</MessageHeader>
                          {message.role === "user" ? (
                            <BubbleGroup><Bubble align="end" variant="default" className={styles.userBubble}><BubbleContent className={styles.bubbleText}>{message.text}</BubbleContent></Bubble></BubbleGroup>
                          ) : (
                            <BubbleGroup>
                              <Bubble variant={message.isError ? "destructive" : "ghost"} className={styles.assistantBubble}>
                                <BubbleContent className={styles.assistantText}>{message.text}</BubbleContent>
                              </Bubble>
                              {message.analysis && <Bubble variant="outline" className={styles.analysisBubble}><BubbleContent className={styles.analysisBubbleContent}><AnalysisCard analysis={message.analysis} onAsk={onSend} /></BubbleContent></Bubble>}
                            </BubbleGroup>
                          )}
                          {message.attachment && (
                            <Attachment state="done" size="sm" className={styles.chatAttachment}>
                              <AttachmentMedia><FileCode2 aria-hidden="true" /></AttachmentMedia>
                              <AttachmentContent><AttachmentTitle>{message.attachment.name}</AttachmentTitle><AttachmentDescription>Serialized model · {fileSize(message.attachment.size)}</AttachmentDescription></AttachmentContent>
                            </Attachment>
                          )}
                          {message.suggestedQuestions && <div className={styles.quickQuestions}>{message.suggestedQuestions.map((question) => <button key={question} type="button" onClick={() => onSend(question)} disabled={!canFollowUp || busy}>{question}<ArrowRight aria-hidden="true" /></button>)}</div>}
                          {message.role === "assistant" && <MessageFooter className={styles.messageFooter}>{message.isError ? "Service response" : "Evidence-first response"}</MessageFooter>}
                        </MessageContent>
                      </Message>
                    )}
                  </MessageScrollerItem>
                ))}
                {busy && <MessageScrollerItem scrollAnchor><Marker className={styles.loadingMarker}><MarkerIcon><LoaderCircle className={styles.spin} /></MarkerIcon><MarkerContent>Inspecting model structure and evidence…</MarkerContent></Marker></MessageScrollerItem>}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton direction="end" variant="secondary" size="icon-sm" aria-label="Jump to latest message" className={styles.scrollToLatest} />
          </MessageScroller>
        </MessageScrollerProvider>
      )}

      <form className={styles.composerForm} onSubmit={submitQuestion}>
        <InputGroup className={styles.composerGroup}>
          <InputGroupTextarea
            aria-label="Ask a follow-up question"
            placeholder={analysis ? "Ask about evidence, parameters, or confidence…" : "Run an analysis to ask a follow-up question"}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            disabled={!canFollowUp || busy}
            maxLength={2000}
            rows={2}
          />
          <InputGroupAddon align="block-end" className={styles.composerAddon}>
            <span className={styles.composerHint}><Paperclip aria-hidden="true" /> Ask a follow-up about your analysis</span>
            <Button type="submit" size="sm" disabled={!canFollowUp || busy || !draft.trim()}>
              {busy ? <LoaderCircle className={styles.spin} data-icon="inline-start" /> : <Send data-icon="inline-start" />}
              Ask
            </Button>
          </InputGroupAddon>
        </InputGroup>
        <div className={styles.composerFoot}><span>Enter to send · Shift+Enter for a new line</span>{analysis?.reportFilename && <span><FileText aria-hidden="true" /> Report attached</span>}</div>
      </form>
    </section>
  )
}
