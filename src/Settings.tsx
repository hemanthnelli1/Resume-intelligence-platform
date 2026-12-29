import { useState } from "react";
import { useOS, Panel, api, Remove, save } from "./core";
export default function Settings() {
  const { s, run, busy, reload, theme, toggle, notify, temporaryStorage } =
    useOS();
  const [admin, set] = useState(""),
    [result, show] = useState("");
  const ai = s.ai;
  const [consent, change] = useState(s.preferences.external);
  async function update(d) {
    await api("profile", d);
    await reload();
    notify("Settings saved");
  }
  return (
    <div className="grid">
      <div>
        <Panel title="Profile" action={<small>{s.email || "Guest"}</small>}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = Object.fromEntries(new FormData(e.currentTarget));
              run(() => update(d));
            }}
          >
            <label>
              Display name
              <input
                required
                maxLength={80}
                name="name"
                defaultValue={s.profile.name}
              />
            </label>
            <label>
              Career goal
              <input
                maxLength={140}
                name="goal"
                defaultValue={s.profile.goal}
              />
            </label>
            <button className="solid">Save profile</button>
          </form>
          <button onClick={toggle}>
            Switch to {theme === "dark" ? "light" : "dark"} theme
          </button>
        </Panel>
        <Panel title="Your data">
          <p>
            {temporaryStorage
              ? "This server uses temporary storage. Export your data before leaving. A restart can erase all records, including accounts."
              : s.email
                ? "Account records remain until you delete them."
                : "Guest records expire after 24 hours and are removed on sign out or the next cleanup."}{" "}
            Deleting documents leaves independent chat, job, practice and
            project records. Erase the workspace to remove all records.
          </p>
          <button
            onClick={() =>
              run(async () =>
                save(
                  "nexhem.json",
                  JSON.stringify(await api("export"), null, 2),
                ),
              )
            }
          >
            Export workspace
          </button>
          <div className="between">
            Erase all resume versions and draft
            <Remove kind="documents" id={0} label="Erase all resumes" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = Object.fromEntries(new FormData(e.currentTarget));
              if (confirm("Permanently delete all data and your account?"))
                run(async () => {
                  await api("remove/account/0", d, { method: "DELETE" });
                  location.replace("/");
                });
            }}
          >
            {s.email && (
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="Password to confirm deletion"
                aria-label="Current password"
              />
            )}
            <button className="danger">
              Delete {s.email ? "account" : "guest workspace"}
            </button>
          </form>
        </Panel>
      </div>
      <div>
        <Panel title="HEM AI · privacy">
          <p>Your career assistant, inspired by Hemanth Nelli.</p>
          <label>
            <input
              type="checkbox"
              checked={consent}
              disabled={busy}
              onChange={(e) => {
                const next = e.target.checked;
                change(next);
                run(async () => {
                  try {
                    await update({ external: next });
                  } catch (err) {
                    change(!next);
                    throw err;
                  }
                });
              }}
            />{" "}
            Allow external AI processing
          </label>
          <p>
            When you request AI, prompts and selected text go to the configured
            Gemini or Groq service. Optional profile context includes evidence
            from this account. Remove personal details before sending. Browser
            speech may use its own service. Starting a Groq voice call sends
            each short recording for transcription. NEXHEM does not save the
            audio.
          </p>
        </Panel>
        <Panel title="AI diagnostics">
          {Object.entries({
            Provider: ai.provider,
            "Configured model": ai.model,
            Service: ai.state,
            "Last active model": ai.active,
            "Last success": ai.last_success,
            Latency: ai.latency_ms ? ai.latency_ms + " ms" : null,
            Fallback: ai.fallback,
            "Last error": ai.error,
          }).map(([k, v]: any) => (
            <div className="between" key={k}>
              <small>{k}</small>
              <code>{v || "—"}</code>
            </div>
          ))}
          <button
            disabled={busy || !s.preferences.external}
            onClick={() =>
              run(async () => {
                try {
                  await api("ai/check", {});
                  notify("Live response received");
                } finally {
                  await reload();
                }
              })
            }
          >
            Test live connection
          </button>
          <small>
            Uses a short synthetic request. Status is shared by this server
            process.
          </small>
        </Panel>
        {!s.email ? null : (
          <Panel title="Developer diagnostics">
            <input
              aria-label="Admin token"
              type="password"
              value={admin}
              onChange={(e) => set(e.target.value)}
              placeholder="Administrator token"
            />
            <button
              disabled={!admin}
              onClick={() =>
                run(async () => {
                  show(
                    JSON.stringify(
                      await api("diagnostics", undefined, {
                        headers: { "X-Admin": admin },
                      }),
                      null,
                      2,
                    ),
                  );
                  set("");
                })
              }
            >
              Load metrics
            </button>
            {result && <pre>{result}</pre>}
          </Panel>
        )}
      </div>
    </div>
  );
}
