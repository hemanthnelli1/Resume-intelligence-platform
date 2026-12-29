import { useRef, useState, useEffect } from "react";
import { Children } from "react";
import Markdown from "react-markdown";
import highlight from "rehype-highlight";
import {
  AudioLines,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Send,
  Maximize,
  Minimize,
  Copy,
  RotateCw,
} from "lucide-react";
import { useOS, stream, api, Remove } from "./core";
import Orb, { type AudioFeed } from "./Orb";
const tools = {
  general: "Career guidance",
  resume: "Explain my score",
  skill: "Review skill gaps",
  jobs: "Compare opportunities",
  question: "Interview questions",
  projects: "Improve projects",
  roadmap: "Plan learning",
  answer: "Review an answer",
  versions: "Compare versions",
  rewrite: "Improve my summary",
};
const prompts = [
  [
    "resume",
    "Why did I receive this ATS score? Explain my biggest weakness with evidence.",
  ],
  ["skill", "Which job requirements are not mentioned in my resume?"],
  ["jobs", "How well do I match my selected job?"],
  ["projects", "How can I improve my project description?"],
  ["roadmap", "What should I learn next?"],
  ["question", "Ask me one interview question based on my resume."],
  ["rewrite", "Help me improve my professional summary without adding claims."],
];
const Speech =
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
export default function Assistant() {
  const { s, v, job, prompt, reload, notify, run, busy, inspect, go } = useOS();
  const [phase, set] = useState("idle"),
    [question, edit] = useState(prompt),
    [tool, select] = useState(
      prompt.startsWith("Review this")
        ? "answer"
        : prompt.startsWith("Compare my")
          ? "jobs"
          : "general",
    );
  const [context, include] = useState(!!v),
    [save, remember] = useState(true),
    [current, show] = useState<any>(null),
    [error, fail] = useState(""),
    [last, repeat] = useState(""),
    [full, expand] = useState(false);
  const [voices, list] = useState<SpeechSynthesisVoice[]>([]),
    [voice, choose] = useState(""),
    [muted, mute] = useState(true),
    [pending, wait] = useState(false),
    [interim, transcribe] = useState("");
  const feed = useRef<AudioFeed | null>(null),
    mic = useRef<MediaStream | null>(null),
    audio = useRef<AudioContext | null>(null),
    rec = useRef<any>(null),
    token = useRef(0),
    speech = useRef<SpeechSynthesisUtterance | null>(null),
    ctrl = useRef<AbortController | null>(null),
    log = useRef<HTMLDivElement>(null),
    live = useRef(true);
  const synth = window.speechSynthesis,
    enabled = s.preferences.external;
  function release() {
    token.current++;
    if (rec.current) {
      const r = rec.current;
      rec.current = null;
      r.onresult = r.onend = r.onerror = null;
      r.abort();
    }
    mic.current?.getTracks().forEach((track) => track.stop());
    mic.current = null;
    feed.current = null;
    audio.current?.close().catch(() => {});
    audio.current = null;
  }
  function silence() {
    if (speech.current) {
      speech.current = null;
      synth?.cancel();
    }
  }
  function stop() {
    release();
    silence();
    ctrl.current?.abort();
    transcribe("");
    set("idle");
  }
  function problem(message) {
    release();
    silence();
    fail(message);
    set("error");
  }
  function read(text: string) {
    if (!synth)
      return problem(
        "Voice output is unavailable. The transcript is still here.",
      );
    release();
    silence();
    fail("");
    const line = (speech.current = new SpeechSynthesisUtterance(
      text.replace(/[*#`]/g, "").slice(0, 4000),
    ));
    line.voice = voices.find((x) => x.voiceURI === voice) || null;
    line.onstart = () => {
      if (line === speech.current) set("speaking");
    };
    line.onend = () => {
      if (line === speech.current) {
        speech.current = null;
        set("idle");
      }
    };
    line.onerror = () => {
      if (line === speech.current)
        problem(
          "Speech playback failed. Try another voice or read the transcript.",
        );
    };
    synth.speak(line);
  }
  async function listen() {
    if (phase === "listening") {
      stop();
      return;
    }
    const interrupt = phase === "speaking";
    stop();
    fail("");
    if (!Speech || !navigator.mediaDevices?.getUserMedia)
      return problem(
        "Speech recognition is unavailable in this browser. Type your question instead.",
      );
    set(interrupt ? "interrupted" : "requesting");
    const id = token.current;
    try {
      const source = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== token.current) {
        source.getTracks().forEach((t) => t.stop());
        return;
      }
      mic.current = source;
      if (window.AudioContext) {
        const ac = (audio.current = new AudioContext());
        const node = ac.createAnalyser();
        node.fftSize = 1024;
        node.smoothingTimeConstant = 0.7;
        ac.createMediaStreamSource(source).connect(node);
        feed.current = {
          node,
          samples: new Float32Array(node.fftSize),
          bins: new Uint8Array(node.frequencyBinCount),
        };
        await ac.resume();
      }
      if (token.current !== id) return;
      const r = (rec.current = new Speech());
      r.interimResults = true;
      r.lang = navigator.language || "en-US";
      r.onresult = (e) => {
        if (id !== token.current) return;
        let draft = "";
        for (let k = e.resultIndex; k < e.results.length; k++) {
          const part = e.results[k][0].transcript;
          if (e.results[k].isFinal)
            edit((q) => (q + " " + part).trim().slice(0, 6000));
          else draft += part;
        }
        transcribe(draft);
      };
      r.onerror = () => {
        if (id === token.current)
          problem(
            "Speech recognition stopped. Check microphone permissions or type your question.",
          );
      };
      r.onend = () => {
        if (id === token.current) {
          release();
          set("idle");
          transcribe("");
        }
      };
      r.start();
      set("listening");
    } catch {
      if (token.current === id)
        problem("Microphone unavailable. Allow access and retry, or use text.");
    }
  }
  useEffect(() => {
    live.current = true;
    function update() {
      list(synth?.getVoices() || []);
    }
    update();
    synth?.addEventListener?.("voiceschanged", update);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    const hide = () => {
      if (document.hidden) {
        release();
        silence();
        set((p) => (p === "thinking" ? p : "idle"));
      }
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("keydown", escape);
    return () => {
      live.current = false;
      release();
      silence();
      ctrl.current?.abort();
      synth?.removeEventListener?.("voiceschanged", update);
      window.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  useEffect(() => {
    if (log.current)
      log.current.scrollTop =
        s.messages.length || current ? log.current.scrollHeight : 0;
  }, [s.messages.length, current?.answer]);
  async function send(q: string) {
    if (!q.trim() || pending || !enabled) return;
    stop();
    fail("");
    edit("");
    repeat(q);
    wait(true);
    set("thinking");
    const c = (ctrl.current = new AbortController());
    let response = {
      question: q,
      answer: "",
      data: { sources: [] as string[], version: context ? v?.id : null },
    };
    show(response);
    try {
      await stream(
        "ai",
        {
          question: q.trim(),
          page: "HEM AI",
          tool,
          context,
          save,
          version: context ? v?.id : null,
          job: context ? job?.id : null,
        },
        (e) => {
          response = {
            ...response,
            answer: response.answer + (e.token || ""),
            data: e.done ? e : response.data,
          };
          show(response);
        },
        c.signal,
      );
      if (!live.current) return;
      if (save) {
        await reload();
        show(null);
      }
      if (!c.signal.aborted && live.current) {
        if (!muted) read(response.answer);
        else set("idle");
      }
    } catch (e: any) {
      if (live.current) {
        show(null);
        edit(q);
        if (!c.signal.aborted)
          problem(e.message + " Your local analysis is still available.");
      }
    } finally {
      ctrl.current = null;
      wait(false);
    }
  }
  async function source(label, version) {
    if (label === "Recent chat") {
      log.current?.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (label === "Learning") {
      go(7);
      return;
    }
    if (label === "Last practice") {
      go(6);
      return;
    }
    if (label === "Versions") {
      go(8);
      return;
    }
    if (label === "Project Proof") {
      go(5);
      return;
    }
    if (["Opportunities", "Job fit", "Target role", "Gaps"].includes(label)) {
      go(3);
      return;
    }
    if (!version || !s.versions.some((item) => item.id === version)) {
      notify("The source version is no longer available.");
      return;
    }
    if (version !== v?.id) await reload(version);
    const match = / L(\d+)$/.exec(label);
    if (match) inspect(+match[1] - 1);
    else if (label === "Related evidence" || label === "Skills") go(2);
    else go(0);
  }
  function cited(children, m) {
    return Children.map(children, (child) =>
      typeof child === "string"
        ? child.split(/(\[[^\]\n]{1,70}\])/g).map((part, n) => {
            const label = part.slice(1, -1);
            if (!part.startsWith("[") || !m.data.sources?.includes(label))
              return part;
            return (
              <button
                className="spokenSource"
                key={n}
                onClick={() => run(() => source(label, m.data.version))}
              >
                {part}
              </button>
            );
          })
        : child,
    );
  }
  const messages = current ? [...s.messages, current] : s.messages;
  return (
    <section className={"assistantPage " + (full ? "expanded" : "")}>
      <div className="between">
        <div>
          <h1>HEM AI</h1>
          <small>Career assistant · Inspired by Hemanth Nelli</small>
        </div>
        <button onClick={() => expand(!full)}>
          {full ? <Minimize /> : <Maximize />}
          {full ? "Exit full screen" : "Full screen"}
        </button>
      </div>
      <div className="voiceGrid">
        <section className="soundscape">
          <div className="caption">
            <i />
            {phase}
          </div>
          <Orb phase={phase} feed={feed} />
          <small>
            {interim ||
              (phase === "listening" && feed.current
                ? "Microphone · live amplitude and frequency"
                : phase === "speaking"
                  ? "Speech playback · state animation"
                  : phase === "thinking"
                    ? "Reading the selected evidence…"
                    : "Type a question or start listening")}
          </small>
          <div className="controls">
            <button
              aria-label={muted ? "Enable voice replies" : "Mute voice replies"}
              aria-pressed={!muted}
              disabled={!synth}
              onClick={() => {
                if (!muted) {
                  silence();
                  if (phase === "speaking") set("idle");
                }
                mute(!muted);
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              className="talk"
              disabled={!enabled || pending}
              aria-label={
                phase === "listening"
                  ? "Stop listening"
                  : phase === "speaking"
                    ? "Interrupt and listen"
                    : "Listen"
              }
              onClick={listen}
            >
              {phase === "listening" ? <MicOff /> : <Mic />}
            </button>
            <button
              aria-label="Stop"
              disabled={phase === "idle" && !pending}
              onClick={stop}
            >
              <Square />
            </button>
          </div>
          <select
            aria-label="Voice"
            value={voice}
            onChange={(e) => choose(e.target.value)}
            disabled={!synth}
          >
            <option value="">System voice</option>
            {voices.map((v, i) => (
              <option key={i} value={v.voiceURI}>
                {v.name} · {v.lang}
              </option>
            ))}
          </select>
          <small>
            {Speech
              ? "Your browser may send speech to its recognition service. Review the transcript before sending."
              : "Speech recognition unavailable. Text input works here."}
          </small>
        </section>
        <section className="conversation">
          <div className="between">
            <h2>Conversation</h2>
            {s.messages.length > 0 && !pending && (
              <Remove kind="messages" id={0} label="Clear conversation" />
            )}
          </div>
          {!enabled ? (
            <div className="consent">
              <AudioLines />
              <h2>Ask about your resume</h2>
              <p>
                Enable external AI to send your questions and selected context
                to{" "}
                {s.ai.provider === "None"
                  ? "the configured provider"
                  : s.ai.provider}
                . Remove private details first. Your microphone stays off until
                you press Listen.
              </p>
              <button
                disabled={busy}
                className="solid"
                onClick={() =>
                  run(async () => {
                    await api("profile", { external: true });
                    await reload();
                  })
                }
              >
                Enable external AI
              </button>
              <button onClick={() => go(0)}>View local analysis</button>
            </div>
          ) : (
            <>
              <div className="transcript" ref={log} role="log">
                {!messages.length && (
                  <>
                    <p>
                      {v
                        ? "Start with evidence from " + v.name
                        : "Analyze a resume for personalized feedback."}
                    </p>
                    {!v && (
                      <button onClick={() => go(1)}>Analyze my resume</button>
                    )}
                    {prompts.map(([id, p]) => (
                      <button
                        className="list"
                        key={id}
                        onClick={() => {
                          select(id);
                          edit(p);
                        }}
                      >
                        {p}
                      </button>
                    ))}
                  </>
                )}
                {messages.map((m, i) => (
                  <article key={m.id || "new"}>
                    <div className="question">{m.question}</div>
                    <div className="answer">
                      <b>HEM AI</b>
                      <Markdown
                        components={{
                          p: ({ children }) => <p>{cited(children, m)}</p>,
                          li: ({ children }) => <li>{cited(children, m)}</li>,
                        }}
                        skipHtml
                        disallowedElements={["img", "a"]}
                        unwrapDisallowed
                        rehypePlugins={[highlight]}
                      >
                        {m.answer}
                      </Markdown>
                      {!!m.data.sources?.length && (
                        <details>
                          <summary>
                            Evidence supplied · {m.data.sources.length}
                          </summary>
                          <small>
                            Check claims against the original. Interpretations
                            are unverified.
                          </small>
                          <div className="row">
                            {m.data.sources.map((label) => (
                              <button
                                key={label}
                                onClick={() =>
                                  run(() => source(label, m.data.version))
                                }
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </details>
                      )}
                      {m.answer && (
                        <div className="row">
                          <button
                            aria-label="Copy response"
                            onClick={() =>
                              run(async () => {
                                await navigator.clipboard.writeText(m.answer);
                                notify("Copied");
                              })
                            }
                          >
                            <Copy />
                          </button>
                          <button
                            disabled={!synth || pending}
                            aria-label="Read aloud"
                            onClick={() => {
                              mute(false);
                              read(m.answer);
                            }}
                          >
                            <Volume2 />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <div className="row options">
                <select
                  aria-label="Assistant task"
                  value={tool}
                  onChange={(e) => select(e.target.value)}
                >
                  {Object.entries(tools).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <label>
                  <input
                    type="checkbox"
                    checked={context}
                    onChange={(e) => include(e.target.checked)}
                  />
                  Share context
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={save}
                    onChange={(e) => remember(e.target.checked)}
                  />
                  Save chat
                </label>
              </div>
              <small>
                {context
                  ? (v?.name || "No resume") +
                    (job ? " · " + job.name : "") +
                    (save ? " · recent chat" : "")
                  : "No resume or history shared"}
              </small>
              <form
                className="composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  send(question);
                }}
              >
                <textarea
                  aria-label="Ask HEM AI"
                  maxLength={6000}
                  value={question}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      send(question);
                    }
                  }}
                  onChange={(e) => edit(e.target.value)}
                  placeholder="Ask HEM AI…"
                />
                <button
                  type="submit"
                  aria-label="Send"
                  className="solid"
                  disabled={!question.trim() || pending}
                >
                  <Send />
                </button>
              </form>
              {(last || s.messages.length > 0) && !pending && (
                <button
                  className="link"
                  onClick={() => send(last || s.messages.at(-1).question)}
                >
                  <RotateCw />
                  {error ? "Retry" : "Regenerate"}
                </button>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="failure">
              {error}
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
