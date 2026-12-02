import { Sparkles } from "lucide-react";
import { EXAMPLE_QUERIES } from "./exampleQueries";

interface ExamplesPanelProps {
  currentSql: string;
  onSelectExample: (sql: string) => void;
}

export function ExamplesPanel({
  currentSql,
  onSelectExample,
}: ExamplesPanelProps) {
  return (
    <div className="examples-bar" aria-label="Example SQL queries">
      <span className="examples-label">
        <Sparkles size={13} aria-hidden="true" />
        <span>Examples</span>
      </span>
      <div className="examples-list">
        {EXAMPLE_QUERIES.map((example) => {
          const isCurrent = currentSql.trim() === example.sql.trim();
          return (
            <button
              key={example.id}
              type="button"
              className={`example-chip ${isCurrent ? "example-chip-active" : ""}`}
              onClick={() => onSelectExample(example.sql)}
              title={example.title}
            >
              {example.category}
            </button>
          );
        })}
      </div>
    </div>
  );
}
