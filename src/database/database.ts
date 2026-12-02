import type { CellValue, ColumnSchema, Database, Table } from "../types/database";
import {
  createTable as createTableObj,
  deleteRow as deleteTableRow,
  insertRow as insertTableRow,
  updateRow as updateTableRow,
} from "./table";

export function createDatabase(name: string, tables: Table[] = []): Database {
  const tableMap: Record<string, Table> = {};
  for (const table of tables) {
    tableMap[table.name.toLowerCase()] = table;
  }
  return {
    name,
    tables: tableMap,
  };
}

export function getTable(db: Database, tableName: string): Table | undefined {
  return db.tables[tableName.toLowerCase()];
}

export function listTables(db: Database): Table[] {
  return Object.values(db.tables);
}

export function createTable(
  db: Database,
  name: string,
  schema: ColumnSchema[],
  initialRows: Array<Record<string, CellValue>> = []
): Database {
  const table = createTableObj(name, schema, initialRows);
  return {
    ...db,
    tables: {
      ...db.tables,
      [name.toLowerCase()]: table,
    },
  };
}

export function insertRow(
  db: Database,
  tableName: string,
  values: Record<string, CellValue>,
  rowId?: string
): Database {
  const existing = getTable(db, tableName);
  if (!existing) {
    throw new Error(`Table "${tableName}" does not exist in database "${db.name}".`);
  }
  const updatedTable = insertTableRow(existing, values, rowId);
  return {
    ...db,
    tables: {
      ...db.tables,
      [tableName.toLowerCase()]: updatedTable,
    },
  };
}

export function deleteRow(
  db: Database,
  tableName: string,
  rowId: string
): Database {
  const existing = getTable(db, tableName);
  if (!existing) {
    throw new Error(`Table "${tableName}" does not exist in database "${db.name}".`);
  }
  const updatedTable = deleteTableRow(existing, rowId);
  return {
    ...db,
    tables: {
      ...db.tables,
      [tableName.toLowerCase()]: updatedTable,
    },
  };
}

export function updateRow(
  db: Database,
  tableName: string,
  rowId: string,
  updates: Record<string, CellValue>
): Database {
  const existing = getTable(db, tableName);
  if (!existing) {
    throw new Error(`Table "${tableName}" does not exist in database "${db.name}".`);
  }
  const updatedTable = updateTableRow(existing, rowId, updates);
  return {
    ...db,
    tables: {
      ...db.tables,
      [tableName.toLowerCase()]: updatedTable,
    },
  };
}
