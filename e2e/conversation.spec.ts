// The conversation of a session: read from the machine and followed while it
// is shown, its steps folded, and none of it kept in the browser.
import { agent, base, button, claudeIs, expect, row, test, type At } from './app';
import { step, type Item } from './fake-machine';
import { CLAUDE, CODEX, at } from './sample';

const scroll = (a: At) => a.page.locator('.convo-scroll');
const many = (): Item[] => Array.from({ length: 120 }, (_, n) => ({ id: `${n}.0`, kind: n % 2 ? 'agent' : 'person', at: at(9, n % 60), text: `message ${n}` }));
const long = base((s) => void (s.conversations[CLAUDE] = many()));
const message = (a: At, n: number) => a.page.getByText(`message ${n}`, { exact: true });

test('the steps between two messages fold into one line and open in place, each done, failed or running', async ({ begin }) => {
  const a = await begin(base((s) => {
    s.conversations[CODEX] = [{ id: '0.0', kind: 'person', at: at(10, 40), text: 'Run the checks' }, ...step('1.0', 'Bash', 'cargo test health', at(10, 41), true), ...step('2.0', 'Update', 'src/health.rs', at(10, 42), false), ...step('3.0', 'Bash', 'cargo test', at(10, 43), null)];
  }));
  await agent(a, 'health endpoint · codex');
  await button(a, /^▸ 3 tool steps · Bash cargo test health, Update src\/health.rs/).click();
  const steps = a.page.locator('.convo-step');
  await expect(steps).toHaveCount(3);
  expect(await steps.evaluateAll((all) => all.map((x) => x.getAttribute('data-state')))).toEqual(['failed', 'done', 'running']);
  a.machine.grow(CODEX, [{ id: '3.0.o', kind: 'outcome', at: at(10, 53), call: '3.0', failed: false }]);
  await expect(steps.nth(2)).toHaveAttribute('data-state', 'done');
  await button(a, '▾ 3 tool steps').click();
  await expect(steps).toHaveCount(0);
});

