// A pane Weft opens, on a phone as on the desktop: what it waits for now, its
// steps and the time so far; and, when its agent never took what Weft typed,
// what the person does.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { opening } from '../src/opening';
import type { Agent } from '../src/machine';
import { use } from '../src/words';

const words: Record<string, string> = JSON.parse(readFileSync('web/public/words.json', 'utf8'));
beforeEach(() => use(words));

const agent = (o: Agent['opening']): Agent => ({
  agent: 'k-2', project: 'studio', harness: 'codex', title: 'Codex', turn: 'ready', running: true, since: 0, opening: o,
});

describe('a pane Weft opens', () => {
  it('says what it waits for, its steps and the time since it began', () => {
    const o = opening(agent({
      since: 1_000,
      stuck: false,
      steps: [
        { key: 'step.starting', args: { harness: 'Codex' }, state: 'done' },
        { key: 'step.waiting_ready', args: { agent: 'Codex' }, state: 'now' },
        { key: 'step.typing_prompt', state: 'next' },
        { key: 'step.waiting_received', args: { agent: 'Codex' }, state: 'next' },
      ],
    }), 5_000);
    expect(o).toMatchObject({ stuck: false, words: 'Waiting for Codex to be ready', time: '0:04', help: null });
    expect(o!.lines.map((l) => [l.state, l.words])).toEqual([
      ['done', 'Starting Codex'],
      ['now', 'Waiting for Codex to be ready'],
      ['next', 'Typing the prompt'],
      ['next', 'Waiting for Codex to say it got it'],
    ]);
  });

  it('asks its person when its agent never took what Weft typed', () => {
    const o = opening(agent({
      since: 0,
      stuck: true,
      steps: [
        { key: 'step.typing_prompt', state: 'done' },
        { key: 'step.waiting_received', args: { agent: 'Codex' }, state: 'now' },
      ],
    }), 12_000);
    expect(o).toMatchObject({ stuck: true, words: "Codex hasn't taken what Weft typed" });
    expect(o!.help).toMatch(/^Its app is showing something of its own/);
  });

  it('is nothing once the pane is through, or has ended', () => {
    expect(opening(agent(null), 0)).toBeNull();
    expect(opening({ ...agent({ since: 0, stuck: false, steps: [] }), running: false }, 0)).toBeNull();
  });
});
