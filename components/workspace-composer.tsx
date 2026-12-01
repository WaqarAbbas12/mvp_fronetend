"use client"

import { useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react"
import { ArrowUp, FileCode2, HardDrive, LoaderCircle, Paperclip, X } from "lucide-react"
import { cn } from "@/lib/utils"
import styles from "./workspace-shell.module.css"

export type ComposerSource = "upload" | "path"

type WorkspaceComposerProps = {
  hasAnalysis: boolean
  busy: boolean
  canUpload: boolean
  canUsePath: boolean
  signedIn: boolean
  onUpload: (file: File) => void
  onRunPath: (path: string) => void
  onAsk: (question: string) => void
}

function fileSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function WorkspaceComposer({ hasAnalysis, busy, canUpload, canUsePath, signedIn, onUpload, onRunPath, onAsk }: WorkspaceComposerProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [source, setSource] = useState<ComposerSource>("upload")
  const [dragging, setDragging] = useState(false)

  const pathMode = source === "path" && canUsePath
  const canSubmit = !busy && (file ? canUpload : pathMode ? text.trim().length > 0 : hasAnalysis && text.trim().length > 0)

  const placeholder = pathMode
    ? "/srv/models/approved/model.pkl"
    : file
      ? "Add a note for this run (optional)"
      : hasAnalysis
        ? "Ask about evidence, parameters, or confidence…"
        : "Attach a .pkl or .joblib model to start backtracking…"

  function pickFile(value?: File | null) {
    if (!value) return
    setSource("upload")
    setFile(value)
  }

  function clearFile() {
    setFile(null)
    if (fileRef.current) fileRef.current.value = ""
  }

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!canSubmit) return
    if (file) {
      onUpload(file)
      clearFile()
      setText("")
      return
    }
    if (pathMode) {
      onRunPath(text.trim())
      setText("")
      return
    }
    onAsk(text.trim())
    setText("")
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    submit()
  }

  function handleDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault()
    setDragging(false)
    pickFile(event.dataTransfer.files?.[0])
  }

  return (
    <form
      className={cn(styles.composer, dragging && styles.composerDragging)}
      onSubmit={submit}
      onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {file && (
        <div className={styles.attachment}>
          <span className={styles.attachmentIcon}><FileCode2 aria-hidden="true" /></span>
          <span className={styles.attachmentMeta}><strong>{file.name}</strong><small>{fileSize(file.size)} · ready to backtrack</small></span>
          <button type="button" className={styles.attachmentRemove} onClick={clearFile} aria-label={`Remove ${file.name}`}><X aria-hidden="true" /></button>
        </div>
      )}

      <label htmlFor="workspace-composer" className="visually-hidden">{pathMode ? "Approved server path" : hasAnalysis ? "Ask a follow-up question" : "Message"}</label>
      <textarea
        id="workspace-composer"
        className={cn(styles.composerInput, pathMode && styles.composerMono)}
        rows={2}
        value={text}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        disabled={busy}
      />

      <div className={styles.composerBar}>
        <input ref={fileRef} type="file" accept=".pkl,.pickle,.joblib" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(event) => pickFile(event.currentTarget.files?.[0])} />
        <button type="button" className={styles.toolButton} onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Attach model file">
          <Paperclip aria-hidden="true" />
        </button>

        <div className={styles.sourceSwitch} role="group" aria-label="Analysis source">
          <button type="button" className={cn(styles.sourceOption, !pathMode && styles.sourceActive)} onClick={() => setSource("upload")} aria-pressed={!pathMode}>
            <FileCode2 aria-hidden="true" /> Upload
          </button>
          <button
            type="button"
            className={cn(styles.sourceOption, pathMode && styles.sourceActive)}
            onClick={() => { setSource("path"); clearFile() }}
            aria-pressed={pathMode}
            disabled={!canUsePath}
            title={canUsePath ? "Analyze an approved server path" : "Workspace Admin access required"}
          >
            <HardDrive aria-hidden="true" /> Server path
          </button>
        </div>

        <span className={styles.modelChip}>sklearn · auto-detect</span>

        <button type="submit" className={styles.sendButton} disabled={!canSubmit} aria-label={file || pathMode ? "Run analysis" : "Send question"}>
          {busy ? <LoaderCircle className={styles.spin} aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}
        </button>
      </div>

      {!signedIn && <p className={styles.composerNotice}>Sign in to upload models and ask follow-up questions.</p>}
    </form>
  )
}
