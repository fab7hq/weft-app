// What the microphone hears, handed to the page about ten times a second:
// every channel mixed into one.
class Hears extends AudioWorkletProcessor {
  constructor() {
    super();
    this.held = new Float32Array(Math.round(sampleRate / 10));
    this.at = 0;
    // The page asks for what is left once the person stops.
    this.port.onmessage = () => {
      this.give();
      this.port.postMessage(null);
    };
  }
  give() {
    if (this.at > 0) this.port.postMessage(this.held.slice(0, this.at));
    this.at = 0;
  }
  process([channels]) {
    const n = channels.length;
    for (let i = 0; n > 0 && i < channels[0].length; i++) {
      let sum = 0;
      for (const c of channels) sum += c[i];
      this.held[this.at++] = sum / n;
      if (this.at === this.held.length) this.give();
    }
    return true;
  }
}
registerProcessor('hears', Hears);
