import type { Database, Relation } from "../../types/database";
import type { ExecutionEvent } from "../../types/execution";
import type { FromClauseNode } from "../../sql/ast/ast";
import { getTable, listTables } from "../../database/database";
import { createEmptyRelation } from "../../database/relation";
import { SqlEngineError } from "../../sql/errors/sqlError";

export function executeFrom(
  from: FromClauseNode,
  db: Database,
  stepIndex: number
): { relation: Relation; event: ExecutionEvent } {
  const table = getTable(db, from.tableName);
  if (!table) {
    const available = listTables(db)
      .map((t) => t.name)
      .join(", ");
    throw new SqlEngineError({
      phase: "EXECUTION",
      message: `Table "${from.tableName}" does not exist.`,
      line: from.location.line,
      column: from.location.startColumn,
      endColumn: from.location.endColumn,
      suggestion: `Available tables: ${available}`,
    });
  }

  const effectiveTableName = from.alias ?? table.name;
  const relation: Relation = {
    name: effectiveTableName,
    columns: table.schema.map((col) => ({
      ...col,
      tableName: effectiveTableName,
    })),
    rows: table.rows.map((row) => ({
      id: row.id,
      values: { ...row.values },
    })),
  };

  const aliasText = from.alias ? ` (aliased as "${from.alias}")` : "";
  const event: ExecutionEvent = {
    id: `step_${stepIndex + 1}_from`,
    stepIndex,
    operation: "FROM",
    label: `FROM ${from.tableName}${from.alias ? ` ${from.alias}` : ""}`,
    sourceLocation: from.location,
    input: createEmptyRelation("database"),
    output: relation,
    explanation: `FROM selects the "${table.name}" table${aliasText} as the starting source relation with ${relation.rows.length} rows.`,
    developerSummary: `Scan table "${table.name}"${aliasText}: ${relation.rows.length} rows × ${relation.columns.length} columns.`,
  };

  return { relation, event };
}
