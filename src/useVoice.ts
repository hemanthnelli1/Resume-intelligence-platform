import { capture, likelyEcho } from "./capture";
import { useEffect, useRef, useState } from "react";
import { request } from "./core";
import type { AudioFeed } from "./Orb";

const Speech =
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
const synth = window.speechSynthesis;
const canCapture = !!(
  window.AudioContext &&
  window.AudioWorkletNode &&
  window.WebAssembly
);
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
    [mode, selectMode] = useState(groq && canCapture ? "groq" : "browser");
  const [language, setLanguage] = useState("en"),
    [device, setDevice] = useState(""),
    [devices, setDevices] = useState<MediaDeviceInfo[]>([]),
    [level, setLevel] = useState(0),
    [soft, setSoft] = useState(false),
    [patient, setPatient] = useState(false);
  const state = useRef<Phase>("idle"),
    session = useRef(0),
    inactivity = useRef(0),
    output = useRef(""),
    tail = useRef(0),
    interrupted = useRef(false);
  function move(p: Phase) {
    state.current = p;
    setPhase(p);
    clearTimeout(inactivity.current);
    if (p === "listening")
      inactivity.current = window.setTimeout(
        () => end("Call ended after 90 seconds of silence."),
        90000,
      );
  }
  function refreshDevices() {
    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((d) =>
        setDevices(d.filter((i) => i.kind === "audioinput" && i.deviceId)),
      )
      .catch(() => {});
  }
  const feed = useRef<AudioFeed | null>(null),
    epoch = useRef(0),
    connected = useRef(false),
    cancelInput = useRef<() => void>(() => {}),
    speech = useRef<SpeechSynthesisUtterance | null>(null),
    http = useRef<AbortController | null>(null),
    timer = useRef<number>(0),
    latest = useRef({
      mode,
      voice,
      voices,
      respond,
      muted,
      language,
      device,
      soft,
      patient,
    });
  latest.current = {
    mode,
    voice,
    voices,
    respond,
    muted,
    language,
    device,
    soft,
    patient,
  };

  // Every turn has its own generation. Late mic permission, recognizer callbacks,
  // fetches and playback completions may never reopen a stopped call.
  function reset() {
    ++epoch.current;
    clearTimeout(timer.current);
    http.current?.abort();
    http.current = null;
    if (speech.current) {
      speech.current = null;
      synth?.cancel();
    }
    caption("");
    return epoch.current;
  }
  function disconnect() {
    session.current++;
    connected.current = false;
    clearTimeout(inactivity.current);
    cancelInput.current();
    cancelInput.current = () => {};
    reset();
  }
  function end(message = "") {
    disconnect();
    setLevel(0);
    setActive(false);
    fail(message);
    move(message ? "error" : "idle");
  }
  function play(text: string) {
    const id = reset();
    fail("");
    if (!synth || !window.SpeechSynthesisUtterance)
      return end(
        "Speech output is unavailable. Use the transcript or try Chrome or Edge.",
      );
    output.current = text;
    const segments = text.match(/.{1,190}(?:[.?!,]\s+|\s+|$)|.{1,190}/g) || [];
    if (!segments.length)
      return end("No spoken answer was returned. Please retry.");
    function next() {
      if (epoch.current !== id) return;
      clearTimeout(timer.current);
      if (!segments.length) {
        speech.current = null;
        tail.current = performance.now() + 500;
        move(connected.current ? "listening" : "idle");
        return;
      }
      const line = new SpeechSynthesisUtterance(segments.shift()!);
      speech.current = line;
      line.voice =
        latest.current.voices.find(
          (v) => v.voiceURI === latest.current.voice,
        ) ||
        latest.current.voices.find(
          (v) =>
            v.lang === navigator.language &&
            v.lang.startsWith(latest.current.language),
        ) ||
        latest.current.voices.find((v) =>
          v.lang.startsWith(latest.current.language + "-"),
        ) ||
        null;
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
        move("speaking");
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
    move("thinking");
    const c = (http.current = new AbortController());
    try {
      const reply = await latest.current.respond(q.trim(), call, c.signal);
      if (id !== epoch.current || c.signal.aborted) return;
      http.current = null;
      if (call || !latest.current.muted) play(reply);
      else move("idle");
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
    move("transcribing");
    try {
      const response = await request("ai/transcribe", undefined, {
        method: "POST",
        body: blob,
        headers: {
          "Content-Type": blob.type,
          "X-Speech-Language": latest.current.language,
        },
        signal: AbortSignal.any([c.signal, AbortSignal.timeout(30000)]),
      });
      const { text } = await response.json();
      if (id !== epoch.current) return;
      if (
        !text?.trim() ||
        (interrupted.current && likelyEcho(text, output.current))
      )
        return retry();
      commit(text);
    } catch (e: any) {
      if (id !== epoch.current) return;
      if (/no clear speech/i.test(e.message)) return retry();
      end(
        e.message ||
          "Could not transcribe audio. Try browser speech in Voice settings.",
      );
    }
  }
  function retry() {
    move("listening");
    caption("I couldn’t make that out. Please say it again.");
  }
  function commit(text: string) {
    if (
      /^(?:end (?:the )?call|stop listening|hang up)[.!\s]*$/i.test(text.trim())
    )
      return end();
    void send(text.slice(0, 6000), true);
  }
  function interrupt() {
    interrupted.current =
      state.current === "speaking" || performance.now() < tail.current;
    reset();
    move("listening");
  }
  async function listen() {
    reset();
    const id = ++session.current;
    const valid = () => id === session.current && connected.current;
    function reject(message: string) {
      if (valid()) end(message);
    }
    const { mode, language, soft, patient, device } = latest.current;
    const service = mode === "groq";
    if (!synth || !window.SpeechSynthesisUtterance)
      return reject("Speech output unavailable. Try Chrome or Edge.");
    if (!navigator.mediaDevices?.getUserMedia || (!service && !Speech))
      return reject("Speech input unavailable. Try Chrome or Edge.");
    move("requesting");
    output.current = "";
    tail.current = 0;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          ...(service && device ? { deviceId: { exact: device } } : {}),
        },
      });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (!valid()) {
        release();
        return;
      }
      refreshDevices();
      let ac: AudioContext | undefined, cleanup: (() => void) | undefined;
      cancelInput.current = () => {
        cleanup?.();
        release();
        feed.current = null;
        ac?.close().catch(() => {});
      };
      stream.getAudioTracks()[0].onended = () =>
        reject("Microphone disconnected. Reconnect it and try again.");
      if (window.AudioContext) {
        ac = new AudioContext();
        const node = ac.createAnalyser();
        node.fftSize = 2048;
        const source = ac.createMediaStreamSource(stream);
        source.connect(node);
        feed.current = {
          node,
          samples: new Float32Array(node.fftSize),
          bins: new Uint8Array(node.frequencyBinCount),
        };
        await ac.resume();
        if (!valid()) return;
        if (service) {
          try {
            cleanup = await capture(ac, source, {
              valid,
              phase: () => state.current,
              soft,
              patient,
              detect: () => {
                interrupt();
                caption("I hear you. Pause to send.");
              },
              finish: (clip) => void upload(clip),
              meter: (value) =>
                setLevel(Math.min(100, Math.round(270 * Math.sqrt(value)))),
              error: () =>
                reject(
                  "Audio processing stopped. Try browser speech in Voice settings.",
                ),
            });
            if (!valid()) return;
            move("listening");
          } catch {
            reject(
              "Could not start audio processing. Select browser speech in Voice settings.",
            );
          }
          return;
        }
      }
      // Native Web Speech returns cumulative results. Keep only segments after
      // the previous question, including corrections to interim transcripts.
      let r: any,
        finish = 0,
        restart = 0,
        meter = 0;
      cleanup = () => {
        clearTimeout(finish);
        clearTimeout(restart);
        clearInterval(meter);
        if (r) {
          r.onresult = r.onerror = r.onend = null;
          try {
            r.abort();
          } catch {}
        }
      };
      const analyser = feed.current;
      if (analyser)
        meter = window.setInterval(() => {
          analyser.node.getFloatTimeDomainData(analyser.samples);
          let energy = 0;
          for (const x of analyser.samples) energy += x * x;
          setLevel(
            Math.min(
              100,
              Math.round(
                270 * Math.pow(energy / analyser.samples.length, 0.25),
              ),
            ),
          );
        }, 100);
      function recognize() {
        if (!valid()) return;
        let offset = 0,
          text = "",
          count = 0;
        const rec = (r = new Speech());
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang =
          language === "auto"
            ? navigator.language
            : language === "en" && navigator.language.startsWith("en")
              ? navigator.language
              : { en: "en-US", hi: "hi-IN", te: "te-IN", ta: "ta-IN" }[
                  language
                ] || language;
        function submit() {
          if (!valid() || rec !== r || !text || state.current !== "listening")
            return;
          offset = count;
          const final = text;
          text = "";
          commit(final);
        }
        rec.onresult = (e: any) => {
          if (!valid() || rec !== r) return;
          clearTimeout(finish);
          count = e.results.length;
          const results = Array.from(e.results).slice(offset) as any[];
          const phrase = results
            .map((x) => x[0].transcript.trim())
            .join(" ")
            .trim();
          const playing = state.current === "speaking";
          if (
            !phrase ||
            (!playing && state.current !== "listening") ||
            ((playing || performance.now() < tail.current) &&
              likelyEcho(phrase, output.current))
          ) {
            offset += results.filter((x) => x.isFinal).length;
            text = "";
            return;
          }
          if (playing) interrupt();
          text = phrase;
          caption(text);
          finish = window.setTimeout(
            submit,
            patient ? 1900 : results.every((x) => x.isFinal) ? 850 : 1500,
          );
        };
        rec.onerror = (e: any) => {
          if (!valid() || rec !== r || e.error === "no-speech") return;
          reject(
            e.error === "network"
              ? "Browser recognition is offline. Choose Groq speech or type instead."
              : "Speech recognition stopped. Check microphone permissions or choose another input.",
          );
        };
        rec.onend = () => {
          if (!valid() || rec !== r) return;
          clearTimeout(finish);
          submit();
          r = null;
          restart = window.setTimeout(recognize, 220);
        };
        try {
          rec.start();
        } catch {
          reject("Could not start browser speech. Try another input service.");
        }
      }
      move("listening");
      recognize();
    } catch (e: any) {
      reject(
        e.name === "NotAllowedError"
          ? "Microphone unavailable. Allow microphone access for this site and retry."
          : "Microphone unavailable. Check the selected device and try again.",
      );
    }
  }
  function start() {
    if (connected.current) return interrupt();
    fail("");
    connected.current = true;
    setActive(true);
    void listen();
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
      disconnect();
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
    device,
    setDevice,
    devices,
    refreshDevices,
    level,
    language,
    setLanguage,
    soft,
    setSoft,
    patient,
    setPatient,
    browserAvailable: !!Speech,
    groqAvailable: !!(groq && canCapture),
    synth,
    toggleMute() {
      if (!muted && speech.current) end();
      setMuted(!muted);
    },
    send,
    testSpeaker() {
      play("This is HEM AI. You can talk to me and interrupt at any time.");
    },
    read(text: string) {
      setMuted(false);
      play(text);
    },
  };
}
