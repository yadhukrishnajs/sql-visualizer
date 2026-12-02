export interface ExampleQuery {
  id: string;
  category: string;
  title: string;
  sql: string;
}

export const EXAMPLE_QUERIES: ExampleQuery[] = [
  {
    id: "beginner",
    category: "Beginner",
    title: "Select all students",
    sql: `SELECT *
FROM students;`,
  },
  {
    id: "filtering",
    category: "Filtering",
    title: "Filter by age",
    sql: `SELECT name
FROM students
WHERE age > 20;`,
  },
  {
    id: "multi-condition",
    category: "Multiple conditions",
    title: "Age & department",
    sql: `SELECT name, age
FROM students
WHERE age > 20 AND department = 'CSE';`,
  },
  {
    id: "sorting",
    category: "Sorting",
    title: "Order by age DESC",
    sql: `SELECT name, age
FROM students
ORDER BY age DESC;`,
  },
  {
    id: "limit",
    category: "Limit",
    title: "Top 2 rows",
    sql: `SELECT name
FROM students
LIMIT 2;`,
  },
  {
    id: "distinct",
    category: "Distinct",
    title: "Unique departments",
    sql: `SELECT DISTINCT department
FROM students;`,
  },
  {
    id: "join",
    category: "Join",
    title: "Students & courses",
    sql: `SELECT students.name, courses.name
FROM students
JOIN courses
ON students.course_id = courses.id;`,
  },
  {
    id: "left-join",
    category: "Left Join",
    title: "Include unassigned",
    sql: `SELECT students.name, courses.name
FROM students
LEFT JOIN courses
ON students.course_id = courses.id;`,
  },
  {
    id: "aggregation",
    category: "Aggregation",
    title: "Group by department",
    sql: `SELECT department, COUNT(*)
FROM students
GROUP BY department;`,
  },
  {
    id: "having",
    category: "Having",
    title: "Departments with 2+ students",
    sql: `SELECT department, COUNT(*) AS total, AVG(age) AS avg_age
FROM students
GROUP BY department
HAVING COUNT(*) >= 2;`,
  },
];
