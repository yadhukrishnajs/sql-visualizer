export type TokenType =
  | "SELECT"
  | "FROM"
  | "WHERE"
  | "AND"
  | "OR"
  | "NOT"
  | "IS"
  | "NULL"
  | "AS"
  | "DISTINCT"
  | "ORDER"
  | "BY"
  | "ASC"
  | "DESC"
  | "LIMIT"
  | "JOIN"
  | "INNER"
  | "LEFT"
  | "ON"
  | "GROUP"
  | "HAVING"
  | "IDENTIFIER"
  | "NUMBER"
  | "STRING"
  | "EQUALS"
  | "NOT_EQUALS"
  | "GREATER_THAN"
  | "LESS_THAN"
  | "GREATER_EQUAL"
  | "LESS_EQUAL"
  | "COMMA"
  | "DOT"
  | "SEMICOLON"
  | "ASTERISK"
  | "LPAREN"
  | "RPAREN"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
  raw: string;
  position: number;
  line: number;
  column: number;
  endColumn: number;
}

export const KEYWORD_MAP: Record<string, TokenType> = {
  SELECT: "SELECT",
  FROM: "FROM",
  WHERE: "WHERE",
  AND: "AND",
  OR: "OR",
  NOT: "NOT",
  IS: "IS",
  NULL: "NULL",
  AS: "AS",
  DISTINCT: "DISTINCT",
  ORDER: "ORDER",
  BY: "BY",
  ASC: "ASC",
  DESC: "DESC",
  LIMIT: "LIMIT",
  JOIN: "JOIN",
  INNER: "INNER",
  LEFT: "LEFT",
  ON: "ON",
  GROUP: "GROUP",
  HAVING: "HAVING",
};
