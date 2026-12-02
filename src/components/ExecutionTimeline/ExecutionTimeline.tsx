import { ArrowRight, CheckCircle2, Circle, PlayCircle } from "lucide-react";
import type { ExecutionEvent } from "../../types/execution";

interface ExecutionTimelineProps {
  events: ExecutionEvent[];
  currentStepIndex: number;
  onSelectStep: (index: number) => void;
}

export function ExecutionTimeline({
  events,
  currentStepIndex,
  onSelectStep,
}: ExecutionTimelineProps) {
  if (events.length === 0) {
    return (
      <footer className="timeline-bar" aria-label="Execution Timeline">
        <div className="timeline-empty">
          <span className="pane-title">Execution Timeline</span>
          <span className="timeline-hint">
            Click <strong>Run</strong> or <strong>Step</strong> to trace logical execution order.
          </span>
        </div>
      </footer>
    );
  }

  return (
    <footer className="timeline-bar" aria-label="Execution Timeline">
      <div className="timeline-header">
        <span className="pane-title">Execution Timeline (Logical Order)</span>
        <span className="timeline-step-counter mono">
          Step {currentStepIndex + 1} / {events.length}
        </span>
      </div>
      <div className="timeline-track" role="tablist" aria-label="Execution steps">
        {events.map((event, index) => {
          const isActive = index === currentStepIndex;
          const isCompleted = index < currentStepIndex;

          return (
            <div key={event.id} className="timeline-item-wrap">
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`timeline-node ${
                  isActive ? "timeline-node-active" : isCompleted ? "timeline-node-done" : ""
                }`}
                onClick={() => onSelectStep(index)}
                title={`${event.operation}: ${event.label}`}
              >
                <span className="timeline-node-icon" aria-hidden="true">
                  {isActive ? (
                    <PlayCircle size={15} />
                  ) : isCompleted ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <Circle size={15} />
                  )}
                </span>
                <span className="timeline-node-text">
                  <span className="timeline-node-op">{event.operation}</span>
                  <span className="timeline-node-label mono">{event.label}</span>
                </span>
              </button>
              {index < events.length - 1 && (
                <ArrowRight size={14} className="timeline-arrow" aria-hidden="true" />
              )}
            </div>
          );
        })}
      </div>
    </footer>
  );
}
