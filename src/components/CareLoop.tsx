"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Analysis } from "@/lib/schema";

type Doc = { id: string; title: string; text: string; file?: string };
type Ev = { doc_id: string; quote: string; verified?: boolean };
type Meta = { mode: "live" | "sample"; model: string; ms: number; at: string; docIds: string[]; note?: string };
type Result = { analysis: Analysis; meta: Meta; quoteChecks: { verified: boolean }[] };

const STATUS_STYLE: Record<string, { label: string; dot: string; text: string }> = {
  blocked: { label: "Blocked", dot: "bg-risk", text: "text-risk" },
  at_risk: { label: "At risk", dot: "bg-thread", text: "text-thread-deep" },
  waiting: { label: "Waiting", dot: "bg-muted", text: "text-muted" },
  unknown: { label: "Unclear", dot: "bg-line", text: "text-muted" },
  ok: { label: "On track", dot: "bg-ok", text: "text-ok" },
  resolved: { label: "Resolved", dot: "bg-ok", text: "text-ok" },
};

const LOOP_COLUMNS: { key: string; title: string; hint: string }[] = [
  { key: "needs_maya", title: "Needs you", hint: "Only you can move these" },
  { key: "waiting_on_others", title: "Waiting on someone else", hint: "Worth a nudge if stalled" },
  { key: "needs_confirmation", title: "To confirm", hint: "Not settled by the paperwork" },
  { key: "resolved", title: "Resolved", hint: "Done, or settled by the documents" },
];

