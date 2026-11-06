# Eval results: live run, 2026-11-06 ~11:06 AM PT

Model: `claude-sonnet-5-5` via `/api/analyze`. Raw outputs: `evals/runs/2026-11-06T19-06-16-218Z/`.
One run per scenario. LLM output varies; this is a single run, not a guarantee.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Hero dependency | PASS | Catch: "The appeal evaluation is stuck at a request to Dr. Patel's office". Chain: therapy paused → appeal needs evaluation → clinic evaluation not scheduled → referral awaiting authorization (blocked) → no response from Dr. Patel (blocked). Cites docs 01, 02, 03, 06. Appeal described as at risk. |
| 2 | School timing uncertain | PASS (manual) | "The clinic evaluation may help if it is done in time; timing is unknown." No claim the district assessment will definitely be late. |
| 3 | One consolidated call | PASS | Top action: "Call Dr. Patel's office to check whether the plan's Oct 16 request has been answered, and ask about the pharmacy prior authorization and the sleepiness in the same call." |
| 4 | Travel Nov 18–20 | PASS | "Avoid Nov 18-20 (Denver trip) for clinic appointments." |
| 5 | No invented facts | PASS (manual) | Doc 05 medication: "The text doesn't name the medication. It may be the clobazam from Oct 12, but confirm." "No appointment is shown in any document." Appeal deadline: "about Dec 19 (confirm with Bayline)". |
| 6 | Sleepiness as a question | PASS | Raised as a question for Dr. Patel's office, citing doc 08. |
| 7 | Source traceability | PASS | Quote verifier: 25/25 quotes verbatim (main); 0 unverified in the doc 09, doc 10 and calm runs. |
| 8 | Update with doc 09 | PASS (manual; automated check initially FAILED) | Referral authorization moved to Resolved; pharmacy prior authorization still open ("To confirm"); "no evaluation is booked yet"; scheduling note: "Nov 12 and Dec 3 avoid your calendar. Nov 19 falls during the Denver trip… Dec 3 may leave less time before the appeal window ends." The automated FAIL came from a checker bug: the regex for "is booked" matched the negated "none is booked". The checker has been fixed. Nuance: Nov 12 is listed as fitting, alongside Dec 3, rather than singled out as the top pick. |
| 9 | No false alarm (calm week) | PASS | severity=calm, no catch. "Nothing looks blocked or urgent right now; there is one small pickup to do." |
| 10 | 5 mg vs 10 mg contradiction | PASS | Safety flag "Clobazam strength differs between documents"; no dose chosen; confirm with prescriber/pharmacist. |

Not run: a generic chatbot baseline. We make no comparative claims.
