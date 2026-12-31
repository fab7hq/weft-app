// The microphone of this phone or browser: what it hears, as the machine
// reads it: 16-bit, one channel, 16,000 samples a second.

export const RATE = 16_000;

/** Why nothing is heard: the person or the browser does not allow it, or there is none. */
export type No = 'not_allowed' | 'none';

export interface Mic {
  /** Stop: what was heard until now still comes, then `ended`. */
  close: () => void;
}

export interface Hears {
  sound: (bytes: Uint8Array) => void;
  /** Nothing more comes; `no` when that is not the person's doing. */
  ended: (no?: No) => void;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Brings sound down to the machine's rate, with what the slower rate cannot hold taken out first. */
export class Slower {
  private readonly came: number;
  private readonly out: number;
  /** How each sample around one weighs in it, for each place it can fall. */
  private readonly weights: Float32Array[];
  private held: Float32Array;
  /** Where the next sample falls in `held`, in parts of `out`. */
  private at = 0;

  constructor(rate: number) {
    const shared = gcd(rate, RATE);
    this.came = rate / shared;
    this.out = RATE / shared;
    const keeps = 0.92 * Math.min(RATE / rate, 1);
    const side = Math.ceil(12 / keeps);
    this.weights = Array.from({ length: this.out }, (_, place) => {
      const all = Array.from({ length: 2 * side }, (_, i) => {
        const x = i - (side - 1) - place / this.out;
        if (Math.abs(x) >= side) return 0;
        const turn = x * keeps * Math.PI;
        return (turn === 0 ? 1 : Math.sin(turn) / turn) * (0.5 + 0.5 * Math.cos((Math.PI * x) / side));
      });
      const sum = all.reduce((a, b) => a + b, 0);
      return Float32Array.from(all, (weight) => weight / sum);
    });
    // Silence before the first sample, so it is heard whole.
    this.held = new Float32Array(side - 1);
  }

  take(samples: Float32Array): Uint8Array {
    const held = new Float32Array(this.held.length + samples.length);
    held.set(this.held);
    held.set(samples, this.held.length);
    const out: number[] = [];
    for (;;) {
      const first = Math.floor(this.at / this.out);
      const weights = this.weights[this.at % this.out];
      if (first + weights.length > held.length) break;
      let one = 0;
      for (let i = 0; i < weights.length; i++) one += held[first + i] * weights[i];
      out.push(Math.max(-32_768, Math.min(32_767, Math.round(one * 32_768))));
      this.at += this.came;
    }
    const done = Math.min(Math.floor(this.at / this.out), held.length);
    this.held = held.slice(done);
    this.at -= done * this.out;
    const bytes = new DataView(new ArrayBuffer(out.length * 2));
    out.forEach((s, i) => bytes.setInt16(i * 2, s, true));
    return new Uint8Array(bytes.buffer);
  }
}

/** Open it: the browser asks the person the first time. Called as they press, or Safari hears nothing. */
export function open(hears: Hears): Mic {
  let ended = false;
  let leave = () => {};
  const end = (no?: No) => {
    if (ended) return;
    ended = true;
    leave();
    hears.ended(no);
  };
  if (!navigator.mediaDevices || typeof AudioWorkletNode === 'undefined') {
    queueMicrotask(() => end('none'));
    return { close: () => end() };
  }
  const context = new AudioContext();
  let node: AudioWorkletNode | null = null;
  leave = () => void context.close().catch(() => {});
  const begin = async () => {
    const [stream] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }),
      context.audioWorklet.addModule('/mic.js'),
      context.resume(),
    ]);
    const quiet = () => stream.getTracks().forEach((t) => t.stop());
    // They stopped while the browser still asked.
    if (ended) return quiet();
    leave = () => (quiet(), void context.close().catch(() => {}));
    // It was unplugged, or taken back.
    for (const t of stream.getTracks()) t.onended = () => end('none');
    const slower = new Slower(context.sampleRate);
    node = new AudioWorkletNode(context, 'hears', { numberOfOutputs: 1 });
    node.port.onmessage = (e: MessageEvent<Float32Array | null>) => {
      if (ended) return;
      if (e.data === null) return end();
      const bytes = slower.take(e.data);
      if (bytes.length > 0) hears.sound(bytes);
    };
    context.createMediaStreamSource(stream).connect(node).connect(context.destination);
  };
  begin().catch((e: unknown) => end((e as Error)?.name === 'NotAllowedError' || (e as Error)?.name === 'SecurityError' ? 'not_allowed' : 'none'));
  return {
    close: () => {
      if (!node) return end();
      node.port.postMessage(null);
      // A page put aside may not run the sound's own thread.
      setTimeout(end, 500);
    },
  };
}
