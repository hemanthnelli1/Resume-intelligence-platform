import { useState, useRef, useEffect } from "react";
import {
  UploadCloud,
  FileText,
  ShieldCheck,
  ArrowRight,
  Check,
  RefreshCw,
  X,
  Eye,
} from "lucide-react";
import { useOS, Dialog, api, uploadResume, Tabs } from "./core";
export default function Analyzer() {
  const { go, reload, notify } = useOS(),
    [mode, setMode] = useState(0),
    [file, setFile] = useState<File | null>(null),
    [text, setText] = useState(""),
    [job, setJob] = useState(""),
    [drag, over] = useState(false),
    [err, fail] = useState(""),
    [stages, setStages] = useState<string[]>([]),
    [running, start] = useState(false),
    [preview, show] = useState(""),
    [reading, read] = useState(false);
  const [bytes, setBytes] = useState<number[] | null>(null);
  const ref = useRef<HTMLInputElement>(null),
    control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  function select(f?: File) {
    fail("");
    setFile(null);
    show("");
    if (ref.current) ref.current.value = "";
    if (!f) return;
    if (!/\.(pdf|docx|txt)$/i.test(f.name))
      return fail("Choose a PDF, DOCX or plain text file.");
    if (!f.size || f.size > 5 * 1024 * 1024)
      return fail("Choose a nonempty file up to 5 MB.");
    setFile(f);
  }
  async function peek() {
    if (!file) return;
    read(true);
    fail("");
    try {
      const d = new FormData();
      d.set("file", file);
      show((await api("preview", d)).body);
    } catch (e: any) {
      fail(e.message);
    } finally {
      read(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (!mode && !file) return fail("Choose a file or switch to Paste text.");
    if (mode && text.trim().length < 20)
      return fail("Paste at least 20 characters of resume text.");
    if (job.trim() && job.trim().length < 20)
      return fail("Add more detail to the job description or leave it empty.");
    const form = new FormData(e.currentTarget);
    if (file && !mode) form.set("file", file);
    form.set(
      "name",
      (!mode ? file?.name : "Pasted resume")?.slice(0, 150) || "Resume",
    );
    form.set("standalone", "true");
    const ctrl = (control.current = new AbortController());
    start(true);
    fail("");
    setBytes(null);
    setStages(["Uploading resume"]);
    try {
      const id = await uploadResume(
        form,
        ctrl.signal,
        (a, b) => setBytes([a, b]),
        (e) => {
          if (e.stage) setStages((old) => [...old, e.stage]);
        },
      );
      await reload(id);
      if (!ctrl.signal.aborted) {
        go(0);
        notify("Analysis complete");
      }
    } catch (e: any) {
      fail(
        e.name === "AbortError"
          ? "Analysis stopped. If processing finished, the result may appear in History."
          : e.message,
      );
    } finally {
      start(false);
    }
  }
  return (
    <div className="ingest">
      <div className="kicker">
        <span />
        Resume Analyzer
      </div>
      <h1>Let’s understand your resume.</h1>
      <p>
        Upload your resume to discover its strengths, missing information and
        ATS compatibility.
      </p>
      <form onSubmit={submit}>
        <fieldset disabled={running || reading}>
          <Tabs
            items={["Upload file", "Paste text"]}
            value={mode}
            onChange={(i) => {
              setMode(i);
              fail("");
            }}
            label="Resume input"
          />
          {mode ? (
            <textarea
              rows={10}
              name="body"
              aria-label="Resume text"
              placeholder="Paste your resume here…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={50000}
              required
            />
          ) : (
            <div
              className={"dropzone " + (drag ? "over" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                over(true);
              }}
              onDragLeave={() => over(false)}
              onDrop={(e) => {
                e.preventDefault();
                over(false);
                if (!running && !reading) select(e.dataTransfer.files[0]);
              }}
            >
              <input
                hidden
                ref={ref}
                type="file"
                aria-label="Choose resume"
                accept=".pdf,.docx,.txt"
                onChange={(e) => select(e.target.files?.[0])}
              />
              {file ? (
                <>
                  <FileText />
                  <h2>{file.name}</h2>
                  <small>{(file.size / 1024).toFixed(1)} KB</small>
                  <div className="row">
                    <button type="button" onClick={peek}>
                      <Eye />
                      {reading ? "Reading…" : "Preview text"}
                    </button>
                    <button type="button" onClick={() => ref.current?.click()}>
                      <RefreshCw />
                      Replace
                    </button>
                    <button type="button" onClick={() => select()}>
                      <X />
                      Remove
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <UploadCloud />
                  <h2>Drop your resume here</h2>
                  <small>PDF, DOCX or TXT · Up to 5 MB</small>
                  <button type="button" onClick={() => ref.current?.click()}>
                    Browse files
                  </button>
                </>
              )}
            </div>
          )}
          <div className="row">
            <ShieldCheck />
            <small>
              Server-side analysis. Previews are processed without saving.
              Analyzing saves extracted text and PDF previews in your workspace.
            </small>
          </div>
          <label>
            Job description — Optional
            <textarea
              name="jobDescription"
              rows={3}
              placeholder="Paste the role description for a separate job match score."
              value={job}
              onChange={(e) => setJob(e.target.value)}
              maxLength={50000}
            />
          </label>
          {job.trim() && (
            <input
              name="jobTitle"
              aria-label="Target role"
              placeholder="Role title (optional)"
              maxLength={140}
            />
          )}
          <div className="between">
            <label>
              Career stage
              <select name="stage">
                <option value="auto">Detect from resume</option>
                <option value="graduate">Student or graduate</option>
                <option value="professional">Experienced professional</option>
                <option value="switcher">Career change</option>
              </select>
            </label>
            <button className="solid primary" type="submit">
              Analyze my resume <ArrowRight />
            </button>
          </div>
        </fieldset>
        {err && (
          <div role="alert" className="failure">
            {err} <button type="submit">Retry</button>
          </div>
        )}
      </form>
      {preview && (
        <Dialog title="Extracted text preview" close={() => show("")}>
          <pre>{preview}</pre>
        </Dialog>
      )}
      {running && (
        <Dialog
          title="Analyzing your resume"
          close={() => control.current?.abort()}
        >
          {bytes && (
            <progress
              aria-label="Resume upload"
              value={bytes[0]}
              max={bytes[1]}
            />
          )}
          <div className="progressList" role="status">
            {stages.map((stage, i) => (
              <div key={stage}>
                {i === stages.length - 1 ? (
                  <RefreshCw className="spin" />
                ) : (
                  <Check />
                )}
                {stage}
              </div>
            ))}
          </div>
          <button onClick={() => control.current?.abort()}>
            Cancel analysis
          </button>
        </Dialog>
      )}
    </div>
  );
}