export default function CareLoop() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [updates, setUpdates] = useState<Doc[]>([]);
  const [helen, setHelen] = useState<Doc[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openEv, setOpenEv] = useState<{ ev: Ev[]; title: string; docOnly?: string } | null>(null);
  const [activeNode, setActiveNode] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [approved, setApproved] = useState(false);
  const [scenario, setScenario] = useState<"main" | "calm" | "custom" | null>(null);

  useEffect(() => {
    fetch("/api/docs?set=updates").then((r) => r.json()).then((d) => setUpdates(d.docs));
    fetch("/api/docs?set=helen").then((r) => r.json()).then((d) => setHelen(d.docs));
  }, []);

  async function loadSet(set: "main" | "calm" | "full") {
    const get = async (x: string) => (await (await fetch(`/api/docs?set=${x}`)).json()).docs as Doc[];
    const loaded = set === "full" ? [...(await get("main")), ...(await get("helen"))] : await get(set);
    setDocs(loaded);
    setResult(null);
    setHistory([]);
    setError(null);
    setApproved(false);
    setScenario(set === "full" ? "main" : set);
  }

  function addPasted() {
    const text = paste.trim();
    if (!text) return;
    let n = docs.length + 1;
    while (docs.some((d) => d.id === `P${n}`)) n++;
    const id = `P${n}`;
    setDocs((prev) => [...prev, { id, title: text.split("\n")[0].slice(0, 80), text }]);
    setPaste("");
    setShowPaste(false);
    if (!scenario) setScenario("custom");
  }

  async function analyze(nextDocs: Doc[], previous: Analysis | null) {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ docs: nextDocs, previous }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `Analysis failed (${r.status}).`);
      if (result) setHistory((h) => [...h, result]);
      setResult(d);
      setApproved(false);
      setActiveNode(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function addMany(us: Doc[]) {
    const fresh = us.filter((u) => !docs.some((d) => d.id === u.id));
    if (!fresh.length) return;
    const next = [...docs, ...fresh];
    setDocs(next);
    if (result) await analyze(next, result.analysis);
  }

  async function addUpdate(u: Doc) {
    if (docs.some((d) => d.id === u.id)) return;
    const next = [...docs, u];
    setDocs(next);
    if (result) await analyze(next, result.analysis);
  }

  const a = result?.analysis;
  const citedDocs = useMemo(() => {
    const s = new Set<string>();
    if (!a) return s;
    const node = a.catch?.chain.find((n) => n.id === activeNode);
    const evs: Ev[] = node ? node.evidence : (a.catch?.chain.flatMap((n) => n.evidence) ?? []);
    evs.forEach((e) => s.add(e.doc_id));
    return s;
  }, [a, activeNode]);

  const verifiedCount = result?.quoteChecks.filter((q) => q.verified).length ?? 0;
  const totalQuotes = result?.quoteChecks.length ?? 0;
  const newestDocIds = useMemo(() => {
    if (!history.length || !result) return new Set<string>();
    const prev = new Set(history[history.length - 1].meta.docIds);
    return new Set(result.meta.docIds.filter((id) => !prev.has(id)));
  }, [history, result]);

  return (
    <div className="min-h-screen">
      <Header meta={result?.meta} verified={verifiedCount} total={totalQuotes} />

      {!docs.length && <Intro onLoad={loadSet} onPaste={() => setShowPaste(true)} />}

      {showPaste && (
        <div className="mx-auto max-w-3xl px-6 pb-10">
          <label className="block text-sm font-medium" htmlFor="paste">Paste a message, letter or note</label>
          <textarea
            id="paste"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={6}
            className="doc-text mt-2 w-full rounded-md border border-line bg-sheet p-4"
            placeholder="e.g. Text from the pharmacy: your prescription needs prior authorization…"
          />
          <div className="mt-3 flex gap-3">
            <button onClick={addPasted} className="rounded-full bg-ink px-5 py-2 text-sheet">Add to this week</button>
            <button onClick={() => setShowPaste(false)} className="px-3 py-2 text-muted underline">Cancel</button>
          </div>
        </div>
      )}

      {docs.length > 0 && (
        <main className="mx-auto grid max-w-[1400px] gap-8 px-6 pb-24 lg:grid-cols-[340px_1fr]">
          <aside className="lg:sticky lg:top-6 lg:self-start">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold">
                {scenario === "calm" ? "A quiet week (control test)" : scenario === "main" ? "Maya's week" : "This week"}
              </h2>
              <span className="text-sm text-muted">{docs.length} documents</span>
            </div>
            {scenario !== "custom" && <PeopleLegend showHelen={docs.some((d) => docPerson(d) === "helen")} />}
            <ol className="mt-3 space-y-2">
              {docs.map((d) => (
                <li key={d.id}>
                  <button
                    onClick={() => setOpenEv({ ev: [], title: d.title, docOnly: d.id })}
                    className={`group relative w-full rounded-sm border bg-sheet px-4 py-3 text-left transition-colors hover:border-ink ${
                      citedDocs.has(d.id) ? "border-thread" : "border-line"
                    }`}
                  >
                    {citedDocs.has(d.id) && <span aria-hidden className="absolute -left-[3px] top-0 h-full w-[5px] bg-thread" />}
                    <span className="flex items-start gap-3">
                      <span className="mt-[2px] w-6 shrink-0 text-sm tabular-nums text-muted">{d.id}</span>
                      <span className="text-[0.92rem] leading-snug">
                        {d.title}
                        <span className="mt-1 block"><PersonTag p={docPerson(d)} /></span>
                      </span>
                    </span>
                    {newestDocIds.has(d.id) && <span className="ml-9 mt-1 inline-block rounded-full bg-ink px-2 text-xs text-sheet">New</span>}
                  </button>
                  {d.id.startsWith("P") && (
                    <button
                      onClick={() => setDocs((prev) => prev.filter((x) => x.id !== d.id))}
                      disabled={loading}
                      className="ml-9 mt-1 text-xs text-muted underline hover:text-risk"
                      aria-label={`Remove pasted document ${d.id}`}
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <button onClick={() => setShowPaste(true)} className="rounded-full border border-line px-3 py-1 hover:border-ink">Paste a document</button>
              <button onClick={() => { setDocs([]); setResult(null); setHistory([]); setScenario(null); }} className="rounded-full px-3 py-1 text-muted underline">Start over</button>
            </div>

            {!result && (
              <button
                disabled={loading}
                onClick={() => analyze(docs, null)}
                className="mt-6 w-full rounded-full bg-ink px-6 py-4 text-lg font-semibold text-sheet shadow-[0_6px_0_var(--color-thread)] transition active:translate-y-[3px] active:shadow-[0_3px_0_var(--color-thread)] disabled:opacity-70"
              >
                {loading ? "Reading…" : "Find the catch"}
              </button>
            )}

            {scenario === "main" && (
              <div className="mt-8 border-t border-line pt-5">
                <h3 className="font-semibold">Something new arrived</h3>
                <p className="text-sm text-muted">{result ? "Add it and CareLoop re-reads the whole week." : "Add these now, or after the first read to see what changes."}</p>
                <div className="mt-3 space-y-2">
                  {updates.map((u) => {
                    const added = docs.some((d) => d.id === u.id);
                    return (
                      <button
                        key={u.id}
                        disabled={added || loading}
                        onClick={() => addUpdate(u)}
                        className="w-full rounded-sm border border-dashed border-ink/40 bg-transparent px-4 py-3 text-left text-sm hover:border-ink hover:bg-sheet disabled:border-solid disabled:border-line disabled:opacity-60"
                      >
                        <span className="font-medium">{added ? "Added" : "Add"} document {u.id}</span>
                        <span className="block text-muted">{u.title}</span>
                      </button>
                    );
                  })}
                {helen.length > 0 && (() => {
                  const added = helen.every((h) => docs.some((d) => d.id === h.id));
                  return (
                    <button
                      disabled={added || loading}
                      onClick={() => addMany(helen)}
                      className="w-full rounded-sm border border-dashed border-ink/40 bg-transparent px-4 py-3 text-left text-sm hover:border-ink hover:bg-sheet disabled:border-solid disabled:border-line disabled:opacity-60"
                    >
                      <span className="font-medium">{added ? "Added" : "Add"} Helen&apos;s care ({helen.length} documents)</span>
                      <span className="block text-muted">Maya&apos;s mother: oncology reminder, a text from Helen, a pharmacy notice</span>
                    </button>
                  );
                })()}
                </div>
              </div>
            )}
            {result && (docs.some((d) => !result.meta.docIds.includes(d.id)) || result.meta.docIds.some((id) => !docs.some((d) => d.id === id))) && (
              <button
                disabled={loading}
                onClick={() => analyze(docs, result.analysis)}
                className="mt-6 w-full rounded-full bg-ink px-4 py-3 font-semibold text-sheet shadow-[0_4px_0_var(--color-thread)] disabled:opacity-70"
              >
                {loading ? "Reading…" : "Re-read with new documents"}
              </button>
            )}
          </aside>

          <section aria-live="polite" className="min-w-0">
            {error && (
              <div role="alert" className="mb-6 rounded-md border-l-4 border-risk bg-sheet p-4">
                <p className="font-semibold text-risk">The analysis didn't run.</p>
                <p className="mt-1 text-sm">{error}</p>
                <p className="mt-1 text-sm text-muted">Nothing below is a live result. Fix the issue and try again.</p>
              </div>
            )}
            {loading && <Reading count={docs.length} updating={!!result} />}
            {!loading && !result && !error && (
              <div className="grid h-[60vh] place-items-center rounded-md border border-dashed border-line text-center">
                <p className="max-w-sm text-muted">
                  CareLoop will read all {docs.length} documents together and look for what one is quietly waiting on another.
                </p>
              </div>
            )}
            {!loading && a && (
              <Results
                a={a}
                prev={history.length ? history[history.length - 1].analysis : null}
                activeNode={activeNode}
                setActiveNode={setActiveNode}
                openEvidence={(ev, title) => setOpenEv({ ev, title })}
                approved={approved}
                setApproved={setApproved}
              />
            )}
          </section>
        </main>
      )}

      {openEv && <EvidenceSheet docs={docs} payload={openEv} onClose={() => setOpenEv(null)} />}
    </div>
  );
}

const PEOPLE = {
  lily: { name: "Lily", relation: "Maya's daughter, 12", dot: "bg-[#3b6ea8]", chip: "bg-[#3b6ea8]/12 text-[#2c5687]" },
  helen: { name: "Helen", relation: "Maya's mother", dot: "bg-[#8a4f7d]", chip: "bg-[#8a4f7d]/12 text-[#6f3c64]" },
  maya: { name: "Maya", relation: "the caregiver", dot: "bg-ok", chip: "bg-ok/12 text-ok" },
} as const;
type PersonKey = keyof typeof PEOPLE;

function docPerson(d: Doc): PersonKey | null {
  if (d.id.startsWith("H") || /\bHelen\b/.test(d.text)) return "helen";
  if (["07", "08", "D"].includes(d.id)) return "maya";
  if (/\bLily\b/.test(d.text) || /^(0|1|[ABC]$)/.test(d.id)) return "lily";
  return null;
}

function textPerson(t: string): PersonKey | null {
  const helen = /\bHelen\b/.test(t);
  const lily = /\bLily\b/.test(t);
  if (helen && !lily) return "helen";
  if (lily && !helen) return "lily";
  return null;
}

function loopPerson(text: string, ev: { doc_id: string }[]): PersonKey | null {
  const byText = textPerson(text);
  if (byText) return byText;
  const ids = ev.map((e) => e.doc_id);
  if (ids.length && ids.every((i) => i.startsWith("H"))) return "helen";
  if (ids.some((i) => /^(0[1-69]|10|[ABC])$/.test(i)) && !ids.some((i) => i.startsWith("H"))) return "lily";
  return null;
}

function PersonTag({ p }: { p: PersonKey | null }) {
  if (!p) return null;
  const x = PEOPLE[p];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${x.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${x.dot}`} />
      {x.name}
    </span>
  );
}

function PeopleLegend({ showHelen }: { showHelen: boolean }) {
  const keys: PersonKey[] = showHelen ? ["lily", "helen", "maya"] : ["lily", "maya"];
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {keys.map((k) => (
        <li key={k} className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${PEOPLE[k].dot}`} />
          <span className="font-semibold">{PEOPLE[k].name}</span>
          <span className="text-muted">{PEOPLE[k].relation}</span>
        </li>
      ))}
    </ul>
  );
}

function Header({ meta, verified, total }: { meta?: Meta; verified: number; total: number }) {
  return (
    <header className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-5">
      <div className="flex items-center gap-3">
        <Logo />
        <span className="text-xl font-bold tracking-tight">CareLoop</span>
        <span className="hidden text-muted sm:inline">The Catch</span>
      </div>
      {meta && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {meta.mode === "live" ? (
            <span className="rounded-full bg-ok/10 px-3 py-1 text-ok">Live run with {meta.model}, {(meta.ms / 1000).toFixed(1)}s</span>
          ) : (
            <span className="rounded-full bg-thread/20 px-3 py-1 font-semibold text-thread-deep">Sample mode: recorded output, not a live run</span>
          )}
          <span className={verified === total ? "text-ok" : "text-risk"}>
            {verified} of {total} quotes found word-for-word in the documents
          </span>
        </div>
      )}
    </header>
  );
}

