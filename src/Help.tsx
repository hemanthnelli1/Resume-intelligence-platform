import { Go, Panel } from "./core";
export default function Help() {
  return (
    <div className="grid">
      <Panel title="Help and Feedback">
        {[
          [
            "What does my score mean?",
            "It estimates readability and content using five weighted checks. It cannot predict a hiring decision. Open Score breakdown for the calculation.",
            0,
          ],
          [
            "Why is a skill missing?",
            "Recognition depends on extracted text and the current vocabulary. Check the extracted line before adding anything. Include only true experience.",
            1,
          ],
          [
            "Can I use this without AI?",
            "Yes. Analysis, job matching and simulation run without external AI. You can manage consent, export or delete records in Settings.",
            11,
          ],
          [
            "Why is voice unavailable?",
            "Enable external AI, choose a speech service, then press Start voice and allow the microphone. Pause after a question to send it. HEM AI speaks back and listens again. Start speaking to interrupt. Say “end call” or press Esc to stop. Try Voice settings for your language, a quieter voice or longer pauses. Your microphone stays on during the call and closes when you leave the tab. Groq transcribes short recordings. Browser speech may use its own remote service.",
            12,
          ],
          [
            "How do I save my work?",
            "Reanalyze an edit to save a new version. Export guest work before signing out. Guest data expires after 24 hours.",
            8,
          ],
        ].map(([q, a, p]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
            <Go p={Number(p)} />
          </details>
        ))}
      </Panel>
      <Panel title="Share feedback">
        <p>
          Describe the step, expected result and browser. GitHub issues are
          public. Leave out resumes, personal data and keys.
        </p>
        <a
          className="link"
          target="_blank"
          rel="noreferrer"
          href="https://github.com/hemanthnelli1/Resume-intelligence-platform/issues/new"
        >
          Open a GitHub issue ↗
        </a>
        <p>For a private conversation, use the contact links below.</p>
        <a
          className="link"
          href="/assets/component-notices.txt"
          target="_blank"
          rel="noreferrer"
        >
          Component and font notices ↗
        </a>
        <br />
        <a
          className="link"
          href="/assets/third-party-licenses.md"
          target="_blank"
          rel="noreferrer"
        >
          Dependency licenses ↗
        </a>
      </Panel>
    </div>
  );
}
