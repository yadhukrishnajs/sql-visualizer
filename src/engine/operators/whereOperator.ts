import type { Relation } from "../../types/database";
import type { ExecutionEvent, RowDecision } from "../../types/execution";
import type { WhereClauseNode } from "../../sql/ast/ast";
import { formatRowSummary } from "../../database/relation";
import {
  describePredicateEvaluation,
  evaluatePredicate,
  formatExpression,
} from "./expressionEvaluator";

export function executeWhere(
  input: Relation,
  where: WhereClauseNode,
  stepIndex: number
): { relation: Relation; event: ExecutionEvent } {
  const decisions: RowDecision[] = [];
  const keptRows = input.rows.filter((row) => {
    const passed = evaluatePredicate(where.condition, row, input.columns);
    decisions.push({
      rowId: row.id,
      rowLabel: formatRowSummary(row, input.columns),
      status: passed ? "kept" : "filtered",
      evaluation: describePredicateEvaluation(where.condition, row, input.columns),
      reason: passed ? "keep" : "remove",
    });
    return passed;
  });

  const output: Relation = {
    name: `${input.name} (filtered)`,
    columns: input.columns.map((c) => ({ ...c })),
    rows: keptRows.map((r) => ({ id: r.id, values: { ...r.values } })),
  };

  const conditionText = formatExpression(where.condition);
  const event: ExecutionEvent = {
    id: `step_${stepIndex + 1}_where`,
    stepIndex,
    operation: "WHERE",
    label: `WHERE ${conditionText}`,
    sourceLocation: where.location,
    input,
    output,
    explanation: `WHERE checks "${conditionText}" against every row. ${output.rows.length} of ${input.rows.length} rows evaluate to true and remain.`,
    developerSummary: `Filter (${conditionText}): ${output.rows.length}/${input.rows.length} rows retained.`,
    metadata: {
      conditionText,
      rowDecisions: decisions,
    },
  };

  return { relation: output, event };
}