function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
      <circle cx="15" cy="15" r="11" fill="none" stroke="var(--color-ink)" strokeWidth="3" />
      <path d="M15 4 C 24 9, 6 21, 15 26" fill="none" stroke="var(--color-thread)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function Intro({ onLoad, onPaste }: { onLoad: (s: "main" | "calm" | "full") => void; onPaste: () => void }) {
  return (
    <section className="mx-auto max-w-[1100px] px-6 pb-16 pt-10 sm:pt-20">
      <h1 className="max-w-[17ch] text-5xl font-bold leading-[1.02] tracking-tight sm:text-7xl">
        Eight messages. One thread nobody is holding.
      </h1>
      <p className="mt-6 max-w-[58ch] text-lg">
        Maya Chen is a single mom. She works full time, manages care for her daughter Lily, 12, and helps
        her own mother through recovery after breast cancer. This is one week of Lily&apos;s paperwork.
      </p>
      <p className="mt-4 max-w-[58ch] text-lg text-muted">
        A denial letter, a portal screen, a pharmacy text, a school email. Each looks routine on its own.
        CareLoop reads them together, finds what one is quietly waiting on another, and shows you the exact
        words that prove it.
      </p>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <button
          onClick={() => onLoad("main")}
          className="rounded-full bg-ink px-7 py-4 text-lg font-semibold text-sheet shadow-[0_6px_0_var(--color-thread)] transition active:translate-y-[3px] active:shadow-[0_3px_0_var(--color-thread)]"
        >
          Load Maya&apos;s week
          <span className="block text-sm font-normal text-sheet/75">Lily&apos;s care, 8 documents</span>
        </button>
        <button onClick={() => onLoad("full")} className="rounded-full border-2 border-[#8a4f7d] px-6 py-3 text-left text-lg">
          Load Lily + Mom
          <span className="block text-sm text-muted">Lily&apos;s care and Helen&apos;s, 11 documents</span>
        </button>
        <button onClick={() => onLoad("calm")} className="rounded-full border border-ink px-6 py-3 text-left text-lg">
          Try a quiet week
          <span className="block text-sm text-muted">Nothing wrong. Does it stay calm?</span>
        </button>
        <button onClick={onPaste} className="px-3 py-4 text-lg underline underline-offset-4">
          Paste your own text
        </button>
      </div>
      <p className="mt-12 max-w-[64ch] text-sm text-muted">
        All documents here are fictional. CareLoop drafts; you decide. It never sends messages or books
        appointments, and it is not medical, legal or insurance advice.
      </p>
      <p className="mt-3 text-sm text-muted">Built by Tiffany Lin for the Anthropic Women in AI Hackathon.</p>
    </section>
  );
}

