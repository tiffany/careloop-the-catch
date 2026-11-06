import fs from "node:fs";
import path from "node:path";

export type Doc = { id: string; title: string; text: string; file?: string };

const ROOT = path.join(process.cwd(), "demo-data");

function readDir(sub: string): Doc[] {
  const dir = path.join(ROOT, sub);
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".txt"))
    .sort()
    .map((f) => {
      const text = fs.readFileSync(path.join(dir, f), "utf8").trim();
      const id = f.split("-")[0];
      const firstLine = text.split("\n")[0].replace(/^\[[^\]]+\]\s*/, "");
      return { id, title: firstLine, text, file: `${sub}/${f}` };
    });
}

export function loadSet(set: string): Doc[] {
  if (set === "main") return readDir("main");
  if (set === "calm") return readDir("calm-week");
  if (set === "updates") return readDir("updates");
  if (set === "helen") return readDir("helen");
  return [];
}
