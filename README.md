# CareLoop: The Catch

**Eight ordinary care messages. One consequential thread nobody is holding.**

CareLoop reads a week of a family caregiver's paperwork together (an insurance denial, a visit summary, a portal screen, a school email, a pharmacy text, a calendar, a voice note) and finds the hidden dependency between them. It shows the exact words that prove it, drafts one next step for the caregiver to approve, and revises its findings when new evidence arrives.

Built by **Tiffany Lin** in one morning for the Anthropic Women in AI Hackathon, with Claude Code. **All documents are fictional.**

## Start here

What if the most useful thing AI could tell you was something you didn't know to ask?

CareLoop is an experiment in cross-document reasoning: finding an important dependency across ordinary messages, checking its evidence, and updating the plan when new information arrives. Care coordination is the first test case for a broader question: how can AI help people manage complex, ongoing responsibilities without creating more work for them?

- **See the experience:** screenshots and the walkthrough below.
- **Read the implementation:** [model call, validation and quote checks](src/lib/analyze.ts) and [structured schema](src/lib/schema.ts).
- **Inspect the evaluation:** [10 checks from one recorded live run](evals/RESULTS.md), including manual checks and a corrected evaluator bug.
- **Try it locally:** setup instructions below.

The prototype uses fictional documents, not real patient records. It is not a production service.

https://github.com/user-attachments/assets/64f4104f-4e33-494e-aef6-d1ff56464495

![The Catch](docs/screenshots/catch.png)

![Intro](docs/screenshots/intro.png)

## The demo story

Maya Chen is a single mom. She works full time, manages care for her daughter Lily, 12, and helps her own mother through recovery after breast cancer. Read one at a time, each of Lily's eight messages looks routine. Read together:

1. The insurer denied speech therapy because there is **no standardized evaluation from the last 12 months**. The therapist's last one was August 2025.
2. The neurologist already ordered a new evaluation at a developmental clinic.
3. But the clinic referral is **stuck in prior authorization**, waiting on information the plan requested from the neurologist's office on October 16, with "No response on file."
4. So the appeal is **at risk**. The school's own assessment starts December 1 with reports due "within 60 days," so it may not arrive in time either. That timing is uncertain, not certain to fail.

CareLoop proposes **one call** to the neurologist's office to check both the referral paperwork and the pharmacy's separate prior-authorization notice. It asks about Lily's daytime sleepiness as a question for the doctor, avoids Maya's November 18–20 trip when suggesting dates, and never claims anything was sent or booked.

Then a new portal update (doc 09) arrives: the referral is approved. CareLoop closes that blocker, notes that no appointment is booked, points out that November 19 conflicts with travel and December 3 leaves less time before the appeal window, and keeps the pharmacy authorization open. **Then the load gets heavier:** adding three documents about Maya's mother, Helen (an oncology reminder, a text from Helen, a pharmacy notice) takes the board to ten open loops across two people. In our test run, CareLoop caught that Helen's November 19 visit, one of Lily's evaluation slots and Maya's Denver trip all collide, and sent Helen's arm-swelling question to her oncology team rather than answering it. Helen's documents have no formal eval check yet.

A pharmacy label (doc 10) says 10 mg where the visit summary said 5 mg; CareLoop flags the conflict and does **not** pick a dose.

![After document 09 arrives](docs/screenshots/update-09.png)