test('the numbers of a long list have room before its words', async ({ begin }) => {
  const list = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1}. line`).join('\n');
  const a = await begin(base((s) => void (s.conversations[CLAUDE] = [{ id: '0.0', kind: 'agent', at: at(9, 0), text: list(9) }, { id: '1.0', kind: 'agent', at: at(9, 1), text: list(300) }])));
  await agent(a);
  await expect(a.page.locator('ol.md-list')).toHaveCount(2);
  const room = await a.page.locator('ol.md-list').evaluateAll((all) => all.map((x) => parseFloat(getComputedStyle(x).paddingLeft)));
  expect(room[1]).toBeGreaterThan(room[0] + 12);
});

test('what its app adds comes while it is shown, a long message whole, and a replaced conversation is read again', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(CLAUDE);
  a.machine.grow(CLAUDE, [{ id: '7.5', kind: 'person', at: at(11, 26), text: 'Retry once, then sign out' }]);
  await expect(a.page.getByText('Retry once, then sign out')).toBeVisible();
  const whole = `${'word '.repeat(15_000)}end`;
  a.machine.grow(CLAUDE, [{ id: '8.0', kind: 'agent', at: at(11, 27), text: whole }]);
  await expect(a.page.locator('.convo-text').last()).toHaveText(whole);
  a.machine.resetConversation(CLAUDE, [{ id: '0.0', kind: 'person', at: at(12), text: 'A new session' }]);
  await expect(a.page.getByText('A new session')).toBeVisible();
  await expect(a.page.getByText('Retry once, then sign out')).toHaveCount(0);
});

test('older pages come as the person scrolls up', async ({ begin }) => {
  const a = await begin(long);
  await agent(a);
  await expect(message(a, 119)).toBeVisible();
  await expect(message(a, 69)).toHaveCount(0);
  for (let i = 0; i < 6 && (await message(a, 0).count()) === 0; i++) {
    await scroll(a).evaluate((el) => (el.scrollTop = 0));
    await a.page.waitForTimeout(300);
  }
  await expect(message(a, 0)).toBeAttached();
});

test('a message sent from further up is seen: the conversation goes to its end', async ({ begin }) => {
  const a = await begin(long);
  await agent(a);
  await expect(message(a, 119)).toBeInViewport();
  await scroll(a).evaluate((el) => (el.scrollTop -= 600));
  await expect(button(a, 'Scroll to end')).toBeVisible();
  await a.page.locator('.message-input').fill('And the docs');
  await button(a, 'Send').click();
  await expect(message(a, 119)).toBeInViewport();
  await expect(button(a, 'Scroll to end')).toHaveCount(0);
});

test('each agent keeps where its conversation was left, and opens at its end until it is scrolled', async ({ begin }) => {
  const a = await begin(long);
  await agent(a);
  await expect(message(a, 119)).toBeInViewport();
  await expect(button(a, 'Scroll to end')).toHaveCount(0);
  await message(a, 100).evaluate((el) => {
    const box = el.closest('.convo-scroll') as HTMLElement;
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top;
  });
  await expect(message(a, 119)).not.toBeInViewport();
  const to = async (name: string) => {
    if (!a.wide) await button(a, '‹ weft').click();
    await row(a, name).click();
  };
  await to('health endpoint · codex');
  await expect(message(a, 100)).toHaveCount(0);
  await to('fix login · claude');
  await expect(message(a, 100)).toBeInViewport();
  await button(a, 'Scroll to end').click();
  await expect(message(a, 119)).toBeInViewport();
});

test('its end stays in sight when an Eval’s dialog takes room under it', async ({ begin }) => {
  const a = await begin(base((s) => {
    s.conversations[CLAUDE] = many();
    s.sessions[CLAUDE].session.unit = Object.keys(s.reads.reviews)[0];
  }));
  await agent(a);
  await a.page.locator('.evline').getByRole('button', { name: 'Eval', exact: true }).click();
  await expect(a.page.getByRole('dialog', { name: 'Eval this session?' })).toBeVisible();
  await expect(a.page.getByText('Against')).toBeVisible();
  await expect(message(a, 119)).toBeInViewport();
});

test('nothing of a conversation is kept in the browser', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await expect(a.page.getByText('Refresh the token before it expires, not after')).toBeVisible();
  const kept = await a.page.evaluate(async () => {
    const all: string[] = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    for (const d of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((done) => {
        const r = indexedDB.open(d.name!);
        r.onsuccess = () => done(r.result);
      });
      for (const store of db.objectStoreNames) {
        all.push(JSON.stringify(await new Promise<unknown[]>((done) => {
          const r = db.transaction(store).objectStore(store).getAll();
          r.onsuccess = () => done(r.result);
        })));
      }
    }
    return all.join('');
  });
  expect(kept).not.toContain('Refresh the token');
  expect(kept).not.toContain('src/login.rs');
});

test('an agent’s message is drawn from its markdown: blocks and styles, no marks, and nothing it holds runs', async ({ begin }) => {
  const a = await begin(base((s) => {
    s.conversations[CLAUDE] = [{ id: '2.0', kind: 'agent', at: at(11, 24), text: '## Done\n\nThe token refreshes **60 s early**; `cargo test` passes.\n\n- one\n- two\n\n```\nfn main() {}\n```\n\n| file | change |\n| --- | --- |\n| login.rs | refresh |\n\n<img src=x onerror="document.title=\'ran\'">' }];
  }));
  await agent(a);
  const said = a.page.locator('.convo-agent .convo-md').last();
  await expect(said.locator('.md-heading')).toHaveText('Done');
  await expect(said.locator('strong')).toHaveText('60 s early');
  await expect(said.locator('code').first()).toHaveText('cargo test');
  await expect(said.locator('li')).toHaveText(['one', 'two']);
  await expect(said.locator('pre')).toHaveText('fn main() {}');
  await expect(said.locator('th')).toHaveText(['file', 'change']);
  for (const mark of ['##', '**', '```', '| ---']) await expect(said).not.toContainText(mark);
  await expect(said.locator('img')).toHaveCount(0);
  expect(await a.page.title()).not.toBe('ran');
});

