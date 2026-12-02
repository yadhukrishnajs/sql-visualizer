import { SqlEngineError } from "../errors/sqlError";
import { KEYWORD_MAP, type Token, type TokenType } from "./tokens";

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let line = 1;
  let column = 1;

  const peek = (offset = 0): string => input[index + offset] ?? "";

  const advance = (): string => {
    const ch = input[index] ?? "";
    index += 1;
    if (ch === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return ch;
  };

  const pushToken = (
    type: TokenType,
    value: string,
    raw: string,
    startPos: number,
    startLine: number,
    startCol: number
  ) => {
    tokens.push({
      type,
      value,
      raw,
      position: startPos,
      line: startLine,
      column: startCol,
      endColumn: startCol + raw.length,
    });
  };

  while (index < input.length) {
    const ch = peek();

    // Whitespace
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance();
      continue;
    }

    // Single-line comment: -- ...
    if (ch === "-" && peek(1) === "-") {
      while (index < input.length && peek() !== "\n") {
        advance();
      }
      continue;
    }

    // Block comment: /* ... */
    if (ch === "/" && peek(1) === "*") {
      const startLine = line;
      const startCol = column;
      advance();
      advance();
      let closed = false;
      while (index < input.length) {
        if (peek() === "*" && peek(1) === "/") {
          advance();
          advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) {
        throw new SqlEngineError({
          phase: "LEXER",
          message: "Unterminated block comment.",
          line: startLine,
          column: startCol,
          endColumn: startCol + 2,
          suggestion: 'Close the comment with "*/".',
        });
      }
      continue;
    }

    const startPos = index;
    const startLine = line;
    const startCol = column;

    // Two-character comparison operators
    if (ch === "!" && peek(1) === "=") {
      advance();
      advance();
      pushToken("NOT_EQUALS", "!=", "!=", startPos, startLine, startCol);
      continue;
    }

    if (ch === "<" && peek(1) === ">") {
      advance();
      advance();
      pushToken("NOT_EQUALS", "<>", "<>", startPos, startLine, startCol);
      continue;
    }

    if (ch === ">" && peek(1) === "=") {
      advance();
      advance();
      pushToken("GREATER_EQUAL", ">=", ">=", startPos, startLine, startCol);
      continue;
    }

    if (ch === "<" && peek(1) === "=") {
      advance();
      advance();
      pushToken("LESS_EQUAL", "<=", "<=", startPos, startLine, startCol);
      continue;
    }

    // Single-character punctuation & operators
    const singleCharMap: Record<string, TokenType> = {
      "=": "EQUALS",
      ">": "GREATER_THAN",
      "<": "LESS_THAN",
      ",": "COMMA",
      ".": "DOT",
      ";": "SEMICOLON",
      "*": "ASTERISK",
      "(": "LPAREN",
      ")": "RPAREN",
    };

    if (ch in singleCharMap) {
      advance();
      pushToken(singleCharMap[ch], ch, ch, startPos, startLine, startCol);
      continue;
    }

    // String literal ('...')
    if (ch === "'") {
      advance();
      let strValue = "";
      let raw = "'";
      let closed = false;

      while (index < input.length) {
        const current = peek();
        if (current === "'") {
          if (peek(1) === "'") {
            // Escaped single quote ''
            advance();
            advance();
            strValue += "'";
            raw += "''";
            continue;
          }
          advance();
          raw += "'";
          closed = true;
          break;
        }
        if (current === "\n") {
          break;
        }
        strValue += current;
        raw += current;
        advance();
      }

      if (!closed) {
        throw new SqlEngineError({
          phase: "LEXER",
          message: "Unterminated string literal.",
          line: startLine,
          column: startCol,
          endColumn: startCol + raw.length,
          suggestion: "Add a closing single quote (').",
        });
      }

      pushToken("STRING", strValue, raw, startPos, startLine, startCol);
      continue;
    }

    // Number literal (integer or decimal)
    if (isDigit(ch)) {
      let raw = "";
      while (index < input.length && isDigit(peek())) {
        raw += advance();
      }
      if (peek() === "." && isDigit(peek(1))) {
        raw += advance();
        while (index < input.length && isDigit(peek())) {
          raw += advance();
        }
      }
      pushToken("NUMBER", raw, raw, startPos, startLine, startCol);
      continue;
    }

    // Identifier or Keyword
    if (isIdentStart(ch)) {
      let raw = "";
      while (index < input.length && isIdentPart(peek())) {
        raw += advance();
      }
      const upper = raw.toUpperCase();
      const keywordType = KEYWORD_MAP[upper];
      if (keywordType) {
        pushToken(keywordType, upper, raw, startPos, startLine, startCol);
      } else {
        pushToken("IDENTIFIER", raw, raw, startPos, startLine, startCol);
      }
      continue;
    }

    throw new SqlEngineError({
      phase: "LEXER",
      message: `Unexpected character "${ch}" at line ${startLine}, column ${startCol}.`,
      line: startLine,
      column: startCol,
      endColumn: startCol + 1,
      suggestion: "Remove or replace the invalid character.",
    });
  }

  tokens.push({
    type: "EOF",
    value: "",
    raw: "",
    position: index,
    line,
    column,
    endColumn: column,
  });

  return tokens;
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isIdentStart(ch: string): boolean {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_"
  );
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}
