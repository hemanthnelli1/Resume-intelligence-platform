import { test, expect, type Page } from "@playwright/test";
import { pages, sample, sampleJob } from "../src/core";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const nav = async (p: Page, i: number) => {
  const tabs = {
    4: "Roles",
    5: "Project Proof",
    6: "Interviews",
    7: "Roadmap",
    10: "Toolkit",
  };
  const parent = tabs[i] ? 2 : i;
  await p
    .locator("aside nav")
    .getByRole("button", { name: pages[parent], exact: true })
    .click();
  if (tabs[i])
    await p
      .locator(".switches")
      .getByRole("button", { name: tabs[i], exact: true })
      .click();
  await expect(p.locator("main h1").first()).toHaveText(
    i === 1 ? "Let’s understand your resume." : pages[parent],
  );
  await expect(p.locator(".signature strong")).toHaveText("HEMANTH NELLI.");
};
const shot = async (p: Page, name: string) => {
  await p.evaluate(() => document.fonts.ready);
  if (test.info().project.name === "render") return;
  await p.screenshot({
    path: "screenshots/nexhem-" + name + ".png",
    animations: "disabled",
  });
};
test.beforeEach(async ({ page: p }) => {
  p.on("pageerror", (e) => {
    throw e;
  });
  await p.goto("/");
});
test.afterEach(async ({ page: p }, info) => {
  if (info.project.name !== "render") return;
  const session = await (await p.request.get("/api/bootstrap")).json();
  if (session.signed) {
    const res = await p.request.post("/api/logout", {
      headers: { "X-CSRF": session.csrf },
      data: {},
    });
    expect(res.ok()).toBe(true);
  }
  expect(session.temporaryStorage).toBe(false);
});
test("preview, role evidence, graph, all pages and responsive themes @public-demo", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await expect(button(p, "Explore full sample")).toBeVisible();
  await expect(p.locator(".sampleResult")).toBeVisible();
  await shot(p, "home");
  await expect(p.locator(".heroSpot")).toHaveCount(1);
  await expect(p.locator(".voiceLink")).toBeVisible();
  await expect(p.locator(".creatorArt svg")).toBeVisible();
  await expect(p.locator(".creatorArt #signatureInk stop")).toHaveCount(3);
  await expect(p.locator(".creatorArt text").nth(1)).toHaveText(
    "HEMANTH NELLI",
  );
  await expect(p.locator(".creatorArt text").nth(1)).toHaveCSS(
    "fill",
    /signatureInk/,
  );
  await p.locator(".signature").scrollIntoViewIfNeeded();
  if (test.info().project.name !== "render")
    await p.locator(".signature").screenshot({
      path: "screenshots/nexhem-signature.png",
      animations: "disabled",
    });
  await button(p, "Back to top").click();
  await button(p, "Next insight").click();
  await expect(p.locator(".sampleResult")).toContainText("skills detected");
  await button(p, "Explore full sample").click();
  await expect(p.getByText("Score breakdown")).toBeVisible();
  await shot(p, "overview");
  const cards = p.locator(".roleCards article");
  await expect(cards.first()).toBeVisible({ timeout: 30000 });
  const role = await cards.first().locator("h3").innerText();
  await cards
    .first()
    .getByRole("button", { name: /View evidence/ })
    .click();
  await expect(p.locator(".paper")).toBeVisible();
  await nav(p, 0);
  await cards
    .first()
    .getByRole("button", { name: "Explore " + role })
    .click();
  await expect(p.getByLabel("Role to explore")).toHaveValue(role);
  await button(p, "Run simulation").click();
  await expect(p.getByText("What-if coverage")).toBeVisible();
  await nav(p, 0);
  await button(p, "Talk to HEM AI").click();
  await expect(button(p, "Enable external AI")).toBeVisible();

  await nav(p, 2);
  await expect(p.getByText("Career DNA · Skill map")).toBeVisible();
  await shot(p, "dna");
  await button(p, "Open advanced relationship graph").click();
  await p.getByLabel("Inspect node").selectOption("Docker");
  await expect(
    p.locator("button.list small").filter({ hasText: "Job match" }).first(),
  ).toBeVisible();
  await button(p, "Zoom in").click();
  await p.getByLabel("Layout").selectOption("Grid");
  await button(p, "Reset view").click();
  await p.keyboard.press("Control+k");
  await p
    .getByPlaceholder("Search pages, actions and resume lines")
    .fill("Overview");
  await p.keyboard.press("Enter");
  await button(p, "Resume Review").click();
  await expect(p.getByText("Resume X-Ray")).toBeVisible();
  await shot(p, "laboratory");
  await button(p, "Toggle theme").click();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "light");
  await nav(p, 0);
  await p.setViewportSize({ width: 390, height: 844 });
  await expect(p.getByText("Score breakdown")).toBeVisible();
  await shot(p, "mobile");
  for (const [i, t] of [
    "Score breakdown",
    "Let’s understand your resume.",
    "Career DNA · Skill map",
    "Add opportunity",
    "Compare career paths",
    "Check public evidence",
    "Practice interview",
    "Learning goal",
    "Version timeline",
    "Resume Studio",
    "Writing tools",
    "AI diagnostics",
    "HEM AI",
    "Help and Feedback",
  ].entries()) {
    await button(p, "Menu").click();
    await nav(p, i);
    await expect(
      p.getByRole("heading", { name: t, exact: true }).first(),
    ).toBeVisible();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      t,
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});
test("new guest uploads, saves, simulates, practices, exports, and handles provider outage", async ({
  page: p,
}) => {
  await button(p, "Analyze my resume").click();
  await p.locator("input[type=file]").setInputFiles({
    name: "candidate.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(sample),
  });
  await p
    .locator("fieldset")
    .getByRole("button", { name: "Analyze my resume" })
    .click();
  await expect(p.getByText("Score breakdown")).toBeVisible();
  await expect(button(p, "Job Match").filter({ visible: true })).toBeVisible();
  await expect(p.locator(".jobSlice")).toHaveCount(0);
  await nav(p, 9);
  await p.getByLabel("Resume draft").fill(sample + "\nRedis");
  await p.getByLabel("Version name").fill("Updated");
  await button(p, "Preview score").click();
  await expect(button(p, "Apply to Studio")).toBeVisible();
  await button(p, "Apply to Studio").click();
  await button(p, "Save & reanalyze").click();
  await expect(p.getByText("Score breakdown")).toBeVisible();
  await nav(p, 8);
  await expect(p.locator("ins").first()).toBeVisible();
  p.on("dialog", (d) => d.accept());
  await button(p, "Restore version").click();
  await expect(
    p.getByRole("heading", { name: "Restored · Updated" }),
  ).toBeVisible();
  await nav(p, 3);
  await p.getByLabel("Role title").fill("Target");
  await p.getByLabel("Job description").fill(sampleJob);
  await button(p, "Save and compare").click();
  await expect(p.getByText("Requirement decoder")).toBeVisible();
  await nav(p, 4);
  await p
    .getByPlaceholder("e.g. Built", { exact: false })
    .fill("AWS Kubernetes");
  await button(p, "Run simulation").click();
  await expect(p.getByText("What-if coverage")).toBeVisible();
  await nav(p, 7);
  await button(p, "Generate roadmap").click();
  await p.locator(".milestones summary").first().click();
  await p.getByText("Learned", { exact: true }).first().click();
  await button(p, "Save progress").click();
  await expect(p.locator(".milestones summary").first()).toContainText("✓");
  await nav(p, 6);
  await button(p, "Start interview").click();
  for (let i = 0; i < 5; i++) {
    await expect(p.getByText("Question " + (i + 1) + " of 5")).toBeVisible();
    await p
      .getByLabel("Answer", { exact: true })
      .fill("I used Python because I needed to validate 20 records.");
    await button(p, i === 4 ? "Finish interview" : "Submit answer").click();
  }
  await expect(button(p, "Export transcript")).toBeVisible();
  await nav(p, 0);
  const download = p.waitForEvent("download");
  await button(p, "Export report").click();
  expect((await download).suggestedFilename()).toContain("report");
  await nav(p, 11);
  await p.getByLabel("Allow external AI processing").check();
  await expect(button(p, "Test live connection")).toBeEnabled();
  await button(p, "Ask HEM AI").click();
  await expect(p.locator(".orbCanvas")).toBeVisible();
  await shot(p, "hem-ai");
  await p.locator('textarea[aria-label="Ask HEM AI"]').fill("Explain Python");
  await button(p, "Send").click();
  await expect(p.getByRole("alert")).toContainText("No AI key");
});
test("account, toolkit records, reconnect and delete", async ({ page: p }) => {
  const email = "e2e-" + Date.now() + "@example.invalid",
    password = "Synthetic password here";
  await button(p, "Sign in").click();
  await button(p, "Create account").click();
  await p.getByLabel("Display name").fill("Synthetic fixture");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(password);
  await button(p, "Create account").click();
  await expect(p.getByText("Build your career profile")).toBeVisible();
  await nav(p, 10);
  await p.locator("textarea").first().fill("Software engineer; Python");
  await button(p, "Build local draft").click();
  await expect(p.getByLabel("Editable draft")).toHaveValue(/Python/);
  await p.getByLabel("Company and role").fill("Example · Engineer");
  await button(p, "Add application").click();
  await p.getByLabel("Application stage").selectOption("Applied");
  await expect(p.getByLabel("Application stage")).toHaveValue("Applied");
  await p.getByLabel("Milestone").fill("New skill");
  await p.getByLabel("Reflection").fill("Built a small example.");
  await button(p, "Save entry").click();
  await expect(
    p.locator("summary").filter({ hasText: "New skill" }),
  ).toBeVisible();
  await button(p, "Profile").click();
  await button(p, "Sign out").click();
  await button(p, "Sign in").click();
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(password);
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await nav(p, 10);
  await expect(p.getByLabel("Application stage")).toHaveValue("Applied");
  await nav(p, 11);
  p.on("dialog", (d) => d.accept());
  await p.getByLabel("Current password").fill(password);
  await button(p, "Delete account").click();
  await expect(button(p, "Analyze my resume")).toBeVisible();
});
test("upload validation, local retry, draft recovery and editor controls", async ({
  page: p,
}) => {
  await button(p, "Analyze my resume").click();
  await p.locator("input[type=file]").setInputFiles({
    name: "invalid.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("invalid"),
  });
  await p
    .locator("fieldset")
    .getByRole("button", { name: "Analyze my resume" })
    .click();
  await expect(p.getByRole("alert")).toContainText("extension");
  await button(p, "Remove").click();
  await button(p, "Paste text").click();
  await p.getByLabel("Resume text").fill(sample);
  await p
    .locator("fieldset")
    .getByRole("button", { name: "Analyze my resume" })
    .click();
  await expect(p.getByText("Score breakdown")).toBeVisible();
  await nav(p, 9);
  await p.getByLabel("Resume draft").fill(sample + " updated");
  await button(p, "Undo").click();
  await expect(p.getByLabel("Resume draft")).toHaveValue(sample);
  await button(p, "Redo").click();
  await expect(p.getByText("Draft saved")).toBeVisible();
  await p.reload();
  await expect(p.getByLabel("Resume draft")).toHaveValue(sample + " updated");
  await p.getByLabel("Template").selectOption("Classic");
  await expect(p.locator(".paper")).not.toHaveClass(/modern/);
  await nav(p, 0);
  await button(p, "Resume Review").click();
  await p.getByLabel("Severity").selectOption("Strength");
  await expect(p.getByText("Measurable result")).toBeVisible();
});

