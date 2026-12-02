import { describe, expect, it } from "vitest";
import { parseSql } from "../../sql/parser/parser";
import { SqlEngineError } from "../../sql/errors/sqlError";

describe("SQL Parser & AST", () => {
  it("parses SELECT * FROM students", () => {
    const ast = parseSql("SELECT * FROM students;");
    expect(ast.type).toBe("SelectQuery");
    expect(ast.distinct).toBe(false);
    expect(ast.columns).toHaveLength(1);
    expect(ast.columns[0].type).toBe("WildcardSelect");
    expect(ast.from.tableName).toBe("students");
  });

  it("parses SELECT DISTINCT with WHERE AND/OR", () => {
    const ast = parseSql(`SELECT DISTINCT name, age
FROM students
WHERE age > 20 AND department = 'CSE';`);

    expect(ast.distinct).toBe(true);
    expect(ast.columns).toHaveLength(2);
    expect(ast.where?.location.line).toBe(3);
    expect(ast.where?.condition.type).toBe("LogicalBinary");
  });

  it("parses ORDER BY and LIMIT", () => {
    const ast = parseSql(`SELECT name, age
FROM students
ORDER BY age DESC, name ASC
LIMIT 2;`);

    expect(ast.orderBy?.items).toEqual([
      expect.objectContaining({ direction: "DESC" }),
      expect.objectContaining({ direction: "ASC" }),
    ]);
    expect(ast.limit?.count).toBe(2);
  });

  it("parses INNER JOIN and LEFT JOIN with qualified columns", () => {
    const ast = parseSql(`SELECT students.name, courses.name
FROM students
LEFT JOIN courses ON students.course_id = courses.id;`);

    expect(ast.joins).toHaveLength(1);
    expect(ast.joins[0].joinType).toBe("LEFT");
    expect(ast.joins[0].tableName).toBe("courses");
    expect(ast.joins[0].on.operator).toBe("=");
  });

  it("parses GROUP BY, aggregates, and HAVING", () => {
    const ast = parseSql(`SELECT department, COUNT(*) AS total, AVG(age)
FROM students
GROUP BY department
HAVING COUNT(*) > 1;`);

    expect(ast.groupBy?.columns[0].column).toBe("department");
    expect(ast.having?.condition.type).toBe("Comparison");
    expect(ast.columns[1]).toMatchObject({
      type: "ExpressionSelect",
      alias: "total",
      expression: { type: "AggregateCall", fn: "COUNT" },
    });
  });

  it("returns structured errors with keyword suggestions (e.g. FORM -> FROM)", () => {
    try {
      parseSql("SELECT name\nFORM students;");
      expect.fail("Expected parseSql to throw");
    } catch (err) {
      const sqlErr = err as SqlEngineError;
      expect(sqlErr.phase).toBe("PARSER");
      expect(sqlErr.line).toBe(2);
      expect(sqlErr.suggestion).toBe('Did you mean "FROM"?');
    }
  });
});
