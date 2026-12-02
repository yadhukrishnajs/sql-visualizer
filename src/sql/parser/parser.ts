import type { SourceLocation } from "../../types/execution";
import type {
  AggregateCallNode,
  AggregateFunctionName,
  ColumnRefNode,
  ComparisonNode,
  ComparisonOperator,
  ExpressionNode,
  FromClauseNode,
  GroupByClauseNode,
  HavingClauseNode,
  JoinClauseNode,
  LimitClauseNode,
  OrderByClauseNode,
  OrderByItemNode,
  SelectItemNode,
  SelectQueryAst,
  WhereClauseNode,
} from "../ast/ast";
import { SqlEngineError, suggestKeyword } from "../errors/sqlError";
import { tokenize } from "../lexer/lexer";
import type { Token, TokenType } from "../lexer/tokens";

const AGGREGATE_FUNCTIONS = new Set<AggregateFunctionName>([
  "COUNT",
  "SUM",
  "AVG",
  "MIN",
  "MAX",
]);

export function parseSql(sql: string): SelectQueryAst {
  const tokens = tokenize(sql);
  const parser = new SqlParser(tokens);
  return parser.parseQuery();
}

class SqlParser {
  private readonly tokens: Token[];
  private cursor = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parseQuery(): SelectQueryAst {
    if (this.current().type === "EOF") {
      throw new SqlEngineError({
        phase: "PARSER",
        message: "Query is empty. Write a SELECT statement to execute.",
        line: 1,
        column: 1,
        endColumn: 2,
      });
    }

    const selectToken = this.expect("SELECT", 'Expected "SELECT" at the start of the query.');
    const distinct = this.match("DISTINCT");
    const columns = this.parseSelectItems();
    const lastSelectToken = this.previous();

    const selectLocation: SourceLocation = {
      line: selectToken.line,
      startColumn: selectToken.column,
      endColumn:
        lastSelectToken.line === selectToken.line
          ? lastSelectToken.endColumn
          : selectToken.endColumn,
    };

    const from = this.parseFromClause();
    const joins = this.parseJoinClauses();
    const where = this.check("WHERE") ? this.parseWhereClause() : undefined;
    const groupBy = this.check("GROUP") ? this.parseGroupByClause() : undefined;
    const having = this.check("HAVING") ? this.parseHavingClause() : undefined;
    const orderBy = this.check("ORDER") ? this.parseOrderByClause() : undefined;
    const limit = this.check("LIMIT") ? this.parseLimitClause() : undefined;

    if (this.check("SEMICOLON")) {
      this.advance();
    }

    if (!this.check("EOF")) {
      const unexpected = this.current();
      throw new SqlEngineError({
        phase: "PARSER",
        message: `Unexpected token "${unexpected.raw || unexpected.value}" at line ${unexpected.line}, column ${unexpected.column}.`,
        line: unexpected.line,
        column: unexpected.column,
        endColumn: unexpected.endColumn,
        suggestion: suggestKeyword(unexpected.value),
      });
    }

    const endToken = this.previous();

    return {
      type: "SelectQuery",
      distinct,
      columns,
      selectLocation,
      from,
      joins,
      where,
      groupBy,
      having,
      orderBy,
      limit,
      location: {
        line: selectToken.line,
        startColumn: selectToken.column,
        endColumn:
          endToken.line === selectToken.line
            ? endToken.endColumn
            : selectToken.endColumn,
      },
    };
  }

  private parseSelectItems(): SelectItemNode[] {
    const items: SelectItemNode[] = [];
    items.push(this.parseSelectItem());

    while (this.match("COMMA")) {
      items.push(this.parseSelectItem());
    }

    return items;
  }

  private parseSelectItem(): SelectItemNode {
    const token = this.current();

    if (this.match("ASTERISK")) {
      return {
        type: "WildcardSelect",
        location: tokenToLocation(token),
      };
    }

    if (this.isAggregateCallAhead()) {
      const agg = this.parseAggregateCall();
      const alias = this.parseOptionalAlias();
      return {
        type: "ExpressionSelect",
        expression: agg,
        alias,
        location: mergeLocations(agg.location, tokenToLocation(this.previous())),
      };
    }

    if (this.check("IDENTIFIER")) {
      const firstIdent = this.advance();
      if (this.match("DOT") && this.match("ASTERISK")) {
        return {
          type: "WildcardSelect",
          table: firstIdent.value,
          location: mergeLocations(
            tokenToLocation(firstIdent),
            tokenToLocation(this.previous())
          ),
        };
      }

      // Rewind if dot wasn't followed by '*'
      if (this.previous().type === "DOT") {
        this.cursor -= 2;
      } else {
        this.cursor -= 1;
      }

      const colRef = this.parseColumnRef();
      const alias = this.parseOptionalAlias();
      return {
        type: "ExpressionSelect",
        expression: colRef,
        alias,
        location: mergeLocations(colRef.location, tokenToLocation(this.previous())),
      };
    }

    throw new SqlEngineError({
      phase: "PARSER",
      message: `Unexpected token "${token.raw || token.type}" at line ${token.line}, column ${token.column}. Expected a column name or "*".`,
      line: token.line,
      column: token.column,
      endColumn: token.endColumn,
      suggestion: suggestKeyword(token.value),
    });
  }

