import type { ColumnSchema, Relation, Row, Table } from "../types/database";

export function tableToRelation(table: Table): Relation {
  return {
    name: table.name,
    columns: table.schema.map((col) => ({
      ...col,
      tableName: col.tableName ?? table.name,
    })),
    rows: table.rows.map((row) => ({
      id: row.id,
      values: { ...row.values },
    })),
  };
}

export function createEmptyRelation(name = "database"): Relation {
  return {
    name,
    columns: [],
    rows: [],
  };
}

export function cloneRelation(relation: Relation, newName?: string): Relation {
  return {
    name: newName ?? relation.name,
    columns: relation.columns.map((c) => ({ ...c })),
    rows: relation.rows.map((r) => ({
      id: r.id,
      values: { ...r.values },
    })),
  };
}

export function formatRowSummary(row: Row, columns: ColumnSchema[]): string {
  const preferred = columns.find((c) => c.name === "name" || c.name.endsWith(".name"));
  const primary = columns.find((c) => c.isPrimaryKey);
  if (preferred && row.values[preferred.name] !== undefined && row.values[preferred.name] !== null) {
    return String(row.values[preferred.name]);
  }
  if (primary && row.values[primary.name] !== undefined) {
    return `#${String(row.values[primary.name])}`;
  }
  const firstCol = columns[0];
  return firstCol ? String(row.values[firstCol.name] ?? row.id) : row.id;
}
