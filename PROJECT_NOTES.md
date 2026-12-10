# TT MAKER: FAST Lahore timetable + date sheet app

Summary of the planning chat, 7–10 Dec 2026. Read this first.

## The problem

- FAST Lahore sends the class timetable and exam date sheet as big Excel / Google Sheets files.
- The app students use now, **fasttable.netlify.app**, has two problems:
  1. You pick courses by **name**, but two courses can share a name. Found in the real files: "Deep Learning" is CS4112 and CS5102, "Natural Language Processing" is CS4063 and DS5007, "Technical and Business Writing" is SS2012 and SS2007.
  2. The developer **updates it by hand**, so students wait for each new version.
- Goal: an easy app that keys everything on **course code + section** and **picks up the newest files by itself** from email or Drive.

## Existing apps I looked at (none fix both problems)

| App | Notes |
|---|---|
| fasttable.netlify.app | The one used now. Closed source, updated by hand, picks by section/name. |
| qaismubeen/fast-timetable (fastschedule.github.io) | Python scraper updates the data; covers BS CS/CY/SE/AI/DS only; no date sheet. |
| DefNotEbbi/fasttimetablesolver | Python command-line tool; fetches the Google Sheet on every run (always latest); filters by section only; no date sheet. |
| timetable-fast.vercel.app | Type sections separated by commas; no auto-update, no exams. |
| fasttimetable.vercel.app | Made for FAST Karachi. |
| yilliee/fast_nuces_timetable_parser, C41f0N/fast_timetable_parser | Parsers only (CSV / command line). Useful for ideas. |

## Files in this folder

```
TT MAKER/
├── PROJECT_NOTES.md                         ← this file
├── CLAUDE_CODE_PROMPT.md                    ← paste into Claude Code to start
├── FSC_F26_TT_v1.1.5_13092026_BaxJ02P.xlsx  ← real timetable (Fall 2026, v1.1.5)
├── mid1 date sheet-Spring2026-StuV1.0.xlsx  ← real date sheet (contents say Fall 2026 final exams)
├── reference/revision-timetable-reference.png  ← look and feel to copy
└── prototype/                               ← working first version from the chat
    ├── parser.js        parses both spreadsheets (tested)
    ├── src.html         app page source (parser is pasted in at /*PARSER*/)
    ├── build.py         makes index.html from src.html + parser.js
    ├── index.html       built app
    ├── data.json        parsed copy of both files (used by the hosted version)
    ├── test-fixtures/FSC_F26_TT_v1.1.6_TEST.xlsx  timetable with CS2009 BCS-5C/7C moved, for testing "what changed"
    └── apps-script/     Code.gs, appsscript.json, SETUP.md, index.html (Gmail/Drive auto-update)
```

A hosted copy of the prototype is in claude.ai as the artifact "My FAST Timetable".

## What's in the spreadsheets

### Timetable (`FSC_F26_TT_v1.1.5_...xlsx`)
- Sheets: `Combined TT`, `CS`, `SE`, `DS`, `AI`, `CY`, `CI`, `CS TT`, `SE TT`, `DS TT`, `AI TT`, `CY TT`, `CI TT`, `ColorMap`, `ColorData`.
- **Use the department course-list sheets (CS, SE, DS, AI, CY, CI)**: one row per section. The header is on row 2:
  `Code | Course Title | Section | Instructor Name | Credit Hours | Offered for | Category | Pre-Req | Course Short Title | Instructor Short Name | Classes Per Week | Duration in Minutes | Day 1 | Slot 1 | Venue 1 | Day 2 | Slot 2 | Venue 2`
- Group label rows sit between data rows (e.g. `BS(CS)-2026`, `Labs`); they have no code.
- Counts in v1.1.5: CS 255, SE 92, DS 96, AI 20, CY 36, CI 4 → **495 unique code+section entries**, 112 course codes. 32 have no class time.
- Duration: 80 min (2 classes a week), 110/120/170 min (1 a week, 170 = lab), 50 min.
- Slot times are mixed: `8:30` and `08:30`, `11:00`, `13:00`, `17:30`, …
- Section formats: `BCS-1A/3A` (combined), `BSE-1A1` (lab subsection), `BDS-1C`, `MCS-3A`, `MCI-1A`.
- Messy data: trailing spaces in titles; empty Credit Hours / Offered-for on some rows; codes like `CSXXXX`; one AI header repeats `Category`.
- The `Combined TT` grid (rooms × 8 time periods, 765 merged cells, cell text like `Calculus (BCS-1E/3E): Mazhar H`) is fragile. Don't parse it except maybe as a cross-check.
- Version is in the title cell: `FAST School of Computing TIME TABLE Fall 2026 (V1.1.5)`.

### Date sheet (`mid1 date sheet-...xlsx`)
- One sheet, `Complete`. Rows 1–2 are titles (`COMPLETE DATE SHEET`, `Fall 2026 Semester`). Header on row 3:
  `Day | Date | Code | 09:00 - 12:00 | Code | 1:00 - 4:00`
