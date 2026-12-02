import type { Relation } from "../../types/database";
import type { ExecutionEvent } from "../../types/execution";
import type { LimitClauseNode } from "../../sql/ast/ast";

export function executeLimit(
  input: Relation,
  limit: LimitClauseNode,
  stepIndex: number
): { relation: Relation; event: ExecutionEvent } {
  const limitedRows = input.rows.slice(0, limit.count);

  const output: Relation = {
    name: `${input.name} (limited)`,
    columns: input.columns.map((c) => ({ ...c })),
    rows: limitedRows.map((r) => ({ id: r.id, values: { ...r.values } })),
  };

  const event: ExecutionEvent = {
    id: `step_${stepIndex + 1}_limit`,
    stepIndex,
    operation: "LIMIT",
    label: `LIMIT ${limit.count}`,
    sourceLocation: limit.location,
    input,
    output,
    explanation: `LIMIT ${limit.count} keeps only the first ${output.rows.length} of ${input.rows.length} rows.`,
    developerSummary: `Limit ${limit.count}: ${output.rows.length}/${input.rows.length} rows kept.`,
    metadata: {
      limitCount: limit.count,
    },
  };

  return { relation: output, event };
}
