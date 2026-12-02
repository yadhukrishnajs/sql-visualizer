import { motion } from "framer-motion";
import { Table2 } from "lucide-react";
import type { Relation } from "../../types/database";
import type { RowDecision } from "../../types/execution";

interface RelationTableProps {
  relation: Relation;
  rowDecisions?: RowDecision[];
  projectedColumns?: string[];
  badgeText?: string;
}

export function RelationTable({
  relation,
  rowDecisions,
  projectedColumns,
  badgeText,
}: RelationTableProps) {
  const decisionMap = new Map<string, RowDecision>();
  if (rowDecisions) {
    for (const d of rowDecisions) {
      decisionMap.set(d.rowId, d);
    }
  }

  const showDecisionColumn = Boolean(rowDecisions && rowDecisions.length > 0);
  const projectedSet = projectedColumns ? new Set(projectedColumns) : null;

  return (
    <section className="relation-card" aria-label={`Relation ${relation.name}`}>
      <header className="relation-card-header">
        <div className="relation-name">
          <Table2 size={15} aria-hidden="true" />
          <span>{relation.name}</span>
          {badgeText && <span className="relation-badge">{badgeText}</span>}
        </div>
        <span className="relation-meta">
          {relation.rows.length} {relation.rows.length === 1 ? "row" : "rows"} ·{" "}
          {relation.columns.length} {relation.columns.length === 1 ? "column" : "columns"}
        </span>
      </header>
      <div className="relation-table-wrap">
        <table className="relation-table">
          <thead>
            <tr>
              {relation.columns.map((column) => {
                const isProjected = projectedSet ? projectedSet.has(column.name) : false;
                return (
                  <th
                    key={column.name}
                    scope="col"
                    className={isProjected ? "col-projected" : ""}
                  >
                    <span>{column.name}</span>
                    {column.isPrimaryKey && (
                      <span className="key-badge key-badge-pk" title="Primary Key">
                        PK
                      </span>
                    )}
                    {column.isForeignKey && (
                      <span
                        className="key-badge key-badge-fk"
                        title={`Foreign Key → ${column.isForeignKey.table}.${column.isForeignKey.column}`}
                      >
                        FK
                      </span>
                    )}
                  </th>
                );
              })}
              {showDecisionColumn && (
                <th scope="col" className="decision-col-header">
                  status
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {relation.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={relation.columns.length + (showDecisionColumn ? 1 : 0)}
                  className="empty-relation-cell"
                >
                  0 rows in relation
                </td>
              </tr>
            ) : (
              relation.rows.map((row) => {
                const decision = decisionMap.get(row.id);
                const statusClass = decision ? `row-status-${decision.status}` : "";

                return (
                  <motion.tr
                    key={row.id}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{
                      opacity: decision?.status === "filtered" ? 0.52 : 1,
                      y: 0,
                    }}
                    transition={{ duration: 0.2 }}
                    className={statusClass}
                  >
                    {relation.columns.map((column) => {
                      const cell = row.values[column.name];
                      const isProjected = projectedSet
                        ? projectedSet.has(column.name)
                        : false;
                      return (
                        <td
                          key={column.name}
                          className={isProjected ? "col-projected" : ""}
                        >
                          {cell === null || cell === undefined ? (
                            <span className="null-pill">NULL</span>
                          ) : (
                            String(cell)
                          )}
                        </td>
                      );
                    })}
                    {showDecisionColumn && (
                      <td className="decision-col-cell">
                        {decision && (
                          <span className={`status-tag status-tag-${decision.status}`}>
                            {decision.reason ?? decision.status}
                          </span>
                        )}
                      </td>
                    )}
                  </motion.tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
