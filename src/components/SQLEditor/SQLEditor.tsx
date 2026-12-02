import { useEffect, useRef } from "react";
import Editor, { type Monaco, type OnMount } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import type { SourceLocation } from "../../types/execution";
import type { QueryErrorInfo } from "../../state/useExecutionSession";

interface SQLEditorProps {
  value: string;
  onChange: (value: string) => void;
  theme: "dark" | "light";
  activeLocation?: SourceLocation;
  error?: QueryErrorInfo | null;
}

export function SQLEditor({
  value,
  onChange,
  theme,
  activeLocation,
  error,
}: SQLEditorProps) {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const decorationsRef = useRef<string[]>([]);

  const handleMount: OnMount = (editorInstance, monacoInstance) => {
    editorRef.current = editorInstance;
    monacoRef.current = monacoInstance;
  };

  useEffect(() => {
    const editorInstance = editorRef.current;
    const monacoInstance = monacoRef.current;
    if (!editorInstance || !monacoInstance) return;

    const model = editorInstance.getModel();
    if (!model) return;

    if (!activeLocation) {
      decorationsRef.current = editorInstance.deltaDecorations(
        decorationsRef.current,
        []
      );
      return;
    }

    const lineNumber = Math.min(Math.max(1, activeLocation.line), model.getLineCount());
    const maxCol = model.getLineMaxColumn(lineNumber);
    const startCol = Math.min(Math.max(1, activeLocation.startColumn), maxCol);
    const endCol = Math.min(Math.max(startCol + 1, activeLocation.endColumn), maxCol);

    decorationsRef.current = editorInstance.deltaDecorations(
      decorationsRef.current,
      [
        {
          range: new monacoInstance.Range(lineNumber, 1, lineNumber, 1),
          options: {
            isWholeLine: true,
            className: "monaco-active-line",
            glyphMarginClassName: "monaco-active-glyph",
          },
        },
        {
          range: new monacoInstance.Range(lineNumber, startCol, lineNumber, endCol),
          options: {
            inlineClassName: "monaco-active-range",
          },
        },
      ]
    );

    editorInstance.revealLineInCenterIfOutsideViewport(lineNumber);
  }, [activeLocation]);

  useEffect(() => {
    const editorInstance = editorRef.current;
    const monacoInstance = monacoRef.current;
    if (!editorInstance || !monacoInstance) return;

    const model = editorInstance.getModel();
    if (!model) return;

    if (!error) {
      monacoInstance.editor.setModelMarkers(model, "sql-visualizer", []);
      return;
    }

    const line = Math.min(Math.max(1, error.line), model.getLineCount());
    const maxCol = model.getLineMaxColumn(line);
    const startColumn = Math.min(Math.max(1, error.column), maxCol);
    const endColumn = Math.min(
      Math.max(startColumn + 1, error.endColumn ?? startColumn + 1),
      maxCol
    );

    monacoInstance.editor.setModelMarkers(model, "sql-visualizer", [
      {
        startLineNumber: line,
        startColumn,
        endLineNumber: line,
        endColumn,
        message: error.suggestion ? `${error.message} ${error.suggestion}` : error.message,
        severity: monacoInstance.MarkerSeverity.Error,
      },
    ]);
  }, [error]);

  return (
    <div className="editor-container" data-testid="sql-editor">
      <Editor
        height="100%"
        defaultLanguage="sql"
        language="sql"
        theme={theme === "dark" ? "vs-dark" : "light"}
        value={value}
        onChange={(nextValue) => onChange(nextValue ?? "")}
        onMount={handleMount}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
          lineNumbers: "on",
          glyphMargin: true,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 12, bottom: 12 },
          renderLineHighlight: "line",
          tabSize: 2,
          wordWrap: "on",
        }}
      />
    </div>
  );
}
