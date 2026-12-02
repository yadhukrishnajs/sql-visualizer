import {
  BookOpen,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  StepForward,
  Sun,
} from "lucide-react";

interface ExecutionControlsProps {
  onRun: () => void;
  onStep: () => void;
  onPrevious: () => void;
  onReset: () => void;
  onToggleAutoPlay: () => void;
  isAutoPlaying: boolean;
  learningMode: boolean;
  onToggleLearningMode: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  canStep?: boolean;
  canPrevious?: boolean;
  canReset?: boolean;
}

export function ExecutionControls({
  onRun,
  onStep,
  onPrevious,
  onReset,
  onToggleAutoPlay,
  isAutoPlaying,
  learningMode,
  onToggleLearningMode,
  theme,
  onToggleTheme,
  canStep = true,
  canPrevious = false,
  canReset = false,
}: ExecutionControlsProps) {
  return (
    <div className="header-actions" role="toolbar" aria-label="Execution controls">
      <button type="button" className="btn btn-primary" onClick={onRun}>
        <Play size={14} aria-hidden="true" />
        <span>Run</span>
      </button>

      <button
        type="button"
        className="btn"
        onClick={onPrevious}
        disabled={!canPrevious}
        aria-label="Previous step"
      >
        <SkipBack size={14} aria-hidden="true" />
        <span>Previous</span>
      </button>

      <button
        type="button"
        className="btn"
        onClick={onStep}
        disabled={!canStep}
        aria-label="Next step"
      >
        <StepForward size={14} aria-hidden="true" />
        <span>Step</span>
      </button>

      <button
        type="button"
        className={`btn ${isAutoPlaying ? "btn-active" : ""}`}
        onClick={onToggleAutoPlay}
        aria-pressed={isAutoPlaying}
      >
        {isAutoPlaying ? (
          <>
            <Pause size={14} aria-hidden="true" />
            <span>Pause</span>
          </>
        ) : (
          <>
            <Play size={14} aria-hidden="true" />
            <span>Auto Play</span>
          </>
        )}
      </button>

      <button
        type="button"
        className="btn"
        onClick={onReset}
        disabled={!canReset}
      >
        <RotateCcw size={14} aria-hidden="true" />
        <span>Reset</span>
      </button>

      <span className="toolbar-divider" aria-hidden="true" />

      <button
        type="button"
        className={`btn ${learningMode ? "btn-active" : ""}`}
        onClick={onToggleLearningMode}
        aria-pressed={learningMode}
        title="Toggle detailed educational explanations"
      >
        <BookOpen size={14} aria-hidden="true" />
        <span>Learning Mode: {learningMode ? "ON" : "OFF"}</span>
      </button>

      <button
        type="button"
        className="btn"
        onClick={onToggleTheme}
        aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      >
        {theme === "dark" ? (
          <Sun size={14} aria-hidden="true" />
        ) : (
          <Moon size={14} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
