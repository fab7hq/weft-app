// The Seal being decided: its Eval's questions, answered one at a time, then
// the decision with its reason, sent all at once. Not taken, it is back with
// every answer.
import { signal } from '@preact/signals';
import * as A from './answering';
import { request } from './machine';
import { act } from './pending';
import { refused } from './refused';
import { type Disposition, type NoteOn, decidedAt, noteFailed, noteNotAdded, noteOn, questionsRead, sealMessage } from './seal';
import { acted } from './waits';
import { fill, w } from './words';

/** What is being sealed: its Eval, the work's title, and what the Eval covered and whose work it is, where that is known. */
export interface Sealing { project: string; eval: string; title: string; scope?: string; agent?: string }
export const sealing = signal<Sealing | null>(null);

/** The questions as far as they are known: being read, none, being answered, or why they could not be read. */
export type Questions = 'reading' | null | A.Answering | { failed: string };

const answering = (q: Questions): A.Answering | null => (q && q !== 'reading' && !('failed' in q) ? q : null);

/** What the Seal's dialog holds while it is open. */
export function sealDialog() {
  const disposition = signal<Disposition>('accepted');
  const reason = signal<string | null>(null);
  const questions = signal<Questions>('reading');
  /** The commit a Git note of this Seal can go on, and whether one is asked for. */
  const note = signal<NoteOn | null>(null);
  const noted = signal(false);
  /** Counts what reads the questions again. */
  const tries = signal(0);
  /** The own-words field, whether it is open, and since when the question shown is shown. */
  const words = signal('');
  const open = signal(false);
  let shownAt = 0;
  /** Sent and not answered yet: the working bar is in its place. Why it was not taken brings it back as it was. */
  const sent = signal(false);
  const why = signal<string | null>(null);

  const close = (): void => {
    sealing.value = null;
    disposition.value = 'accepted';
    reason.value = null;
    questions.value = 'reading';
    note.value = null;
    noted.value = false;
    words.value = '';
    sent.value = false;
    why.value = null;
  };

  /** Show `a`: its question's time counts from now, and one that takes words has them back. */
  const show = (a: A.Answering): void => {
    shownAt = performance.now();
    const q = A.shown(a);
    const g = a.given[a.at];
    // Words typed come back in the field; a reading picked stays picked, the field empty.
    const back = q && A.answersOf(q).includes('words') && !A.isReading(q, g) ? (g?.words ?? '') : '';
    words.value = back;
    // The field is open with words in it, or with no reading to pick instead.
    open.value = !!q && A.answersOf(q).includes('words') && (back !== '' || A.readingsOf(q).length === 0);
    questions.value = a;
  };
  const ms = () => Math.round(performance.now() - shownAt);

  return {
    disposition, reason, questions, note, noted, tries, words, open, sent, why, close, show,

    /** Read the questions of `on`, until the returned function is called. */
    read: (on: Sealing): (() => void) => {
      let gone = false;
      questions.value = 'reading';
      // One sent before is another's: it hides nothing here.
      sent.value = false;
      why.value = null;
      const asked = request(questionsRead(on.project, on.eval)) ?? Promise.resolve(null);
      void asked.then((answer) => {
        if (gone || sealing.value !== on) return;
        // A read that failed, or never went, says why, and is never taken for no questions.
        if (answer?.type !== 'ok') return void (questions.value = { failed: fill('wait.could_not_read', { why: refused(answer) }) });
        const said = answer.questions;
        note.value = noteOn(said);
        const read = (said as { questions?: A.Question[] } | undefined)?.questions;
        if (read?.length) show(A.start(read));
        else questions.value = null;
      });
      return () => {
        gone = true;
      };
    },
    /** Try again reads the questions again. */
    again: (): void => {
      questions.value = 'reading';
      tries.value += 1;
    },

    /** Answer the question shown; a reading or Not sure picked closes the own-words field. */
    answer: (picked: string, said: string | null = null): void => {
      const a = answering(questions.value);
      const next = a && A.answer(a, picked, said, ms());
      if (!next) return;
      words.value = '';
      open.value = false;
      questions.value = next;
    },
    /** On to the next question, with the words typed as the answer; words taken out again are none. */
    next: (): void => {
      let a = answering(questions.value);
      const q = a && A.shown(a);
      if (!a || !q) return;
      const given = a.given[a.at];
      if (A.answersOf(q).includes('words') && words.value.trim() !== '') a = A.answer(a, 'words', words.value, ms()) ?? a;
      else if (given?.answer === 'words' && !A.isReading(q, given)) a = A.unanswer(a);
      const moved = A.forward(a);
      if (moved) show(moved);
    },

    /** Pick the decision: the reason of another goes. */
    pick: (d: Disposition): void => {
      disposition.value = d;
      reason.value = null;
    },
    /** Seal `on`: it goes with every answer, or not at all. */
    seal: async (on: Sealing): Promise<void> => {
      const a = answering(questions.value);
      const answers = a && A.sealAnswers(a);
      if (questions.value !== null && !answers) return;
      why.value = null;
      sent.value = true;
      // Sealing… in the bar's place until the machine answers.
      const not = await act(sealMessage(on.project, on.eval, disposition.value, reason.value, answers, noted.value), { words: w('wait.sealing'), about: `${on.title} · ${w(`seal.d.${disposition.value}`)}` }, (said) => {
        const missed = noteFailed(said.note);
        noteNotAdded.value = missed && { eval: on.eval, ...missed };
      });
      if (not === null) decidedAt.value = Date.now();
      // Another Seal may have been opened since.
      if (sealing.value !== on) return;
      if (not === null) return close();
      acted();
      why.value = not;
      sent.value = false;
    },
  };
}
export type SealDialog = ReturnType<typeof sealDialog>;
