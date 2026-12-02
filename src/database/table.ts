import type { CellValue, ColumnSchema, Row, Table } from "../types/database";

export function createTable(
  name: string,
  schema: ColumnSchema[],
  initialRows: Array<Record<string, CellValue>> = []
): Table {
  const normalizedSchema = schema.map((col) => ({
    ...col,
    tableName: col.tableName ?? name,
  }));

  const rows: Row[] = initialRows.map((values, index) => ({
    id: `${name}_row_${index + 1}`,
    values: normalizeRowValues(normalizedSchema, values),
  }));

  return {
    name,
    schema: normalizedSchema,
    rows,
  };
}

export function insertRow(
  table: Table,
  values: Record<string, CellValue>,
  rowId?: string
): Table {
  const nextId = rowId ?? `${table.name}_row_${table.rows.length + 1}_${Date.now()}`;
  const newRow: Row = {
    id: nextId,
    values: normalizeRowValues(table.schema, values),
  };

  return {
    ...table,
    rows: [...table.rows, newRow],
  };
}

export function deleteRow(table: Table, rowId: string): Table {
  return {
    ...table,
    rows: table.rows.filter((row) => row.id !== rowId),
  };
}

export function updateRow(
  table: Table,
  rowId: string,
  updates: Record<string, CellValue>
): Table {
  return {
    ...table,
    rows: table.rows.map((row) =>
      row.id === rowId
        ? {
            ...row,
            values: normalizeRowValues(table.schema, {
              ...row.values,
              ...updates,
            }),
          }
        : row
    ),
  };
}

function normalizeRowValues(
  schema: ColumnSchema[],
  values: Record<string, CellValue>
): Record<string, CellValue> {
  const normalized: Record<string, CellValue> = {};
  for (const col of schema) {
    normalized[col.name] = col.name in values ? values[col.name] : null;
  }
  return normalized;
}
