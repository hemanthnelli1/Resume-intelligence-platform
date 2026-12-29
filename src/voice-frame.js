// Downmixing is done by the explicit single-channel AudioWorkletNode.
// Integrate the input across render blocks, including at 44.1 kHz. No monitor output.
class VoiceFrames extends AudioWorkletProcessor {
  frame = new Int16Array(320);
  index = 0;
  phase = 0;
  sum = 0;
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const sample of input) {
      let remaining = 16000;
      while (remaining > 0) {
        const step = Math.min(remaining, sampleRate - this.phase);
        this.phase += step;
        remaining -= step;
        this.sum += sample * step;
        if (this.phase === sampleRate) {
          this.frame[this.index++] = Math.round(
            32767 * Math.min(1, Math.max(-1, this.sum / sampleRate)),
          );
          this.phase = this.sum = 0;
          if (this.index === this.frame.length) {
            this.port.postMessage(this.frame, [this.frame.buffer]);
            this.frame = new Int16Array(320);
            this.index = 0;
          }
        }
      }
    }
    return true;
  }
}
registerProcessor("voice-frames", VoiceFrames);
