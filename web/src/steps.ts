// The four steps a person can pick for one message, and what each sends: a
// command before their words and rules under them, as the machine keeps them.
import { w } from './words';

/** Around the ring from its top, and as Settings lists them. */
export const STEPS = ['brainstorm', 'plan', 'implement', 'review'] as const;
export type Step = (typeof STEPS)[number];

/** What was sent with a message of the person's. */
export interface Stepped { step: Step; command: string; rules: string[] }

export interface Rule { text: string; on: boolean }

/** A step as the machine has it: its rules, and by harness its command. */
export interface StepSet {
  step: Step;
  rules: Rule[];
  commands: Record<string, { command: string; adds?: string; only?: string[] }>;
  /** The person changed something of it. */
  changed: boolean;
}

export const stepOf = (id: unknown): Step | null => STEPS.find((s) => s === id) ?? null;
export const stepName = (step: Step) => w(`steps.${step}`);
/** Its colour, by its place around the ring. */
export const stepClass = (step: Step) => `step-${STEPS.indexOf(step) + 1}`;

/** What goes with a message to a harness: the rules that are on, after the one its command needs. */
export function sentBy(set: StepSet, harness: string): Stepped {
  const its = set.commands[harness];
  const on = set.rules.filter((r) => r.on).map((r) => r.text);
  return { step: set.step, command: its?.command ?? '', rules: its?.adds ? [its.adds, ...on] : on };
}

/** All that its app gets. */
export function whole(words: string, sent: Stepped): string {
  const said = sent.command ? `${sent.command} ${words}` : words;
  return sent.rules.length ? `${said}\n\n${sent.rules.join('\n')}` : said;
}

/** The rules once one is changed: another text or on or off, taken out when its text is emptied, or one more. */
export function withRule(rules: Rule[], at: number, to: Partial<Rule>): Rule[] {
  if (to.text !== undefined && !to.text.trim()) return rules.filter((_, i) => i !== at);
  const next: Rule = { ...(rules[at] ?? { text: '', on: true }), ...to };
  return at < rules.length ? rules.map((r, i) => (i === at ? next : r)) : [...rules, next];
}
