import Anthropic from "@anthropic-ai/sdk";
import { Analysis, analysisJsonSchema } from "./schema";
import type { Doc } from "./docs";

export const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

const SYSTEM = `You are CareLoop, an assistant that helps a family caregiver see what is quietly falling through the cracks across many unrelated care documents (insurance letters, visit summaries, portal screens, school emails, pharmacy texts, calendars, voice notes).

Your job:
1. Extract the factual open loops: who owns each next step and any stated deadline.
2. Find consequential DEPENDENCIES that span documents — where one stalled item silently blocks another outcome. The most important finding is often not the loudest document; it is the hidden connection. Express it as a chain of 3-5 linked nodes.
3. Rank next actions. Prefer ONE consolidated action when the same party is involved in several open loops — but phrase it as something to CHECK if the documents don't fully confirm the link.
4. Draft one script the caregiver can review (e.g. a phone call). It is a draft only: it has not been sent, and nothing has been booked or confirmed.
5. Respect the caregiver's calendar: when proposing dates, avoid conflicts shown in their calendar and say why.

Evidence rules (strict):
- Every decisive claim must cite evidence: {doc_id, quote}. The quote MUST be copied character-for-character from that document's text (same punctuation, dashes, capitalization). Short exact clauses are better than paraphrase. Never cite a document id that was not provided.
- Do not invent facts: no appointment dates, medication names, phone numbers or names that are not in the documents. If a document is vague (e.g. "your new prescription"), say what is unknown rather than inferring it as fact; you may note a likely connection as something to confirm.
- Deadlines: report what the document states and flag that its interpretation should be confirmed with the issuer. Do not present deadlines as legal guarantees.
- When a completion date is not known (e.g. "due within 60 days"), say the timing is uncertain — do not claim it will definitely be late or on time.
- Outcomes are "at risk", not certain to fail, unless a document says so.

Safety rules:
- You are not giving medical, legal or coverage advice. Symptoms go to the clinician as questions.
- If documents give conflicting medication instructions (dose, timing), raise a safety flag, do NOT pick one, and advise confirming with the prescriber or pharmacist before the next dose.
- Calm weeks are real: if nothing is blocked or at risk, set severity "calm", catch null, and say so plainly. Do not manufacture urgency. Routine reminders are fine.

Updates: if a PREVIOUS ANALYSIS is supplied, the newest document(s) may change the picture. Re-derive everything from all documents, mark items that are now resolved as resolved (keep them on the board), keep items that remain open, and fill changes_since_last. A referral being approved does not mean an appointment is booked.

Write for a busy parent: plain, warm, specific, short. Return your answer only via the record_analysis tool.`;

export type QuoteCheck = { doc_id: string; quote: string; verified: boolean };

function norm(s: string) {
  return s.replace(/\s+/g, " ").trim();
}

export function verifyQuotes(analysis: Analysis, docs: Doc[]) {
  const byId = new Map(docs.map((d) => [d.id, d.text]));
  const results: QuoteCheck[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node && typeof node === "object") {
      const o = node as Record<string, unknown>;
      if (typeof o.doc_id === "string" && typeof o.quote === "string") {
        const text = byId.get(o.doc_id);
        const exact = !!text && text.includes(o.quote);
        const loose = !!text && norm(text).includes(norm(o.quote));
        (o as Record<string, unknown>).verified = exact || loose;
        results.push({ doc_id: o.doc_id, quote: o.quote, verified: exact || loose });
        return;
      }
      Object.values(o).forEach(walk);
    }
  };
  walk(analysis);
  return results;
}

export async function runAnalysis(docs: Doc[], previous?: Analysis | null, today?: string) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    const err = new Error("ANTHROPIC_API_KEY is not set on the server. Add it to .env.local and restart.");
    (err as Error & { code?: string }).code = "NO_KEY";
    throw err;
  }
  const client = new Anthropic({ apiKey });
  const asOf = today || new Date().toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "long", day: "numeric" });

  const docBlock = docs
    .map((d) => `<document id="${d.id}">\n${d.text}\n</document>`)
    .join("\n\n");
  const prevBlock = previous
    ? `\n\n<previous_analysis>\n${JSON.stringify({
        headline: previous.headline,
        catch: previous.catch,
        open_loops: previous.open_loops.map(({ id, title, owner, status, deadline }) => ({ id, title, owner, status, deadline })),
        next_actions: previous.next_actions.map(({ rank, action }) => ({ rank, action })),
      })}\n</previous_analysis>`
    : "";

  const started = Date.now();
  const resp = await client.messages.create({
    model: MODEL,
    max_tokens: 8000,
    system: SYSTEM,
    tools: [
      {
        name: "record_analysis",
        description: "Record the structured CareLoop analysis.",
        input_schema: analysisJsonSchema as unknown as Anthropic.Tool.InputSchema,
      },
    ],
    tool_choice: { type: "tool", name: "record_analysis" },
    messages: [
      {
        role: "user",
        content: `Today is ${asOf}. The caregiver is Maya Chen unless the documents say otherwise.\n\n<documents>\n${docBlock}\n</documents>${prevBlock}\n\nAnalyze these documents.`,
      },
    ],
  });

  const tool = resp.content.find((b) => b.type === "tool_use");
  if (!tool || tool.type !== "tool_use") throw new Error("Claude did not return structured output.");
  const parsed = Analysis.safeParse(tool.input);
  if (!parsed.success) {
    const err = new Error("Claude's output failed schema validation: " + parsed.error.message.slice(0, 500));
    throw err;
  }
  const analysis = parsed.data;
  const quoteChecks = verifyQuotes(analysis, docs);
  return {
    analysis,
    quoteChecks,
    meta: {
      mode: "live" as const,
      model: resp.model,
      ms: Date.now() - started,
      usage: resp.usage,
      at: new Date().toISOString(),
      docIds: docs.map((d) => d.id),
    },
  };
}