  private parseOptionalAlias(): string | undefined {
    if (this.match("AS")) {
      const aliasTok = this.expect("IDENTIFIER", "Expected an alias name after AS.");
      return aliasTok.value;
    }
    return undefined;
  }

  private parseFromClause(): FromClauseNode {
    const fromToken = this.expect(
      "FROM",
      'Expected "FROM" clause after SELECT columns.'
    );
    const tableToken = this.expect("IDENTIFIER", "Expected a table name after FROM.");
    let alias: string | undefined;

    if (this.match("AS")) {
      alias = this.expect("IDENTIFIER", "Expected table alias after AS.").value;
    } else if (this.check("IDENTIFIER")) {
      alias = this.advance().value;
    }

    const endToken = this.previous();
    return {
      type: "FromClause",
      tableName: tableToken.value,
      alias,
      location: {
        line: fromToken.line,
        startColumn: fromToken.column,
        endColumn:
          endToken.line === fromToken.line
            ? endToken.endColumn
            : tableToken.endColumn,
      },
    };
  }

  private parseJoinClauses(): JoinClauseNode[] {
    const joins: JoinClauseNode[] = [];

    while (this.check("JOIN") || this.check("INNER") || this.check("LEFT")) {
      const startToken = this.current();
      let joinType: "INNER" | "LEFT" = "INNER";

      if (this.match("INNER")) {
        this.expect("JOIN", 'Expected "JOIN" after "INNER".');
      } else if (this.match("LEFT")) {
        joinType = "LEFT";
        this.expect("JOIN", 'Expected "JOIN" after "LEFT".');
      } else {
        this.expect("JOIN", 'Expected "JOIN".');
      }

      const tableToken = this.expect("IDENTIFIER", "Expected a table name after JOIN.");
      let alias: string | undefined;
      if (this.match("AS")) {
        alias = this.expect("IDENTIFIER", "Expected table alias after AS.").value;
      } else if (this.check("IDENTIFIER")) {
        alias = this.advance().value;
      }

      this.expect("ON", 'Expected "ON" condition for JOIN.');
      const condition = this.parseExpression();
      if (condition.type !== "Comparison") {
        throw new SqlEngineError({
          phase: "PARSER",
          message: "JOIN ON clause must be a comparison (e.g. students.course_id = courses.id).",
          line: condition.location.line,
          column: condition.location.startColumn,
          endColumn: condition.location.endColumn,
        });
      }

      const endToken = this.previous();
      joins.push({
        type: "JoinClause",
        joinType,
        tableName: tableToken.value,
        alias,
        on: condition as ComparisonNode,
        location: {
          line: startToken.line,
          startColumn: startToken.column,
          endColumn:
            endToken.line === startToken.line
              ? endToken.endColumn
              : tableToken.endColumn,
        },
      });
    }

    return joins;
  }

  private parseWhereClause(): WhereClauseNode {
    const whereToken = this.expect("WHERE", 'Expected "WHERE".');
    const condition = this.parseExpression();
    const endToken = this.previous();

    return {
      type: "WhereClause",
      condition,
      location: {
        line: whereToken.line,
        startColumn: whereToken.column,
        endColumn:
          endToken.line === whereToken.line
            ? endToken.endColumn
            : whereToken.endColumn,
      },
    };
  }

  private parseGroupByClause(): GroupByClauseNode {
    const groupToken = this.expect("GROUP", 'Expected "GROUP".');
    this.expect("BY", 'Expected "BY" after "GROUP".');

    const columns: ColumnRefNode[] = [this.parseColumnRef()];
    while (this.match("COMMA")) {
      columns.push(this.parseColumnRef());
    }

    const endToken = this.previous();
    return {
      type: "GroupByClause",
      columns,
      location: {
        line: groupToken.line,
        startColumn: groupToken.column,
        endColumn:
          endToken.line === groupToken.line
            ? endToken.endColumn
            : groupToken.endColumn,
      },
    };
  }

