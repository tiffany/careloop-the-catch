# CareLoop — The Catch (hackathon prototype)

MISSION: Demonstrate one exceptional Claude-powered capability: discover a consequential dependency scattered across fictional care documents, show exact verifiable evidence, propose a human-approved next action, and update findings when new evidence arrives.

BUILD TIME: Begin right away. Stop feature work at noon PT on Nov 6, 2026; demo submission deadline 12:45 PM PT.

All records in demo-data are SYNTHETIC. The prototype is a shareable hackathon artifact. Do not incorporate private product roadmaps, private code, sensitive real records, or other protected venture concepts.

Minimum end-to-end experience:
1. One-click "Load Maya's week" inputs all eight synthetic documents; also permit pasted text and one additional update.
2. A real server-side Claude call extracts factual open loops (owners, deadlines), dependencies, uncertainties and ranked next actions with exact source text anchors. Use structured JSON and validate it.
3. Dramatic, polished "The Catch" surface on top. Clicking sources shows actual original excerpts; clickable dependency chain.
4. Open-loops board and an APPROVAL-REQUIRED drafted call script. Never claim a message was sent.
5. Add document 09; rerun analysis, update board, close referral blocker and keep pharmacy approval open. Do not claim an appointment is booked.
6. Optional: add document 10; flag contradictory 5mg vs 10mg instructions without selecting a dose. Ask caregiver to confirm with prescriber/pharmacist.
7. Display clear uncertainties. Do not claim school's assessment definitely misses deadline: completion date is uncertain. Appeal letter's deadline is to be confirmed with insurer.
8. A calm-week scenario should produce no false emergency.

Tech suggestions: Next.js + TypeScript + Tailwind + @anthropic-ai/sdk. API key is server-side via .env.local, ensure ignored by Git. Choose an actually available model as confirmed by Console/docs. Do not hardcode the discovered answers; if API unavailable, clearly label any precomputed fixture as sample mode and NEVER represent it as a live run.

Design: Editorial-quality warm product design, not a chatbot or developer dashboard. Prioritize a fast, recordable interface. No need for a complex graph library: a clear clickable chain of three to four nodes is sufficient.

Priorities: WORKING CLAUDE CALL -> evidence-linked catch -> drafted action -> update -> eval -> polish. Save via git after each functioning stage. Produce a README with screenshots, architecture, honest limitations and a women/economic-mobility statement. Never claim unrun evals passed.