function Reading({ count, updating }: { count: number; updating: boolean }) {
  return (
    <div className="rounded-md bg-ink p-10 text-sheet">
      <p className="reading text-3xl font-semibold">{updating ? "Re-reading the week with the new document…" : `Reading ${count} documents together…`}</p>
      <p className="mt-3 max-w-[60ch] text-sheet/70">
        Claude is pulling out owners, deadlines and dependencies, and quoting its sources word for word. This
        usually takes 20 to 60 seconds.
      </p>
    </div>
  );
}

function EvChips({ ev, onOpen, title }: { ev: Ev[]; onOpen: (ev: Ev[], title: string) => void; title: string }) {
  if (!ev?.length) return null;
  const ids = Array.from(new Set(ev.map((e) => e.doc_id)));
  const anyBad = ev.some((e) => e.verified === false);
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {ids.map((id) => (
        <button
          key={id}
          onClick={(e) => { e.stopPropagation(); onOpen(ev, title); }}
          className="rounded-sm border border-thread/70 bg-thread/10 px-1.5 text-xs font-semibold tabular-nums text-thread-deep hover:bg-thread/30"
          aria-label={`Show source document ${id}`}
        >
          doc {id}
        </button>
      ))}
      {anyBad && <span className="text-xs text-risk">quote not found verbatim</span>}
    </span>
  );
}

