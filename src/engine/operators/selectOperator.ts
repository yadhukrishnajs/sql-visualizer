import type { CellValue, ColumnSchema, Relation, Row } from "../../types/database";
import type { ExecutionEvent } from "../../types/execution";
import type { SelectItemNode } from "../../sql/ast/ast";
import type { SourceLocation } from "../../types/execution";
import { SqlEngineError } from "../../sql/errors/sqlError";
import { formatExpression, resolveColumnName } from "./expressionEvaluator";

export interface SelectResult {
  relation: Relation;
  events: ExecutionEvent[];
  aliasLookup: Map<string, string>;
}

export function executeSelect(
  input: Relation,
  items: SelectItemNode[],
  distinct: boolean,
  selectLocation: SourceLocation,
  startStepIndex: number
): SelectResult {
  const projectedColumns: ColumnSchema[] = [];
  const sourceGetters: Array<{ targetName: string; getter: (row: Row) => CellValue }> = [];
  const aliasLookup = new Map<string, string>();

  for (const item of items) {
    if (item.type === "WildcardSelect") {
      const matchingCols = item.table
        ? input.columns.filter(
            (c) => c.tableName?.toLowerCase() === item.table?.toLowerCase()
          )
        : input.columns;

      if (item.table && matchingCols.length === 0) {
        throw new SqlEngineError({
          phase: "EXECUTION",
          message: `Unknown table "${item.table}" in "${item.table}.*".`,
          line: item.location.line,
          column: item.location.startColumn,
          endColumn: item.location.endColumn,
        });
      }

      for (const col of matchingCols) {
        projectedColumns.push({ ...col });
        sourceGetters.push({
          targetName: col.name,
          getter: (row) => row.values[col.name] ?? null,
        });
      }
      continue;
    }

    const expr = item.expression;
    if (expr.type === "ColumnRef") {
      const resolvedName = resolveColumnName(expr, input.columns);
      const sourceSchema = input.columns.find((c) => c.name === resolvedName)!;
      const outputName = item.alias ?? (expr.table ? `${expr.table}.${expr.column}` : resolvedName);
      if (item.alias) {
        aliasLookup.set(item.alias.toLowerCase(), outputName);
      }

      projectedColumns.push({
        ...sourceSchema,
        name: outputName,
      });
      sourceGetters.push({
        targetName: outputName,
        getter: (row) => row.values[resolvedName] ?? null,
      });
    } else {
      const aggKey = formatExpression(expr);
      const hasAggCol = input.columns.some((c) => c.name === aggKey);
      if (!hasAggCol) {
        throw new SqlEngineError({
          phase: "EXECUTION",
          message: `Aggregate "${aggKey}" is missing from grouping stage.`,
          line: expr.location.line,
          column: expr.location.startColumn,
          endColumn: expr.location.endColumn,
        });
      }
      const outputName = item.alias ?? aggKey;
      if (item.alias) {
        aliasLookup.set(item.alias.toLowerCase(), outputName);
      }

      projectedColumns.push({
        name: outputName,
        type: "number",
      });
      sourceGetters.push({
        targetName: outputName,
        getter: (row) => row.values[aggKey] ?? null,
      });
    }
  }

  const projectedRows: Row[] = input.rows.map((row) => {
    const values: Record<string, CellValue> = {};
    for (const entry of sourceGetters) {
      values[entry.targetName] = entry.getter(row);
    }
    return {
      id: row.id,
      values,
    };
  });

  const selectOutput: Relation = {
    name: "projected",
    columns: projectedColumns,
    rows: projectedRows,
  };

  const projectedNames = projectedColumns.map((c) => c.name);
  const removedColumns = input.columns
    .filter((c) => !projectedNames.includes(c.name))
    .map((c) => c.name);

  const events: ExecutionEvent[] = [];
  let nextStep = startStepIndex;

  events.push({
    id: `step_${nextStep + 1}_select`,
    stepIndex: nextStep,
    operation: "SELECT",
    label: `SELECT ${projectedNames.join(", ")}`,
    sourceLocation: selectLocation,
    input,
    output: selectOutput,
    explanation:
      removedColumns.length > 0
        ? `SELECT projects the requested column(s) [${projectedNames.join(", ")}] and drops [${removedColumns.join(", ")}].`
        : `SELECT keeps all ${projectedNames.length} column(s) [${projectedNames.join(", ")}].`,
    developerSummary: `Project [${projectedNames.join(", ")}] (${selectOutput.rows.length} rows).`,
    metadata: {
      projectedColumns: projectedNames,
      removedColumns,
    },
  });
  nextStep += 1;

  let finalRelation = selectOutput;

  if (distinct) {
    const seen = new Set<string>();
    const uniqueRows: Row[] = [];
    for (const row of selectOutput.rows) {
      const signature = JSON.stringify(
        projectedNames.map((name) => row.values[name] ?? null)
      );
      if (!seen.has(signature)) {
        seen.add(signature);
        uniqueRows.push(row);
      }
    }

    const removedDupes = selectOutput.rows.length - uniqueRows.length;
    const distinctOutput: Relation = {
      name: "distinct",
      columns: projectedColumns.map((c) => ({ ...c })),
      rows: uniqueRows,
    };

    events.push({
      id: `step_${nextStep + 1}_distinct`,
      stepIndex: nextStep,
      operation: "DISTINCT",
      label: "DISTINCT",
      sourceLocation: selectLocation,
      input: selectOutput,
      output: distinctOutput,
      explanation: `DISTINCT eliminates ${removedDupes} duplicate row${removedDupes === 1 ? "" : "s"}, leaving ${uniqueRows.length} unique row${uniqueRows.length === 1 ? "" : "s"}.`,
      developerSummary: `Deduplicate rows: ${uniqueRows.length}/${selectOutput.rows.length} unique rows kept.`,
      metadata: {
        distinctRemovedCount: removedDupes,
      },
    });
    finalRelation = distinctOutput;
  }

  return {
    relation: finalRelation,
    events,
    aliasLookup,
  };
}
