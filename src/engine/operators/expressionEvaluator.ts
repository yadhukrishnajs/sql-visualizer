import type { CellValue, ColumnSchema, Row } from "../../types/database";
import type {
  AggregateCallNode,
  ColumnRefNode,
  ComparisonOperator,
  ExpressionNode,
} from "../../sql/ast/ast";
import { SqlEngineError } from "../../sql/errors/sqlError";

export function formatExpression(node: ExpressionNode): string {
  switch (node.type) {
    case "ColumnRef":
      return node.table ? `${node.table}.${node.column}` : node.column;
    case "Literal":
      if (node.valueType === "string") return `'${String(node.value)}'`;
      if (node.valueType === "null") return "NULL";
      return String(node.value);
    case "AggregateCall":
      return `${node.fn}(${
        node.arg.type === "Wildcard" ? "*" : formatExpression(node.arg)
      })`;
    case "Comparison":
      return `${formatExpression(node.left)} ${node.operator} ${formatExpression(
        node.right
      )}`;
    case "IsNull":
      return `${formatExpression(node.expr)} IS ${node.negated ? "NOT " : ""}NULL`;
    case "LogicalBinary":
      return `${formatExpression(node.left)} ${node.operator} ${formatExpression(
        node.right
      )}`;
    case "LogicalNot":
      return `NOT (${formatExpression(node.expr)})`;
  }
}

export function resolveColumnName(
  ref: ColumnRefNode,
  columns: ColumnSchema[]
): string {
  const targetCol = ref.column.toLowerCase();
  const targetTable = ref.table?.toLowerCase();

  if (targetTable) {
    const qualifiedMatches = columns.filter((col) => {
      const colTable = col.tableName?.toLowerCase();
      const baseName = col.name.includes(".")
        ? col.name.split(".").slice(1).join(".")
        : col.name;
      return (
        col.name.toLowerCase() === `${targetTable}.${targetCol}` ||
        (colTable === targetTable && baseName.toLowerCase() === targetCol)
      );
    });

    if (qualifiedMatches.length === 1) {
      return qualifiedMatches[0].name;
    }

    if (qualifiedMatches.length > 1) {
      throw new SqlEngineError({
        phase: "EXECUTION",
        message: `Ambiguous column "${ref.table}.${ref.column}".`,
        line: ref.location.line,
        column: ref.location.startColumn,
        endColumn: ref.location.endColumn,
      });
    }

    throw new SqlEngineError({
      phase: "EXECUTION",
      message: `Unknown column "${ref.table}.${ref.column}".`,
      line: ref.location.line,
      column: ref.location.startColumn,
      endColumn: ref.location.endColumn,
      suggestion: `Available columns: ${columns.map((c) => c.name).join(", ")}`,
    });
  }

  // Unqualified match: exact column name or unique suffix after '.'
  const exactMatches = columns.filter(
    (col) => col.name.toLowerCase() === targetCol
  );
  if (exactMatches.length === 1) {
    return exactMatches[0].name;
  }

  const suffixMatches = columns.filter((col) => {
    const baseName = col.name.includes(".")
      ? col.name.split(".").slice(1).join(".")
      : col.name;
    return baseName.toLowerCase() === targetCol;
  });

  if (suffixMatches.length === 1) {
    return suffixMatches[0].name;
  }

  if (suffixMatches.length > 1) {
    throw new SqlEngineError({
      phase: "EXECUTION",
      message: `Ambiguous column "${ref.column}". Specify the table name (e.g. ${suffixMatches
        .map((c) => c.name)
        .join(" or ")}).`,
      line: ref.location.line,
      column: ref.location.startColumn,
      endColumn: ref.location.endColumn,
    });
  }

  throw new SqlEngineError({
    phase: "EXECUTION",
    message: `Unknown column "${ref.column}".`,
    line: ref.location.line,
    column: ref.location.startColumn,
    endColumn: ref.location.endColumn,
    suggestion: `Available columns: ${columns.map((c) => c.name).join(", ")}`,
  });
}

export function evaluateValue(
  node: ExpressionNode,
  row: Row,
  columns: ColumnSchema[]
): CellValue {
  switch (node.type) {
    case "Literal":
      return node.value;
    case "ColumnRef": {
      const resolved = resolveColumnName(node, columns);
      return row.values[resolved] ?? null;
    }
    case "AggregateCall": {
      const key = formatExpression(node);
      if (key in row.values) {
        return row.values[key];
      }
      throw new SqlEngineError({
        phase: "EXECUTION",
        message: `Aggregate "${key}" cannot be used in this context.`,
        line: node.location.line,
        column: node.location.startColumn,
        endColumn: node.location.endColumn,
      });
    }
    case "Comparison":
    case "IsNull":
    case "LogicalBinary":
    case "LogicalNot":
      return evaluatePredicate(node, row, columns);
  }
}

