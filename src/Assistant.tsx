import { useRef, useState, useEffect } from "react";
import { Children } from "react";
import Markdown from "react-markdown";
import highlight from "rehype-highlight";
import {
  AudioLines,
  Mic,
  PhoneOff,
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
import Orb from "./Orb";
import { useVoice, spokenText } from "./useVoice";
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
    "general",
    "Which roles fit my resume, and what evidence should I highlight?",
  ],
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
export default function Assistant() {
  const { s, v, job, prompt, reload, notify, run, busy, inspect, go } = useOS();
  const [question, edit] = useState(prompt),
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
    [last, repeat] = useState(""),
    [full, expand] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const previous = useRef<{ question: string; answer: string }[]>([]);
  const [unsaved, keep] = useState<any[]>([]);
  const enabled = s.preferences.external;
  const call = useVoice(!!s.ai.audio, sendQuestion);
  const {
    phase,
    interim,
    active,
    feed,
    error,
    voice,
    choose,
    voices,
    muted,
    synth,
  } = call;
  useEffect(() => {
    if (!active) previous.current = [];
  }, [active]);
  const pending = phase === "thinking" || phase === "transcribing";
  const stop = () => {
    call.end();
    if (pending) show(null);
  };
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (active) stop();
        else expand(false);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [active, pending]);
  useEffect(() => {
    if (!enabled) call.end();
  }, [enabled]);
  useEffect(() => {
    if (log.current)
      log.current.scrollTop =
        s.messages.length || unsaved.length || current
          ? log.current.scrollHeight
          : 0;
  }, [s.messages.length, unsaved.length, current?.answer]);
  function send(q: string) {
    if (!q.trim() || active || pending || !enabled) return;
    void call.send(q);
  }
  async function sendQuestion(
    q: string,
    handsFree: boolean,
    signal: AbortSignal,
  ) {
    if (!enabled) throw Error("Enable external AI to start.");
    if (!handsFree) edit("");
    repeat(q);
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
          question: q,
          page: "HEM AI",
          tool,
          context,
          save,
          voice: handsFree,
          recent:
            handsFree && (!save || !context) ? previous.current : undefined,
          version: context ? v?.id : null,
          job: context ? job?.id : null,
        },
        (e) => {
          if (signal.aborted) return;
          response = {
            ...response,
            answer:
              e.done && typeof e.answer === "string"
                ? e.answer
                : response.answer + (e.token || ""),
            data: e.done ? e : response.data,
          };
          show(response);
        },
        signal,
      );
      if (signal.aborted) return "";
      if (handsFree)
        previous.current = [
          ...previous.current,
          {
            question: q.slice(0, 240),
            answer: spokenText(
              response.answer,
              response.data.sources || [],
            ).slice(0, 300),
          },
        ].slice(-2);
      if (!save) {
        keep((items) => [...items, response].slice(-10));
        show(null);
      }
      if (save) {
        // Speech must not wait for a second network round trip to load history.
        const completed = response;
        void reload()
          .then(() => show((r) => (r === completed ? null : r)))
          .catch(() =>
            notify("Could not refresh history. Your reply is still here."),
          );
      }
      return spokenText(response.answer, response.data.sources || []);
    } catch (e) {
      show((r) => (r === response ? null : r));
      if (!signal.aborted) {
        if (!handsFree) edit(q);
      }
      throw e;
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
  const messages = [...s.messages, ...unsaved, ...(current ? [current] : [])];
  const instruction =
    interim ||
    {
      idle: enabled
        ? "Ask a question out loud. Pause for a reply."
        : "Enable external AI to start a conversation.",
      requesting: "Allow microphone access to begin.",
      listening: "I’m listening. Pause to send.",
      transcribing: "Turning your voice into text…",
      thinking: "Preparing your answer…",
      speaking: active
        ? "Speaking · talk over me to interrupt"
        : "Playing through your speakers",
      interrupted: "Switching back to you…",
      error: "Voice paused. You can start again.",
    }[phase];
  const canInterrupt = phase === "thinking" || phase === "speaking";
  return (
    <section className={"assistantPage " + (full ? "expanded" : "")}>
      <div className="between">
        <div>
          <h1>
            HEM AI
            <span className="signalMark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          </h1>
          <small>Your career coach · Talk hands-free or type a question</small>
        </div>
        <button onClick={() => expand(!full)}>
          {full ? <Minimize /> : <Maximize />}
          {full ? "Exit full screen" : "Full screen"}
        </button>
      </div>
      <div className={"voiceGrid" + (active ? " onCall" : "")}>
        <section className="soundscape" data-phase={phase}>
          <div className="caption" role="status">
            <i />
            {phase}
          </div>
          <Orb phase={phase} feed={feed} />
          <div className="voiceCue" aria-live="polite">
            {instruction}
          </div>
          <div className="controls">
            {active ? (
              <>
                <button
                  className="talk"
                  aria-label="Interrupt and listen"
                  title="Interrupt and listen"
                  disabled={!canInterrupt}
                  onClick={call.start}
                >
                  <Mic />
                </button>
                <button
                  className="hangup"
                  onClick={stop}
                  aria-label="End voice call"
                >
                  <PhoneOff /> End call
                </button>
              </>
            ) : (
              <>
                <button
                  aria-label={
                    muted ? "Enable voice replies" : "Mute voice replies"
                  }
                  title={
                    muted ? "Read typed replies aloud" : "Mute typed replies"
                  }
                  aria-pressed={!muted}
                  disabled={!synth}
                  onClick={call.toggleMute}
                >
                  {muted ? <VolumeX /> : <Volume2 />}
                </button>
                <button
                  className="startLive"
                  disabled={!enabled || pending}
                  onClick={call.start}
                >
                  <Mic />
                  {phase === "speaking"
                    ? "Interrupt and listen"
                    : "Start voice"}
                </button>
                <button
                  aria-label="Stop"
                  title="Stop"
                  disabled={phase === "idle" || phase === "error"}
                  onClick={stop}
                >
                  <Square />
                </button>
              </>
            )}
          </div>
          {!active && (
            <>
              <div className="soundTools">
                <button
                  className="link"
                  disabled={!synth || pending || phase === "speaking"}
                  onClick={call.testSpeaker}
                >
                  <Volume2 /> Test speaker
                </button>
                <details
                  onToggle={(e) => {
                    if (e.currentTarget.open) call.refreshDevices();
                  }}
                >
                  <summary>Voice settings</summary>
                  <div className="voiceChoices">
                    <label>
                      Spoken language
                      <select
                        aria-label="Spoken language"
                        value={call.language}
                        onChange={(e) => call.setLanguage(e.target.value)}
                      >
                        <option value="en">English</option>
                        <option value="auto">
                          {call.mode === "groq"
                            ? "Auto-detect"
                            : "Browser language"}
                        </option>
                        <option value="hi">Hindi</option>
                        <option value="te">Telugu</option>
                        <option value="ta">Tamil</option>
                      </select>
                    </label>
                    {call.mode === "groq" && (
                      <label>
                        Microphone
                        <select
                          aria-label="Microphone"
                          value={call.device}
                          onChange={(e) => call.setDevice(e.target.value)}
                        >
                          <option value="">System default</option>
                          {call.devices
                            .filter((d) => d.deviceId !== "default")
                            .map((d, i) => (
                              <option value={d.deviceId} key={d.deviceId}>
                                {d.label || "Microphone " + (i + 1)}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    {call.groqAvailable && (
                      <label>
                        Speech input
                        <select
                          aria-label="Speech input"
                          value={call.mode}
                          onChange={(e) => call.selectMode(e.target.value)}
                        >
                          <option value="groq">Groq Whisper</option>
                          <option
                            value="browser"
                            disabled={!call.browserAvailable}
                          >
                            Browser speech
                          </option>
                        </select>
                      </label>
                    )}
                    <label>
                      Reply voice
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
                    </label>
                    {call.mode === "groq" && (
                      <label>
                        <input
                          type="checkbox"
                          checked={call.soft}
                          onChange={(e) => call.setSoft(e.target.checked)}
                        />
                        Quieter voice
                      </label>
                    )}
                    <label>
                      <input
                        type="checkbox"
                        checked={call.patient}
                        onChange={(e) => call.setPatient(e.target.checked)}
                      />
                      Longer pauses
                    </label>
                  </div>
                </details>
              </div>
              <small>
                {call.mode === "groq"
                  ? "Voice sends short recordings to Groq for transcription."
                  : "Your browser may send speech to its recognition service."}{" "}
                Speak to interrupt. Say “end call” or press Esc to stop.
              </small>
            </>
          )}
          {active && (
            <>
              <label className="micMeter">
                Mic level{" "}
                <meter
                  aria-label="Mic level"
                  min="0"
                  max="100"
                  value={call.level}
                />
              </label>
              <small>
                Speak to interrupt. Say “end call” or press Esc to stop. If you
                hear an echo, try headphones.
              </small>
            </>
          )}
          {error && (
            <p role="alert" className="failure">
              {error}
            </p>
          )}
        </section>
        <section className="conversation">
          <div className="between">
            <h2>{active ? "Live transcript" : "Conversation"}</h2>
            {!active && !!unsaved.length && (
              <button
                className="link"
                onClick={() => {
                  keep([]);
                  repeat("");
                }}
              >
                Clear unsaved
              </button>
            )}
            {s.messages.length > 0 && !pending && !active && (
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
                you press Start voice.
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
                {active && !messages.length && (
                  <p>
                    Ask your first question out loud. Your conversation will
                    appear here.
                  </p>
                )}
                {!active && !messages.length && (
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
                  <article key={m.id || "temporary-" + i}>
                    <div className="question">{m.question}</div>
                    <div className="answer">
                      <b>HEM AI</b>
                      <Markdown
                        components={{
                          p: ({ children }) => <p>{cited(children, m)}</p>,
                          li: ({ children }) => <li>{cited(children, m)}</li>,
                          strong: ({ children }) => (
                            <strong>{cited(children, m)}</strong>
                          ),
                          em: ({ children }) => <em>{cited(children, m)}</em>,
                          code: ({ children }) => (
                            <code>{cited(children, m)}</code>
                          ),
                        }}
                        skipHtml
                        disallowedElements={["img", "a"]}
                        unwrapDisallowed
                        rehypePlugins={[highlight]}
                      >
                        {m.answer}
                      </Markdown>
                      {m.data.related?.length > 0 && (
                        <div className="matchedQuote">
                          <small>Matching text · found by NEXHEM</small>
                          {m.data.related
                            .filter((label) => m.data.sources?.includes(label))
                            .map((label) => (
                              <button
                                className="spokenSource"
                                key={label}
                                onClick={() =>
                                  run(() => source(label, m.data.version))
                                }
                              >
                                [{label}]
                              </button>
                            ))}
                        </div>
                      )}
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
                            disabled={!synth || pending || active}
                            aria-label="Read aloud"
                            onClick={() => {
                              call.read(
                                spokenText(m.answer, m.data.sources || []),
                              );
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
              {!active && (
                <>
                  {" "}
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
                        onChange={(e) => {
                          keep([]);
                          remember(e.target.checked);
                        }}
                      />
                      Save chat
                    </label>
                  </div>
                  <small>
                    {context
                      ? (v?.name || "No resume") +
                        (job ? " · " + job.name : "") +
                        (save ? " · recent chat" : "")
                      : "No saved context shared"}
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
            </>
          )}
        </section>
      </div>
    </section>
  );
}
