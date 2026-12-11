import type { RunInput } from './runner/types';

export type Preset = RunInput & { id: string; title: string; blurb: string };

// The three starting points shown in the UI. test/golden.test.ts runs every one of them
// in real Postgres (PGlite in Node) and checks the output, so a broken preset fails CI.
export const PRESETS: Preset[] = [
  {
    id: 'jsonb-filter',
    title: 'JSONB filtering',
    blurb: 'Query semi-structured attributes with @> and ->>, backed by a GIN index.',
    schemaSql: `CREATE TABLE products (
  id    serial PRIMARY KEY,
  name  text  NOT NULL,
  attrs jsonb NOT NULL
);

CREATE INDEX products_attrs_gin ON products USING gin (attrs);
`,
    seedSql: `INSERT INTO products (name, attrs) VALUES
  ('Trail runner',   '{"color": "red",    "sizes": [8, 9, 10], "waterproof": true}'),
  ('Road racer',     '{"color": "blue",   "sizes": [9, 10],    "waterproof": false}'),
  ('Hiking boot',    '{"color": "brown",  "sizes": [7, 8, 9],  "waterproof": true}'),
  ('Studio slipper', '{"color": "red",    "sizes": [6, 7]}'),
  ('Rain boot',      '{"color": "yellow", "sizes": [8],        "waterproof": true}');
`,
    querySql: `-- Waterproof shoes that come in size 9
SELECT name, attrs->>'color' AS color
FROM products
WHERE attrs @> '{"waterproof": true}'
  AND attrs->'sizes' @> '9'
ORDER BY name;

-- Products per color
SELECT attrs->>'color' AS color, count(*) AS products
FROM products
GROUP BY 1
ORDER BY 2 DESC, 1;
`,
  },
  {
    id: 'window-ranking',
    title: 'Window-function ranking',
    blurb: 'Top earners per department with rank() vs dense_rank(), a named window and a CTE.',
    schemaSql: `CREATE TABLE employees (
  id     serial  PRIMARY KEY,
  name   text    NOT NULL,
  dept   text    NOT NULL,
  salary integer NOT NULL
);
`,
    seedSql: `INSERT INTO employees (name, dept, salary) VALUES
  ('Asha',   'Engineering', 145000),
  ('Bilal',  'Engineering', 132000),
  ('Chen',   'Engineering', 132000),
  ('Dana',   'Engineering', 118000),
  ('Emeka',  'Sales',        98000),
  ('Fatima', 'Sales',       104000),
  ('Goran',  'Sales',        87000),
  ('Hana',   'Design',      112000),
  ('Ivan',   'Design',       99000);
`,
    querySql: `-- Top two salary levels per department. Ties share a rank:
-- rank() then skips a number, dense_rank() does not.
WITH ranked AS (
  SELECT dept, name, salary,
         rank()       OVER w AS rank,
         dense_rank() OVER w AS dense_rank
  FROM employees
  WINDOW w AS (PARTITION BY dept ORDER BY salary DESC)
)
SELECT *
FROM ranked
WHERE dense_rank <= 2
ORDER BY dept, dense_rank, name;
`,
  },
  {
    id: 'index-vs-seq',
    title: 'Index vs sequential scan',
    blurb: 'EXPLAIN ANALYZE the same lookup on 50,000 rows before and after adding an index.',
    schemaSql: `CREATE TABLE events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    integer     NOT NULL,
  kind       text        NOT NULL,
  created_at timestamptz NOT NULL
);
`,
    seedSql: `INSERT INTO events (user_id, kind, created_at)
SELECT i % 5000,
       (ARRAY['view', 'click', 'purchase'])[1 + i % 3],
       timestamptz '2026-01-01' + i * interval '1 minute'
FROM generate_series(1, 50000) AS i;

ANALYZE events;
`,
    querySql: `-- 1. No index on user_id yet, so Postgres reads every row
EXPLAIN ANALYZE SELECT * FROM events WHERE user_id = 42;

-- 2. Add one, refresh the planner's statistics, ask again
CREATE INDEX events_user_id_idx ON events (user_id);
ANALYZE events;
EXPLAIN ANALYZE SELECT * FROM events WHERE user_id = 42;
`,
  },
];
