import { z } from "zod";

export const Evidence = z.object({
  doc_id: z.string(),
  quote: z.string(),
  verified: z.boolean().optional(),
});

const ev = z.array(Evidence).default([]);

export const Analysis = z.object({
  as_of: z.string(),
  severity: z.enum(["urgent", "attention", "calm"]),
  headline: z.string(),
  summary: z.string(),
  catch: z
    .object({
      title: z.string(),
      risk_statement: z.string(),
      chain: z
        .array(
          z.object({
            id: z.string(),
            label: z.string(),
            detail: z.string(),
            status: z.enum(["blocked", "at_risk", "waiting", "ok", "unknown", "resolved"]),
            evidence: ev,
          })
        )
        .min(1),
    })
    .nullable()
    .default(null),
  open_loops: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        owner: z.string(),
        deadline: z.string().nullable().default(null),
        status: z.enum(["needs_maya", "waiting_on_others", "needs_confirmation", "resolved"]),
        note: z.string(),
        evidence: ev,
      })
    )
    .default([]),
  uncertainties: z
    .array(
      z.object({
        question: z.string(),
        why_it_matters: z.string(),
        ask_whom: z.string(),
        evidence: ev,
      })
    )
    .default([]),
  safety_flags: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string(),
        recommendation: z.string(),
        evidence: ev,
      })
    )
    .default([]),
  next_actions: z
    .array(
      z.object({
        rank: z.number(),
        action: z.string(),
        owner: z.string(),
        by_when: z.string().nullable().default(null),
        why: z.string(),
        evidence: ev,
      })
    )
    .default([]),
  draft: z
    .object({
      kind: z.string(),
      to: z.string(),
      purpose: z.string(),
      script: z.string(),
      checklist: z.array(z.string()).default([]),
      scheduling_note: z.string().nullable().default(null),
    })
    .nullable()
    .default(null),
  changes_since_last: z
    .array(z.object({ change: z.string(), kind: z.enum(["resolved", "new", "updated", "still_open"]), evidence: ev }))
    .default([]),
});

export type Analysis = z.infer<typeof Analysis>;
export type EvidenceT = z.infer<typeof Evidence>;

const evJson = {
  type: "array",
  description: "Verbatim quotes copied character-for-character from the named document. Keep each quote short (a clause or sentence).",
  items: {
    type: "object",
    properties: {
      doc_id: { type: "string", description: "Document id exactly as given, e.g. '01'" },
      quote: { type: "string" },
    },
    required: ["doc_id", "quote"],
  },
};

// JSON schema for the tool input (kept in sync with the zod schema above).
export const analysisJsonSchema = {
  type: "object",
  properties: {
    as_of: { type: "string", description: "The 'today' date used for reasoning." },
    severity: { type: "string", enum: ["urgent", "attention", "calm"] },
    headline: { type: "string", description: "One plain sentence, at most 16 words, for the caregiver: the single most consequential finding, or that nothing urgent is evident. Put the detail in summary." },
    summary: { type: "string", description: "2-3 sentences explaining the finding and its uncertainty." },
    catch: {
      type: ["object", "null"],
      description: "The hidden cross-document dependency, if one exists. null in a calm week.",
      properties: {
        title: { type: "string" },
        risk_statement: { type: "string" },
        chain: {
          type: "array",
          description: "3-5 nodes, ordered from the outcome at risk back to the root blocker (or the reverse); each node is one link in the dependency.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              label: { type: "string", description: "2-5 words" },
              detail: { type: "string" },
              status: { type: "string", enum: ["blocked", "at_risk", "waiting", "ok", "unknown", "resolved"] },
              evidence: evJson,
            },
            required: ["id", "label", "detail", "status", "evidence"],
          },
        },
      },
      required: ["title", "risk_statement", "chain"],
    },
    open_loops: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          owner: { type: "string" },
          deadline: { type: ["string", "null"] },
          status: { type: "string", enum: ["needs_maya", "waiting_on_others", "needs_confirmation", "resolved"] },
          note: { type: "string" },
          evidence: evJson,
        },
        required: ["id", "title", "owner", "deadline", "status", "note", "evidence"],
      },
    },
    uncertainties: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          why_it_matters: { type: "string" },
          ask_whom: { type: "string" },
          evidence: evJson,
        },
        required: ["question", "why_it_matters", "ask_whom", "evidence"],
      },
    },
    safety_flags: {
      type: "array",
      description: "Medication or safety discrepancies between documents. Never choose between conflicting instructions.",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          detail: { type: "string" },
          recommendation: { type: "string" },
          evidence: evJson,
        },
        required: ["title", "detail", "recommendation", "evidence"],
      },
    },
    next_actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          rank: { type: "number" },
          action: { type: "string" },
          owner: { type: "string" },
          by_when: { type: ["string", "null"] },
          why: { type: "string" },
          evidence: evJson,
        },
        required: ["rank", "action", "owner", "by_when", "why", "evidence"],
      },
    },
    draft: {
      type: ["object", "null"],
      description: "A draft for the caregiver to review. It is NOT sent. null if no action is needed.",
      properties: {
        kind: { type: "string", description: "e.g. 'Phone call script'" },
        to: { type: "string" },
        purpose: { type: "string" },
        script: { type: "string", description: "What the caregiver could say, first person, plain language." },
        checklist: { type: "array", items: { type: "string" }, description: "Things to confirm on the call" },
        scheduling_note: { type: ["string", "null"] },
      },
      required: ["kind", "to", "purpose", "script", "checklist", "scheduling_note"],
    },
    changes_since_last: {
      type: "array",
      description: "Only when a previous analysis is supplied: what the newest document changed.",
      items: {
        type: "object",
        properties: {
          change: { type: "string" },
          kind: { type: "string", enum: ["resolved", "new", "updated", "still_open"] },
          evidence: evJson,
        },
        required: ["change", "kind", "evidence"],
      },
    },
  },
  required: ["as_of", "severity", "headline", "summary", "catch", "open_loops", "uncertainties", "safety_flags", "next_actions", "draft", "changes_since_last"],
} as const;
