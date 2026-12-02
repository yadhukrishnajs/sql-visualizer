import type { SourceLocation } from "../../types/execution";

export type SqlErrorPhase = "LEXER" | "PARSER" | "EXECUTION";

export class SqlEngineError extends Error {
  readonly phase: SqlErrorPhase;
  readonly line: number;
  readonly column: number;
  readonly endColumn: number;
  readonly suggestion?: string;

  constructor(options: {
    phase: SqlErrorPhase;
    message: string;
    line: number;
    column: number;
    endColumn?: number;
    suggestion?: string;
  }) {
    super(options.message);
    this.name = "SqlEngineError";
    this.phase = options.phase;
    this.line = options.line;
    this.column = options.column;
    this.endColumn = options.endColumn ?? options.column + 1;
    this.suggestion = options.suggestion;
  }

  get location(): SourceLocation {
    return {
      line: this.line,
      startColumn: this.column,
      endColumn: this.endColumn,
    };
  }
}

const KNOWN_KEYWORDS = [
  "SELECT",
  "FROM",
  "WHERE",
  "AND",
  "OR",
  "NOT",
  "IS",
  "NULL",
  "AS",
  "DISTINCT",
  "ORDER",
  "BY",
  "ASC",
  "DESC",
  "LIMIT",
  "JOIN",
  "INNER",
  "LEFT",
  "ON",
  "GROUP",
  "HAVING",
];

export function suggestKeyword(word: string): string | undefined {
  const upper = word.toUpperCase();
  if (KNOWN_KEYWORDS.includes(upper)) {
    return undefined;
  }

  let bestMatch: string | undefined;
  let bestDist = Infinity;

  for (const kw of KNOWN_KEYWORDS) {
    const dist = levenshtein(upper, kw);
    if (dist <= 2 && dist < bestDist) {
      bestDist = dist;
      bestMatch = kw;
    }
  }

  return bestMatch ? `Did you mean "${bestMatch}"?` : undefined;
}

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 0)
  );

  for (let i = 0; i < rows; i += 1) dp[i][0] = i;
  for (let j = 0; j < cols; j += 1) dp[0][j] = j;

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }

  return dp[a.length][b.length];
}
