import type { CellValue, Relation } from "./database";

export type ExecutionOperation =
  | "FROM"
  | "JOIN"
  | "WHERE"
  | "GROUP_BY"
  | "HAVING"
  | "AGGREGATE"
  | "SELECT"
  | "DISTINCT"
  | "ORDER_BY"
  | "LIMIT"
  | "RESULT";

export interface SourceLocation {
  line: number;
  startColumn: number;
  endColumn: number;
}

export interface RowDecision {
  rowId: string;
  rowLabel: string;
  status: "kept" | "filtered" | "matched" | "unmatched" | "grouped";
  evaluation?: string;
  reason?: string;
}

export interface JoinLink {
  leftRowId: string;
  rightRowId: string | null;
  outputRowId: string;
  leftLabel: string;
  rightLabel: string | null;
  matched: boolean;
}

export interface GroupBucket {
  key: string;
  label: string;
  rowIds: string[];
  rowLabels: string[];
  aggregates?: Record<string, CellValue>;
}

export interface ExecutionMetadata {
  conditionText?: string;
  rowDecisions?: RowDecision[];
  projectedColumns?: string[];
  removedColumns?: string[];
  sortKeys?: { column: string; direction: "ASC" | "DESC" }[];
  limitCount?: number;
  distinctRemovedCount?: number;
  joinType?: "INNER" | "LEFT";
  joinCondition?: string;
  leftTable?: Relation;
  rightTable?: Relation;
  joinLinks?: JoinLink[];
  groups?: GroupBucket[];
  conceptualOrderNote?: string;
}

export interface ExecutionEvent {
  id: string;
  stepIndex: number;
  operation: ExecutionOperation;
  label: string;
  sourceLocation?: SourceLocation;
  input: Relation;
  output: Relation;
  explanation: string;
  developerSummary: string;
  metadata?: ExecutionMetadata;
}
