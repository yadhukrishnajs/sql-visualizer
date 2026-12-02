import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../app/App";

vi.mock("@monaco-editor/react", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange?: (val: string) => void;
  }) => (
    <textarea
      aria-label="SQL Editor Input"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
}));

describe("SQL Visualizer End-to-End Integration", () => {
  it("renders initial database tables, examples bar, timeline, and explanation panel", () => {
    render(<App />);
    expect(screen.getByText("SQL Visualizer")).toBeInTheDocument();
    expect(screen.getByText("students")).toBeInTheDocument();
    expect(screen.getByText("courses")).toBeInTheDocument();
    expect(screen.getByText("What's happening?")).toBeInTheDocument();
    expect(screen.getByText("Execution Timeline")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aggregation" })).toBeInTheDocument();
  });

  it("steps forward and backward through default SELECT FROM WHERE query", async () => {
    const user = userEvent.setup();
    render(<App />);

    const stepBtn = screen.getByRole("button", { name: /next step/i });
    const prevBtn = screen.getByRole("button", { name: /previous step/i });
    const resetBtn = screen.getByRole("button", { name: /reset/i });

    await user.click(stepBtn); // FROM
    expect(screen.getByText("Step 1 / 4")).toBeInTheDocument();

    await user.click(stepBtn); // WHERE
    expect(screen.getByText("Step 2 / 4")).toBeInTheDocument();
    expect(screen.getByText("22 > 20 → true")).toBeInTheDocument();
    expect(screen.getByText("18 > 20 → false")).toBeInTheDocument();

    await user.click(stepBtn); // SELECT
    expect(screen.getByText("Step 3 / 4")).toBeInTheDocument();
    expect(screen.queryByText("Ravi")).not.toBeInTheDocument();
    expect(screen.getByText("Arun")).toBeInTheDocument();

    await user.click(prevBtn); // Back to WHERE
    expect(screen.getByText("Step 2 / 4")).toBeInTheDocument();
    expect(screen.getByText("Ravi")).toBeInTheDocument();

    await user.click(resetBtn);
    expect(screen.getByText("Initial Schema")).toBeInTheDocument();
  });

  it("runs Join and Aggregation examples and inspects Parsed AST", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Join" }));
    await user.click(screen.getByRole("button", { name: /next step/i })); // FROM
    await user.click(screen.getByRole("button", { name: /next step/i })); // JOIN
    expect(screen.getByText(/INNER JOIN ON students\.course_id = courses\.id/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Aggregation" }));
    await user.click(screen.getByRole("button", { name: /^run$/i }));
    expect(screen.getByText("CSE")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /parsed ast/i }));
    expect(screen.getByText("SelectQuery AST")).toBeInTheDocument();
  });

  it("displays helpful parser error and keyword suggestion for typos", async () => {
    const user = userEvent.setup();
    render(<App />);

    const editor = screen.getByLabelText("SQL Editor Input");
    await user.clear(editor);
    await user.type(editor, "SELECT name\nFORM students;");
    await user.click(screen.getByRole("button", { name: /^run$/i }));

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText('Did you mean "FROM"?')).toBeInTheDocument();
  });

  it("toggles Learning Mode", async () => {
    const user = userEvent.setup();
    render(<App />);

    const toggle = screen.getByRole("button", { name: /learning mode: on/i });
    await user.click(toggle);
    expect(screen.getByRole("button", { name: /learning mode: off/i })).toBeInTheDocument();
    expect(screen.getByText("Execution Trace")).toBeInTheDocument();
  });
});
