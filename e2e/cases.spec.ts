// The cases both apps do alike, one file from weft: where the person is, what an act does while it works, and what is
// open over the page.
import cases from './fixtures/cases.json' with { type: 'json' };
import { base, button, expect, open, row, test, type At } from './app';
import { WEFT, at, tab, told } from './sample';
import { gameView, resting } from './teams';
import words from '../web/public/words.json' with { type: 'json' };

const rest = (weave: string) => {
  const v = resting(gameView());
  Object.assign(v, { weave, items: {}, work: [], folder: `.fab7/weaves/${weave}` });
  v.team.name = weave;
  for (const x of v.agents) x.state = 'idle';
  for (const r of v.rows.rows) (r.mark = r.mark === 'working' ? 'idle' : r.mark), (r.at_work = 0), (r.items = []);
  v.team.on = [];
  return v;
};

const NAMES: Record<string, string> = { run: 'Run now', delete: 'Delete', make: 'Start' };
const asked = (a: At) => a.machine.of('weave').map((m) => m.verb as Record<string, string>);
const heading = (a: At, name: string) => a.page.locator('.team-head h2, .team-title').filter({ hasText: name });

function answered(a: At, verb: string): void {
  const m = a.machine.of('weave').findLast((x) => (x.verb as { verb: string }).verb === verb)!;
  if (verb !== 'make') return a.machine.send({ type: 'ok', req: m.req, answer: { [verb]: true } });
  const id = `${WEFT}-29`;
  a.machine.agents = [...a.machine.agents, tab(id, 'weft', 'claude')];
  a.machine.sessions[id] = told(id, 'claude', { eval: null, unit: null });
  a.machine.conversations[id] = [];
  a.machine.send({ type: 'ok', req: m.req, answer: { pane: 29 } });
  a.machine.send({ type: 'agents', agents: a.machine.agents });
  a.machine.send({ type: 'session', agent: id, ...a.machine.sessions[id] });
}

const does: Record<string, (a: At, ...of: any[]) => Promise<unknown>> = {
  team: async (a, name) => (await row(a, name).click(), expect(heading(a, name)).toBeVisible()),
  'new team': (a) => row(a, '+ New team').click(),
  settings: async (a) => (await button(a, 'Menu').click(), a.page.getByRole('menu').getByText('Settings…').click()),
  back: (a) => a.page.evaluate(() => history.back()),
  escape: (a) => a.page.keyboard.press('Escape'),
  menu: (a, which) => a.page.locator(which === 'window' ? 'button.menu, .menu-button, [aria-label="Menu"]' : '.bell').first().click({ force: true }),
  press: (a, act) => (act === 'proceed' ? a.page.locator('.sure-act').last() : button(a, NAMES[act])).click({ force: true }),
  answer: async (a, verb) => (await expect.poll(() => asked(a).some((v) => v.verb === verb)).toBe(true), answered(a, verb)),
  refuse: async (a, verb, code) => {
    await expect.poll(() => asked(a).some((v) => v.verb === verb)).toBe(true);
    a.machine.send({ type: 'error', req: a.machine.of('weave').at(-1)!.req, code, message: code });
  },
  drop: async (a, then) => {
    await expect.poll(() => asked(a).length).toBe(1);
    if (then === 'done') a.machine.onBecame = () => ({ type: 'ok', answer: { run: true } });
    a.machine.drop();
    await expect.poll(() => a.machine.of('became').length, { timeout: 15_000 }).toBe(1);
  },
  at: async (a, place) => {
    if (place.startsWith('team ')) await expect(heading(a, place.slice(5))).toBeVisible();
    else if (place === 'agent') await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(`${WEFT}-29`);
    else await expect(a.page.locator('.settings, .settings-page').first()).toBeVisible();
    // A late answer has had its time to move the person.
    await a.page.waitForTimeout(150);
    if (place.startsWith('team ')) await expect(heading(a, place.slice(5))).toBeVisible();
  },
  'not at': (a, place) => expect(heading(a, place.slice(5))).toHaveCount(0),
  works: (a, act) => expect(button(a, NAMES[act])).toHaveClass(/is-busy/),
  rests: (a, act) => expect(button(a, NAMES[act])).not.toHaveClass(/is-busy/),
  says: (a, word) => (word ? expect(a.page.locator('.busy-why, .held--note')).toContainText((words as Record<string, string>)[word]) : expect(a.page.locator('.busy-why, .held--note')).toHaveCount(0)),
  sent: async (a, ...all) => {
    await expect.poll(() => asked(a).map((v) => `${v.verb} ${v.name}`)).toEqual(all);
  },
  dialog: (a, on) => expect(a.page.locator('.sure')).toHaveCount(on ? 1 : 0),
  open: async (a, which) => {
    await expect(a.page.locator('.menu-pop')).toHaveCount(which === 'window' ? 1 : 0);
    await expect(a.page.locator('.notices-pop')).toHaveCount(which === 'notices' ? 1 : 0);
  },
};

for (const c of cases.cases) {
  test(`both apps: ${c.name}`, async ({ begin, page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 1000, 'the list, the menus and the page side by side');
    const a = await begin(base((s) => void (s.weaves.weft = [rest('alpha'), rest('beta')])), at(12, 41));
    a.machine.onWeave = () => [];
    await open(a);
    for (const [step, ...of] of c.steps as [string, ...any[]][]) await does[step](a, ...of);
  });
}
