// The person's machines: none, one or several; adding, removing, and being
// allowed on one, which only the machine answers.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { FakeMachine } from './fake-machine';
import { agree, sample } from './sample';
import { addMachine, person, signIn } from './seed';
import { swipeLeft } from './touch';

test('signed out, it offers GitHub', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The agents on your working machine, from here.' })).toBeVisible();
  const signIn = page.getByRole('link', { name: 'Sign in with GitHub' });
  await expect(signIn).toHaveAttribute('href', '/auth/github');
  await expect(page.getByRole('link', { name: 'What Fab7 keeps' })).toHaveAttribute('href', '/privacy');
});

test('signed in with no machine, it says how to add one', async ({ page, context }) => {
  await signIn(context, person('octo', []));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Add a machine' })).toBeVisible();
  await expect(page.getByText('Signed in as octo')).toBeVisible();
  await expect(page.getByText('Choose Remote…, then turn it on.')).toBeVisible();
});

test('signed in with one machine, it opens that machine', async ({ page, context }) => {
  await signIn(context, person('octo', [{ name: 'studio' }]));
  await page.goto('/');
  await expect(page.locator('.appbar .mark')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Your machines' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Your machines/ })).toHaveCount(0);
});

test('signed in with several, it lists them and opens the one picked', async ({ page, context }) => {
  await signIn(context, person('octo', [{ name: 'studio' }, { name: 'laptop' }, { name: 'build-box' }]));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your machines' })).toBeVisible();
  const machines = page.getByRole('list', { name: 'Your machines' }).getByRole('button').filter({ hasNotText: 'Remove' });
  await expect(machines).toHaveText([/studio/, /laptop/, /build-box/]);
  await machines.nth(1).click();
  await expect(page.locator('.appbar .mark')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Your machines' })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Your machines' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
});

test('Add a machine moves on to its tree when the machine joins, unreloaded', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  const p = person('octo', []);
  await signIn(context, p);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Add a machine' })).toBeVisible();
  await expect(page.getByText('Signed in as octo')).toBeVisible();
  let loads = 0;
  page.on('load', () => loads++);
  addMachine(p, 'studio', machine.address);
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true })).toBeVisible({ timeout: 10_000 });
  expect(loads).toBe(0);
  await machine.close();
});

test('a machine is removed from the account, and stays removed', async ({ page, context }, info) => {
  await signIn(context, person('octo', [{ name: 'studio' }, { name: 'laptop' }, { name: 'build-box' }]));
  await page.goto('/');
  const list = page.getByRole('list', { name: 'Your machines' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  const laptop = list.getByRole('listitem').filter({ hasText: 'laptop' });
  const sure = page.getByRole('dialog', { name: 'Remove laptop from your account?' });
  const remove = () => (info.project.name === 'desktop' ? laptop.getByRole('button', { name: 'Remove', exact: true }).click() : swipeRemove());
  // On a phone Remove shows only once the row is swiped left; it stays shown after Cancel.
  const swipeRemove = async () => {
    if (await laptop.getByRole('button', { name: 'Remove' }).isVisible()) return laptop.getByRole('button', { name: 'Remove' }).tap();
    await swipeLeft(laptop);
    await laptop.getByRole('button', { name: 'Remove' }).tap();
  };
  // Remove asks first, on every size; Cancel, Esc and a press outside each keep the machine.
  if (info.project.name !== 'desktop') await expect(laptop.getByRole('button', { name: 'Remove' })).toHaveCount(0);
  await remove();
  await expect(sure).toBeVisible();
  await expect(sure).toContainText('laptop leaves this list. Weft on laptop is not touched; it joins again from ☰ › Remote… there.');
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(sure).toHaveCount(0);
  if (info.project.name === 'desktop') {
    await expect(laptop.getByRole('button')).toHaveText(['laptophas not reported an address yet', 'Remove']);
    await remove();
    await expect(sure).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sure).toHaveCount(0);
    await remove();
    await expect(sure).toBeVisible();
    await page.mouse.click(20, 20);
    await expect(sure).toHaveCount(0);
  }
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await remove();
  await sure.getByRole('button', { name: 'Proceed' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByText('laptop')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('list', { name: 'Your machines' }).getByRole('listitem')).toHaveCount(2);
});

async function asked(page: Page, context: BrowserContext) {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  machine.allowAtOnce = false;
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect.poll(() => machine.of('pair').length).toBe(1);
  machine.send({ type: 'asking' });
  return machine;
}

test('the machine asks, and the page says where to answer', async ({ page, context }) => {
  const machine = await asked(page, context);
  const where = page.viewportSize()!.width >= 768 ? 'browser' : 'phone';
  await expect(page.getByRole('heading', { name: `Allow this ${where} on your machine` })).toBeVisible();
  await expect(page.locator('.lede')).toHaveText('Go to studio and choose Allow.');
  await expect(page.getByText(where === 'phone' ? 'It waits two minutes. Nothing on this phone can answer it.' : 'It waits two minutes. Nothing here can answer it.')).toBeVisible();
  await expect(page.getByText('Asking', { exact: true })).toBeVisible();
  // Y on the machine: it is allowed, and the tree opens.
  machine.send({ type: 'paired', token: 't_good' });
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true })).toBeVisible();
  await machine.close();
});

const REFUSALS = [
  { code: 'denied', said: 'Your machine said no to this device.' },
  { code: 'expired', said: 'Nobody answered on your machine in two minutes.' },
  { code: 'not_owner', said: 'This machine belongs to another account.' },
  { code: 'busy', said: 'Your machine was asked too often. Try again in a few minutes.' },
  { code: 'what', said: 'Your machine refused this device.' },
];

for (const r of REFUSALS) {
  test(`${r.code}: refused says why, never retries, and Your machines is the way on`, async ({ page, context }) => {
    const machine = await asked(page, context);
    machine.send({ type: 'refused', code: r.code });
    await expect(page.getByRole('heading', { name: 'Not allowed' })).toBeVisible();
    await expect(page.getByText(r.said)).toBeVisible();
    await page.waitForTimeout(1500);
    expect(machine.of('pair')).toHaveLength(1);
    await page.getByRole('button', { name: 'Your machines' }).click();
    await expect(page.getByRole('heading', { name: 'Your machines' })).toBeVisible();
    await machine.close();
  });
}