![Adding Helen's care: two people, color-coded](docs/screenshots/helen.png)

## How it works

```
Browser (Next.js client)                     Server (Next.js route handler)                 Anthropic API
─────────────────────────                    ──────────────────────────────                 ─────────────
Load / paste documents ──POST /api/analyze──▶ build prompt: documents + JSON schema  ──────▶ claude-sonnet-5-5
                                              (+ previous analysis on updates)       ◀────── JSON
                                              zod validation (1 automatic retry)
                                              quote verifier: every {doc_id, quote}
                                              must occur verbatim in that document
Catch chain · evidence sheet · ◀───────────── analysis + quote checks + run metadata
actions · approval-gated draft · board
```

- `src/lib/analyze.ts`: the Claude call, system prompt (general rules only, no expected answers), validation and retry, quote verification
- `src/lib/schema.ts`: the zod schema and the JSON schema given to the model
- `src/components/CareLoop.tsx`: the whole interface
- `scripts/run-evals.mjs`: runs the scenarios against the live endpoint and saves raw outputs under `evals/runs/`
- `demo-data/`: the synthetic documents (`helen/` adds Maya's mother); `evals/EXPECTED.md`: the evaluation plan
- `skills/open-loops/SKILL.md`: the same caregiver-reading rules packaged as a reusable Claude skill

**Evidence is checked, not trusted.** The server checks each cited quote against its source text, allowing whitespace normalization. The interface flags unmatched quotes. This establishes whether the quoted text is present, not whether the model's interpretation or conclusion is correct.

**Human in the loop.** The draft is editable and must be explicitly approved. Approving it only copies text; CareLoop never calls, sends, or books anything.

## Run it

```bash
npm install
cp .env.example .env.local   # then paste your ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000
node scripts/run-evals.mjs   # with the dev server running
```

The API key stays server-side in `.env.local`, which is git-ignored.

## Evaluation results

One live run of each scenario on 2026-11-06 (`claude-sonnet-5-5`). Full table with quoted evidence: [`evals/RESULTS.md`](evals/RESULTS.md). Raw model outputs: `evals/runs/`.

**10 of 10 checks behaved as expected on this run.** Checks 2, 5 and 8 were confirmed by manually reading the output. Check 8 initially showed FAIL in the automated runner because of a bug in the checker (it treated "none is booked" as a booking claim); the output itself was correct, and the checker is fixed. This is one run per scenario; model output varies between runs.

## Honest limitations

- **Prototype, not a product.** No accounts, no storage, no real integrations. Documents live only in the browser tab.
- **Not medical, legal, or insurance advice.** Deadlines are reported as stated and flagged for confirmation with the issuer.
- **LLM output varies between runs.** The eval runner uses keyword heuristics plus manual reading of saved outputs; a single passing run is not a guarantee.
- **Structured output is prompt-based.** The model rejected forced tool use, and the schema was too large for strict JSON mode, so the schema is in the prompt and enforced by zod validation with one retry.
- **Evaluated only on the synthetic scenarios in this repo.** We have not compared against a generic chatbot baseline and make no claim of outperforming one.
- **Pasted documents** are analyzed live, but have no ground truth to check against.

## Privacy, HIPAA and consent

This prototype uses **synthetic data only** and is **not HIPAA-compliant**. It doesn't claim to be. Our understanding, which is not legal advice:

- **Today:** there's no database. Documents live only in the browser tab and are sent to the Claude API for analysis. The API key stays server-side. The analysis requires sending documents to the model API; the prototype does not send messages to care providers, make calls or book appointments. Approval only copies a draft.
- **HIPAA scope:** HIPAA governs covered entities (providers, health plans, clearinghouses) and their business associates. A tool a family uses to organize its own documents is generally outside HIPAA, but consumer health apps can fall under the FTC Health Breach Notification Rule and state laws such as Washington's My Health My Data Act and California's CCPA/CPRA.
- **If CareLoop worked with clinics or insurers,** it would likely become a business associate and need Business Associate Agreements, including with its AI provider (Anthropic offers HIPAA-eligible API arrangements under a BAA; terms to be confirmed).
- **Consent differs by person:** a parent is generally a minor's personal representative (with state exceptions for some adolescent care). An adult such as Helen must authorize access herself, for example through patient-portal proxy access.
- **A real version would need:** encryption at rest and in transit, family-controlled storage and deletion, minimum-necessary data handling, audit logs, per-person consent, and zero-retention model settings.

## Why this matters for women and economic mobility

Of the 63 million family caregivers in the US, 61% are women, and 70% of those aged 18–64 also hold jobs ([AARP & National Alliance for Caregiving, *Caregiving in the US 2025*](https://www.aarp.org/press/releases/2025-07-24-new-report-reveals-crisis-point-for-americas-63-million-family-caregivers.html)). The invisible administrative work of caregiving (chasing referrals, decoding denials, reconciling a pharmacy text with a visit summary) falls disproportionately on women, and it is often what pushes a working mother to cut hours or step back from a career. Maya is holding her daughter's care and her mother's recovery at once; the cost isn't any single task but the vigilance of keeping every thread in her head. CareLoop is an illustrative workflow for carrying that vigilance: it surfaces the one connection that matters, shows its evidence, and leaves the decision with her. We make no quantified claims about time or money saved.

---

© 2026 Tiffany Lin. All rights reserved. Source shared for review; not licensed for reuse.
