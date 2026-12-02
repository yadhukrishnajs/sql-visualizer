import { describe, expect, it } from "vitest";
import {
  createDatabase,
  createTable as addTableToDb,
  deleteRow as deleteDbRow,
  getTable,
  insertRow as insertDbRow,
  updateRow as updateDbRow,
} from "../../database/database";
import { createSeedDatabase } from "../../database/seedData";
import { createTable } from "../../database/table";

describe("In-memory Database", () => {
  it("creates tables, inserts, updates, and deletes rows purely", () => {
    const baseDb = createDatabase("test_db");
    const dbWithTable = addTableToDb(
      baseDb,
      "items",
      [
        { name: "id", type: "number", isPrimaryKey: true },
        { name: "label", type: "string" },
      ],
      [{ id: 1, label: "Alpha" }]
    );

    expect(getTable(baseDb, "items")).toBeUndefined();
    expect(getTable(dbWithTable, "items")?.rows).toHaveLength(1);

    const dbInserted = insertDbRow(
      dbWithTable,
      "items",
      { id: 2, label: "Beta" },
      "row_2"
    );
    expect(getTable(dbWithTable, "items")?.rows).toHaveLength(1);
    expect(getTable(dbInserted, "items")?.rows).toHaveLength(2);

    const dbUpdated = updateDbRow(dbInserted, "items", "row_2", { label: "Beta Updated" });
    expect(getTable(dbUpdated, "items")?.rows[1].values.label).toBe("Beta Updated");

    const dbDeleted = deleteDbRow(dbUpdated, "items", "row_2");
    expect(getTable(dbDeleted, "items")?.rows).toHaveLength(1);
  });

  it("provides seeded students and courses tables", () => {
    const db = createSeedDatabase();
    const students = getTable(db, "students");
    const courses = getTable(db, "courses");

    expect(students).toBeDefined();
    expect(courses).toBeDefined();
    expect(students?.rows.length).toBeGreaterThanOrEqual(3);
    expect(courses?.rows.length).toBeGreaterThanOrEqual(2);
    expect(students?.rows[0].values).toMatchObject({ id: 1, name: "Arun", age: 22 });
  });

  it("normalizes missing values to null on table creation", () => {
    const table = createTable("sample", [{ name: "a", type: "number" }, { name: "b", type: "string" }], [
      { a: 1 },
    ]);
    expect(table.rows[0].values.b).toBeNull();
  });
});
