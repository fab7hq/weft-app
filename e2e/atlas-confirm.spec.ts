// A confirmation is a bar, Cancel beside Send (M4.6–M4.7, D4.6–D4.7); its head names
// the project and agent it types into, as 17.2 does.
import { expect, test } from '@playwright/test';
import { FakeMachine, atlas } from './fake-machine';
import { person, signIn } from './seed';

const CODEX = '3f9a1c07b2de-1';

/** Each card: what the machine stages, and what the bar says of it. */
const CARDS = [
  { id: 'M4.6 D4.6', agent: CODEX, what: 'Ready to send', why: 'This is the exact wording. Weft will not change it.',
    text: 'Implement /health: read BUILD_NUMBER from the environment at startup; fall back to "unknown".', into: 'into weft · codex', said: ['This is the exact wording. Weft will not change it.'] },
  { id: 'M4.7 D4.7', agent: CODEX, what: 'Ready to send', why: 'This is the exact wording. Weft will not change it.\ncodex asked you about this and never got an answer, so it is still waiting. Sending it records your yes first.',
    text: 'Implement /health: read BUILD_NUMBER …', into: 'into weft · codex', said: ['This is the exact wording. Weft will not change it.', 'codex asked you about this and never got an answer, so it is still waiting. Sending it records your yes first.'] },
];

for (const card of CARDS) {
  test(`${card.id}: the bar says what, where, why and exactly what; Send says yes, Cancel no`, async ({ page, context }) => {
    for (const [press, yes] of [['Send', true], ['Cancel', false]] as const) {
      const machine = await FakeMachine.start();
      Object.assign(machine, atlas());
      machine.onAct = (m) => [
        { type: 'pending', id: 'pnd_1', agent: card.agent, what: card.what, why: card.why, text: card.text },
        { type: 'ok', req: m.req, pending: 'pnd_1' },
      ];
      await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
      await page.goto('/');
      await page.getByRole('treeitem', { name: 'fix login', exact: true }).click();
      // The tree's bar: on a desktop the work's Details, open beside it, has its own Eval too.
      await page.locator('.tree-acts').getByRole('button', { name: 'Eval', exact: true }).click();
      const bar = page.getByRole('dialog', { name: card.what });
      await expect(bar).toBeVisible();
      await expect(bar.getByText(card.into, { exact: true })).toBeVisible();
      await expect(bar.locator('.pending-why')).toHaveText(card.said);
      await expect(bar.getByText(/^Weft will type/)).toHaveCount(0);
      expect(await bar.locator('pre').textContent()).toBe(card.text);
      await bar.getByRole('button', { name: press, exact: true }).click();
      await expect.poll(() => machine.of('resolve')).toEqual([expect.objectContaining({ pending: 'pnd_1', yes })]);
      await expect(bar).toHaveCount(0);
      await machine.close();
    }
  });
}
