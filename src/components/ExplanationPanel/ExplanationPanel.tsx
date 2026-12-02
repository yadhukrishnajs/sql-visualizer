import { BookOpen, Terminal, Check, X, GitMerge, Layers } from "lucide-react";
import type { ExecutionEvent } from "../../types/execution";

interface ExplanationPanelProps {
  event: ExecutionEvent | null;
  learningMode: boolean;
}

export function ExplanationPanel({ event, learningMode }: ExplanationPanelProps) {
  if (!event) {
    return (
      <section className="explanation-panel" aria-label="What's happening?">
        <div className="explanation-header">
          <div className="explanation-title-wrap">
            {learningMode ? <BookOpen size={15} /> : <Terminal size={15} />}
            <h2 className="explanation-title">
              {learningMode ? "What's happening?" : "Execution Trace"}
            </h2>
          </div>
        </div>
        <p className="explanation-text">
          {learningMode
            ? "Write a SQL query and press Step to follow how the database engine transforms tables step by step—from source tables, through filtering and grouping, to final projection."
            : "Ready. Run or step through a query to inspect intermediate relations."}
        </p>
      </section>
    );
  }

  const meta = event.metadata;

  return (
    <section className="explanation-panel" aria-label="What's happening?">
      <div className="explanation-header">
        <div className="explanation-title-wrap">
          {learningMode ? <BookOpen size={15} /> : <Terminal size={15} />}
          <h2 className="explanation-title">
            {learningMode ? "What's happening?" : "Execution Trace"}
          </h2>
          <span className="op-pill mono">{event.operation}</span>
        </div>
        {learningMode && meta?.conceptualOrderNote && (
          <span className="order-note">{meta.conceptualOrderNote}</span>
        )}
      </div>

      <p className="explanation-text">
        {learningMode ? event.explanation : event.developerSummary}
      </p>

      {learningMode && meta?.rowDecisions && meta.rowDecisions.length > 0 && (
        <div className="decision-list" aria-label="Row evaluations">
          {meta.rowDecisions.map((decision) => (
            <div
              key={decision.rowId}
              className={`decision-item decision-${decision.status}`}
            >
              <span className="decision-icon" aria-hidden="true">
                {decision.status === "kept" || decision.status === "matched" ? (
                  <Check size={13} />
                ) : (
                  <X size={13} />
                )}
              </span>
              <span className="decision-row-label">{decision.rowLabel}:</span>
              {decision.evaluation && (
                <code className="decision-eval">{decision.evaluation}</code>
              )}
              {decision.reason && (
                <span className="decision-reason">→ {decision.reason}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {learningMode && meta?.joinLinks && meta.joinLinks.length > 0 && (
        <div className="decision-list" aria-label="Join matches">
          {meta.joinLinks.map((link) => (
            <div
              key={link.outputRowId}
              className={`decision-item ${link.matched ? "decision-kept" : "decision-filtered"}`}
            >
              <GitMerge size={13} aria-hidden="true" />
              <span className="decision-row-label">{link.leftLabel}</span>
              <span className="decision-eval">→</span>
              <span className="decision-reason">
                {link.rightLabel ?? "NULL (no matching row)"}
              </span>
            </div>
          ))}
        </div>
      )}

      {learningMode && meta?.groups && meta.groups.length > 0 && (
        <div className="decision-list" aria-label="Group buckets">
          {meta.groups.map((group) => (
            <div key={group.key} className="decision-item decision-grouped">
              <Layers size={13} aria-hidden="true" />
              <span className="decision-row-label">{group.label}</span>
              <span className="decision-eval">
                [{group.rowLabels.join(", ")}] ({group.rowIds.length} rows)
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
