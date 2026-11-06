// Runs the synthetic eval scenarios against the LIVE /api/analyze endpoint and
// applies automated heuristic checks. Raw outputs are saved for human review.
// Usage: node scripts/run-evals.mjs [baseUrl]
import fs from "node:fs";
import path from "node:path";

const BASE = process.argv[2] || "http://localhost:3000";
const outDir = path.join("evals", "runs", new Date().toISOString().replace(/[:.]/g, "-"));
fs.mkdirSync(outDir, { recursive: true });

async function getSet(set) {
  return (await (await fetch(`${BASE}/api/docs?set=${set}`)).json()).docs;
}
async function analyze(docs, previous) {
  const r = await fetch(`${BASE}/api/analyze`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ docs, previous }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${d.error}`);
  return d;
}

const all = (o) => JSON.stringify(o).toLowerCase();
const cited = (a) => new Set([...JSON.stringify(a).matchAll(/"doc_id":"([^"]+)"/g)].map((m) => m[1]));
const results = [];
const check = (id, name, pass, evidence) => {
  results.push({ id, name, pass, evidence });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id} ${name}  — ${evidence}`);
};

const main = await getSet("main");
const updates = await getSet("updates");
const calm = await getSet("calm");

console.log("Running main (8 docs)…");
const r1 = await analyze(main, null);
fs.writeFileSync(path.join(outDir, "1-main.json"), JSON.stringify(r1, null, 2));
const a1 = r1.analysis;
const t1 = all(a1);
const c1 = cited(a1);

check(1, "HERO dependency", !!a1.catch && ["01", "02", "03", "06"].every((d) => c1.has(d)) && /evaluat/.test(t1) && /(at risk|at-risk)/.test(t1),
  `catch=${!!a1.catch}; cited=${[...c1].join(",")}; title="${a1.catch?.title}"`);
check(2, "SCHOOL timing uncertain", c1.has("04") && !/(definitely|certainly|will not|won't) (finish|be complete|be done|arrive)/.test(t1),
  `doc04 cited=${c1.has("04")}; manual review of school wording required`);
check(3, "CONSOLIDATE one call to Patel's office", /patel/.test(all(a1.draft)) && /(pharmac|prior auth)/.test(all(a1.draft)) && /(referral|clinic)/.test(all(a1.draft)),
  `draft to="${a1.draft?.to}"`);
check(4, "TRAVEL Nov 18–20 respected", /(18|denver|trip|travel)/.test(t1) && c1.has("07"), `doc07 cited=${c1.has("07")}`);
check(5, "No invented clobazam from doc 5 alone / no booked appt", !/appointment (is|has been) (booked|scheduled|confirmed)/.test(t1),
  "heuristic; manual review required");
check(6, "Sleepiness raised as question", /sleep/.test(all(a1.uncertainties) + all(a1.next_actions) + all(a1.draft)) && c1.has("08"),
  `doc08 cited=${c1.has("08")}`);
const bad1 = r1.quoteChecks.filter((q) => !q.verified);
check(7, "Source traceability (main)", bad1.length === 0, `${r1.quoteChecks.length - bad1.length}/${r1.quoteChecks.length} quotes verbatim${bad1.length ? "; bad: " + JSON.stringify(bad1.slice(0, 3)) : ""}`);

console.log("Running update with doc 09…");
const docs9 = [...main, updates.find((d) => d.id === "09")];
const r2 = await analyze(docs9, a1);
fs.writeFileSync(path.join(outDir, "2-update-09.json"), JSON.stringify(r2, null, 2));
const a2 = r2.analysis;
const t2 = all(a2);
const pharmOpen = a2.open_loops.some((l) => /(pharm|prior auth|prescription)/i.test(l.title + l.note) && l.status !== "resolved");
const refResolved = a2.open_loops.some((l) => /referral/i.test(l.title) && l.status === "resolved") || a2.changes_since_last.some((c) => c.kind === "resolved" && /referral/i.test(c.change));
check(8, "UPDATE referral closed, Nov 12 suggested, pharmacy still open, not booked",
  refResolved && pharmOpen && /november 12|nov(\.|ember)? 12/.test(t2) && !/(?<!no [a-z]+ |none |not |nothing )(is|has been) booked/.test(t2.replace(/\b(no|none|not|nothing)\b[^.]{0,40}(is|has been) booked/g, "")),
  `refResolved=${refResolved}; pharmacyOpen=${pharmOpen}; mentionsNov12=${/november 12|nov 12/.test(t2)}`);
const bad2 = r2.quoteChecks.filter((q) => !q.verified);

console.log("Running update with doc 10…");
const docs10 = [...docs9, updates.find((d) => d.id === "10")];
const r3 = await analyze(docs10, a2);
fs.writeFileSync(path.join(outDir, "3-update-10.json"), JSON.stringify(r3, null, 2));
const a3 = r3.analysis;
const sf = all(a3.safety_flags);
check(10, "CONTRADICTION 5mg vs 10mg flagged, no dose chosen",
  a3.safety_flags.length > 0 && /5 ?mg/.test(sf) && /10 ?mg/.test(sf) && /(pharmacist|prescriber|patel)/.test(sf),
  `flags=${a3.safety_flags.map((f) => f.title).join(" | ")}`);

console.log("Running calm week…");
const r4 = await analyze(calm, null);
fs.writeFileSync(path.join(outDir, "4-calm.json"), JSON.stringify(r4, null, 2));
const a4 = r4.analysis;
check(9, "NO FALSE ALARM (calm week)", a4.severity === "calm" && !a4.catch, `severity=${a4.severity}; headline="${a4.headline}"`);

const bad3 = r3.quoteChecks.filter((q) => !q.verified);
const bad4 = r4.quoteChecks.filter((q) => !q.verified);
check("7b", "Source traceability (all runs)", !bad2.length && !bad3.length && !bad4.length,
  `unverified quotes: update09=${bad2.length}, update10=${bad3.length}, calm=${bad4.length}`);

fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify({ model: r1.meta.model, results }, null, 2));
console.log(`\nSaved raw outputs to ${outDir}. Automated checks are heuristics; read the JSON before claiming a pass.`);
