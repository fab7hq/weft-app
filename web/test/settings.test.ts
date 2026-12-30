// A machine's switches, as its settings say them.
import { describe, expect, it } from 'vitest';
import { KEEP_DAYS, KEYS, SENT, SESSIONS, digitsOnly, keepDays, keepValue, machineName, machineSwitch, type Settings } from '../src/settings';

const said = (machine: Record<string, unknown>): Settings => ({ machine, effective: {} });

describe('the machine\'s name', () => {
  it('is what its settings say, else what the account lists', () => {
    const named = (name: unknown): Settings => ({ machine: {}, effective: { name } });
    expect(machineName(named('Ada’s MacBook Pro'), 'studio')).toBe('Ada’s MacBook Pro');
    expect(machineName(named(''), 'studio')).toBe('studio');
    expect(machineName(named(7), 'studio')).toBe('studio');
    expect(machineName(null, 'studio')).toBe('studio');
  });
});

describe('a machine switch', () => {
  it('is Start at login off, and Notify me on, until set', () => {
    for (const s of [undefined, said({})]) {
      expect(machineSwitch(s, 'login')).toBe(false);
      expect(machineSwitch(s, 'notify')).toBe(true);
    }
  });

  it('is what the machine says once it says it', () => {
    const s = said({ notify: false, service: { start_at_login: true } });
    expect(machineSwitch(s, 'login')).toBe(true);
    expect(machineSwitch(s, 'notify')).toBe(false);
  });

  it('is kept where the desktop keeps it', () => {
    expect(KEYS.login).toEqual(['service', 'start_at_login']);
    expect(KEYS.notify).toEqual(['notify']);
  });
});

import { at } from '../src/settings';

describe('a setting', () => {
  it('is read where it is kept', () => {
    const kept = { eval: { debate: { harness: 'codex', read: { effort: 'low' } } } };
    expect(at(kept, ['eval', 'debate', 'read', 'effort'])).toBe('low');
    expect(at(kept, ['eval', 'debate', 'question', 'effort'])).toBeUndefined();
  });
});

import { HOW_HARD, effortChoices, howHard, judgesIn, modelChoices, offersOf, type JudgeEval, type Offers } from '../src/settings';

const byId = (ids: string[]) => ids.map((id) => ({ id, name: id }));

describe("Eval's judges", () => {
  const claude: JudgeEval = {
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'], effort: 'model', models: ['haiku', 'sonnet'], model_typed: false,
    default: { read: 'medium', question: 'medium' },
  };
  const efforts = (read?: string, question?: string) => ({
    eval: { debate: { read: { effort: read }, question: { effort: question } } },
  });

  it('run where the debate is set, else where Eval runs, else nowhere known', () => {
    expect(judgesIn({ eval: { debate: { harness: 'codex' } }, routing: { eval: 'claude' } })).toBe('codex');
    expect(judgesIn({ routing: { eval: 'claude' } })).toBe('claude');
    expect(judgesIn({})).toBeUndefined();
  });

  it('look Balanced with nothing set or both at medium, Quick or Thorough when both say so, else Custom', () => {
    expect(howHard({})).toBe('balanced');
    expect(howHard(efforts('medium', 'medium'))).toBe('balanced');
    expect(howHard(efforts('low', 'low'))).toBe('quick');
    expect(howHard(efforts('high', 'high'))).toBe('thorough');
    expect(howHard(efforts('high', undefined))).toBe('custom');
    expect(HOW_HARD).toEqual({ quick: 'low', balanced: 'medium', thorough: 'high' });
  });

  it('offer the efforts the harness takes, and the common ones without a file, Balanced\'s with none set', () => {
    const medium = byId(['medium'])[0];
    expect(effortChoices({ judge: claude })).toEqual({ starts: medium, all: byId(claude.efforts) });
    expect(effortChoices({})).toEqual({ starts: medium, all: byId(['low', 'medium', 'high', 'xhigh']) });
  });

  it('offer the models the harness takes, a typed one where it takes any, and none where a judge runs on the session', () => {
    expect(modelChoices({ judge: claude })).toEqual({ all: byId(['haiku', 'sonnet']), typed: false });
    expect(modelChoices({ judge: { ...claude, models: [], model_typed: true } })).toEqual({ all: [], typed: true });
    expect(modelChoices({ judge: { ...claude, models: [] } })).toEqual({ all: [], typed: false });
    expect(modelChoices({})).toEqual({ all: [], typed: true });
  });

  it('offer what the app itself said once it has: its models by name, and the efforts of the one set', () => {
    const offers: Offers = { model: 'sol', effort: 'high', models: [{ id: 'sol', name: 'GPT Sol', efforts: byId(['high', 'max']) }, { id: 'luna', name: 'GPT Luna', efforts: byId(['low']) }] };
    const on = { judge: { ...claude, model_typed: true }, offers };
    expect(modelChoices(on)).toEqual({ starts: offers.models[0], all: offers.models, typed: false });
    expect(effortChoices(on)).toEqual({ starts: byId(['high'])[0], all: byId(['high', 'max']) });
    expect(effortChoices(on, 'luna')).toEqual({ all: byId(['low']) });
    expect(offersOf({ machine: {}, effective: {}, models: { codex: offers, grok: { ...offers, models: [] } } }, 'grok')).toBeUndefined();
  });

});

import { withDeny } from '../src/settings';

describe('what judges must not do', () => {
  it('adds and removes a line of what judges must not do; emptied, the list denies nothing', () => {
    expect(withDeny(null, '+', 'Push.')).toEqual(['Push.']);
    expect(withDeny(['Push.', 'Delete.'], 0, null)).toEqual(['Delete.']);
    expect(withDeny(['Push.'], 0, null)).toEqual([]);
  });
});

describe('how long ended sessions and sent files stay', () => {
  const keeping = (keep_days: unknown): Settings => ({ machine: {}, effective: { keep_days } });

  it('is the number the machine says applies, else its default', () => {
    expect(keepDays(keeping(30), SESSIONS)).toBe(30);
    expect(keepDays(keeping(0), SESSIONS)).toBe(0);
    expect(KEEP_DAYS).toBe(7);
    for (const s of [undefined, keeping(undefined), keeping('30'), keeping(-1), keeping(2.5)]) expect(keepDays(s, SESSIONS)).toBe(KEEP_DAYS);
    expect(keepDays({ machine: {}, effective: { keep_days: 30, keep_files_days: 3 } }, SENT)).toBe(3);
    expect([SESSIONS.key, SENT.key]).toEqual([['sessions', 'keep_days'], ['files', 'keep_days']]);
  });

  it('sets a whole number of days, the default again when emptied, and nothing else', () => {
    expect(keepValue('14')).toBe(14);
    expect(keepValue(' 0 ')).toBe(0);
    expect(keepValue('')).toBeNull();
    expect(keepValue('   ')).toBeNull();
    for (const bad of ['-1', '2.5', 'seven', '7d', '1e3', '99999999999999999999']) expect(keepValue(bad)).toBeUndefined();
  });

  it('takes digits only as they are typed', () => {
    expect(digitsOnly('14')).toBe('14');
    expect(digitsOnly('2 weeks')).toBe('2');
    expect(digitsOnly('-1.5e3')).toBe('153');
    expect(digitsOnly('seven')).toBe('');
  });
});
