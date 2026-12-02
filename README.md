# SQL Visualizer — Interactive SQL Execution Learning Platform

SQL Visualizer is an interactive learning environment and educational SQL execution engine built with React, TypeScript, Vite, and Monaco Editor. Instead of treating a database like a black box (`SQL → result`), it visualizes how a SQL query is lexed, parsed into an Abstract Syntax Tree (AST), and logically evaluated step by step against an in-memory relational database.

---

## 1. What the Project Does

- **Interactive SQL Editor**: Powered by Monaco Editor with SQL syntax highlighting, line numbers, active clause range highlighting, and inline syntax/execution error diagnostics.
- **Step-by-Step Execution**: Run a query end-to-end or step forward, backward, auto-play, and reset through every logical phase (`FROM` → `JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT` → `RESULT`).
- **Live Intermediate Relations**: Inspect how each relational operator transforms tables—showing kept vs. filtered rows, joined row pairings, group buckets, column projections, sorting, and limits.
- **Educational & Developer Modes**: Toggle **Learning Mode** ON for row-by-row explanations ("What's happening?") or OFF for concise developer execution traces.
- **Parsed AST Inspector**: Switch to the **Parsed AST** tab to inspect the exact AST produced by the recursive-descent parser, complete with source line/column spans.
- **Curated Examples**: One-click examples covering filtering, logical operators, sorting, `LIMIT`, `DISTINCT`, `INNER JOIN`, `LEFT JOIN`, `GROUP BY`, aggregates, and `HAVING`.

---

## 2. Why It Exists

