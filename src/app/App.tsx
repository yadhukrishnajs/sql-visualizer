import { useCallback, useEffect, useMemo, useState } from "react";
import { Database as DatabaseIcon } from "lucide-react";
import { createSeedDatabase } from "../database/seedData";
import { executeSqlQuery } from "../engine/executor/queryExecutor";
import { useExecutionSession, type ExecutionRunner } from "../state/useExecutionSession";
import { ExecutionControls } from "../components/Controls/ExecutionControls";
import { SQLEditor } from "../components/SQLEditor/SQLEditor";
import { DatabaseViewer } from "../components/DatabaseViewer/DatabaseViewer";
import { AstViewer } from "../components/DatabaseViewer/AstViewer";
import { ExplanationPanel } from "../components/ExplanationPanel/ExplanationPanel";
import { ExecutionTimeline } from "../components/ExecutionTimeline/ExecutionTimeline";
import { ExamplesPanel } from "../components/Examples/ExamplesPanel";

const DEFAULT_QUERY = `SELECT name
FROM students
WHERE age > 20;`;

type RightPaneTab = "visualizer" | "ast";

export function App() {
  const database = useMemo(() => createSeedDatabase(), []);
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [learningMode, setLearningMode] = useState(true);
  const [rightTab, setRightTab] = useState<RightPaneTab>("visualizer");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const runSql: ExecutionRunner = useCallback(
    (sql, db) => executeSqlQuery(sql, db),
    []
  );

  const session = useExecutionSession(database, query, runSql);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    if (session.events.length > 0 || session.error) {
      session.reset();
    }
  };

  const handleSelectExample = (exampleSql: string) => {
    setQuery(exampleSql);
    session.reset();
    setRightTab("visualizer");
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <div className="brand-badge">
            <DatabaseIcon size={16} aria-hidden="true" />
          </div>
          <div>
            <h1 className="brand-title">SQL Visualizer</h1>
            <span className="brand-subtitle">
              Interactive SQL Execution Learning Platform
            </span>
          </div>
        </div>
        <ExecutionControls
          onRun={session.runAll}
          onStep={session.stepNext}
          onPrevious={session.stepPrevious}
          onReset={session.reset}
          onToggleAutoPlay={session.toggleAutoPlay}
          isAutoPlaying={session.isAutoPlaying}
          learningMode={learningMode}
          onToggleLearningMode={() => setLearningMode((prev) => !prev)}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
          canStep={
            session.events.length === 0 ||
            session.currentStepIndex < session.events.length - 1
          }
          canPrevious={session.currentStepIndex >= 0}
          canReset={session.currentStepIndex >= 0 || session.error !== null}
        />
      </header>

      <ExamplesPanel currentSql={query} onSelectExample={handleSelectExample} />

      <main className="workspace-main">
        <section className="pane pane-left" aria-label="SQL Editor">
          <div className="pane-header">
            <span className="pane-title">SQL Editor</span>
            <span className="relation-meta mono">db: {database.name}</span>
          </div>
          <SQLEditor
            value={query}
            onChange={handleQueryChange}
            theme={theme}
            activeLocation={session.activeEvent?.sourceLocation}
            error={session.error}
          />
          <ExplanationPanel
            event={session.activeEvent}
            learningMode={learningMode}
          />
        </section>

        <section className="pane pane-right" aria-label="Database Visualizer">
          <div className="pane-header">
            <div className="pane-tabs" role="tablist" aria-label="Visualizer views">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "visualizer"}
                className={`pane-tab ${rightTab === "visualizer" ? "pane-tab-active" : ""}`}
                onClick={() => setRightTab("visualizer")}
              >
                Database Visualizer
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "ast"}
                className={`pane-tab ${rightTab === "ast" ? "pane-tab-active" : ""}`}
                onClick={() => setRightTab("ast")}
              >
                Parsed AST
              </button>
            </div>
            <span className="relation-meta mono">
              {session.activeEvent
                ? `${session.activeEvent.operation} · ${session.activeEvent.output.rows.length} rows`
                : "Initial Schema"}
            </span>
          </div>
          {rightTab === "visualizer" ? (
            <DatabaseViewer
              database={database}
              activeEvent={session.activeEvent}
              error={session.error}
            />
          ) : (
            <AstViewer ast={session.ast} />
          )}
        </section>
      </main>

      <ExecutionTimeline
        events={session.events}
        currentStepIndex={session.currentStepIndex}
        onSelectStep={session.selectStep}
      />
    </div>
  );
}

export default App;
