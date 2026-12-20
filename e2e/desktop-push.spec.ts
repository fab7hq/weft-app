// A push from the machine shows, and a tap opens its agent. Headless Chromium
// has no push service: the subscription is a stub (the push service is the one
// thing mocked), and the push reaches the real service worker through
// Chromium's DevTools deliverPushMessage, the path a push service's delivery takes.
import { expect, test } from '@playwright/test';
import { FakeMachine } from './fake-machine';
import { CLAUDE, CODEX, agree, sample } from './sample';
import { person, signIn } from './seed';

const VAPID = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';

test('notifications on: the subscription goes to the machine; its push shows and opens the agent', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  machine.vapid = VAPID;
  await context.grantPermissions(['notifications']);
  await context.addInitScript(() => {
    const fake = {
      endpoint: 'https://push.example/sub/1',
      toJSON: () => ({ endpoint: 'https://push.example/sub/1', keys: { p256dh: 'BPk', auth: 'au' } }),
      unsubscribe: async () => true,
    };
    PushManager.prototype.subscribe = async function () {
      return fake as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async function () {
      return null;
    };
  });
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menu').getByRole('button', { name: 'Settings…' }).click();
  await page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'General' }).click();
  await page.getByLabel(/^Notify me/).click();
  await expect.poll(() => machine.of('push').length).toBe(1);
  expect(machine.of('push')[0]).toEqual({ type: 'push', subscription: { endpoint: 'https://push.example/sub/1', keys: { p256dh: 'BPk', auth: 'au' } } });
  await page.getByRole('button', { name: '‹ Back' }).click();

  // What weft remote sends delivered to the service worker.
  const cdp = await context.newCDPSession(page);
  const registrations: { registrationId: string; scopeURL: string }[] = [];
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => registrations.push(...e.registrations));
  await cdp.send('ServiceWorker.enable');
  await expect.poll(() => registrations.length).toBeGreaterThan(0);
  const payload = { agent: CODEX, title: 'Codex in weft', body: 'needs your input', count: 1 };
  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin: `https://localhost:${process.env.E2E_PORT ?? 8788}`,
    registrationId: registrations[0].registrationId,
    data: JSON.stringify(payload),
  });
  const [worker] = context.serviceWorkers();
  const shown = async () =>
    worker.evaluate(async () =>
      (await (self as unknown as ServiceWorkerGlobalScope).registration.getNotifications()).map((n) => ({ title: n.title, body: n.body, tag: n.tag })),
    );
  await expect.poll(shown).toEqual([{ title: 'Codex in weft', body: 'needs your input', tag: CODEX }]);

  // A tap: the agent opens.
  await worker.evaluate(async () => {
    const [n] = await (self as unknown as ServiceWorkerGlobalScope).registration.getNotifications();
    self.dispatchEvent(new NotificationEvent('notificationclick', { notification: n }));
  });
  await expect.poll(() => machine.of('follow').at(-1)?.agent).toBe(CODEX);
  await expect(page.locator('.tab-name').filter({ hasText: 'weft · codex' })).toHaveAttribute('aria-current', 'page');
  await machine.close();
});