test("assistant renders a mocked stream, local preview and print output", async ({
  page: p,
}) => {
  const messages: any[] = [];
  await p.route("**/api/state*", async (route) => {
    const r = await route.fetch();
    const state = await r.json();
    state.preferences.external = true;
    state.ai.provider = "test provider";
    state.messages = messages;
    await route.fulfill({ response: r, json: state });
  });
  await p.route("**/api/ai", async (route) => {
    const req = route.request().postDataJSON();
    expect(req.context).toBe(true);
    const answer = "**Fixture answer** [Experience L12]";
    messages.push({
      id: messages.length + 1,
      question: req.question,
      answer,
      data: {
        sources: ["Experience L12"],
        tool: req.tool,
        version: req.version,
      },
    });
    await route.fulfill({
      contentType: "text/event-stream",
      body:
        "data: " +
        JSON.stringify({ token: answer }) +
        "\n\ndata: " +
        JSON.stringify({ done: true }) +
        "\n\n",
    });
  });
  await button(p, "Explore full sample").click();
  await button(p, "Ask HEM AI").click();
  await expect(p.locator(".orbCanvas")).toBeVisible();
  await shot(p, "hem-ai");
  await p.locator('textarea[aria-label="Ask HEM AI"]').fill("Explain my score");
  await button(p, "Send").click();
  await expect(p.locator(".conversation strong")).toHaveText("Fixture answer");
  await button(p, "Regenerate").click();
  await expect(p.locator(".conversation strong")).toHaveCount(2);
  await p.locator(".spokenSource").last().click();
  await expect(p.locator(".paper .picked")).toContainText("300 requests");
  await nav(p, 9);
  await p.emulateMedia({ media: "print" });
  await expect(p.locator(".paper")).toBeVisible();
  await expect(p.getByLabel("Resume draft")).toBeHidden();
  const pdf = await p.pdf({ format: "A4" });
  expect(pdf.length).toBeGreaterThan(5000);
});

