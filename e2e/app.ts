// The app against a fake machine, as a person comes to it: signed in with the
// machine studio, the sample on it, and the moves every spec makes.
import { test as plain, expect, type BrowserContext, type Page } from '@playwright/test';
import { FakeMachine } from './fake-machine';
import { FOUND } from './evals';
import { CLAUDE, CLAUDE_UNIT, CODEX, NOW, agree, at, sample, told, type Sample } from './sample';
import { person, signIn } from './seed';
import { gameView, resting } from './teams';

export interface At { page: Page; context: BrowserContext; wide: boolean; machine: FakeMachine }

/** A test that begins on a machine holding a sample, closed when it ends. */
export const test = plain.extend<{ begin: (from?: () => Sample, now?: number) => Promise<At> }>({
  timezoneId: 'UTC',
  begin: async ({ page, context }, use) => {
    const made: FakeMachine[] = [];
    await use(async (from = base(), now = NOW) => {
      const machine = await FakeMachine.start();
      made.push(machine);
      Object.assign(machine, agree(from()));
      await page.clock.setFixedTime(now);
      return { page, context, wide: page.viewportSize()!.width >= 768, machine };
    });
    for (const m of made) await m.close();
  },
});
export { expect };

/** The sample with its team at work, none of its agents in a tab. */
export const base = (change: (s: Sample) => void = () => {}) => () => {
  const s = sample();
  s.weaves = { weft: [resting(gameView())] };
  change(s);
  return s;
};
export const claudeIs = (session: Parameters<typeof told>[2], more: Parameters<typeof told>[3] = {}, also: (s: Sample) => void = () => {}) => base((s) => {
  s.sessions[CLAUDE] = told(CLAUDE, 'claude', { unit: CLAUDE_UNIT, eval: { is: 'check', files: 3 }, ...session }, more);
  also(s);
});
export const codexIs = (session: Parameters<typeof told>[2], more: Parameters<typeof told>[3] = {}) => base((s) => {
  s.sessions[CODEX] = told(CODEX, 'codex', session, more);
  s.tree[0].agents.rows[1].at = at(11, 30);
});
export const needs = (said: string) => ({ stands: { mark: 'needs' as const, said } });

export const button = (at: At, name: string | RegExp) => at.page.getByRole('button', { name, exact: typeof name === 'string' }).first();
export const row = (at: At, name: string | RegExp) => at.page.getByRole('treeitem', { name, exact: typeof name === 'string' }).first();
export const field = (at: At) => at.page.locator('.message-input').first();

/** Signed in with studio, docs folded in the list. */
export async function open(at: At) {
  await at.page.addInitScript(() => localStorage.setItem('weft.folded', '["docs"]'));
  at.page.setDefaultTimeout(4_000);
  await signIn(at.context, person('octo', [{ name: 'studio', address: at.machine.address }]));
  await at.page.goto('/');
  await expect(at.page.locator('.tree:not(.tree-skeleton), .woven-said').first()).toBeVisible();
}
/** Its agent in front: claude's, or another's. */
export async function agent(at: At, name = 'fix login · claude') {
  await open(at);
  await row(at, name).click();
  await expect(at.page.locator('.convo').first()).toBeVisible();
}
export const codex = (at: At) => agent(at, 'health endpoint · codex');
export async function evalPage(at: At, id: string, name: string | RegExp = /Eval 1/) {
  at.machine.sessions[CLAUDE].evals = [{ id, at: globalThis.Date.UTC(2026, 10, 30, 11, 26), found: FOUND }];
  await agent(at);
  await button(at, name).click();
  await expect(at.page.locator('.ev-title')).toBeVisible();
}
export const item = (at: At, name: string | RegExp) => at.page.locator('.ev-items').getByRole('button', { name }).first();
export const team = async (at: At, name = 'game research') => {
  await open(at);
  await row(at, name).click();
  await expect(at.page.locator('.team-rows')).toBeVisible();
};


export const permission = { id: 1, child: null, tool: 'Bash', input: {}, command: 'cargo publish --dry-run', for_session: true };
export const inbox = [
  { id: 'm1', text: 'Now run the login tests', at: at(11, 30), state: 'not_sent' as const, team: false },
  { id: 'm2', text: 'Add the Linux steps to the readme', at: at(11, 28), state: 'unconfirmed' as const, team: false },
  { id: 'm3', text: 'scout: 3 rivals shipped a patch today, notes attached', at: at(11, 19), state: 'not_sent' as const, team: true },
];
export const works = { turn: true, eval: { is: 'works' as const } };