  private parseHavingClause(): HavingClauseNode {
    const havingToken = this.expect("HAVING", 'Expected "HAVING".');
    const condition = this.parseExpression();
    const endToken = this.previous();

    return {
      type: "HavingClause",
      condition,
      location: {
        line: havingToken.line,
        startColumn: havingToken.column,
        endColumn:
          endToken.line === havingToken.line
            ? endToken.endColumn
            : havingToken.endColumn,
      },
    };
  }

  private parseOrderByClause(): OrderByClauseNode {
    const orderToken = this.expect("ORDER", 'Expected "ORDER".');
    this.expect("BY", 'Expected "BY" after "ORDER".');

    const items: OrderByItemNode[] = [this.parseOrderByItem()];
    while (this.match("COMMA")) {
      items.push(this.parseOrderByItem());
    }

    const endToken = this.previous();
    return {
      type: "OrderByClause",
      items,
      location: {
        line: orderToken.line,
        startColumn: orderToken.column,
        endColumn:
          endToken.line === orderToken.line
            ? endToken.endColumn
            : orderToken.endColumn,
      },
    };
  }

  private parseOrderByItem(): OrderByItemNode {
    const expression = this.isAggregateCallAhead()
      ? this.parseAggregateCall()
      : this.parseColumnRef();

    let direction: "ASC" | "DESC" = "ASC";
    if (this.match("ASC")) {
      direction = "ASC";
    } else if (this.match("DESC")) {
      direction = "DESC";
    }

    return {
      expression,
      direction,
      location: mergeLocations(
        expression.location,
        tokenToLocation(this.previous())
      ),
    };
  }

  private parseLimitClause(): LimitClauseNode {
    const limitToken = this.expect("LIMIT", 'Expected "LIMIT".');
    const countToken = this.expect(
      "NUMBER",
      "Expected a non-negative integer after LIMIT."
    );
    const parsed = Number(countToken.value);

    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new SqlEngineError({
        phase: "PARSER",
        message: `Invalid LIMIT value "${countToken.raw}". Expected a non-negative integer.`,
        line: countToken.line,
        column: countToken.column,
        endColumn: countToken.endColumn,
      });
    }

