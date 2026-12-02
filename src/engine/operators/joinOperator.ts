import type { CellValue, ColumnSchema, Database, Relation, Row } from "../../types/database";
import type { ExecutionEvent, JoinLink, RowDecision } from "../../types/execution";
import type { JoinClauseNode } from "../../sql/ast/ast";
import { getTable, listTables } from "../../database/database";
import { formatRowSummary } from "../../database/relation";
import { SqlEngineError } from "../../sql/errors/sqlError";
import {
  compareValues,
  evaluateValue,
  formatExpression,
} from "./expressionEvaluator";

export function executeJoin(
  leftRelation: Relation,
  join: JoinClauseNode,
  db: Database,
  stepIndex: number
): { relation: Relation; event: ExecutionEvent } {
  const rightTable = getTable(db, join.tableName);
  if (!rightTable) {
    const available = listTables(db)
      .map((t) => t.name)
      .join(", ");
    throw new SqlEngineError({
      phase: "EXECUTION",
      message: `Joined table "${join.tableName}" does not exist.`,
      line: join.location.line,
      column: join.location.startColumn,
      endColumn: join.location.endColumn,
      suggestion: `Available tables: ${available}`,
    });
  }

  const rightAlias = join.alias ?? rightTable.name;
  const rightRelation: Relation = {
    name: rightAlias,
    columns: rightTable.schema.map((col) => ({
      ...col,
      tableName: rightAlias,
    })),
    rows: rightTable.rows.map((r) => ({ id: r.id, values: { ...r.values } })),
  };

  // Qualify column names on joined relations so colliding names (e.g. id, name) never overwrite
  const leftColsQualified = qualifyColumns(leftRelation.columns);
  const rightColsQualified = qualifyColumns(rightRelation.columns);
  const combinedColumns: ColumnSchema[] = [...leftColsQualified, ...rightColsQualified];

  // Build qualified lookup views for left and right rows
  const leftQualifiedRows = leftRelation.rows.map((row) =>
    qualifyRow(row, leftRelation.columns, leftColsQualified)
  );
  const rightQualifiedRows = rightRelation.rows.map((row) =>
    qualifyRow(row, rightRelation.columns, rightColsQualified)
  );

  const outputRows: Row[] = [];
  const joinLinks: JoinLink[] = [];
  const rowDecisions: RowDecision[] = [];

  for (let i = 0; i < leftQualifiedRows.length; i += 1) {
    const leftRow = leftQualifiedRows[i];
    const origLeftRow = leftRelation.rows[i];
    const leftLabel = formatRowSummary(origLeftRow, leftRelation.columns);
    let matchedCount = 0;

    for (let j = 0; j < rightQualifiedRows.length; j += 1) {
      const rightRow = rightQualifiedRows[j];
      const origRightRow = rightRelation.rows[j];
      const combinedRow: Row = {
        id: `${leftRow.id}__${rightRow.id}`,
        values: { ...leftRow.values, ...rightRow.values },
      };

      const leftVal = evaluateValue(join.on.left, combinedRow, combinedColumns);
      const rightVal = evaluateValue(join.on.right, combinedRow, combinedColumns);

      if (compareValues(leftVal, rightVal, join.on.operator)) {
        matchedCount += 1;
        const rightLabel = formatRowSummary(origRightRow, rightRelation.columns);
        outputRows.push(combinedRow);
        joinLinks.push({
          leftRowId: origLeftRow.id,
          rightRowId: origRightRow.id,
          outputRowId: combinedRow.id,
          leftLabel,
          rightLabel,
          matched: true,
        });
        rowDecisions.push({
          rowId: combinedRow.id,
          rowLabel: `${leftLabel} ↔ ${rightLabel}`,
          status: "matched",
          reason: "matched",
        });
      }
    }

    if (matchedCount === 0 && join.joinType === "LEFT") {
      const nullRightValues: Record<string, CellValue> = {};
      for (const col of rightColsQualified) {
        nullRightValues[col.name] = null;
      }
      const unmatchedRow: Row = {
        id: `${leftRow.id}__null`,
        values: { ...leftRow.values, ...nullRightValues },
      };
      outputRows.push(unmatchedRow);
      joinLinks.push({
        leftRowId: origLeftRow.id,
        rightRowId: null,
        outputRowId: unmatchedRow.id,
        leftLabel,
        rightLabel: null,
        matched: false,
      });
      rowDecisions.push({
        rowId: unmatchedRow.id,
        rowLabel: `${leftLabel} ↔ NULL`,
        status: "unmatched",
        reason: "left kept (NULL)",
      });
    }
  }

  const outputRelation: Relation = {
    name: `${leftRelation.name} ⋈ ${rightAlias}`,
    columns: combinedColumns,
    rows: outputRows,
  };

  const condText = formatExpression(join.on);
  const event: ExecutionEvent = {
    id: `step_${stepIndex + 1}_join`,
    stepIndex,
    operation: "JOIN",
    label: `${join.joinType} JOIN ${join.tableName}`,
    sourceLocation: join.location,
    input: leftRelation,
    output: outputRelation,
    explanation:
      join.joinType === "LEFT"
        ? `LEFT JOIN combines rows from "${leftRelation.name}" and "${rightAlias}" where ${condText}. Unmatched rows from "${leftRelation.name}" are kept with NULL values.`
        : `INNER JOIN combines rows from "${leftRelation.name}" and "${rightAlias}" where ${condText}, producing ${outputRows.length} matched rows.`,
    developerSummary: `${join.joinType} JOIN ${rightAlias} ON ${condText} → ${outputRows.length} rows.`,
    metadata: {
      joinType: join.joinType,
      joinCondition: condText,
      leftTable: leftRelation,
      rightTable: rightRelation,
      joinLinks,
      rowDecisions,
    },
  };

  return { relation: outputRelation, event };
}

function qualifyColumns(columns: ColumnSchema[]): ColumnSchema[] {
  return columns.map((col) => {
    const qualifiedName = col.name.includes(".")
      ? col.name
      : `${col.tableName ?? "table"}.${col.name}`;
    return {
      ...col,
      name: qualifiedName,
    };
  });
}

function qualifyRow(
  row: Row,
  originalCols: ColumnSchema[],
  qualifiedCols: ColumnSchema[]
): Row {
  const values: Record<string, CellValue> = {};
  for (let i = 0; i < originalCols.length; i += 1) {
    values[qualifiedCols[i].name] = row.values[originalCols[i].name] ?? null;
  }
  return {
    id: row.id,
    values,
  };
}
