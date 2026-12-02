import { describe, expect, it } from "vitest";
import { createSeedDatabase } from "../../database/seedData";
import { executeSqlQuery } from "../../engine/executor/queryExecutor";

describe("SQL Execution Engine", () => {
  const db = createSeedDatabase();

  it("executes SELECT * FROM students", () => {
    const res = executeSqlQuery("SELECT * FROM students;", db);
    expect(res.error).toBeUndefined();
    expect(res.events.map((e) => e.operation)).toEqual(["FROM", "SELECT", "RESULT"]);
    const resultEvent = res.events[res.events.length - 1];
    expect(resultEvent.output.rows).toHaveLength(6);
    expect(resultEvent.output.columns.map((c) => c.name)).toEqual([
      "id",
      "name",
      "age",
      "department",
      "course_id",
    ]);
  });

  it("executes WHERE filtering with AND / OR and produces RowDecisions", () => {
    const res = executeSqlQuery(
      "SELECT name, age FROM students WHERE age > 20 AND department = 'CSE';",
      db
    );
    expect(res.error).toBeUndefined();
    expect(res.events.map((e) => e.operation)).toEqual([
      "FROM",
      "WHERE",
      "SELECT",
      "RESULT",
    ]);

    const whereEvent = res.events[1];
    expect(whereEvent.output.rows.map((r) => r.values.name)).toEqual([
      "Arun",
      "John",
      "Kabir",
    ]);
    expect(whereEvent.metadata?.rowDecisions).toHaveLength(6);

    const resultEvent = res.events[3];
    expect(resultEvent.output.columns.map((c) => c.name)).toEqual(["name", "age"]);
  });

  it("executes ORDER BY, LIMIT, and DISTINCT", () => {
    const sorted = executeSqlQuery(
      "SELECT name FROM students WHERE age > 20 ORDER BY age DESC LIMIT 2;",
      db
    );
    expect(sorted.error).toBeUndefined();
    expect(sorted.events.map((e) => e.operation)).toEqual([
      "FROM",
      "WHERE",
      "SELECT",
      "ORDER_BY",
      "LIMIT",
      "RESULT",
    ]);
    const finalRows = sorted.events[sorted.events.length - 1].output.rows;
    expect(finalRows.map((r) => r.values.name)).toEqual(["John", "Kabir"]);

    const distinctRes = executeSqlQuery(
      "SELECT DISTINCT department FROM students;",
      db
    );
    expect(distinctRes.error).toBeUndefined();
    expect(distinctRes.events.map((e) => e.operation)).toEqual([
      "FROM",
      "SELECT",
      "DISTINCT",
      "RESULT",
    ]);
    const distinctRows = distinctRes.events[distinctRes.events.length - 1].output.rows;
    expect(distinctRows.map((r) => r.values.department)).toEqual([
      "CSE",
      "ECE",
      "MECH",
    ]);
  });

  it("executes INNER JOIN and LEFT JOIN", () => {
    const inner = executeSqlQuery(
      `SELECT students.name, courses.name
FROM students
JOIN courses ON students.course_id = courses.id;`,
      db
    );
    expect(inner.error).toBeUndefined();
    expect(inner.events.map((e) => e.operation)).toEqual([
      "FROM",
      "JOIN",
      "SELECT",
      "RESULT",
    ]);
    const innerFinal = inner.events[inner.events.length - 1].output;
    // Kabir has course_id = null so excluded in INNER JOIN
    expect(innerFinal.rows).toHaveLength(5);
    expect(innerFinal.rows[0].values).toEqual({
      "students.name": "Arun",
      "courses.name": "CSE",
    });

    const left = executeSqlQuery(
      `SELECT students.name, courses.name
FROM students
LEFT JOIN courses ON students.course_id = courses.id;`,
      db
    );
    expect(left.error).toBeUndefined();
    const leftFinal = left.events[left.events.length - 1].output;
    expect(leftFinal.rows).toHaveLength(6);
    expect(leftFinal.rows[5].values).toEqual({
      "students.name": "Kabir",
      "courses.name": null,
    });
  });

  it("executes GROUP BY, COUNT, SUM, AVG, MIN, MAX, and HAVING", () => {
    const grouped = executeSqlQuery(
      `SELECT department, COUNT(*) AS student_count, AVG(age) AS avg_age
FROM students
GROUP BY department
HAVING COUNT(*) >= 2;`,
      db
    );
    expect(grouped.error).toBeUndefined();
    expect(grouped.events.map((e) => e.operation)).toEqual([
      "FROM",
      "GROUP_BY",
      "HAVING",
      "SELECT",
      "RESULT",
    ]);

    const finalRows = grouped.events[grouped.events.length - 1].output.rows;
    expect(finalRows).toHaveLength(2);
    expect(finalRows[0].values).toEqual({
      department: "CSE",
      student_count: 3,
      avg_age: 23,
    });
    expect(finalRows[1].values).toEqual({
      department: "ECE",
      student_count: 2,
      avg_age: 18.5,
    });

    const aggOnly = executeSqlQuery(
      "SELECT COUNT(*), MIN(age), MAX(age), SUM(age) FROM students;",
      db
    );
    expect(aggOnly.error).toBeUndefined();
    const aggRow = aggOnly.events[aggOnly.events.length - 1].output.rows[0].values;
    expect(aggRow["COUNT(*)"]).toBe(6);
    expect(aggRow["MIN(age)"]).toBe(18);
    expect(aggRow["MAX(age)"]).toBe(24);
    expect(aggRow["SUM(age)"]).toBe(127);
  });

  it("returns structured errors without crashing on invalid queries", () => {
    const badKeyword = executeSqlQuery("SELECT name\nFORM students;", db);
    expect(badKeyword.error).toBeDefined();
    expect(badKeyword.error?.line).toBe(2);
    expect(badKeyword.error?.suggestion).toBe('Did you mean "FROM"?');

    const badTable = executeSqlQuery("SELECT * FROM ghosts;", db);
    expect(badTable.error?.message).toMatch(/does not exist/i);

    const ambiguous = executeSqlQuery(
      "SELECT name FROM students JOIN courses ON students.course_id = courses.id;",
      db
    );
    expect(ambiguous.error?.message).toMatch(/ambiguous column "name"/i);
  });
});