Beginners often struggle with SQL because its **written order** (`SELECT ... FROM ... WHERE ...`) differs from its **conceptual execution order** (`FROM` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`). SQL Visualizer bridges that mental gap by decoupling the SQL engine from the UI and emitting structured `ExecutionEvent` records at every logical stage.

> **Educational Note**: The pipeline illustrates the *conceptual logical order* of SQL processing rather than the physical execution plan (cost-based optimizer, index scans, hash joins) used by production engines like PostgreSQL or MySQL.

---

## 3. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              SQL Query Text                             │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Lexer (src/sql/lexer/)                                                 │
│  Tokenizes keywords, identifiers, literals, operators + line/col spans  │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ Token[]
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Parser (src/sql/parser/)                                               │
│  Recursive-descent parser → SelectQueryAst + structured error hints     │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ SelectQueryAst
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Execution Engine (src/engine/)                                         │
│  Pure relational operators run against In-Memory Database (src/database)│
│  FROM → JOIN → WHERE → GROUP BY / AGGREGATE → HAVING → SELECT →         │
│  DISTINCT → ORDER BY → LIMIT → RESULT                                   │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ ExecutionEvent[]
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  React Visualizer UI (src/components/ & src/state/)                     │
│  • SQLEditor (Monaco line/range highlights + error markers)             │
│  • DatabaseViewer (RelationTable, Join view, Group buckets, AST viewer) │
│  • ExplanationPanel ("What's happening?" + per-row evaluations)         │
│  • ExecutionTimeline (clickable logical pipeline navigation)            │
└─────────────────────────────────────────────────────────────────────────┘
```

### Project Structure

```text
src/
├── app/                   # Root application shell
├── components/
│   ├── Controls/          # Run, Previous, Step, Auto Play, Reset, Learning Mode, Theme
│   ├── DatabaseViewer/    # RelationTable, DatabaseViewer (joins/groups/errors), AstViewer
│   ├── Examples/          # Curated example query chips
│   ├── ExecutionTimeline/ # Bottom logical step timeline
│   ├── ExplanationPanel/  # "What's happening?" educational & trace panel
│   └── SQLEditor/         # Monaco editor with active range & error marker bindings
├── database/              # Pure in-memory DB primitives (createTable, insertRow, updateRow, deleteRow, getTable)
├── engine/
│   ├── executor/          # AST-to-ExecutionEvent orchestrator
│   └── operators/         # Pure relational operators (FROM, JOIN, WHERE, GROUP BY, SELECT, ORDER BY, LIMIT)
├── sql/
│   ├── ast/               # Typed AST node definitions
│   ├── errors/            # SqlEngineError + Levenshtein keyword suggestions
│   ├── lexer/             # Tokenizer with position/line/column tracking
│   └── parser/            # Recursive-descent SQL parser
├── state/                 # Execution session state hook (useExecutionSession)
├── types/                 # Shared Database, Relation, and ExecutionEvent types
└── tests/                 # Unit & integration tests (Vitest + React Testing Library)
```

---

## 4. How SQL Is Parsed

1. **Lexing (`src/sql/lexer/lexer.ts`)**:
   - Scans the raw SQL string character by character while maintaining `position`, `line`, `column`, and `endColumn`.
   - Recognizes SQL keywords case-insensitively (`SELECT`, `FROM`, `WHERE`, `JOIN`, `LEFT`, `INNER`, `ON`, `GROUP`, `BY`, `HAVING`, `ORDER`, `ASC`, `DESC`, `LIMIT`, `DISTINCT`, `AND`, `OR`, `NOT`, `IS`, `NULL`, `AS`), identifiers, integer/decimal numbers, single-quoted strings (including escaped `''`), and comparison operators (`=`, `!=`, `<>`, `>`, `<`, `>=`, `<=`).
   - Ignores whitespace, `--` line comments, and `/* ... */` block comments.
   - Raises `SqlEngineError` on invalid characters or unterminated literals/comments.

2. **Parsing (`src/sql/parser/parser.ts`)**:
   - Consumes the token stream using a recursive-descent grammar with operator precedence (`OR` < `AND` < `NOT` < comparisons/`IS NULL` < primary expressions/parentheses).
   - Preserves `SourceLocation` (`line`, `startColumn`, `endColumn`) on every clause and expression node.
   - Uses Levenshtein distance (`suggestKeyword`) to provide helpful error suggestions when a user mistypes a keyword (e.g., `FORM` → `Did you mean "FROM"?`).

---

## 5. How the AST Works

The root node is `SelectQueryAst`:

```ts
SelectQueryAst {
  type: "SelectQuery",
  distinct: boolean,
  columns: SelectItemNode[],
  from: FromClauseNode,
  joins: JoinClauseNode[],
  where?: WhereClauseNode,
  groupBy?: GroupByClauseNode,
  having?: HavingClauseNode,
  orderBy?: OrderByClauseNode,
  limit?: LimitClauseNode,
  location: SourceLocation
}
```

Every clause (`FromClauseNode`, `JoinClauseNode`, `WhereClauseNode`, etc.) carries its own `SourceLocation`, allowing the execution engine to attach exact editor highlight ranges to every `ExecutionEvent`.

---

## 6. How Execution Works

The execution engine (`src/engine/executor/queryExecutor.ts`) never mutates the underlying in-memory database tables. Instead, each operator accepts a `Relation` (columns + immutable `Row[]`) and produces a new intermediate `Relation`:

1. **`FROM`**: Loads the base table from the in-memory database (`getTable`).
2. **`JOIN`**: Performs nested-loop matching for `INNER JOIN` or `LEFT JOIN`, qualifying column names (e.g. `students.name`, `courses.name`) to prevent collisions and tracking `JoinLink` pairs.
3. **`WHERE`**: Evaluates boolean predicates row-by-row without `eval()`, recording `RowDecision` entries (`kept` vs. `filtered` with evaluated expressions like `22 > 20 → true`).
4. **`GROUP BY` / `AGGREGATE` / `HAVING`**: Partitions rows into `GroupBucket` groups, computes `COUNT`, `SUM`, `AVG`, `MIN`, and `MAX`, and filters groups via `HAVING`.
5. **`SELECT` (+ `DISTINCT`)**: Projects requested columns/aliases (or `*`) and optionally removes duplicate tuples.
6. **`ORDER BY`**: Sorts rows (`ASC`/`DESC`), preserving pre-projection column access when sorting by a column not included in `SELECT` (e.g. `SELECT name FROM students ORDER BY age;`).
7. **`LIMIT`**: Slices the first *N* rows.
8. **`RESULT`**: Marks the final output relation.

---

## 7. How Execution Events Work

Every stage emits a structured `ExecutionEvent`:

```ts
type ExecutionEvent = {
  id: string;
  stepIndex: number;
  operation: "FROM" | "JOIN" | "WHERE" | "GROUP_BY" | "HAVING" | "AGGREGATE" | "SELECT" | "DISTINCT" | "ORDER_BY" | "LIMIT" | "RESULT";
  label: string;
  sourceLocation?: { line: number; startColumn: number; endColumn: number };
  input: Relation;
  output: Relation;
  explanation: string;
  developerSummary: string;
  metadata?: ExecutionMetadata;
};
```

Because all explanations, row decisions, join pairings, and group buckets live on the `ExecutionEvent`, the React UI remains purely declarative and contains zero SQL execution logic.

---

## 8. How Visualization Works

- **Source Sync**: Moving to any step highlights the matching SQL clause/range in Monaco Editor via `deltaDecorations`.
- **WHERE / HAVING Inspection**: Displays the input relation annotated with `keep` / `remove` status tags and dimmed strikethrough styling on filtered rows, while advancing to the next step removes them.
- **JOIN Inspection**: Displays left and right source tables above the join condition connector and the resulting joined relation below.
- **GROUP BY Inspection**: Displays grouped row buckets alongside the aggregated relation.
- **Timeline Scrubbing**: Clicking any step node in the bottom `ExecutionTimeline` jumps directly to that intermediate database state.

---

## 9. Supported SQL Syntax

- **Clauses**: `SELECT`, `DISTINCT`, `FROM`, `JOIN` / `INNER JOIN` / `LEFT JOIN ... ON`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY ... ASC | DESC`, `LIMIT`
- **Column & Table References**: `*`, `table.*`, `column`, `table.column`, table aliases, column aliases (`AS alias`)
- **Comparison Operators**: `=`, `!=`, `<>`, `>`, `<`, `>=`, `<=`, `IS NULL`, `IS NOT NULL`
- **Logical Operators**: `AND`, `OR`, `NOT`, parentheses `(...)`
- **Aggregates**: `COUNT(*)`, `COUNT(col)`, `SUM(col)`, `AVG(col)`, `MIN(col)`, `MAX(col)`
- **Comments**: `-- single line` and `/* multi-line */`

---

## 10. Limitations

- Supports read-only `SELECT` queries (no `INSERT`, `UPDATE`, `DELETE`, `CREATE TABLE` SQL statements yet; table mutations are exposed as database API primitives).
- No subqueries, CTEs (`WITH`), `UNION`, `LIKE`, `IN`, `BETWEEN`, or arithmetic expressions (`+`, `-`, `*`, `/`) in expressions yet.
- Single-query execution per run.

---

## 11. Future Plans

- Visual Query Plan tree (`RESULT ← PROJECT ← FILTER ← JOIN ← SCAN`)
- Switchable database schemas (University, E-commerce, Hospital, Library) & ER Schema Visualizer
- Interactive SQL Challenge Mode with automated grading
- Local Query History & Execution Speed controls (`0.5x`, `1x`, `2x`, `5x`)
- JSON/Markdown execution trace export

---

## 12. How to Run Locally

```bash
npm install
npm run dev
```

Build for production and lint:

```bash
npm run build
npm run lint
```

---

## 13. How to Run Tests

```bash
npm test
```

The test suite (Vitest + React Testing Library) covers:
- In-memory database CRUD purity (`src/tests/database/database.test.ts`)
- SQL Lexer tokenization, comments, literals, positions, and errors (`src/tests/lexer/lexer.test.ts`)
- SQL Parser AST structure, clauses, and typo suggestions (`src/tests/parser/parser.test.ts`)
- Execution Engine operators (`WHERE`, `ORDER BY`, `LIMIT`, `DISTINCT`, `INNER/LEFT JOIN`, `GROUP BY`, `HAVING`, aggregates) (`src/tests/executor/executor.test.ts`)
- Full UI integration tests (`src/tests/components/App.test.tsx`)
