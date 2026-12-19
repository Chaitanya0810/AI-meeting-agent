// Adapted from Backchannel, Copyright (c) 2026 Talbert Houle.
// MIT license: see ../LICENSES/BACKCHANNEL-MIT.txt
const SAMPLES_NEEDED = 1600; // About 100 ms at 16 kHz
class PCM16Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._chunk = new Int16Array(SAMPLES_NEEDED);
    this._filled = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const samples = input[0];
    for (let i = 0; i < samples.length; i++) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      this._chunk[this._filled++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      if (this._filled === SAMPLES_NEEDED) {
        const full = this._chunk;
        this._chunk = new Int16Array(SAMPLES_NEEDED);
        this._filled = 0;
        this.port.postMessage(full.buffer, [full.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('pcm16-processor', PCM16Processor);
