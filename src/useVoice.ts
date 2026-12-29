import { useEffect, useRef, useState } from "react";
import { request } from "./core";
import type { AudioFeed } from "./Orb";

const Speech =
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
const synth = window.speechSynthesis;
const mime = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
].find((type) => window.MediaRecorder?.isTypeSupported(type));

export function spokenText(answer: string, sources: string[]) {
  return answer
    .replace(/\[([^\]\n]+)\]/g, (all, label) =>
      sources.includes(label) ? "" : all,
    )
    .replace(/https?:\/\/\S+/g, "link in the transcript")
    .replace(/[*#`_]/g, "")
    .replace(/\s+([.,?!])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

type Turn = (q: string, call: boolean, signal: AbortSignal) => Promise<string>;
type Phase =
  | "idle"
  | "requesting"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "interrupted"
  | "error";

export function useVoice(groq: boolean, respond: Turn) {
  const [phase, setPhase] = useState<Phase>("idle"),
    [active, setActive] = useState(false),
    [muted, setMuted] = useState(true),
    [error, fail] = useState(""),
    [interim, caption] = useState(""),
    [voices, list] = useState<SpeechSynthesisVoice[]>([]),
    [voice, choose] = useState(""),
    [mode, selectMode] = useState(
      groq && mime && window.AudioContext ? "groq" : "browser",
    );
  const feed = useRef<AudioFeed | null>(null),
    epoch = useRef(0),
    connected = useRef(false),
    cancelInput = useRef<() => void>(() => {}),
    speech = useRef<SpeechSynthesisUtterance | null>(null),
    http = useRef<AbortController | null>(null),
    timer = useRef<number>(0),
    latest = useRef({ mode, voice, voices, respond, muted });
  latest.current = { mode, voice, voices, respond, muted };

  // Every turn has its own generation. Late mic permission, recognizer callbacks,
  // fetches and playback completions may never reopen a stopped call.
  function reset() {
    ++epoch.current;
    clearTimeout(timer.current);
    cancelInput.current();
    cancelInput.current = () => {};
    http.current?.abort();
    http.current = null;
    if (speech.current) {
      speech.current = null;
      synth?.cancel();
    }
    caption("");
    return epoch.current;
  }
  function end(message = "") {
    connected.current = false;
    setActive(false);
    reset();
    fail(message);
    setPhase(message ? "error" : "idle");
  }
  function play(text: string) {
    const id = reset();
    fail("");
    if (!synth || !window.SpeechSynthesisUtterance)
      return end(
        "Speech output is unavailable. Use the transcript or try Chrome or Edge.",
      );
    const segments = text.match(/.{1,190}(?:[.?!,]\s+|\s+|$)|.{1,190}/g) || [];
    if (!segments.length)
      return end("No spoken answer was returned. Please retry.");
    function next() {
      if (epoch.current !== id) return;
      clearTimeout(timer.current);
      if (!segments.length) {
        speech.current = null;
        if (connected.current && !document.hidden) {
          // Let the speaker tail decay before opening the microphone.
          timer.current = window.setTimeout(() => {
            if (epoch.current === id) void listen(false);
          }, 350);
        } else setPhase("idle");
        return;
      }
      const line = new SpeechSynthesisUtterance(segments.shift()!);
      speech.current = line;
      line.voice =
        latest.current.voices.find(
          (v) => v.voiceURI === latest.current.voice,
        ) || null;
      if (line.voice) line.lang = line.voice.lang;
      const playbackError = () => {
        if (epoch.current === id && speech.current === line)
          end(
            "Speech playback failed. Choose another voice or press Read aloud to retry.",
          );
      };
      line.onstart = () => {
        if (epoch.current !== id || speech.current !== line) return;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(playbackError, 45000);
        setPhase("speaking");
      };
      line.onerror = playbackError;
      line.onend = () => {
        if (speech.current === line) next();
      };
      timer.current = window.setTimeout(playbackError, 10000);
      try {
        synth.resume?.();
        synth.speak(line);
      } catch {
        playbackError();
      }
    }
    next();
  }
  async function send(q: string, call = false) {
    if (!q.trim() || (call && !connected.current)) return;
    const id = reset();
    fail("");
    setPhase("thinking");
    const c = (http.current = new AbortController());
    try {
      const reply = await latest.current.respond(q.trim(), call, c.signal);
      if (id !== epoch.current || c.signal.aborted) return;
      http.current = null;
      if (call || !latest.current.muted) play(reply);
      else setPhase("idle");
    } catch (e: any) {
      if (id === epoch.current)
        end(
          (e.message || "No response received.") +
            " Your local analysis is still available.",
        );
    }
  }
  async function upload(blob: Blob) {
    const id = reset();
    const c = (http.current = new AbortController());
    setPhase("transcribing");
    try {
      const response = await request("ai/transcribe", undefined, {
        method: "POST",
        body: blob,
        headers: { "Content-Type": blob.type },
        signal: AbortSignal.any([c.signal, AbortSignal.timeout(30000)]),
      });
      const { text } = await response.json();
      if (id !== epoch.current) return;
      if (!text?.trim())
        return end(
          "No clear speech detected. Start again and try a shorter question.",
        );
      void send(text, true);
    } catch (e: any) {
      if (id === epoch.current)
        end(
          e.message || "Could not transcribe audio. Retry with browser speech.",
        );
    }
  }
  async function listen(interrupt: boolean) {
    const id = reset();
    fail("");
    const valid = () => epoch.current === id && connected.current;
    const reject = (message: string) => {
      if (valid()) end(message);
    };
    const service = latest.current.mode === "groq";
    if (!synth || !window.SpeechSynthesisUtterance)
      return end(
        "Your browser cannot speak replies. Try Chrome or Edge or type your question.",
      );
    if (!navigator.mediaDevices?.getUserMedia || (!service && !Speech))
      return end(
        "Speech recognition unavailable. Try another input service or type your question.",
      );
    setPhase(interrupt ? "interrupted" : "requesting");
    try {
      const input = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!valid()) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      let ac: AudioContext | undefined,
        recognition: any,
        recorder: MediaRecorder | undefined,
        watch = 0,
        finish = 0;
      const close = () => {
        clearInterval(watch);
        clearTimeout(finish);
        if (recognition) {
          recognition.onresult = recognition.onerror = recognition.onend = null;
          try {
            recognition.abort();
          } catch {}
        }
        if (recorder) {
          recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
          if (recorder.state !== "inactive") recorder.stop();
        }
        input.getTracks().forEach((t) => t.stop());
        feed.current = null;
        ac?.close().catch(() => {});
      };
      cancelInput.current = close;
      input.getAudioTracks()[0].onended = () =>
        reject("Microphone disconnected. Reconnect it and try again.");
      if (window.AudioContext) {
        ac = new AudioContext();
        const node = ac.createAnalyser();
        node.fftSize = 2048;
        node.smoothingTimeConstant = 0.7;
        ac.createMediaStreamSource(input).connect(node);
        feed.current = {
          node,
          samples: new Float32Array(node.fftSize),
          bins: new Uint8Array(node.frequencyBinCount),
        };
        await ac.resume();
        if (!valid()) return;
      }
      setPhase("listening");
      if (service) {
        const analyser = feed.current;
        if (!mime || !analyser)
          return reject("Select browser speech on this device.");
        const parts: Blob[] = [];
        const record = (recorder = new MediaRecorder(input, {
          mimeType: mime,
          audioBitsPerSecond: 48000,
        }));
        record.ondataavailable = (e) => {
          if (valid() && e.data.size) parts.push(e.data);
        };
        record.onerror = () =>
          reject("Recording stopped unexpectedly. Try another input service.");
        record.onstop = () => {
          if (valid()) void upload(new Blob(parts, { type: mime }));
        };
        record.start(400);
        const start = performance.now();
        let lastSound = start,
          loud = 0,
          heard = false,
          noise = 0.002;
        watch = window.setInterval(() => {
          if (!valid()) return;
          const now = performance.now();
          analyser.node.getFloatTimeDomainData(analyser.samples);
          let energy = 0;
          for (const x of analyser.samples) energy += x * x;
          const level = Math.sqrt(energy / analyser.samples.length);
          const audible = level > Math.max(0.012, Math.min(0.065, noise * 3.2));
          if (audible) {
            loud++;
            lastSound = now;
            if (loud >= 4 && !heard) {
              heard = true;
              caption("Listening · pause to send");
            }
          } else {
            noise = noise * 0.94 + level * 0.06;
            if (!heard) loud = Math.max(0, loud - 1);
          }
          if (!heard && now - start > 14000)
            return reject(
              "No speech detected. Check your microphone and start again.",
            );
          if (heard && (now - lastSound > 1050 || now - start > 29800)) {
            clearInterval(watch);
            record.stop();
          }
        }, 45);
        return;
      }
      // Browser results are cumulative. Replace revisions, never append the
      // same final segment twice or merge it with a user's unsent typed draft.
      const r = (recognition = new Speech());
      r.continuous = true;
      r.interimResults = true;
      r.lang = navigator.language || "en-US";
      let final = "",
        sent = false;
      const commit = () => {
        if (!valid() || sent || !final.trim()) return;
        sent = true;
        void send(final.slice(0, 6000), true);
      };
      r.onresult = (e: any) => {
        if (!valid()) return;
        clearTimeout(finish);
        const results = Array.from(e.results) as any[];
        const pieces = (rows: any[]) =>
          rows
            .map((x) => x[0].transcript.trim())
            .join(" ")
            .trim();
        final = pieces(results.filter((x) => x.isFinal));
        caption(pieces(results));
        if (final && results.every((x) => x.isFinal))
          finish = window.setTimeout(commit, 650);
      };
      r.onerror = (e: any) => {
        if (e.error === "no-speech" && final) return commit();
        reject(
          e.error === "network"
            ? "Browser recognition is offline. Choose Groq speech if available or type instead."
            : "Speech recognition stopped. Check microphone permissions or try a different input.",
        );
      };
      r.onend = () => {
        if (final) commit();
        else reject("No complete question was heard. Start voice again.");
      };
      timer.current = window.setTimeout(
        () =>
          final ? commit() : reject("Voice timed out. Try a shorter question."),
        35000,
      );
      r.start();
    } catch (e: any) {
      reject(
        e.name === "NotAllowedError"
          ? "Microphone unavailable. Allow microphone access for this site and retry."
          : "Microphone unavailable. Check your input device and try again.",
      );
    }
  }
  function start() {
    connected.current = true;
    setActive(true);
    void listen(phase === "speaking" || phase === "thinking");
  }
  useEffect(() => {
    const update = () => list(synth?.getVoices() || []);
    update();
    synth?.addEventListener?.("voiceschanged", update);
    const hide = () => {
      if (document.hidden && (connected.current || speech.current)) end();
    };
    const leave = () => end();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      connected.current = false;
      reset();
      synth?.removeEventListener?.("voiceschanged", update);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  return {
    phase,
    interim,
    active,
    feed,
    start,
    end,
    error,
    voice,
    choose,
    voices,
    muted,
    mode,
    selectMode,
    browserAvailable: !!Speech,
    groqAvailable: !!(groq && mime && window.AudioContext),
    synth,
    toggleMute() {
      if (!muted && speech.current) end();
      setMuted(!muted);
    },
    send,
    read(text: string) {
      setMuted(false);
      play(text);
    },
  };
}
