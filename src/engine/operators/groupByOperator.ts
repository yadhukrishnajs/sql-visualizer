import type { CellValue, ColumnSchema, Relation, Row } from "../../types/database";
import type { ExecutionEvent, GroupBucket, RowDecision } from "../../types/execution";
import type {
  AggregateCallNode,
  ExpressionNode,
  GroupByClauseNode,
  HavingClauseNode,
  SelectQueryAst,
} from "../../sql/ast/ast";
import { formatRowSummary } from "../../database/relation";
import { SqlEngineError } from "../../sql/errors/sqlError";
import {
  computeAggregate,
  describePredicateEvaluation,
  evaluatePredicate,
  formatExpression,
  resolveColumnName,
} from "./expressionEvaluator";

export interface GroupedResult {
  relation: Relation;
  events: ExecutionEvent[];
}

export function hasAggregatesInQuery(ast: SelectQueryAst): boolean {
  for (const item of ast.columns) {
    if (item.type === "ExpressionSelect" && item.expression.type === "AggregateCall") {
      return true;
    }
  }
  if (ast.having) return true;
  if (ast.orderBy) {
    for (const item of ast.orderBy.items) {
      if (item.expression.type === "AggregateCall") return true;
    }
  }
  return false;
}

export function collectAggregateNodes(ast: SelectQueryAst): AggregateCallNode[] {
  const map = new Map<string, AggregateCallNode>();

  const visitExpr = (expr: ExpressionNode) => {
    if (expr.type === "AggregateCall") {
      map.set(formatExpression(expr), expr);
    } else if (expr.type === "Comparison" || expr.type === "LogicalBinary") {
      visitExpr(expr.left);
      visitExpr(expr.right);
    } else if (expr.type === "IsNull" || expr.type === "LogicalNot") {
      visitExpr(expr.expr);
    }
  };

  for (const item of ast.columns) {
    if (item.type === "ExpressionSelect") {
      visitExpr(item.expression);
    }
  }
  if (ast.having) {
    visitExpr(ast.having.condition);
  }
  if (ast.orderBy) {
    for (const item of ast.orderBy.items) {
      visitExpr(item.expression);
    }
  }

  return Array.from(map.values());
}

