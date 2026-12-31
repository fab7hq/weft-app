import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { expect, test } from 'vitest';

// The shape ENGINEERING.md asks for. What is otherwise is named: the list may
// get shorter and never longer.
const SRC = 'web/src';

/** What is no view and draws one all the same. */
const DRAWING = ['viewer/Viewer.tsx > views/Read.tsx', 'viewer/render/MarkdownFile.tsx > views/Markdown.tsx', 'viewer/render/NotebookFile.tsx > views/Markdown.tsx'];

const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).sort();
const text = new Map(files.map((f) => [f, readFileSync(join(SRC, f), 'utf8')]));

/** What a file needs when it runs: imports of types alone are left out. */
const needs = new Map(
  files.map((f) => {
    const found = [...text.get(f)!.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+'(\.[^']+)'/gm)];
    const at = found.map((m) => normalize(join(dirname(f), m[1]!)));
    return [f, at.flatMap((p) => [`${p}.ts`, `${p}.tsx`].filter((n) => text.has(n)))] as const;
  }),
);

function reaches(from: string): Set<string> {
  const seen = new Set<string>();
  const next = [...needs.get(from)!];
  for (let f = next.pop(); f; f = next.pop()) {
    if (!seen.has(f)) {
      seen.add(f);
      next.push(...needs.get(f)!);
    }
  }
  return seen;
}

test('a file stays short enough to read', () => {
  const lines = files.map((f) => [f, text.get(f)!.split('\n').length - 1] as const).filter(([, n]) => n > 600);
  expect(lines).toEqual([]);
});

test('a view draws, and asks the machine for nothing itself', () => {
  const asking = files.filter((f) => f.startsWith('views/') && /\brequest\(/.test(text.get(f)!));
  expect(asking).toEqual([]);
});

test('models, acts and the connection know no view', () => {
  const found = files
    .filter((f) => !f.startsWith('views/') && f !== 'app.tsx' && f !== 'main.tsx')
    .flatMap((f) => needs.get(f)!.filter((n) => n.startsWith('views/')).map((n) => `${f} > ${n}`));
  expect(found).toEqual(DRAWING);
});

test('no two files need each other', () => {
  const reach = new Map(files.map((f) => [f, reaches(f)]));
  const circles = new Map<string, string[]>();
  for (const f of files.filter((f) => reach.get(f)!.has(f))) {
    const all = files.filter((g) => reach.get(f)!.has(g) && reach.get(g)!.has(f));
    circles.set(all[0]!, all);
  }
  expect([...circles.values()]).toEqual([]);
});
