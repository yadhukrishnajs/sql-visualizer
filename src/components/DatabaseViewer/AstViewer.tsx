import type { SelectQueryAst } from "../../sql/ast/ast";

interface AstViewerProps {
  ast: SelectQueryAst | null;
}

export function AstViewer({ ast }: AstViewerProps) {
  if (!ast) {
    return (
      <div className="visualizer-body">
        <div className="ast-empty">
          Run or step through a valid SQL query to inspect its parsed Abstract Syntax Tree (AST).
        </div>
      </div>
    );
  }

  return (
    <div className="visualizer-body">
      <section className="relation-card" aria-label="Abstract Syntax Tree">
        <header className="relation-card-header">
          <span className="relation-name">SelectQuery AST</span>
          <span className="relation-meta">Preserves source line & column locations</span>
        </header>
        <pre className="ast-pre mono">{JSON.stringify(ast, null, 2)}</pre>
      </section>
    </div>
  );
}
