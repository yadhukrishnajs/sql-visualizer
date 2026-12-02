import { useCallback, useEffect, useState } from "react";
import type { Database, Relation } from "../types/database";
import type { ExecutionEvent } from "../types/execution";
import type { SelectQueryAst } from "../sql/ast/ast";
import { getTable } from "../database/database";
import { tableToRelation } from "../database/relation";

export interface QueryErrorInfo {
  message: string;
  line: number;
  column: number;
  endColumn?: number;
  suggestion?: string;
}

export interface ExecutionRunner {
  (
    sql: string,
    db: Database
  ): { ast?: SelectQueryAst; events: ExecutionEvent[]; error?: QueryErrorInfo };
}

export function useExecutionSession(
  db: Database,
  query: string,
  runQuery: ExecutionRunner
) {
  const [ast, setAst] = useState<SelectQueryAst | null>(null);
  const [events, setEvents] = useState<ExecutionEvent[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(-1);
  const [error, setError] = useState<QueryErrorInfo | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  const compileIfNeeded = useCallback((): ExecutionEvent[] | null => {
    const result = runQuery(query, db);
    if (result.error) {
      setAst(null);
      setError(result.error);
      setEvents([]);
      setCurrentStepIndex(-1);
      setIsAutoPlaying(false);
      return null;
    }
    setError(null);
    setAst(result.ast ?? null);
    setEvents(result.events);
    return result.events;
  }, [db, query, runQuery]);

  const runAll = useCallback(() => {
    const built = compileIfNeeded();
    if (!built || built.length === 0) return;
    setIsAutoPlaying(false);
    setCurrentStepIndex(built.length - 1);
  }, [compileIfNeeded]);

  const stepNext = useCallback(() => {
    if (events.length === 0 || currentStepIndex === -1) {
      const built = compileIfNeeded();
      if (built && built.length > 0) {
        setCurrentStepIndex(0);
      }
      return;
    }
    setCurrentStepIndex((prev) => Math.min(prev + 1, events.length - 1));
  }, [compileIfNeeded, currentStepIndex, events.length]);

  const stepPrevious = useCallback(() => {
    setIsAutoPlaying(false);
    setCurrentStepIndex((prev) => Math.max(prev - 1, -1));
  }, []);

  const selectStep = useCallback((index: number) => {
    setIsAutoPlaying(false);
    setCurrentStepIndex(index);
  }, []);

  const reset = useCallback(() => {
    setIsAutoPlaying(false);
    setAst(null);
    setEvents([]);
    setCurrentStepIndex(-1);
    setError(null);
  }, []);

  const toggleAutoPlay = useCallback(() => {
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      return;
    }

    if (events.length === 0 || currentStepIndex === -1) {
      const built = compileIfNeeded();
      if (!built || built.length === 0) return;
      setCurrentStepIndex(0);
      setIsAutoPlaying(true);
      return;
    }

    if (currentStepIndex >= events.length - 1) {
      setCurrentStepIndex(0);
    }
    setIsAutoPlaying(true);
  }, [compileIfNeeded, currentStepIndex, events.length, isAutoPlaying]);

  useEffect(() => {
    if (!isAutoPlaying) return;
    if (currentStepIndex >= events.length - 1) {
      setIsAutoPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setCurrentStepIndex((prev) => {
        if (prev >= events.length - 1) {
          setIsAutoPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [currentStepIndex, events.length, isAutoPlaying]);

  const activeEvent: ExecutionEvent | null =
    currentStepIndex >= 0 && currentStepIndex < events.length
      ? events[currentStepIndex]
      : null;

  const fallbackStudents = getTable(db, "students");
  const initialRelation: Relation | null = fallbackStudents
    ? tableToRelation(fallbackStudents)
    : null;

  return {
    ast,
    events,
    currentStepIndex,
    activeEvent,
    initialRelation,
    error,
    isAutoPlaying,
    runAll,
    stepNext,
    stepPrevious,
    selectStep,
    reset,
    toggleAutoPlay,
    clearError: () => setError(null),
  };
}
