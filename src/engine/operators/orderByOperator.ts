import type { CellValue, Relation, Row } from "../../types/database";
import type { ExecutionEvent } from "../../types/execution";
import type { OrderByClauseNode } from "../../sql/ast/ast";
import { formatExpression, resolveColumnName } from "./expressionEvaluator";

export function executeOrderBy(
  input: Relation,
  orderBy: OrderByClauseNode,
  preProjectionRelation: Relation,
  aliasLookup: Map<string, string>,
  stepIndex: number
): { relation: Relation; event: ExecutionEvent } {
  const contextByRowId = new Map<string, Row>();
  for (const row of preProjectionRelation.rows) {
    contextByRowId.set(row.id, row);
  }

  const sortSpecs = orderBy.items.map((item) => {
    if (item.expression.type === "AggregateCall") {
      const aggKey = formatExpression(item.expression);
      return {
        label: `${aggKey} ${item.direction}`,
        direction: item.direction,
        column: aggKey,
        getValue: (row: Row): CellValue => {
          if (aggKey in row.values) return row.values[aggKey];
          const ctxRow = contextByRowId.get(row.id);
          return ctxRow?.values[aggKey] ?? null;
        },
      };
    }

    const ref = item.expression;
    const aliasTarget = !ref.table ? aliasLookup.get(ref.column.toLowerCase()) : undefined;
    if (aliasTarget && input.columns.some((c) => c.name === aliasTarget)) {
      return {
        label: `${aliasTarget} ${item.direction}`,
        direction: item.direction,
        column: aliasTarget,
        getValue: (row: Row): CellValue => row.values[aliasTarget] ?? null,
      };
    }

    const canResolveInOutput = input.columns.some(
      (c) =>
        c.name.toLowerCase() ===
        (ref.table ? `${ref.table}.${ref.column}` : ref.column).toLowerCase()
    );

    if (canResolveInOutput) {
      const outCol = resolveColumnName(ref, input.columns);
      return {
        label: `${outCol} ${item.direction}`,
        direction: item.direction,
        column: outCol,
        getValue: (row: Row): CellValue => row.values[outCol] ?? null,
      };
    }

    const preCol = resolveColumnName(ref, preProjectionRelation.columns);
    return {
      label: `${preCol} ${item.direction}`,
      direction: item.direction,
      column: preCol,
      getValue: (row: Row): CellValue => {
        const ctxRow = contextByRowId.get(row.id);
        return ctxRow?.values[preCol] ?? row.values[preCol] ?? null;
      },
    };
  });

  const sortedRows = [...input.rows].sort((a, b) => {
    for (const spec of sortSpecs) {
      const valA = spec.getValue(a);
      const valB = spec.getValue(b);
      const cmp = compareForSort(valA, valB);
      if (cmp !== 0) {
        return spec.direction === "ASC" ? cmp : -cmp;
      }
    }
    return 0;
  });

  const output: Relation = {
    name: `${input.name} (sorted)`,
    columns: input.columns.map((c) => ({ ...c })),
    rows: sortedRows.map((r) => ({ id: r.id, values: { ...r.values } })),
  };

  const orderSummary = sortSpecs.map((s) => s.label).join(", ");
  const event: ExecutionEvent = {
    id: `step_${stepIndex + 1}_order_by`,
    stepIndex,
    operation: "ORDER_BY",
    label: `ORDER BY ${orderSummary}`,
    sourceLocation: orderBy.location,
    input,
    output,
    explanation: `ORDER BY sorts the ${output.rows.length} rows by ${orderSummary}.`,
    developerSummary: `Sort by ${orderSummary} (${output.rows.length} rows).`,
    metadata: {
      sortKeys: sortSpecs.map((s) => ({
        column: s.column,
        direction: s.direction,
      })),
    },
  };

  return { relation: output, event };
}

function compareForSort(a: CellValue, b: CellValue): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  return String(a).localeCompare(String(b));
}
