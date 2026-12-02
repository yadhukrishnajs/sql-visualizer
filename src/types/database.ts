export type ColumnType = "number" | "string" | "boolean";

export type CellValue = string | number | boolean | null;

export interface ForeignKeyRef {
  table: string;
  column: string;
}

export interface ColumnSchema {
  name: string;
  type: ColumnType;
  tableName?: string;
  isPrimaryKey?: boolean;
  isForeignKey?: ForeignKeyRef;
}

export interface Row {
  id: string;
  values: Record<string, CellValue>;
}

export interface Table {
  name: string;
  schema: ColumnSchema[];
  rows: Row[];
}

export interface Relation {
  name: string;
  columns: ColumnSchema[];
  rows: Row[];
}

export interface Database {
  name: string;
  tables: Record<string, Table>;
}