function Results({
  a, prev, activeNode, setActiveNode, openEvidence, approved, setApproved,
}: {
  a: Analysis;
  prev: Analysis | null;
  activeNode: string | null;
  setActiveNode: (id: string | null) => void;
  openEvidence: (ev: Ev[], title: string) => void;
  approved: boolean;
  setApproved: (b: boolean) => void;
}) {
  const calm = a.severity === "calm" || !a.catch;
  return (
    <div className="space-y-12">
      {/* The Catch */}
      <section className={`overflow-hidden rounded-md ${calm ? "bg-sheet" : "bg-ink text-sheet"} p-7 sm:p-10`}>
        <p className={`text-sm ${calm ? "text-ok" : "text-thread"}`}>
          {calm ? "No urgent blockers found" : a.severity === "urgent" ? "The catch: act this week" : "The catch: worth your attention"}
        </p>
        <h1 className={`mt-3 font-bold leading-[1.08] tracking-tight ${a.headline.length > 110 ? "max-w-[34ch] text-3xl sm:text-4xl" : "max-w-[26ch] text-4xl sm:text-5xl"}`}>{a.headline}</h1>
        <p className={`mt-5 max-w-[68ch] text-lg ${calm ? "text-muted" : "text-sheet/80"}`}>{a.summary}</p>

        {a.catch && (
          <Chain
            chain={a.catch.chain}
            activeNode={activeNode}
            setActiveNode={setActiveNode}
            openEvidence={openEvidence}
          />
        )}
        {a.catch && (
          <p className="mt-6 max-w-[70ch] border-l-2 border-thread pl-4 text-sheet/90">{a.catch.risk_statement}</p>
        )}
      </section>

      {a.changes_since_last.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">What the new document changed</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {a.changes_since_last.map((c, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-3 py-3">
                <span className={`w-24 shrink-0 text-sm font-semibold ${c.kind === "resolved" ? "text-ok" : c.kind === "still_open" ? "text-thread-deep" : "text-ink"}`}>
                  {{ resolved: "Closed", new: "New", updated: "Changed", still_open: "Still open" }[c.kind]}
                </span>
                <span className="min-w-0 flex-1">{c.change.replace(/^(new|closed|resolved|changed|updated|still open)\s*:\s*/i, "")}</span>
                <EvChips ev={c.evidence} onOpen={openEvidence} title={c.change} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {a.safety_flags.length > 0 && (
        <section className="rounded-md border-2 border-risk bg-sheet p-6">
          <h2 className="text-2xl font-semibold text-risk">Check with a clinician or pharmacist</h2>
          {a.safety_flags.map((f, i) => (
            <div key={i} className="mt-4">
              <p className="font-semibold">{f.title} <EvChips ev={f.evidence} onOpen={openEvidence} title={f.title} /></p>
              <p className="mt-1">{f.detail}</p>
              <p className="mt-2 font-medium">{f.recommendation}</p>
              <QuoteList ev={f.evidence} />
            </div>
          ))}
        </section>
      )}

      {a.next_actions.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">What to do, in order</h2>
          <ol className="mt-4 space-y-4">
            {[...a.next_actions].sort((x, y) => x.rank - y.rank).map((n, i) => (
              <li key={i} className="grid grid-cols-[2.5rem_1fr] gap-2">
                <span className="text-3xl font-bold leading-none text-ok tabular-nums">{i + 1}</span>
                <div>
                  <p className="text-lg font-semibold leading-snug">{n.action}</p>
                  <p className="mt-1 text-muted">{n.why}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span>Owner: {n.owner}</span>
                    {n.by_when && <span>By: {n.by_when}</span>}
                    <EvChips ev={n.evidence} onOpen={openEvidence} title={n.action} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {a.draft && <Draft d={a.draft} approved={approved} setApproved={setApproved} />}

      <Board a={a} prev={prev} openEvidence={openEvidence} />

      {a.uncertainties.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">What the paperwork doesn&apos;t say</h2>
          <p className="text-muted">Treat these as questions, not facts.</p>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {a.uncertainties.map((u, i) => (
              <li key={i} className="rounded-md border border-line bg-sheet p-5">
                <p className="font-serif text-xl italic leading-snug">{u.question}</p>
                <p className="mt-2 text-sm text-muted">{u.why_it_matters}</p>
                <p className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                  <span>Ask: {u.ask_whom}</span>
                  <EvChips ev={u.evidence} onOpen={openEvidence} title={u.question} />
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Chain({
  chain, activeNode, setActiveNode, openEvidence,
}: {
  chain: NonNullable<Analysis["catch"]>["chain"];
  activeNode: string | null;
  setActiveNode: (id: string | null) => void;
  openEvidence: (ev: Ev[], title: string) => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  const active = chain.find((n) => n.id === activeNode) ?? null;
  return (
    <div className="mt-10">
      <div className="relative">
        <svg
          aria-hidden
          className="thread-grow pointer-events-none absolute top-[21px] hidden h-[3px] md:block"
          style={{ left: 22, width: `calc(100% - ${100 / chain.length}%)` }}
          preserveAspectRatio="none"
          viewBox="0 0 100 2"
        >
          <path d="M0 1 L100 1" fill="none" stroke="var(--color-thread)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        <ol ref={ref} className="relative grid gap-4 md:gap-3" style={{ gridTemplateColumns: `repeat(${chain.length}, minmax(0, 1fr))` }}>
          {chain.map((n, i) => {
            const s = STATUS_STYLE[n.status] ?? STATUS_STYLE.unknown;
            const isActive = activeNode === n.id;
            return (
              <li key={n.id} className="node-in" style={{ animationDelay: `${0.3 + i * 0.25}s` }}>
                <button
                  onClick={() => setActiveNode(isActive ? null : n.id)}
                  aria-pressed={isActive}
                  className="group w-full text-left"
                >
                  <span className={`mx-auto grid h-11 w-11 place-items-center rounded-full border-2 text-lg font-bold transition md:mx-0 ${
                    isActive ? "border-thread bg-thread text-ink" : "border-thread bg-ink text-thread group-hover:bg-ink-2"
                  }`}>
                    {i + 1}
                  </span>
                  <span className="mt-3 block text-lg font-semibold leading-tight">{n.label}</span>
                  <span className={`mt-1 inline-flex items-center gap-1.5 text-sm`}>
                    <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                    <span className="text-sheet/80">{s.label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      {active ? (
        <div className="mt-6 rounded-md bg-ink-2 p-5">
          <p className="max-w-[70ch]">{active.detail}</p>
          <div className="mt-4 space-y-3">
            {active.evidence.map((e, i) => (
              <button key={i} onClick={() => openEvidence(active.evidence, active.label)} className="block w-full text-left">
                <span className="text-xs text-thread">Document {e.doc_id}{e.verified === false ? ", quote not found verbatim" : ""}</span>
                <span className="mt-0.5 block font-serif text-lg italic leading-snug text-sheet hover:underline">&ldquo;{e.quote}&rdquo;</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-6 text-sm text-sheet/60">Select a step to see the exact words behind it.</p>
      )}
    </div>
  );
}

function QuoteList({ ev }: { ev: Ev[] }) {
  return (
    <ul className="mt-3 space-y-1">
      {ev.map((e, i) => (
        <li key={i} className="font-serif italic text-muted">
          Doc {e.doc_id}: &ldquo;{e.quote}&rdquo;
        </li>
      ))}
    </ul>
  );
}

function Draft({ d, approved, setApproved }: { d: NonNullable<Analysis["draft"]>; approved: boolean; setApproved: (b: boolean) => void }) {
  const [text, setText] = useState(d.script);
  const [copied, setCopied] = useState(false);
  useEffect(() => setText(d.script), [d.script]);
  return (
    <section className="rounded-md border border-line bg-sheet">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div>
          <h2 className="text-2xl font-semibold">{d.kind}: {d.to}</h2>
          <p className="text-muted">{d.purpose}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${approved ? "bg-ok/15 text-ok" : "bg-thread/20 text-thread-deep"}`}>
          {approved ? "Approved by you, not sent" : "Draft: needs your approval"}
        </span>
      </div>
      <div className="grid gap-6 p-6 md:grid-cols-[1fr_280px]">
        <div>
          <label htmlFor="script" className="text-sm text-muted">Edit anything before you use it</label>
          <textarea
            id="script"
            value={text}
            onChange={(e) => { setText(e.target.value); setApproved(false); }}
            rows={10}
            className="doc-text mt-1 w-full rounded-sm border border-line bg-paper/40 p-4"
          />
        </div>
        <div>
          <h3 className="font-semibold">Confirm on the call</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {d.checklist.map((c, i) => (
              <li key={i} className="flex gap-2"><span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full border border-ink" />{c}</li>
            ))}
          </ul>
          {d.scheduling_note && <p className="mt-4 rounded-sm bg-thread/15 p-3 text-sm">{d.scheduling_note}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-line px-6 py-4">
        {!approved ? (
          <button onClick={() => setApproved(true)} className="rounded-full bg-ink px-6 py-3 font-semibold text-sheet">
            Approve this draft
          </button>
        ) : (
          <button
            onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
            className="rounded-full bg-ink px-6 py-3 font-semibold text-sheet"
          >
            {copied ? "Copied" : "Copy script"}
          </button>
        )}
        <p className="text-sm text-muted">
          {approved ? "You make the call. CareLoop has not contacted anyone." : "CareLoop never calls, sends or books anything on your behalf."}
        </p>
      </div>
    </section>
  );
}

function Board({ a, prev, openEvidence }: { a: Analysis; prev: Analysis | null; openEvidence: (ev: Ev[], title: string) => void }) {
  const prevStatus = new Map((prev?.open_loops ?? []).map((l) => [l.title.toLowerCase(), l.status]));
  return (
    <section>
      <h2 className="text-2xl font-semibold">Open loops</h2>
      <p className="text-muted">Who owns each thread, and when it&apos;s due.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {LOOP_COLUMNS.map((col) => {
          const items = a.open_loops.filter((l) => l.status === col.key);
          return (
            <div key={col.key} className="rounded-md bg-sheet/60 p-3">
              <h3 className="px-1 font-semibold">{col.title} <span className="text-muted">{items.length}</span></h3>
              <p className="px-1 text-xs text-muted">{col.hint}</p>
              <ul className="mt-3 space-y-2">
                {items.map((l) => {
                  const was = prevStatus.get(l.title.toLowerCase());
                  const changed = was && was !== l.status;
                  return (
                    <li key={l.id} className={`rounded-sm border bg-sheet p-3 ${col.key === "resolved" ? "border-ok/40" : "border-line"}`}>
                      <PersonTag p={loopPerson(`${l.title} ${l.note} ${l.owner}`, l.evidence)} />
                      <p className={`mt-1 font-medium leading-snug ${col.key === "resolved" ? "text-ok" : ""}`}>{l.title}</p>
                      <p className="mt-1 text-sm text-muted">{l.note}</p>
                      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span>{l.owner}</span>
                        {l.deadline && <span className="font-semibold">Due {l.deadline}</span>}
                        <EvChips ev={l.evidence} onOpen={openEvidence} title={l.title} />
                      </p>
                      {changed && <p className="mt-2 text-xs font-semibold text-thread-deep">Moved here after the update</p>}
                    </li>
                  );
                })}
                {!items.length && <li className="px-1 text-sm text-muted">Nothing here.</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function highlight(text: string, quotes: string[]) {
  const ranges: [number, number][] = [];
  for (const q of quotes) {
    const i = text.indexOf(q);
    if (i >= 0) ranges.push([i, i + q.length]);
  }
  ranges.sort((x, y) => x[0] - y[0]);
  const out: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([s, e], k) => {
    if (s < pos) s = pos;
    if (e <= s) return;
    out.push(text.slice(pos, s));
    out.push(<mark key={k} className="hit">{text.slice(s, e)}</mark>);
    pos = e;
  });
  out.push(text.slice(pos));
  return out;
}

function EvidenceSheet({ docs, payload, onClose }: { docs: Doc[]; payload: { ev: Ev[]; title: string; docOnly?: string }; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const ids = payload.docOnly ? [payload.docOnly] : Array.from(new Set(payload.ev.map((e) => e.doc_id)));
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Source documents"
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-xl overflow-y-auto bg-paper p-6 shadow-2xl sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted">{payload.docOnly ? "Original document" : "Original sources for"}</p>
            {!payload.docOnly && <h2 className="text-xl font-semibold leading-snug">{payload.title}</h2>}
          </div>
          <button ref={closeRef} onClick={onClose} className="rounded-full border border-line px-3 py-1 text-sm hover:border-ink">Close</button>
        </div>
        <div className="mt-6 space-y-5">
          {ids.map((id) => {
            const d = docs.find((x) => x.id === id);
            const qs = payload.ev.filter((e) => e.doc_id === id);
            return (
              <article key={id} className="rounded-sm border border-line bg-sheet p-5 shadow-[0_1px_0_var(--color-line)]">
                <p className="text-sm text-muted">Document {id}{d?.file ? `, ${d.file}` : ""}</p>
                {d ? <p className="doc-text mt-2">{highlight(d.text, qs.map((q) => q.quote))}</p> : <p className="mt-2 text-risk">This document id was not in the input.</p>}
                {qs.some((q) => q.verified === false) && (
                  <p className="mt-3 text-sm text-risk">One quoted passage could not be found word-for-word in this document: &ldquo;{qs.find((q) => q.verified === false)?.quote}&rdquo;</p>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
