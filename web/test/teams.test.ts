// The sample teams Weft's desktop app reads too: this app reads the same of each.
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { View } from '../src/teamread';
import { teamOf } from '../src/weave';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

const DIR = 'web/test/teams';
const NOON = 1_796_040_000_000;

/** What both apps must read alike, in one shape. */
function reads(view: View) {
  const t = teamOf(view, () => null, NOON, 0);
  return {
    name: t.name, title: t.title, does: t.does, standing: t.standing, draft: t.draft, needs: t.needs, next: t.next,
    starts: t.starts[0]?.text ?? t.then,
    asks: t.asks.map((a) => [a.id, a.title, a.about, a.when, a.read, a.agent, a.under]),
    rows: t.rows.map((r) => [r.name, r.app, r.state?.said ?? null, r.lane, r.pane, r.missing]),
    edges: t.edges.map((e) => [e.from, e.to, e.back]),
    work: t.work.map((x) => [x.item, x.title, x.status, x.stage.map((g) => g.map((p) => p.text).join(' · ')).join(' › '), x.when, x.at, x.over, x.done, x.files, x.resumes, x.test, x.given.map((g) => [g.agent, g.text, g.asides])]),
  };
}

describe('the sample teams', () => {
  const files = readdirSync(DIR);
  it('are all here', () => expect(files.length).toBeGreaterThanOrEqual(6));
  it.each(files)('%s reads as the desktop reads it', (file) => {
    const sample = JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8'));
    expect(reads(sample.view)).toEqual(sample.reads);
  });
});
