import type { SourceLocation } from "../../types/execution";

export type AggregateFunctionName = "COUNT" | "SUM" | "AVG" | "MIN" | "MAX";

export type ComparisonOperator = "=" | "!=" | ">" | "<" | ">=" | "<=";

export interface ColumnRefNode {
  type: "ColumnRef";
  table?: string;
  column: string;
  location: SourceLocation;
}

export interface LiteralNode {
  type: "Literal";
  valueType: "number" | "string" | "null";
  value: number | string | null;
  location: SourceLocation;
}

export interface AggregateCallNode {
  type: "AggregateCall";
  fn: AggregateFunctionName;
  arg: ColumnRefNode | { type: "Wildcard"; location: SourceLocation };
  location: SourceLocation;
}

export interface ComparisonNode {
  type: "Comparison";
  operator: ComparisonOperator;
  left: ExpressionNode;
  right: ExpressionNode;
  location: SourceLocation;
}

export interface IsNullNode {
  type: "IsNull";
  expr: ExpressionNode;
  negated: boolean;
  location: SourceLocation;
}

export interface LogicalBinaryNode {
  type: "LogicalBinary";
  operator: "AND" | "OR";
  left: ExpressionNode;
  right: ExpressionNode;
  location: SourceLocation;
}

export interface LogicalNotNode {
  type: "LogicalNot";
  expr: ExpressionNode;
  location: SourceLocation;
}

export type ExpressionNode =
  | ColumnRefNode
  | LiteralNode
  | AggregateCallNode
  | ComparisonNode
  | IsNullNode
  | LogicalBinaryNode
  | LogicalNotNode;

export type SelectItemNode =
  | {
      type: "WildcardSelect";
      table?: string;
      location: SourceLocation;
    }
  | {
      type: "ExpressionSelect";
      expression: ColumnRefNode | AggregateCallNode;
      alias?: string;
      location: SourceLocation;
    };

export interface FromClauseNode {
  type: "FromClause";
  tableName: string;
  alias?: string;
  location: SourceLocation;
}

export interface JoinClauseNode {
  type: "JoinClause";
  joinType: "INNER" | "LEFT";
  tableName: string;
  alias?: string;
  on: ComparisonNode;
  location: SourceLocation;
}

export interface WhereClauseNode {
  type: "WhereClause";
  condition: ExpressionNode;
  location: SourceLocation;
}

export interface GroupByClauseNode {
  type: "GroupByClause";
  columns: ColumnRefNode[];
  location: SourceLocation;
}

export interface HavingClauseNode {
  type: "HavingClause";
  condition: ExpressionNode;
  location: SourceLocation;
}

export interface OrderByItemNode {
  expression: ColumnRefNode | AggregateCallNode;
  direction: "ASC" | "DESC";
  location: SourceLocation;
}

export interface OrderByClauseNode {
  type: "OrderByClause";
  items: OrderByItemNode[];
  location: SourceLocation;
}

export interface LimitClauseNode {
  type: "LimitClause";
  count: number;
  location: SourceLocation;
}

export interface SelectQueryAst {
  type: "SelectQuery";
  distinct: boolean;
  columns: SelectItemNode[];
  selectLocation: SourceLocation;
  from: FromClauseNode;
  joins: JoinClauseNode[];
  where?: WhereClauseNode;
  groupBy?: GroupByClauseNode;
  having?: HavingClauseNode;
  orderBy?: OrderByClauseNode;
  limit?: LimitClauseNode;
  location: SourceLocation;
}