- Each `Code` column is followed by the title column, and that column's header is the time slot.
- Day/Date is only filled on some rows; carry it down. Dates are a mix of real Excel dates and text like `14-Dec-2026`.
- 282 exam entries over 21 dates (14 Dec 2026 – early Jan 2027). 91 of the 112 timetable codes have an exam (the rest are FYP, Seerat, etc.).
- **Lab papers can appear once per program**, with the program in brackets: `Data Structures - Lab (BSCS)` vs `(BSSE,BSDS,BSCY & BSAI)`. Match on the student's section prefix: BCS→BSCS, BSE→BSSE, BDS→BSDS, BAI→BSAI, BCY→BSCY. Without this you get false clashes.

## Prototype (built and tested in the chat)

- **parser.js**: finds header rows by name, not position; key = `CODE|SECTION`; turns times into minutes (hours below 8 become pm); reads the date sheet's Code/title column pairs; keeps one entry per key.
- **App page**: search by code / title / teacher / section; typing a section like `BCS-3A` gives "Add all N courses"; one section per course code; Week / Exams / My courses tabs; clashes in red; exam warnings (same slot, two papers in a day); program-specific lab exam dates; credit total; copy as text; picks saved in localStorage.
- **What changed**: stores a fingerprint of each picked class (times, rooms, teacher, exam date). When new data loads, it lists what changed for *your* courses. Tested with the v1.1.6 test file.
- **apps-script/Code.gs**: searches Gmail (last 150 days) for `.xlsx` attachments and Google Sheets links, plus Drive files. Picks timetable vs date sheet by name/subject regex, ignores other campuses, takes the newest (version number breaks ties). Exports Google Sheets as xlsx. Optional hourly check emails you when a new version appears. `testFind()` lists what it finds.
- Limits found: the claude.ai artifact can't fetch outside URLs, so auto-update needs the Apps Script or your own hosting. The Google Drive connected in that chat was a personal Gmail account (hturab615@gmail.com) without the FAST files, so **the Gmail/Drive search hasn't been run on the real FAST inbox yet**. Some university Google accounts block Apps Script.

## Recommended approach (agreed direction, not built yet)

### Stack
- **Front end:** Vite + TypeScript + Svelte (or Preact), installable on the phone as a PWA with offline cache. Host on GitHub Pages or Netlify.
- **Collector:** Google Apps Script in the FAST account, on a 30-minute trigger. It finds the newest files and **parses them once** into a small `timetable.json` (~40 KB compressed) with version, source and date. It serves that through a `doGet` JSON endpoint, or writes it to a public Drive file / GitHub. Phones download small JSON instead of a 577 KB spreadsheet, and classmates never connect their email.
  - Parsing in Apps Script: bundle SheetJS into the script, or convert the xlsx to a Google Sheet and read it with SpreadsheetApp.
- Keep in-browser parsing (SheetJS) as a fallback: "Load new files" by drag-and-drop.

### Reading the data
- Read course-list sheets, not the grid. Find columns by header name. Clean everything (trim, uppercase codes, `8:30` = `08:30`, `1:00` → 13:00, dates from Excel numbers or text).
- Lookup tables built once: key→offering, code→sections, section token→offerings (split `BCS-1A/3A` into `BCS-1A`, `BCS-3A`), code→exams. ~500 rows, so searching through all of them is under 1 ms. Add fuzzy matching for typos and short names ("algo", "coal", "PF").
- Clashes: sort each day by start time and compare neighbours. Exams: group by date + slot.
- Versions: read the version from the title "(V1.1.5)", then the email/file date, plus a content hash so a re-sent identical file is ignored. Show which of the user's classes changed.
- Possible extra feature: **automatic clash-free schedule maker**. Pick courses, search through section combinations, rank by fewest gaps / day off / no 8:30.

### Output design (from the reference image)
- Poster style, like `reference/revision-timetable-reference.png`: small top labels, big bold grotesk headline with one fact highlighted in lime ("Your week in **10 classes**"), a one-line sub-heading ("Friday off. Longest days: Mon and Wed").
- One row per day, day label on the left, rounded outlined cards in time order. Card: course name in bold, room · teacher's short name below, **start time in the top-right corner**.
- Dashed "1h 40m free" chips for gaps. **Labs filled lime**, clashes coral/red, a day with no classes as a **black card** ("No classes / you earned it").
- Legend row (lecture, lab, clash, day off) and a dark footer band (timetable version + update date, "Exams start Mon 14 Dec").
- Same style for an exams poster ("Your finals in N papers", one row per date).
- Export as PNG (1080×1350 and phone-wallpaper size) for sharing and lock screens.
- Sample BCS-3C week used for the mockup: Mon Discrete Structures 11:30 F-206, Data Structures 1:00 F-202, Linear Algebra 4:00 C-13 · Tue COAL 8:30 F-206, DS Lab 1:00 Lab-16 · Wed same as Mon · Thu COAL 8:30, COAL Lab 11:30 Lab-16 · Fri off.

## Open decisions (still to answer)
1. Cards in time order (as in the mockup) **or** a time-scaled layout, where card width = class length and gaps show their real size.
2. One shared collector (my FAST inbox serves all classmates) **or** each student connects their own email.
3. Clash-free schedule maker in version 1, or later.

## Preferences
- Never add Claude as author or co-author in commits or pushes unless I say so.
