import type { Database } from "../../types/database";
import type { ExecutionEvent } from "../../types/execution";
import type { SelectQueryAst } from "../../sql/ast/ast";
import type { QueryErrorInfo } from "../../state/useExecutionSession";
import { cloneRelation } from "../../database/relation";
import { parseSql } from "../../sql/parser/parser";
import { SqlEngineError } from "../../sql/errors/sqlError";
import { executeFrom } from "../operators/fromOperator";
import { executeJoin } from "../operators/joinOperator";
import { executeWhere } from "../operators/whereOperator";
import { executeGroupingAndHaving } from "../operators/groupByOperator";
import { executeSelect } from "../operators/selectOperator";
import { executeOrderBy } from "../operators/orderByOperator";
import { executeLimit } from "../operators/limitOperator";

export interface QueryExecutionOutput {
  ast?: SelectQueryAst;
  events: ExecutionEvent[];
  error?: QueryErrorInfo;
}

export function executeSqlQuery(
  sql: string,
  db: Database
): QueryExecutionOutput {
  try {
    const ast = parseSql(sql);
    const events = executeAst(ast, db);
    return { ast, events };
  } catch (err) {
    if (err instanceof SqlEngineError) {
      return {
        events: [],
        error: {
          message: err.message,
          line: err.line,
          column: err.column,
          endColumn: err.endColumn,
          suggestion: err.suggestion,
        },
      };
    }

    return {
      events: [],
      error: {
        message: err instanceof Error ? err.message : "Unknown SQL execution error.",
        line: 1,
        column: 1,
        endColumn: 2,
      },
    };
  }
}

export function executeAst(ast: SelectQueryAst, db: Database): ExecutionEvent[] {
  const events: ExecutionEvent[] = [];

  // 1. FROM
  const fromRes = executeFrom(ast.from, db, events.length);
  let currentRelation = fromRes.relation;
  events.push(fromRes.event);

  // 2. JOIN(s)
  for (const joinClause of ast.joins) {
    const joinRes = executeJoin(currentRelation, joinClause, db, events.length);
    currentRelation = joinRes.relation;
    events.push(joinRes.event);
  }

  // 3. WHERE
  if (ast.where) {
    const whereRes = executeWhere(currentRelation, ast.where, events.length);
    currentRelation = whereRes.relation;
    events.push(whereRes.event);
  }

  // 4. GROUP BY / AGGREGATE / HAVING
  const groupRes = executeGroupingAndHaving(currentRelation, ast, events.length);
  currentRelation = groupRes.relation;
  events.push(...groupRes.events);

  const preProjectionRelation = currentRelation;

  // 5. SELECT (+ optional DISTINCT)
  const selectRes = executeSelect(
    currentRelation,
    ast.columns,
    ast.distinct,
    ast.selectLocation,
    events.length
  );
  currentRelation = selectRes.relation;
  events.push(...selectRes.events);

  // 6. ORDER BY
  if (ast.orderBy) {
    const orderRes = executeOrderBy(
      currentRelation,
      ast.orderBy,
      preProjectionRelation,
      selectRes.aliasLookup,
      events.length
    );
    currentRelation = orderRes.relation;
    events.push(orderRes.event);
  }

  // 7. LIMIT
  if (ast.limit) {
    const limitRes = executeLimit(currentRelation, ast.limit, events.length);
    currentRelation = limitRes.relation;
    events.push(limitRes.event);
  }

  // 8. RESULT
  const resultRelation = cloneRelation(currentRelation, "result");
  const logicalPipeline = events.map((e) => e.operation).concat("RESULT").join(" → ");

  events.push({
    id: `step_${events.length + 1}_result`,
    stepIndex: events.length,
    operation: "RESULT",
    label: "RESULT",
    sourceLocation: ast.selectLocation,
    input: currentRelation,
    output: resultRelation,
    explanation: `Query complete! Final result contains ${resultRelation.rows.length} row(s) and ${resultRelation.columns.length} column(s).`,
    developerSummary: `Result: ${resultRelation.rows.length} rows × ${resultRelation.columns.length} columns.`,
    metadata: {
      conceptualOrderNote: `Educational logical order: ${logicalPipeline}`,
    },
  });

  // Attach logical pipeline note to earlier events for Learning Mode
  const totalSteps = events.length;
  for (let i = 0; i < totalSteps - 1; i += 1) {
    events[i] = {
      ...events[i],
      metadata: {
        ...events[i].metadata,
        conceptualOrderNote: `Step ${i + 1} of ${totalSteps}: ${logicalPipeline}`,
      },
    };
  }

  return events;
}
