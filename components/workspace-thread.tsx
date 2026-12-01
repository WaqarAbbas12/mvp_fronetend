import type { CSSProperties } from "react"
import { CircleAlert, FileCode2 } from "lucide-react"
import { AgentMark } from "@/components/serodeep-landing"
import { WorkspaceAnalysisCard } from "@/components/workspace-analysis-card"
import { pipelineStages } from "@/lib/pipeline-stages"
import type { WorkspaceMessage } from "@/lib/workspace-data"
import { cn } from "@/lib/utils"
import styles from "./workspace-shell.module.css"

type WorkspaceThreadProps = {
  messages: WorkspaceMessage[]
  busy: "analysis" | "follow-up" | null
  canDownload: boolean
  downloading: boolean
  onDownload: () => void
  onAsk: (question: string) => void
}

function fileSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function AssistantAvatar() {
  return <span className={styles.assistantAvatar} aria-hidden="true"><AgentMark /></span>
}

function RunningPipeline() {
  return (
    <div className={styles.assistantRow} role="status" aria-live="polite">
      <AssistantAvatar />
      <div className={styles.assistantBody}>
        <span className={styles.assistantName}>SeroDeep <small>running backtrack</small></span>
        <div className={styles.runPanel}>
          <div className={styles.runHead}><span className={styles.runPulse} /> Processing artifact through the 9-layer engine</div>
          <ol className={styles.runLayers}>
            {pipelineStages.map((stage, index) => (
              <li key={stage.id} style={{ "--i": index } as CSSProperties}>
                <span>L{stage.id}</span>{stage.title}
              </li>
            ))}
          </ol>
          <div className={styles.runTrack}><span /></div>
        </div>
      </div>
    </div>
  )
}

export function WorkspaceThread({ messages, busy, canDownload, downloading, onDownload, onAsk }: WorkspaceThreadProps) {
  return (
    <div className={styles.thread}>
      {messages.map((message) => message.role === "user" ? (
        <div className={styles.userRow} key={message.id}>
          {message.attachment && (
            <div className={styles.userAttachment}>
              <FileCode2 aria-hidden="true" />
              <span><strong>{message.attachment.name}</strong><small>{fileSize(message.attachment.size)}</small></span>
            </div>
          )}
          <div className={styles.userBubble}>{message.text}</div>
        </div>
      ) : (
        <div className={styles.assistantRow} key={message.id}>
          <AssistantAvatar />
          <div className={styles.assistantBody}>
            <span className={styles.assistantName}>SeroDeep</span>
            <div className={cn(styles.assistantText, message.isError && styles.assistantError)}>
              {message.isError && <CircleAlert aria-hidden="true" />}
              <p>{message.text}</p>
            </div>
            {message.analysis && <WorkspaceAnalysisCard analysis={message.analysis} canDownload={canDownload} downloading={downloading} onDownload={onDownload} />}
            {message.suggestedQuestions && message.suggestedQuestions.length > 0 && (
              <div className={styles.suggestions}>
                {message.suggestedQuestions.map((question) => (
                  <button key={question} type="button" className={styles.suggestion} onClick={() => onAsk(question)} disabled={Boolean(busy)}>{question}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}

      {busy === "analysis" && <RunningPipeline />}
      {busy === "follow-up" && (
        <div className={styles.assistantRow} role="status" aria-live="polite">
          <AssistantAvatar />
          <div className={styles.assistantBody}>
            <span className={styles.assistantName}>SeroDeep <small>reasoning over evidence</small></span>
            <span className={styles.typing} aria-label="Generating answer"><i /><i /><i /></span>
          </div>
        </div>
      )}
    </div>
  )
}
