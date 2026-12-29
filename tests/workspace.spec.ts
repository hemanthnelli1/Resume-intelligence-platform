import { test, expect, type Page } from "@playwright/test";
import { pages, sample, sampleJob } from "../src/core";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const nav = async (p: Page, i: number) => {
  await p.locator("aside nav").getByText(pages[i], { exact: true }).click();
  await expect(
    p.getByRole("heading", { name: pages[i], exact: true }),
  ).toBeVisible();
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
test("preview, graph, all pages and responsive themes @public-demo", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await expect(button(p, "Explore demo")).toBeVisible();
  await shot(p, "home");
  await button(p, "Explore demo").click();
  await expect(p.getByText("Resume readiness")).toBeVisible();
  await shot(p, "overview");
  await nav(p, 2);
  await expect(p.getByText("Evidence inspector")).toBeVisible();
  await shot(p, "dna");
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
    .fill("laboratory");
  await p.keyboard.press("Enter");
  await expect(p.getByText("Resume X-Ray")).toBeVisible();
  await shot(p, "laboratory");
  await button(p, "Toggle theme").click();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "light");
  await nav(p, 0);
  await p.setViewportSize({ width: 390, height: 844 });
  await expect(p.getByText("Resume readiness")).toBeVisible();
  await shot(p, "mobile");
  for (const [i, t] of [
    "Resume readiness",
    "Resume X-Ray",
    "Evidence inspector",
    "Add opportunity",
    "Compare career paths",
    "Check public evidence",
    "Practice interview",
    "Learning goal",
    "Version timeline",
    "Scoring method",
    "Writing tools",
    "AI diagnostics",
  ].entries()) {
    await button(p, "Menu").click();
    await nav(p, i);
    await expect(
      p.getByRole("heading", { name: t, exact: true }),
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
  await button(p, "Launch workspace").click();
  await button(p, "Add a resume").click();
  await p.locator("input[type=file]").setInputFiles({
    name: "candidate.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(sample),
  });
  await button(p, "Analyze resume").click();
  await expect(p.getByText("Resume X-Ray")).toBeVisible();
  await button(p, "Editor").click();
  await p.getByLabel("Resume draft").fill(sample + "\nRedis");
  await p.getByLabel("Version name").fill("Updated");
  await button(p, "Save snapshot").click();
  await expect(p.getByText("Resume X-Ray")).toBeVisible();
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
  await nav(p, 9);
  const download = p.waitForEvent("download");
  await button(p, "Export report").click();
  expect((await download).suggestedFilename()).toContain("report");
  await nav(p, 11);
  await p.getByLabel("Allow external AI processing").check();
  await expect(button(p, "Test live connection")).toBeEnabled();
  await button(p, "Ask HEMIX").click();
  await p.getByLabel("Ask HEMIX", { exact: true }).fill("Explain Python");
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
  await expect(button(p, "Launch workspace")).toBeVisible();
});
test("upload validation, local retry, draft recovery and editor controls", async ({
  page: p,
}) => {
  await button(p, "Launch workspace").click();
  await button(p, "Add a resume").click();
  await p.locator("input[type=file]").setInputFiles({
    name: "invalid.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("invalid"),
  });
  await button(p, "Analyze resume").click();
  await expect(p.getByRole("alert")).toContainText("extension");
  await button(p, "Remove file").click();
  await p.getByLabel("Or paste resume text").fill(sample);
  await button(p, "Retry").click();
  await button(p, "Editor").click();
  await p.getByLabel("Resume draft").fill(sample + " updated");
  await button(p, "Undo").click();
  await expect(p.getByLabel("Resume draft")).toHaveValue(sample);
  await button(p, "Redo").click();
  await expect(p.getByText("Draft saved")).toBeVisible();
  await p.reload();
  await button(p, "Editor").click();
  await expect(p.getByLabel("Resume draft")).toHaveValue(sample + " updated");
  await p.getByLabel("Template").selectOption("Classic");
  await expect(p.locator(".paper")).not.toHaveClass(/modern/);
  await button(p, "X-Ray").click();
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
    expect(req.context).toBe(false);
    const answer = "**Fixture answer**";
    messages.push({
      id: messages.length + 1,
      question: req.question,
      answer,
      data: { sources: [], tool: req.tool },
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
  await button(p, "Explore demo").click();
  await button(p, "Ask HEMIX").click();
  await p.getByLabel("Ask HEMIX", { exact: true }).fill("Explain my score");
  await button(p, "Send").click();
  await expect(p.locator(".conversation strong")).toHaveText("Fixture answer");
  await button(p, "Regenerate").click();
  await expect(p.locator(".conversation strong")).toHaveCount(2);
  await button(p, "Close").click();
  await nav(p, 1);
  await button(p, "Editor").click();
  await p.emulateMedia({ media: "print" });
  await expect(p.locator(".paper")).toBeVisible();
  await expect(p.getByLabel("Resume draft")).toBeHidden();
  const pdf = await p.pdf({ format: "A4" });
  expect(pdf.length).toBeGreaterThan(5000);
});