export function executeGroupingAndHaving(
  input: Relation,
  ast: SelectQueryAst,
  startStepIndex: number
): GroupedResult {
  const groupBy: GroupByClauseNode | undefined = ast.groupBy;
  const having: HavingClauseNode | undefined = ast.having;
  const aggregates = collectAggregateNodes(ast);

  if (!groupBy && aggregates.length === 0 && !having) {
    return { relation: input, events: [] };
  }

  const events: ExecutionEvent[] = [];
  let nextStep = startStepIndex;

  // Validate non-grouped columns if GROUP BY is used
  const resolvedGroupCols: Array<{ key: string; schema: ColumnSchema }> = [];
  if (groupBy) {
    for (const colRef of groupBy.columns) {
      const resolvedKey = resolveColumnName(colRef, input.columns);
      const schema = input.columns.find((c) => c.name === resolvedKey)!;
      resolvedGroupCols.push({ key: resolvedKey, schema });
    }
  }

  // Build groups
  const bucketsMap = new Map<string, { label: string; rows: Row[] }>();
  if (groupBy) {
    for (const row of input.rows) {
      const keyParts = resolvedGroupCols.map(
        ({ key }) => `${key}=${String(row.values[key] ?? "NULL")}`
      );
      const groupKey = keyParts.join("|");
      const label = resolvedGroupCols
        .map(({ key }) => `${key}: ${String(row.values[key] ?? "NULL")}`)
        .join(", ");

      const existing = bucketsMap.get(groupKey);
      if (existing) {
        existing.rows.push(row);
      } else {
        bucketsMap.set(groupKey, { label, rows: [row] });
      }
    }
  } else {
    bucketsMap.set("__all__", { label: "All rows", rows: [...input.rows] });
  }

  // Output schema: grouped columns + aggregate columns
  const groupedColumns: ColumnSchema[] = [
    ...resolvedGroupCols.map((g) => ({ ...g.schema })),
    ...aggregates.map((agg) => ({
      name: formatExpression(agg),
      type: "number" as const,
    })),
  ];

  const groupBuckets: GroupBucket[] = [];
  const groupedRows: Row[] = [];

  let groupIdx = 0;
  for (const [key, bucket] of bucketsMap.entries()) {
    groupIdx += 1;
    const values: Record<string, CellValue> = {};
    const firstRow = bucket.rows[0];
    for (const g of resolvedGroupCols) {
      values[g.key] = firstRow ? firstRow.values[g.key] : null;
    }
    const aggValues: Record<string, CellValue> = {};
    for (const agg of aggregates) {
      const aggKey = formatExpression(agg);
      const val = computeAggregate(agg, bucket.rows, input.columns);
      values[aggKey] = val;
      aggValues[aggKey] = val;
    }

    const groupRow: Row = {
      id: `group_${groupIdx}`,
      values,
    };
    groupedRows.push(groupRow);
    groupBuckets.push({
      key,
      label: bucket.label,
      rowIds: bucket.rows.map((r) => r.id),
      rowLabels: bucket.rows.map((r) => formatRowSummary(r, input.columns)),
      aggregates: aggValues,
    });
  }

  let currentRelation: Relation = {
    name: groupBy ? `${input.name} (grouped)` : `${input.name} (aggregated)`,
    columns: groupedColumns,
    rows: groupedRows,
  };

  if (groupBy) {
    const groupColsText = resolvedGroupCols.map((g) => g.key).join(", ");
    events.push({
      id: `step_${nextStep + 1}_group_by`,
      stepIndex: nextStep,
      operation: "GROUP_BY",
      label: `GROUP BY ${groupColsText}`,
      sourceLocation: groupBy.location,
      input,
      output: currentRelation,
      explanation: `GROUP BY partitions the ${input.rows.length} rows into ${groupBuckets.length} groups sharing the same ${groupColsText} value${aggregates.length > 0 ? " and computes aggregate values for each group" : ""}.`,
      developerSummary: `Group by [${groupColsText}] → ${groupBuckets.length} groups.`,
      metadata: {
        groups: groupBuckets,
      },
    });
    nextStep += 1;
  } else if (aggregates.length > 0) {
    const aggNames = aggregates.map((a) => formatExpression(a)).join(", ");
    events.push({
      id: `step_${nextStep + 1}_aggregate`,
      stepIndex: nextStep,
      operation: "AGGREGATE",
      label: aggNames,
      sourceLocation: ast.selectLocation,
      input,
      output: currentRelation,
      explanation: `Computes aggregate function(s) (${aggNames}) across all ${input.rows.length} rows, collapsing them into a single summary row.`,
      developerSummary: `Aggregate [${aggNames}] over ${input.rows.length} rows → 1 row.`,
      metadata: {
        groups: groupBuckets,
      },
    });
    nextStep += 1;
  }

  if (having) {
    if (!groupBy && aggregates.length === 0) {
      throw new SqlEngineError({
        phase: "EXECUTION",
        message: "HAVING requires GROUP BY or an aggregate query.",
        line: having.location.line,
        column: having.location.startColumn,
        endColumn: having.location.endColumn,
      });
    }

    const decisions: RowDecision[] = [];
    const keptRows = currentRelation.rows.filter((row) => {
      const passed = evaluatePredicate(
        having.condition,
        row,
        currentRelation.columns
      );
      decisions.push({
        rowId: row.id,
        rowLabel: formatRowSummary(row, currentRelation.columns),
        status: passed ? "kept" : "filtered",
        evaluation: describePredicateEvaluation(
          having.condition,
          row,
          currentRelation.columns
        ),
        reason: passed ? "keep group" : "remove group",
      });
      return passed;
    });

    const havingOutput: Relation = {
      name: `${currentRelation.name} (having)`,
      columns: currentRelation.columns.map((c) => ({ ...c })),
      rows: keptRows.map((r) => ({ id: r.id, values: { ...r.values } })),
    };

    const condText = formatExpression(having.condition);
    events.push({
      id: `step_${nextStep + 1}_having`,
      stepIndex: nextStep,
      operation: "HAVING",
      label: `HAVING ${condText}`,
      sourceLocation: having.location,
      input: currentRelation,
      output: havingOutput,
      explanation: `HAVING filters groups using "${condText}". ${havingOutput.rows.length} of ${currentRelation.rows.length} groups remain.`,
      developerSummary: `Having (${condText}): ${havingOutput.rows.length}/${currentRelation.rows.length} groups kept.`,
      metadata: {
        conditionText: condText,
        rowDecisions: decisions,
      },
    });
    currentRelation = havingOutput;
  }

  return { relation: currentRelation, events };
}
