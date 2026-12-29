// Install the reviewed free UI components into an ignored build directory.
// https://ui.aceternity.com/licence permits distributing the finished app.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
const dir = new URL("./.aceternity/", import.meta.url);
const pins = {
  spotlight: "5bf5e3c43a1dab43e6e0ac56c4783132608b91a2fabdc4a61b2b961ef519093d",
  "text-hover-effect":
    "6921dc858bc64ac90e791720660ceac965df94986867e82d28a6eb2d8fe53518",
  "background-beams":
    "a6cb4847ec4af2602d523b34eb1d3fd991f1b47b803635b114fc8313199f3682",
  "hover-border-gradient":
    "587453eb0ab551fe3ac444ea017d4e9620a212ef5dde20dd943619db5850d0a7",
};
const digest = (s) => createHash("sha256").update(s).digest("hex");
async function download(name, pin) {
  const url = "https://ui.aceternity.com/registry/" + name + ".json";
  const cached = new URL(name + ".txt", dir);
  const local = await readFile(cached, "utf8").catch(() => "");
  if (digest(local) === pin) return local;
  let source;
  for (let n = 0; n < 3; n++) {
    try {
      const r = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw Error("Registry returned " + r.status + " for " + name);
      source = (await r.json()).files[0].content;
      break;
    } catch (e) {
      if (n === 2) throw e;
      await pause(800 * 2 ** n);
    }
  }
  if (typeof source !== "string" || digest(source) !== pin)
    throw Error(
      "Review upstream changes to " + url + " before updating its digest.",
    );
  await writeFile(cached, source);
  return source;
}
function adapt(name, source) {
  // Use the existing CSS and Motion runtime without introducing Tailwind.
  let s = source.replace(
    'import { cn } from "@/lib/utils";',
    'const cn=(...args:(string|undefined)[])=>args.filter(Boolean).join(" ");',
  );
  if (name === "text-hover-effect") {
    s = s
      .replace(
        "<defs>",
        '<defs><linearGradient id="signatureInk"><stop stopColor="var(--text)" offset="0%"/><stop stopColor="var(--text)" offset="49%"/><stop stopColor="var(--inkEnd)" offset="70%"/></linearGradient>',
      )
      .replace("0 0 300 100", "0 0 1000 125")
      .replace(/<linearGradient\s+id="textGradient"[^>]+>/, '<linearGradient id="textGradient">')
      .replace(
        /<text\n/g,
        '<text textLength="992" lengthAdjust="spacingAndGlyphs"\n',
      )
      .replace(
        "<motion.text",
        '<motion.text textLength="992" lengthAdjust="spacingAndGlyphs"',
      )
      .replace(/strokeWidth="0.3"/g, 'strokeWidth="1.4"')
      .replace("#eab308", "#872e3d")
      .replace("#ef4444", "#b75a65")
      .replace("#3b82f6", "#bb737c")
      .replace("#06b6d4", "#9d4754")
      .replace("#8b5cf6", "#c4a3a5")
      .replace("duration: 4", "duration: 1.6");
  }
  if (name === "background-beams") {
    s = s
      .replace("const paths = [", "const curves = [")
      .replace(
        "return (",
        "const paths=curves.filter((_,index)=>index%3===0);\n return (",
      )
      .replaceAll("#18CCFC", "#995a60")
      .replaceAll("#6344F5", "#b1505d")
      .replaceAll("#AE48FF", "#8c4853")
      .replace("Math.random() * 10 + 10", "5+index%4")
      .replace("Math.random() * 10", "index%5")
      .replace("Math.random() * 8", "index%8")
      .replace('strokeOpacity="0.4"', 'strokeOpacity="0.82"')
      .replaceAll('strokeWidth="0.5"', 'strokeWidth="1"');
  }
  if (name === "hover-border-gradient") {
    s = s
      .replaceAll("hsl(0, 0%, 100%)", "#d27d85")
      .replace("#3275F8", "#bd6f77")
      .replace(
        "if (!hovered)",
        'if (!hovered && !matchMedia("(prefers-reduced-motion: reduce)").matches)',
      );
  }
  return s;
}
await mkdir(dir, { recursive: true });
await Promise.all(
  Object.entries(pins).map(async ([name, pin]) => {
    const result = adapt(name, await download(name, pin));
    const path = new URL(name + ".tsx", dir);
    if ((await readFile(path, "utf8").catch(() => "")) !== result)
      await writeFile(path, result);
  }),
);
console.log("Verified four Aceternity UI components.");