export function evaluatePredicate(
  node: ExpressionNode,
  row: Row,
  columns: ColumnSchema[]
): boolean {
  switch (node.type) {
    case "LogicalBinary": {
      const left = evaluatePredicate(node.left, row, columns);
      const right = evaluatePredicate(node.right, row, columns);
      return node.operator === "AND" ? left && right : left || right;
    }
    case "LogicalNot":
      return !evaluatePredicate(node.expr, row, columns);
    case "IsNull": {
      const val = evaluateValue(node.expr, row, columns);
      const isNull = val === null || val === undefined;
      return node.negated ? !isNull : isNull;
    }
    case "Comparison": {
      const left = evaluateValue(node.left, row, columns);
      const right = evaluateValue(node.right, row, columns);
      return compareValues(left, right, node.operator);
    }
    case "ColumnRef":
    case "Literal":
    case "AggregateCall": {
      const val = evaluateValue(node, row, columns);
      return Boolean(val);
    }
  }
}

export function compareValues(
  left: CellValue,
  right: CellValue,
  operator: ComparisonOperator
): boolean {
  if (left === null || right === null) {
    return false;
  }

  switch (operator) {
    case "=":
      return left === right;
    case "!=":
      return left !== right;
    case ">":
      return left > right;
    case "<":
      return left < right;
    case ">=":
      return left >= right;
    case "<=":
      return left <= right;
  }
}

export function describePredicateEvaluation(
  node: ExpressionNode,
  row: Row,
  columns: ColumnSchema[]
): string {
  switch (node.type) {
    case "Comparison": {
      const leftVal = formatCellValue(evaluateValue(node.left, row, columns));
      const rightVal = formatCellValue(evaluateValue(node.right, row, columns));
      const result = evaluatePredicate(node, row, columns);
      return `${leftVal} ${node.operator} ${rightVal} → ${result}`;
    }
    case "IsNull": {
      const val = formatCellValue(evaluateValue(node.expr, row, columns));
      const result = evaluatePredicate(node, row, columns);
      return `${val} IS ${node.negated ? "NOT " : ""}NULL → ${result}`;
    }
    case "LogicalBinary": {
      const l = describePredicateEvaluation(node.left, row, columns);
      const r = describePredicateEvaluation(node.right, row, columns);
      const res = evaluatePredicate(node, row, columns);
      return `(${l}) ${node.operator} (${r}) → ${res}`;
    }
    case "LogicalNot": {
      const inner = describePredicateEvaluation(node.expr, row, columns);
      const res = evaluatePredicate(node, row, columns);
      return `NOT (${inner}) → ${res}`;
    }
    default: {
      const res = evaluatePredicate(node, row, columns);
      return `${formatExpression(node)} → ${res}`;
    }
  }
}

export function computeAggregate(
  agg: AggregateCallNode,
  rows: Row[],
  columns: ColumnSchema[]
): CellValue {
  if (agg.fn === "COUNT") {
    if (agg.arg.type === "Wildcard") {
      return rows.length;
    }
    const colKey = resolveColumnName(agg.arg, columns);
    return rows.filter(
      (r) => r.values[colKey] !== null && r.values[colKey] !== undefined
    ).length;
  }

  if (agg.arg.type === "Wildcard") {
    return null;
  }

  const colKey = resolveColumnName(agg.arg, columns);
  const values = rows
    .map((r) => r.values[colKey])
    .filter((v): v is string | number => v !== null && v !== undefined);

  if (values.length === 0) return null;

  if (agg.fn === "SUM" || agg.fn === "AVG") {
    const nums = values.map((v) => Number(v));
    if (nums.some((n) => Number.isNaN(n))) {
      throw new SqlEngineError({
        phase: "EXECUTION",
        message: `${agg.fn}(${colKey}) requires numeric values.`,
        line: agg.location.line,
        column: agg.location.startColumn,
        endColumn: agg.location.endColumn,
      });
    }
    const sum = nums.reduce((acc, n) => acc + n, 0);
    if (agg.fn === "SUM") return sum;
    return Number((sum / nums.length).toFixed(2));
  }

  if (agg.fn === "MIN") {
    return values.reduce((min, v) => (v < min ? v : min), values[0]);
  }

  if (agg.fn === "MAX") {
    return values.reduce((max, v) => (v > max ? v : max), values[0]);
  }

  return null;
}

function formatCellValue(val: CellValue): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "string") return `'${val}'`;
  return String(val);
}