test('on a wide screen the conversation is as wide as its pane, and code or a table wider than it scrolls sideways', async ({ begin, isMobile }) => {
  test.skip(isMobile, 'a phone has no column to widen');
  const cols = Array.from({ length: 16 }, (_, n) => `columnnumber${n}`);
  const a = await begin(base((s) => {
    s.conversations[CLAUDE] = [{ id: '2.0', kind: 'agent', at: at(11, 24), text: `\`\`\`\n${'x'.repeat(400)}\n\`\`\`\n\n| ${cols.join(' | ')} |\n| ${cols.map(() => '---').join(' | ')} |\n| ${cols.join(' | ')} |\n` }];
  }));
  await agent(a);
  const said = a.page.locator('.convo-agent').last();
  const pane = (await scroll(a).boundingBox())!;
  expect((await said.boundingBox())!.width).toBeGreaterThanOrEqual(pane.width - 80);
  for (const wide of [said.locator('pre'), said.locator('.md-table-wrap')]) {
    const [inner, shown, sideways] = await wide.evaluate((e) => [e.scrollWidth, e.clientWidth, getComputedStyle(e).overflowX]);
    expect(inner).toBeGreaterThan(shown as number);
    expect(sideways).toBe('auto');
  }
  expect(await a.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('long names and words stay in place', async ({ begin }) => {
  const word = 'a-name-with-no-space-in-it-'.repeat(12);
  const a = await begin(base((s) => {
    s.tree[0].agents.rows[0].title = word;
    s.conversations[CLAUDE] = [{ id: '0.0', kind: 'person', at: at(11, 20), text: word }, { id: '1.0', kind: 'agent', at: at(11, 21), text: `${word} \`${word}\`` }, ...step('2.0', 'Bash', word, at(11, 22), false)];
    s.sessions[CLAUDE].session.asks = [{ id: 1, child: null, questions: [{ text: word, many: false, options: [{ label: word, about: word }] }] }];
    s.sessions[CLAUDE].stands = { mark: 'needs', said: 'asks permission' };
  }));
  await agent(a, `${word} · claude`);
  await expect(a.page.locator('.req')).toBeVisible();
  const over = await a.page.evaluate(() => {
    const wide = document.documentElement.clientWidth;
    return [...document.querySelectorAll('.convo-you, .convo-agent, .req, .req *, .composer')].filter((e) => e.getBoundingClientRect().right > wide + 0.5).map((e) => e.className);
  });
  expect(over).toEqual([]);
  expect(await a.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

const written = 'It tries **once** more.\n\n```\nat = expires - 60\n```';
const said = base((s) => {
  s.conversations[CLAUDE] = [{ id: '0.0', kind: 'person', at: at(11, 20), text: 'Refresh the token' }, { id: '1.0', kind: 'agent', at: at(11, 21), text: written }, ...step('2.0', 'Read', 'src/login.rs', at(11, 22), false), { id: '3.0', kind: 'agent', at: at(11, 23), text: 'An hour is safe.' }];
});

test('a message’s sign copies the whole of it as its app wrote it', async ({ begin }) => {
  const a = await begin(said);
  await a.page.addInitScript(() => {
    navigator.clipboard.writeText = async (text) => void ((window as unknown as { copied: string }).copied = text);
  });
  await agent(a);
  const copied = () => a.page.evaluate(() => (window as unknown as { copied: string }).copied);
  const theirs = a.page.locator('.convo-agent').first();
  // On a phone it always shows; under a pointer, on the message pointed at.
  const sign = theirs.getByRole('button', { name: 'Copy' });
  await expect(sign).toHaveCSS('opacity', a.wide ? '0' : '1');
  if (a.wide) await theirs.hover();
  await expect(sign).toHaveCSS('opacity', '1');
  await sign.click();
  expect(await copied()).toBe(written);
  // It says so for a moment.
  await expect(theirs.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(sign).toBeVisible();
  const mine = a.page.locator('.convo-you').first();
  if (a.wide) await mine.hover();
  await mine.getByRole('button', { name: 'Copy' }).click();
  expect(await copied()).toBe('Refresh the token');
});

test('a turn nobody prompted says over it what began it', async ({ begin }) => {
  const a = await begin(claudeIs({ woken: [
    { at: at(14, 6), kind: 'command', name: 'cargo test --workspace\necho', how: 'finished' },
    { at: at(14, 30), kind: 'wake', name: 'Look at the build again' },
    { at: at(14, 40), kind: 'agent', name: '' },
  ] }, {}, (s) => {
    s.conversations[CLAUDE] = [
      { id: '1.0', kind: 'agent', at: at(14, 2), text: 'The tests run now.' }, { id: '2.0', kind: 'agent', at: at(14, 7), text: 'All pass.' },
      ...step('3.0', 'Read', 'src/login.rs', at(14, 31), false), { id: '4.0', kind: 'agent', at: at(14, 32), text: 'It is green.' },
    ];
  }));
  await agent(a);
  const rows = a.page.locator('.convo-column > *');
  await expect(rows).toHaveText([/The tests run now/, /cargo test --workspace finished/, /All pass/, /Timer · Look at the build again/, /Read src/, /It is green/, /Sub agent ended/]);
});

test('words are picked over messages and steps, and a drag opens no step', async ({ begin, isMobile }) => {
  test.skip(isMobile, 'a finger picks with the phone’s own handles');
  const a = await begin(said);
  await agent(a);
  const box = async (name: string) => (await a.page.locator(name).first().boundingBox())!;
  const [from, steps] = [await box('.convo-agent .md-p'), await box('.convo-steps')];
  await a.page.mouse.move(from.x + 1, from.y + from.height / 2);
  await a.page.mouse.down();
  await a.page.mouse.move(steps.x + steps.width - 20, steps.y + steps.height / 2, { steps: 5 });
  await a.page.mouse.up();
  const picked = await a.page.evaluate(() => getSelection()!.toString());
  for (const words of ['It tries once more.', 'at = expires - 60', '▸ 1 tool step · Read src/login.rs']) expect(picked).toContain(words);
  // Dragged inside the steps' own line, it stays folded.
  await a.page.mouse.click(from.x + 1, from.y + from.height / 2);
  await a.page.mouse.move(steps.x + 30, steps.y + steps.height / 2);
  await a.page.mouse.down();
  await a.page.mouse.move(steps.x + 120, steps.y + steps.height / 2, { steps: 5 });
  await a.page.mouse.up();
  await expect(a.page.locator('.convo-step')).toHaveCount(0);
  await a.page.mouse.click(from.x + 1, from.y + from.height / 2);
  await a.page.locator('.convo-steps').first().click();
  await expect(a.page.locator('.convo-step')).toHaveCount(1);
  await a.page.locator('.convo-steps-head').press('Enter');
  await expect(a.page.locator('.convo-step')).toHaveCount(0);
});
