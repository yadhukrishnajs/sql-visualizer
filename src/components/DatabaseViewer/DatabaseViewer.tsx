import { AlertCircle, ArrowDown, GitMerge, Layers } from "lucide-react";
import type { Database } from "../../types/database";
import type { ExecutionEvent } from "../../types/execution";
import type { QueryErrorInfo } from "../../state/useExecutionSession";
import { listTables } from "../../database/database";
import { tableToRelation } from "../../database/relation";
import { RelationTable } from "./RelationTable";

interface DatabaseViewerProps {
  database: Database;
  activeEvent: ExecutionEvent | null;
  error: QueryErrorInfo | null;
}

export function DatabaseViewer({
  database,
  activeEvent,
  error,
}: DatabaseViewerProps) {
  if (error) {
    return (
      <div className="visualizer-body">
        <div className="error-panel" role="alert">
          <div className="error-panel-header">
            <AlertCircle size={16} aria-hidden="true" />
            <span>Syntax / Execution Error</span>
          </div>
          <div className="error-panel-body">
            <div className="error-location mono">
              Line {error.line}, Column {error.column}
            </div>
            <p className="error-message">{error.message}</p>
            {error.suggestion && (
              <p className="error-suggestion">{error.suggestion}</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!activeEvent) {
    const tables = listTables(database);
    return (
      <div className="visualizer-body">
        <div className="schema-grid">
          {tables.map((table) => (
            <RelationTable
              key={table.name}
              relation={tableToRelation(table)}
              badgeText="Source Table"
            />
          ))}
        </div>
      </div>
    );
  }

  const meta = activeEvent.metadata;

  if (activeEvent.operation === "JOIN" && meta?.leftTable && meta?.rightTable) {
    return (
      <div className="visualizer-body">
        <div className="join-sources-grid">
          <RelationTable relation={meta.leftTable} badgeText="Left Table" />
          <RelationTable relation={meta.rightTable} badgeText="Right Table" />
        </div>
        <div className="join-connector">
          <GitMerge size={15} aria-hidden="true" />
          <span className="mono">
            {meta.joinType ?? "INNER"} JOIN ON {meta.joinCondition}
          </span>
          <ArrowDown size={15} aria-hidden="true" />
        </div>
        <RelationTable
          relation={activeEvent.output}
          rowDecisions={meta.rowDecisions}
          badgeText="Joined Relation"
        />
      </div>
    );
  }

  if (activeEvent.operation === "GROUP_BY" && meta?.groups) {
    return (
      <div className="visualizer-body">
        <div className="groups-grid" aria-label="Grouped buckets">
          {meta.groups.map((group) => (
            <div key={group.key} className="group-card">
              <div className="group-card-header">
                <Layers size={14} aria-hidden="true" />
                <span className="mono">{group.label}</span>
                <span className="relation-meta">
                  {group.rowIds.length} {group.rowIds.length === 1 ? "row" : "rows"}
                </span>
              </div>
              <div className="group-card-rows mono">
                {group.rowLabels.join(", ")}
              </div>
            </div>
          ))}
        </div>
        <RelationTable
          relation={activeEvent.output}
          badgeText="Grouped Relation"
        />
      </div>
    );
  }

  if (
    (activeEvent.operation === "WHERE" || activeEvent.operation === "HAVING") &&
    meta?.rowDecisions &&
    meta.rowDecisions.length > 0
  ) {
    return (
      <div className="visualizer-body">
        <RelationTable
          relation={activeEvent.input}
          rowDecisions={meta.rowDecisions}
          badgeText={`${activeEvent.output.rows.length} of ${activeEvent.input.rows.length} kept`}
        />
      </div>
    );
  }

  return (
    <div className="visualizer-body">
      <RelationTable
        relation={activeEvent.output}
        projectedColumns={meta?.projectedColumns}
        badgeText={activeEvent.operation}
      />
    </div>
  );
}
