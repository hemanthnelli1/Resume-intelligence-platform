// Explicit opt-in only. Use a synthetic WAV, never a personal recording.
// The production check uses Groq transcription and completion quota.
import { chromium, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const live = process.argv.includes("--render");
const wav = resolve(process.env.HEM_TEST_WAV || "synthetic-question.wav");
if (!existsSync(wav) || !wav.endsWith(".wav"))
  throw Error(
    "Provide HEM_TEST_WAV containing a synthetic question about the resume score.",
  );
const interrupt = process.env.HEM_INTERRUPT_WAV;
const expected = interrupt ? 2 : 1;
const baseURL = live
  ? "https://resume-intelligence-platform.onrender.com"
  : "http://127.0.0.1:5081";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--use-file-for-fake-audio-capture=" + wav + "%noloop",
  ],
});
const p = await browser.newPage({
  baseURL,
  viewport: { width: 1380, height: 940 },
});
const b = (name) => p.getByRole("button", { name, exact: true }).first();
const errors = [];
let clips = 0,
  turns = 0;
p.on("pageerror", (e) => errors.push(e.name));
p.on("request", (r) => {
  const path = new URL(r.url()).pathname;
  if (path === "/api/ai/transcribe") clips++;
  if (path === "/api/ai") turns++;
});
p.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status());
});
try {
  if (interrupt) {
    // Inject two synthetic utterances on one stream. The second starts
    // when the browser actually starts reading the first response aloud.
    await p.addInitScript(
      (clips) => {
        window.opens = window.releases = window.cuts = 0;
        const cancel = speechSynthesis.cancel.bind(speechSynthesis);
        speechSynthesis.cancel = () => {
          if (speechSynthesis.speaking) window.cuts++;
          cancel();
        };
        navigator.mediaDevices.getUserMedia = async () => {
          window.opens++;
          const audio = new AudioContext(),
            dest = audio.createMediaStreamDestination();
          await audio.resume();
          const buffers = await Promise.all(
            clips.map((chunk) =>
              audio.decodeAudioData(
                Uint8Array.from(atob(chunk), (c) => c.charCodeAt(0)).buffer,
              ),
            ),
          );
          window.say = (i) => {
            const src = audio.createBufferSource();
            src.buffer = buffers[i];
            src.connect(dest);
            src.start(audio.currentTime + 0.15);
          };
          window.say(0);
          const t = dest.stream.getAudioTracks()[0],
            stop = t.stop.bind(t);
          t.stop = () => {
            window.releases++;
            stop();
            audio.close();
          };
          return dest.stream;
        };
      },
      [wav, interrupt].map((file) => readFileSync(file).toString("base64")),
    );
  }
  if (!live) {
    await p.route("**/api/state*", async (r) => {
      const resp = await r.fetch(),
        state = await resp.json();
      state.ai.audio = true;
      await r.fulfill({ response: resp, json: state });
    });
    await p.route("**/api/ai/transcribe", async (r) => {
      expect(r.request().postDataBuffer().length).toBeGreaterThan(2500);
      await r.fulfill({
        json: {
          text:
            clips === 2
              ? "What can I improve?"
              : "What is my estimated resume score? Answer in five words.",
        },
      });
    });
  }
  await p.goto("/");
  await b("Explore full sample").click();
  await expect(p.getByText("Score breakdown")).toBeVisible({ timeout: 30000 });
  const score = (await (await p.request.get("/api/state")).json()).active.score;
  await b("Ask HEM AI").click();
  await b("Enable external AI").click();
  await expect(p.getByLabel("Speech input")).toHaveValue("groq");
  await expect
    .poll(() =>
      p.getByLabel("Voice", { exact: true }).locator("option").count(),
    )
    .toBeGreaterThan(1);
  // Listen for real browser states. No synthetic recognition events, TTS
  // callbacks, microphone permission changes, or UI automation of Send.
  await p.evaluate(() => {
    const state = document.querySelector(".caption");
    window.phases = [];
    new MutationObserver(() =>
      window.phases.push(state.innerText.toLowerCase().trim()),
    ).observe(state, { childList: true, subtree: true, characterData: true });
  });
  await b("Start voice").click();
  if (interrupt) {
    await p.waitForFunction(
      () =>
        window.phases.some(
          (phase) => phase === "speaking" || phase === "error",
        ),
      null,
      { timeout: 60000 },
    );
    if (
      await p
        .locator(".caption")
        .innerText()
        .then((x) => /error/i.test(x))
    )
      throw Error(await p.getByRole("alert").innerText());
    await p.evaluate(() => window.say(1));
  }
  const done = await p.waitForFunction(
    (expected) => {
      const log = window.phases;
      if (log.includes("error")) return "error";
      return log.filter((phase) => phase === "speaking").length === expected &&
        log.at(-1) === "listening"
        ? "ok"
        : false;
    },
    expected,
    { timeout: 90000 },
  );
  console.log(
    "Capture and voice states",
    await p.evaluate(() => window.phases),
  );
  if ((await done.jsonValue()) !== "ok")
    throw Error(await p.getByRole("alert").innerText());
  await b("End voice call").click();
  expect(clips).toBe(expected);
  expect(turns).toBe(expected);
  const state = await (await p.request.get("/api/state")).json();
  expect(state.messages).toHaveLength(expected);
  if (interrupt) {
    expect(
      await p.evaluate(() => [window.opens, window.releases, window.cuts]),
    ).toEqual([1, 1, 1]);
    expect(state.messages[1].question).toMatch(/improv/i);
    expect(state.messages[1].answer.length).toBeGreaterThan(4);
    expect(state.messages[1].data.sources).toContain("Recent chat");
    console.log(
      "Speech interrupted active playback. Two spoken turns shared one microphone and retained call context.",
    );
  }
  const message = state.messages[0];
  expect(message.question).toMatch(/score/i);
  const numeric = message.answer.replace(/ninety[- ]eight/gi, "98");
  expect(numeric).toContain(String(score));
  console.log(
    "Voice question auto-sent once. Spoken answer contained the correct saved estimate.",
  );
  await expect(p.locator(".spokenSource").first()).toBeVisible();
  await p.locator(".spokenSource").first().click();
  await expect(p.locator("main h1").first()).toHaveText("Overview");
  expect(errors).toEqual([]);
  console.log("Voice citation navigated to analysis.");
} finally {
  try {
    const info = await (await p.request.get("/api/bootstrap")).json();
    if (info.signed) {
      const out = await p.request.post("/api/logout", {
        headers: { "X-CSRF": info.csrf },
        data: {},
      });
      expect(out.ok()).toBe(true);
      console.log("Synthetic guest signed out.");
    }
  } finally {
    await browser.close();
  }
}
