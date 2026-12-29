import createDetector, { VADMode, VADEvent } from "@ozymandiasthegreat/vad";
import framesURL from "./voice-frame.js?url&no-inline";

// Whisper consumes mono 16 kHz. Keep the audio lossless, in memory, for one turn.
function wave(frames: Int16Array[]) {
  const length = frames.length * 640;
  const data = new ArrayBuffer(44 + length);
  const header = new DataView(data);
  const put = (index: number, value: string) => {
    for (let n = 0; n < value.length; n++)
      header.setUint8(index + n, value.charCodeAt(n));
  };
  put(0, "RIFF");
  header.setUint32(4, length + 36, true);
  put(8, "WAVEfmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, 16000, true);
  header.setUint32(28, 32000, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  put(36, "data");
  header.setUint32(40, length, true);
  let pos = 44;
  for (const frame of frames)
    for (const sample of frame) {
      header.setInt16(pos, sample, true);
      pos += 2;
    }
  return new Blob([data], { type: "audio/wav" });
}

export async function capture(
  context: AudioContext,
  input: MediaStreamAudioSourceNode,
  options: {
    valid: () => boolean;
    phase: () => string;
    detect: () => void;
    finish: (clip: Blob) => void;
    meter: (level: number) => void;
    error: () => void;
    patient: boolean;
    soft: boolean;
  },
) {
  const [Detector] = await Promise.all([
    createDetector(),
    context.audioWorklet.addModule(framesURL),
  ]);
  if (!options.valid()) return;
  const node = new AudioWorkletNode(context, "voice-frames", {
    channelCount: 1,
    channelCountMode: "explicit",
    numberOfOutputs: 0,
  });
  const vad = new Detector(VADMode.LOW_BITRATE, 16000);
  let lead: Int16Array[] = [],
    turn: Int16Array[] = [];
  let noise = 0.0015,
    onset = 0,
    quiet = 0,
    ticks = 0,
    peak = 0;
  node.onprocessorerror = options.error;
  node.port.onmessage = ({ data: frame }: MessageEvent<Int16Array>) => {
    if (!options.valid()) return;
    let energy = 0;
    for (const x of frame) energy += x * x;
    const level = Math.sqrt(energy / frame.length) / 32768;
    peak = Math.max(peak, level);
    if (++ticks % 5 === 0) {
      options.meter(peak);
      peak = 0;
    }
    const phase = options.phase(),
      playing = phase === "speaking";
    if (!playing && phase !== "listening") {
      lead = [];
      turn = [];
      onset = 0;
      return;
    }
    // Require sustained voiced sound over the room floor. During playback the
    // browser's acoustic echo canceller is on and the threshold is stricter.
    const threshold =
      Math.max(options.soft ? 0.0018 : 0.0035, Math.min(0.018, noise * 2.1)) *
      (playing ? 1.8 : 1);
    const voiced = vad.processFrame(frame) === VADEvent.VOICE;
    const heard = voiced && level > threshold;
    if (!voiced && !playing && !turn.length)
      noise = noise * 0.96 + level * 0.04;
    if (!turn.length) {
      lead.push(frame);
      if (lead.length > 22) lead.shift();
      onset = heard ? onset + 1 : Math.max(0, onset - 1);
      if (onset < (playing ? 8 : 4)) return;
      // Keep 440 ms of lead-in so that cancelling speech never clips the first word.
      options.detect();
      turn = lead;
      lead = [];
      quiet = 0;
      onset = 0;
      return;
    }
    turn.push(frame);
    quiet = heard ? 0 : quiet + 1;
    if (quiet >= (options.patient ? 92 : 56) || turn.length >= 1500) {
      const clip = wave(turn);
      turn = [];
      quiet = 0;
      options.finish(clip);
    }
  };
  input.connect(node);
  return () => {
    node.port.onmessage = null;
    node.port.close();
    input.disconnect(node);
    vad.destroy();
    lead = [];
    turn = [];
  };
}

export function likelyEcho(text: string, output: string) {
  const words = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\d]+/gu, " ")
      .trim();
  const phrase = words(text),
    spoken = words(output);
  if (!phrase || !spoken) return false;
  return (" " + spoken + " ").includes(" " + phrase + " ");
}
