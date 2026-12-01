import Link from "next/link"
import type { CSSProperties } from "react"
import { ArrowRight, Network } from "lucide-react"
import { pipelinePhases, pipelineStages, stageKindLabel } from "@/lib/pipeline-stages"
import styles from "./pipeline-steps.module.css"

export function PipelineSteps() {
  return (
    <section className={styles.section} id="pipeline" aria-labelledby="pipeline-title">
      <div className={styles.backdrop} aria-hidden="true" />

      <header className={styles.header}>
        <div className={styles.intro}>
          <span className="eyebrow">FROM BINARY TO BACKSTORY</span>
          <h2 id="pipeline-title">Nine steps.<br /><span>One explainable pipeline.</span></h2>
          <p>Each stage adds context without blurring the line between what the artifact shows and what the system infers.</p>
        </div>

        <div className={styles.console} aria-hidden="true">
          <div className={styles.consoleBar}>
            <i /><i /><i />
            <span>serodeep://pipeline.run</span>
          </div>
          <div className={styles.consoleBody}>
            <p><b>$</b> serodeep backtrack <em>model.pkl</em></p>
            <p className={styles.ok}>{"✓ restricted loader armed"}</p>
            <p className={styles.ok}>{"✓ 9 layers registered"}</p>
            <p>{"→ mode: evidence-first"}</p>
            <p className={styles.cursorLine}>{"→ streaming provenance"}<span className={styles.cursor} /></p>
          </div>
        </div>
      </header>

      <ol className={styles.phases}>
        {pipelinePhases.map((phase) => (
          <li className={styles.phase} key={phase.id}>
            <div className={styles.phaseHead}>
              <span className={styles.phaseId}>PHASE {phase.id}</span>
              <strong>{phase.name}</strong>
              <span className={styles.phaseRange}>L{phase.start + 1}–L{phase.end}</span>
            </div>

            <ol className={styles.steps}>
              {pipelineStages.slice(phase.start, phase.end).map((stage, offset) => {
                const Icon = stage.icon
                const index = phase.start + offset
                return (
                  <li className={styles.step} key={stage.id} style={{ "--i": index } as CSSProperties}>
                    <span className={styles.rail} aria-hidden="true">
                      <span className={styles.node}><Icon /></span>
                    </span>
                    <div className={styles.card}>
                      <div className={styles.meta}>
                        <span className={styles.stepId}>STEP {stage.id}</span>
                        <span className={`${styles.tag} ${styles[stage.kind]}`}>{stageKindLabel[stage.kind]}</span>
                      </div>
                      <h3>{stage.title}</h3>
                      <p>{stage.description}</p>
                      <span className={styles.output}><ArrowRight aria-hidden="true" /> {stage.output}</span>
                    </div>
                  </li>
                )
              })}
            </ol>
          </li>
        ))}
      </ol>

      <div className={styles.footer}>
        <span><Network aria-hidden="true" /> Evidence <i /> reconstruction <i /> explanation</span>
        <Link className="text-link" href="/workspace">Explore the workspace <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
    </section>
  )
}
