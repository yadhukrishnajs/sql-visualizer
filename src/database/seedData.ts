import type { Database } from "../types/database";
import { createDatabase } from "./database";
import { createTable } from "./table";

export function createSeedDatabase(): Database {
  const courses = createTable(
    "courses",
    [
      { name: "id", type: "number", isPrimaryKey: true },
      { name: "name", type: "string" },
      { name: "credits", type: "number" },
      { name: "instructor", type: "string" },
    ],
    [
      { id: 10, name: "CSE", credits: 4, instructor: "Dr. Rao" },
      { id: 20, name: "ECE", credits: 4, instructor: "Prof. Nair" },
      { id: 30, name: "MECH", credits: 3, instructor: "Dr. Verma" },
      { id: 40, name: "AI & ML", credits: 4, instructor: "Dr. Sen" },
    ]
  );

  const students = createTable(
    "students",
    [
      { name: "id", type: "number", isPrimaryKey: true },
      { name: "name", type: "string" },
      { name: "age", type: "number" },
      { name: "department", type: "string" },
      {
        name: "course_id",
        type: "number",
        isForeignKey: { table: "courses", column: "id" },
      },
    ],
    [
      { id: 1, name: "Arun", age: 22, department: "CSE", course_id: 10 },
      { id: 2, name: "Ravi", age: 18, department: "ECE", course_id: 20 },
      { id: 3, name: "John", age: 24, department: "CSE", course_id: 10 },
      { id: 4, name: "Maya", age: 21, department: "MECH", course_id: 30 },
      { id: 5, name: "Priya", age: 19, department: "ECE", course_id: 20 },
      { id: 6, name: "Kabir", age: 23, department: "CSE", course_id: null },
    ]
  );

  return createDatabase("university", [students, courses]);
}
