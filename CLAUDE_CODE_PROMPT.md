I'm building a timetable + exam date sheet app for FAST Lahore students in this folder. Start by reading PROJECT_NOTES.md: it summarizes all the planning so far, including the spreadsheet layouts, the messy data, the prototype and the recommended approach. Also look at reference/revision-timetable-reference.png (the look I want), the two real .xlsx files in this folder, and the prototype/ folder (a working parser + app page + Google Apps Script auto-updater). Start from that code; don't redo it from scratch.

What the app must do:
- Key every class on course code + section, never on course name (two courses can share a name).
- Pick up the newest timetable and date sheet automatically from my FAST Gmail/Drive (Google Apps Script collector), so nobody has to update it by hand. When a new version arrives, tell me which of MY classes or exams changed.
- Simple to use: search by code/title/teacher/section, add a whole section at once, weekly view with clash warnings, exam list matched to my program (lab exams are listed per program), offline-capable PWA.
- Output styled like the reference poster (details under "Output design" in the notes), with PNG export.

Before writing code:
1. Run prototype/parser.js on both .xlsx files and confirm the counts match the notes (495 code+section entries, 282 exam entries).
2. Ask me the three open decisions at the end of PROJECT_NOTES.md, then propose the project structure (Vite + TypeScript + Svelte/Preact front end, Apps Script collector that serves parsed JSON) and wait for my OK.

Then build it step by step: shared parser module with tests (use the v1.1.6 test file in prototype/test-fixtures for the "what changed" feature), Apps Script collector, front end, poster view + PNG export. Use git, but never add Claude as author or co-author in commits.
