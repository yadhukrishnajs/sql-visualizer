import { describe, expect, it } from "vitest";
import { tokenize } from "../../sql/lexer/lexer";
import { SqlEngineError } from "../../sql/errors/sqlError";

describe("SQL Lexer", () => {
  it("tokenizes SELECT FROM WHERE with line and column metadata", () => {
    const sql = `SELECT name
FROM students
WHERE age > 20;`;

    const tokens = tokenize(sql);
    expect(tokens.map((t) => [t.type, t.value])).toEqual([
      ["SELECT", "SELECT"],
      ["IDENTIFIER", "name"],
      ["FROM", "FROM"],
      ["IDENTIFIER", "students"],
      ["WHERE", "WHERE"],
      ["IDENTIFIER", "age"],
      ["GREATER_THAN", ">"],
      ["NUMBER", "20"],
      ["SEMICOLON", ";"],
      ["EOF", ""],
    ]);

    expect(tokens[0]).toMatchObject({ line: 1, column: 1, endColumn: 7 });
    expect(tokens[1]).toMatchObject({ line: 1, column: 8, endColumn: 12 });
    expect(tokens[2]).toMatchObject({ line: 2, column: 1, endColumn: 5 });
    expect(tokens[4]).toMatchObject({ line: 3, column: 1, endColumn: 6 });
    expect(tokens[7]).toMatchObject({ line: 3, column: 13, endColumn: 15 });
  });

  it("tokenizes keywords case-insensitively and preserves identifier casing", () => {
    const tokens = tokenize("select Distinct Department from Students;");
    expect(tokens[0].type).toBe("SELECT");
    expect(tokens[1].type).toBe("DISTINCT");
    expect(tokens[2]).toMatchObject({ type: "IDENTIFIER", value: "Department" });
    expect(tokens[3].type).toBe("FROM");
    expect(tokens[4]).toMatchObject({ type: "IDENTIFIER", value: "Students" });
  });

  it("tokenizes numbers, decimals, strings, and escaped quotes", () => {
    const tokens = tokenize("WHERE gpa >= 3.5 AND name = 'O''Neil' AND status != 'inactive'");
    expect(tokens.map((t) => [t.type, t.value])).toEqual([
      ["WHERE", "WHERE"],
      ["IDENTIFIER", "gpa"],
      ["GREATER_EQUAL", ">="],
      ["NUMBER", "3.5"],
      ["AND", "AND"],
      ["IDENTIFIER", "name"],
      ["EQUALS", "="],
      ["STRING", "O'Neil"],
      ["AND", "AND"],
      ["IDENTIFIER", "status"],
      ["NOT_EQUALS", "!="],
      ["STRING", "inactive"],
      ["EOF", ""],
    ]);
  });

  it("skips whitespace, single-line comments, and block comments", () => {
    const sql = `-- leading comment
SELECT /* inline */ name
FROM students -- trailing comment
;`;
    const tokens = tokenize(sql);
    expect(tokens.map((t) => t.type)).toEqual([
      "SELECT",
      "IDENTIFIER",
      "FROM",
      "IDENTIFIER",
      "SEMICOLON",
      "EOF",
    ]);
  });

  it("throws structured SqlEngineError for invalid characters and unterminated strings", () => {
    expect(() => tokenize("SELECT @name FROM students")).toThrowError(SqlEngineError);
    try {
      tokenize("SELECT @name FROM students");
    } catch (err) {
      const sqlErr = err as SqlEngineError;
      expect(sqlErr.phase).toBe("LEXER");
      expect(sqlErr.line).toBe(1);
      expect(sqlErr.column).toBe(8);
    }

    expect(() => tokenize("WHERE name = 'unclosed")).toThrowError(SqlEngineError);
    expect(() => tokenize("/* unclosed comment")).toThrowError(SqlEngineError);
  });
});