test("upload with target, evidence links, X-Ray zoom, proposed edits and simulation", async ({
  page: p,
}) => {
  await button(p, "Analyze my resume").click();
  await expect(p.locator("fieldset")).toBeVisible();
  await expect(p.locator("input[type=file]")).toBeHidden();
  await shot(p, "upload");
  await button(p, "Paste text").click();
  await p.getByLabel("Resume text").fill(sample);
  await p.getByLabel("Job description — Optional").fill(sampleJob);
  await p.getByLabel("Career stage").selectOption("graduate");
  await p
    .locator("fieldset")
    .getByRole("button", { name: "Analyze my resume" })
    .click();
  await expect(p.locator(".jobSlice")).toBeVisible();
  await p.locator(".breakdown summary").first().click();
  await expect(p.locator(".breakdown details[open] p")).toBeVisible();
  await p.locator(".switches").getByText("Job Match").click();
  await expect(p.getByText("Partially matched", { exact: true })).toBeVisible();
  await p.locator(".alignment .tri button").first().click();
  await expect(p.locator(".paper .picked")).toBeVisible();
  await button(p, "Full screen").click();
  await button(p, "Zoom in").click();
  await expect(p.getByText("125%", { exact: true })).toBeVisible();
  await p.keyboard.press("Escape");
  await button(p, "Missing & Improvements").click();
  await p.locator(".finding summary").first().click();
  await p
    .locator(".finding[open]")
    .getByRole("button", { name: "Edit in Studio" })
    .click();
  await button(p, "Review a wording example").click();
  await p
    .getByLabel("Suggested change")
    .fill("• Assisted with deployment tasks.");
  await button(p, "Simulate this change").click();
  await expect(p.getByLabel("Resume draft")).toHaveValue(sample);
  await button(p, "Apply to Studio").click();
  await expect(p.getByLabel("Resume draft")).toHaveValue(
    /Assisted with deployment tasks/,
  );
  await expect(button(p, "Print / PDF")).toBeDisabled();
  await p.getByLabel("I verified the facts").check();
  await expect(button(p, "Print / PDF")).toBeEnabled();
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot(p, "studio");
});
test("microphone denial, real analyser with synthetic input, transcript, speech state, interruption and cleanup", async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.addInitScript(() => {
    const w = window as any;
    w.recordings = 0;
    w.closes = 0;
    w.frames = 0;
    w.spectrum = 0;
    const prior = AnalyserNode.prototype.getFloatTimeDomainData;
    AnalyserNode.prototype.getFloatTimeDomainData = function (data) {
      prior.call(this, data);
      if (data.some((x) => x !== 0)) w.frames++;
    };
    const freq = AnalyserNode.prototype.getByteFrequencyData;
    AnalyserNode.prototype.getByteFrequencyData = function (data) {
      freq.call(this, data);
      if (data.some((x) => x > 0)) w.spectrum++;
    };
    navigator.mediaDevices.getUserMedia = async () => {
      if (!w.recordings++) throw new DOMException("Denied", "NotAllowedError");
      const ac = new AudioContext(),
        src = ac.createOscillator(),
        dest = ac.createMediaStreamDestination();
      src.connect(dest);
      src.start();
      await ac.resume();
      const track = dest.stream.getTracks()[0],
        orig = track.stop.bind(track);
      track.stop = () => {
        w.closes++;
        src.stop();
        orig();
        ac.close();
      };
      return dest.stream;
    };
    w.SpeechRecognition = class {
      onresult: any;
      start() {
        w.rec = this;
        const a: any = [{ transcript: "Explain my score" }];
        w.first = a;
        a.isFinal = true;
        this.onresult({ resultIndex: 0, results: [a] });
        this.onresult({ resultIndex: 0, results: [a] });
      }
      abort() {}
    };
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [],
        speak: (line) => {
          w.spoke = line.text;
          w.speaking = line;
          line.onstart();
        },
        cancel: () => (w.cancelled = true),
      },
    });
  });
  const sent: any[] = [];
  await p.route("**/api/ai", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      contentType: "text/event-stream",
      body: 'data: {"token":"Test response [S1]"}\n\ndata: {"done":true,"answer":"Test response [Skills]","sources":["Skills"]}\n\n',
    });
  });
  await p.reload();
  await button(p, "Explore HEM AI").click();
  await button(p, "Enable external AI").click();
  await expect(button(p, "Start voice")).toBeEnabled();
  await p.getByLabel("Save chat").uncheck();
  await p.locator(".composer textarea").fill("Private unsent typed draft");
  expect(await p.evaluate(() => (window as any).recordings)).toBe(0);
  await button(p, "Start voice").click();
  await expect(p.getByRole("alert")).toContainText("Microphone unavailable");
  await button(p, "Start voice").click();
  await expect
    .poll(() =>
      p.evaluate(() =>
        Math.min((window as any).frames, (window as any).spectrum),
      ),
    )
    .toBeGreaterThan(0);
  await expect(p.locator(".caption")).toHaveText("speaking");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    question: "Explain my score",
    voice: true,
    save: false,
  });
  expect(await p.evaluate(() => (window as any).spoke)).toBe("Test response");
  await expect(p.locator(".spokenSource")).toHaveText("[Skills]");
  expect(await p.evaluate(() => (window as any).closes)).toBe(0);
  await p.evaluate(() => {
    const w = window as any,
      previous = w.speaking;
    const second: any = [{ transcript: "What can I improve?" }];
    second.isFinal = false;
    w.rec.onresult({ results: [w.first, second] });
    previous.onend();
    second.isFinal = true;
    w.rec.onresult({ results: [w.first, second] });
  });
  await expect(p.locator(".caption")).toHaveText("listening");
  expect(await p.evaluate(() => (window as any).cancelled)).toBe(true);
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1].question).toBe("What can I improve?");
  expect(sent[1].recent).toEqual([
    { question: "Explain my score", answer: "Test response" },
  ]);
  await expect(p.locator(".caption")).toHaveText("speaking");
  await button(p, "Interrupt and listen").click();
  await expect(p.locator(".caption")).toHaveText("listening");
  await button(p, "End voice call").click();
  await expect(p.locator(".composer textarea")).toHaveValue(
    "Private unsent typed draft",
  );
  await button(p, "Start voice").click();
  await expect(p.locator(".caption")).toHaveText("listening");
  await nav(p, 11);
  await p.waitForTimeout(750);
  expect(sent).toHaveLength(2);
  expect(
    await p.evaluate(() => [(window as any).closes, (window as any).cancelled]),
  ).toEqual([2, true]);
});