    return {
      type: "LimitClause",
      count: parsed,
      location: {
        line: limitToken.line,
        startColumn: limitToken.column,
        endColumn:
          countToken.line === limitToken.line
            ? countToken.endColumn
            : limitToken.endColumn,
      },
    };
  }

  private parseExpression(): ExpressionNode {
    return this.parseOr();
  }

  private parseOr(): ExpressionNode {
    let left = this.parseAnd();

    while (this.match("OR")) {
      const right = this.parseAnd();
      left = {
        type: "LogicalBinary",
        operator: "OR",
        left,
        right,
        location: mergeLocations(left.location, right.location),
      };
    }

    return left;
  }

  private parseAnd(): ExpressionNode {
    let left = this.parseNot();

    while (this.match("AND")) {
      const right = this.parseNot();
      left = {
        type: "LogicalBinary",
        operator: "AND",
        left,
        right,
        location: mergeLocations(left.location, right.location),
      };
    }

    return left;
  }

  private parseNot(): ExpressionNode {
    if (this.match("NOT")) {
      const notToken = this.previous();
      const expr = this.parseNot();
      return {
        type: "LogicalNot",
        expr,
        location: mergeLocations(tokenToLocation(notToken), expr.location),
      };
    }

    return this.parseComparison();
  }

  private parseComparison(): ExpressionNode {
    if (this.match("LPAREN")) {
      const inner = this.parseExpression();
      this.expect("RPAREN", 'Expected closing ")".');
      return inner;
    }

    const left = this.parsePrimary();

    if (this.match("IS")) {
      const negated = this.match("NOT");
      const nullTok = this.expect("NULL", 'Expected "NULL" after IS.');
      return {
        type: "IsNull",
        expr: left,
        negated,
        location: mergeLocations(left.location, tokenToLocation(nullTok)),
      };
    }

    const opMap: Partial<Record<TokenType, ComparisonOperator>> = {
      EQUALS: "=",
      NOT_EQUALS: "!=",
      GREATER_THAN: ">",
      LESS_THAN: "<",
      GREATER_EQUAL: ">=",
      LESS_EQUAL: "<=",
    };

    const currentType = this.current().type;
    const operator = opMap[currentType];
    if (operator) {
      this.advance();
      const right = this.parsePrimary();
      return {
        type: "Comparison",
        operator,
        left,
        right,
        location: mergeLocations(left.location, right.location),
      };
    }

    return left;
  }

  private parsePrimary(): ExpressionNode {
    const token = this.current();

    if (this.match("NUMBER")) {
      return {
        type: "Literal",
        valueType: "number",
        value: Number(token.value),
        location: tokenToLocation(token),
      };
    }

    if (this.match("STRING")) {
      return {
        type: "Literal",
        valueType: "string",
        value: token.value,
        location: tokenToLocation(token),
      };
    }

    if (this.match("NULL")) {
      return {
        type: "Literal",
        valueType: "null",
        value: null,
        location: tokenToLocation(token),
      };
    }

    if (this.isAggregateCallAhead()) {
      return this.parseAggregateCall();
    }

    if (this.check("IDENTIFIER")) {
      return this.parseColumnRef();
    }

    throw new SqlEngineError({
      phase: "PARSER",
      message: `Unexpected token "${token.raw || token.type}" at line ${token.line}, column ${token.column}. Expected an expression.`,
      line: token.line,
      column: token.column,
      endColumn: token.endColumn,
      suggestion: suggestKeyword(token.value),
    });
  }

  private parseColumnRef(): ColumnRefNode {
    const first = this.expect("IDENTIFIER", "Expected a column name.");
    if (this.match("DOT")) {
      const col = this.expect(
        "IDENTIFIER",
        `Expected column name after "${first.value}.".`
      );
      return {
        type: "ColumnRef",
        table: first.value,
        column: col.value,
        location: mergeLocations(tokenToLocation(first), tokenToLocation(col)),
      };
    }

    return {
      type: "ColumnRef",
      column: first.value,
      location: tokenToLocation(first),
    };
  }

  private parseAggregateCall(): AggregateCallNode {
    const fnToken = this.advance();
    const fnName = fnToken.value.toUpperCase() as AggregateFunctionName;
    this.expect("LPAREN", `Expected "(" after ${fnName}.`);

    let arg: AggregateCallNode["arg"];
    if (this.match("ASTERISK")) {
      const starTok = this.previous();
      if (fnName !== "COUNT") {
        throw new SqlEngineError({
          phase: "PARSER",
          message: `${fnName}(*) is not valid; specify a column name instead.`,
          line: starTok.line,
          column: starTok.column,
          endColumn: starTok.endColumn,
        });
      }
      arg = { type: "Wildcard", location: tokenToLocation(starTok) };
    } else {
      arg = this.parseColumnRef();
    }

    const closeParen = this.expect("RPAREN", `Expected ")" after ${fnName} argument.`);

    return {
      type: "AggregateCall",
      fn: fnName,
      arg,
      location: mergeLocations(tokenToLocation(fnToken), tokenToLocation(closeParen)),
    };
  }

  private isAggregateCallAhead(): boolean {
    const curr = this.current();
    const next = this.tokens[this.cursor + 1];
    return (
      curr.type === "IDENTIFIER" &&
      AGGREGATE_FUNCTIONS.has(curr.value.toUpperCase() as AggregateFunctionName) &&
      next?.type === "LPAREN"
    );
  }

  private current(): Token {
    return this.tokens[this.cursor] ?? this.tokens[this.tokens.length - 1];
  }

  private previous(): Token {
    return this.tokens[Math.max(0, this.cursor - 1)];
  }

  private check(type: TokenType): boolean {
    return this.current().type === type;
  }

  private advance(): Token {
    const tok = this.current();
    if (tok.type !== "EOF") {
      this.cursor += 1;
    }
    return tok;
  }

  private match(type: TokenType): boolean {
    if (this.check(type)) {
      this.advance();
      return true;
    }
    return false;
  }

  private expect(type: TokenType, message: string): Token {
    const tok = this.current();
    if (tok.type === type) {
      return this.advance();
    }

    const foundLabel = tok.type === "EOF" ? "end of input" : `"${tok.raw || tok.value}"`;
    const suggestion = tok.type === "IDENTIFIER" ? suggestKeyword(tok.value) : undefined;

    throw new SqlEngineError({
      phase: "PARSER",
      message: `${message} Found ${foundLabel} at line ${tok.line}, column ${tok.column}.`,
      line: tok.line,
      column: tok.column,
      endColumn: Math.max(tok.endColumn, tok.column + 1),
      suggestion,
    });
  }
}

function tokenToLocation(token: Token): SourceLocation {
  return {
    line: token.line,
    startColumn: token.column,
    endColumn: token.endColumn,
  };
}

function mergeLocations(start: SourceLocation, end: SourceLocation): SourceLocation {
  return {
    line: start.line,
    startColumn: start.startColumn,
    endColumn: end.line === start.line ? end.endColumn : start.endColumn,
  };
}