test("live PCM detects speech over playback on one mic, sends after silence and cancels a late transcription", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const w = window as any;
    w.recordings = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      w.recordings++;
      const ac = new AudioContext(),
        out = ac.createMediaStreamDestination();
      w.say = () => {
        const src = ac.createOscillator();
        src.type = "triangle";
        src.frequency.setValueAtTime(140, ac.currentTime);
        src.frequency.linearRampToValueAtTime(260, ac.currentTime + 0.9);
        src.connect(out);
        src.start(ac.currentTime + 0.15);
        src.stop(ac.currentTime + 1);
      };
      w.say();
      await ac.resume();
      const t = out.stream.getAudioTracks()[0],
        stop = t.stop.bind(t);
      t.stop = () => {
        w.released = (w.released || 0) + 1;
        stop();
        ac.close();
      };
      return out.stream;
    };
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [],
        speak: (u) => {
          w.spoken = u.text;
          u.onstart();
        },
        cancel: () => {},
      },
    });
  });
  await p.route("**/api/state*", async (r) => {
    const response = await r.fetch(),
      state = await response.json();
    state.preferences.external = true;
    state.ai.audio = true;
    await r.fulfill({ response, json: state });
  });
  let clips = 0,
    questions = 0;
  await p.route("**/api/ai/transcribe", async (r) => {
    const req = r.request();
    expect(req.headers()["content-type"]).toContain("audio/wav");
    expect(req.headers()["x-speech-language"]).toBe("en");
    expect(req.postDataBuffer()?.readUInt32LE(24)).toBe(16000);
    expect(req.postDataBuffer()?.length).toBeGreaterThan(800);
    clips++;
    if (clips === 2) await new Promise((resolve) => setTimeout(resolve, 1200));
    await r.fulfill({ json: { text: "How do I improve?" } }).catch(() => {});
  });
  await p.route("**/api/ai", (r) => {
    questions++;
    expect(r.request().postDataJSON()).toMatchObject({
      voice: true,
      question: "How do I improve?",
    });
    return r.fulfill({
      contentType: "text/event-stream",
      body: 'data: {"token":"Use examples."}\n\ndata: {"done":true,"sources":[]}\n\n',
    });
  });
  await p.reload();
  await button(p, "Explore HEM AI").click();
  await p.getByLabel("Save chat").uncheck();
  await expect(p.getByLabel("Speech input")).toHaveValue("groq");
  await button(p, "Start voice").click();
  await expect(p.locator(".caption")).toHaveText("speaking", {
    timeout: 10000,
  });
  expect(await p.evaluate(() => (window as any).spoken)).toBe("Use examples.");
  await p.waitForTimeout(450);
  await expect(p.locator(".caption")).toHaveText("speaking");
  await p.evaluate(() => (window as any).say());
  await expect(p.locator(".caption")).toHaveText("listening", {
    timeout: 1200,
  });
  expect(await p.evaluate(() => (window as any).recordings)).toBe(1);
  await expect.poll(() => clips, { timeout: 10000 }).toBe(2);
  await p.keyboard.press("Escape");
  await expect(button(p, "Start voice")).toBeVisible();
  await p.waitForTimeout(1350);
  expect(questions).toBe(1);
  expect(await p.evaluate(() => (window as any).released)).toBe(1);
});
test("small screens, tablet and accessible mobile navigation", async ({
  page: p,
}) => {
  for (const width of [320, 768]) {
    await p.setViewportSize({ width, height: 900 });
    await expect(p.locator(".signature strong")).toBeVisible();
    await expect(p.locator(".sampleResult")).toBeVisible();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width === 320) await shot(p, "landing-mobile");
  }
  await button(p, "Explore full sample").click();
  await expect(p.getByText("Score breakdown")).toBeVisible();
  for (const i of [1, 9, 12, 3, 2]) {
    await button(p, "Menu").click();
    await nav(p, i);
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("real PDF and DOCX upload, preview, replacement, cancellation and retry", async ({
  page: p,
}) => {
  const { execFileSync } = await import("node:child_process");
  const python =
    process.platform === "win32" ? ".venv\\Scripts\\python.exe" : "python";
  const pdf = execFileSync(python, [
    "-c",
    "import pymupdf,sys; p=pymupdf.open();p.new_page().insert_text((40,45),'Education\\nExample University\\nSkills: Python\\nProjects\\nBuilt a Python service for 15 users');sys.stdout.buffer.write(p.tobytes())",
  ]);
  const docx = execFileSync(python, [
    "-c",
    "from docx import Document;import sys,io;d=Document();d.add_paragraph('Skills: Python, Docker\\nProjects\\nBuilt a Python service for 15 users');b=io.BytesIO();d.save(b);sys.stdout.buffer.write(b.getvalue())",
  ]);
  await button(p, "Analyze my resume").click();
  const file = p.locator("input[type=file]");
  const send = () =>
    p
      .locator("fieldset")
      .getByRole("button", { name: "Analyze my resume" })
      .click();
  await file.setInputFiles({
    name: "role.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await button(p, "Preview text").click();
  await expect(p.getByRole("dialog")).toContainText("Python");
  await button(p, "Close").click();
  await p.route(
    "**/api/analyze",
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1900));
      await route.abort().catch(() => {});
    },
    { times: 1 },
  );
  await send();
  await button(p, "Cancel analysis").click();
  await expect(p.getByRole("alert")).toContainText("stopped");
  await button(p, "Retry").click();
  await button(p, "Resume Review").click();
  await button(p, "View original PDF").click();
  const image = p.getByAltText("Resume page 1");
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(100);
  await nav(p, 1);
  await file.setInputFiles({
    name: "first.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  const chooser = p.waitForEvent("filechooser");
  await button(p, "Replace").click();
  await (
    await chooser
  ).setFiles({
    name: "replacement.docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: docx,
  });
  await button(p, "Preview text").click();
  await expect(p.getByRole("dialog")).toContainText("Docker");
  await button(p, "Close").click();
  await send();
  await expect(p.locator(".fileInfo")).toContainText("replacement.docx");
  await button(p, "Skills").click();
  await expect(p.locator(".skillRows")).toContainText("Docker");
});

test("direct voice link asks for permission before starting @public-demo", async ({
  page: p,
}) => {
  await p.goto("/?voice#hem-ai");
  await expect(button(p, "Enable external AI")).toBeVisible();
  await expect(button(p, "Start voice")).toBeDisabled();
  await expect(p.locator(".caption")).toHaveText("idle");
  await p.getByText("Voice settings", { exact: true }).click();
  await expect(p.getByLabel("Spoken language")).toBeVisible();
});
