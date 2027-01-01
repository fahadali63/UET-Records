# Handoff

State as of 1 January 2027. Start a new session by asking it to read this file first.

> This repository is **public**. Nothing personal belongs in this file or in any commit: no CNIC, registration number, results, challan numbers, or real LMS, fee or timetable files.

## Goal

UET Records is a web app and a Chrome extension for UET Lahore students. It shows marks, GPA, degree progress, fees, surveys, requests, timetable and exams in one place.

- Live: https://uet-records.vercel.app (Vercel deploys it from `main`)
- The extension reads the LMS, read-only, and hands the data to the site.
- Everything is stored in the student's own browser. There is no database and no account.

The last request was a nicer dashboard: attendance off it, timetable and exams made secondary, everything else highlighted.

## Where we are now

- That dashboard is **finished and live**. App code is at commit `6465713`, on `main` and on `claude/dreamy-babbage-ut9ob1`.
- GitHub's check and the Vercel deployment both succeeded for that commit.
- At that commit: 83 tests passed, type check had 0 errors and 0 warnings, and the accessibility scan had 0 violations.
- The live site was opened at desktop and phone sizes with sample data, without errors.
- Extension version: 1.2.0.
- No code is half done.

## Files it is working on

Dashboard (latest work):

| File | What it does |
| --- | --- |
| `src/app/records/Overview.svelte` | The dashboard page: "If you get" / Marks panel, course slider, Results, schedule line |
| `src/app/records/DegreePath.svelte` | Top band: CGPA, a bar per semester, a dot per credit hour, target |
| `src/app/records/DashCards.svelte` | Fees, Your grades, Course surveys |
| `src/app/carousel.ts` | Slider movement. **The owner asked for this not to change** |
| `src/app/App.svelte` | Menu, phone tabs, the More sheet |
| `src/app/timetable/CalendarButton.svelte` | "Add to calendar", on Exams and Timetable |
| `src/core/records/degree.ts`, `schemes.ts` | Degree maths and the CRP scheme of study |
| `tests/planner.test.ts` | Tests for the planner and calendar |

Most likely to need work next (reading the real LMS):

| File | What it does |
| --- | --- |
| `extension/src/lms.ts` | Talks to the LMS (Odoo 8), read-only |
| `src/core/records/portal.ts` | Finds and reads the dues, survey and request pages |
| `src/core/records/surveys.ts`, `fees.ts` | Turn what was read into surveys and challans |
| `src/app/records/Surveys.svelte`, `Requests.svelte`, `Fees.svelte` | The pages that show them |
| `api/fees.ts`, `src/app/records/feeSync.svelte.ts` | Fee lookup on UET's finance site by CNIC |

## What changed

Latest (`6465713`):

- The dashboard leads with CGPA and the whole degree, then courses and results, then fees, grades and surveys.
- Attendance is off the dashboard, including its low-attendance warnings. They are on the Attendance page.
- On slider cards, credit hours replaced attendance. The movement is unchanged.
- Timetable, Exams and Attendance are in a smaller menu group, and under More on phones.
- "Add to calendar" moved from the dashboard to Exams and Timetable.
- `Ruler.svelte` and `Semesters.svelte` were removed. `Degree.svelte` is now only on the GPA page.

Before that (`df626c9` and earlier):

- Degree planner with a CGPA target, calendar export, extension reminders, student requests.
- The app no longer enlarges itself on wide screens. Settings has a Size choice.
- Fees by CNIC, dues, surveys, new extension popup, one-page DMC, name and photo setup, date sheet PDF and scanned timetable import.

## What failed

Not confirmed:

- **Surveys, requests and dues have never been tested on the real LMS**, only on a made-up one. They are the likeliest thing to break.

Tried, did not work:

- The prospectus on `www.uet.edu.pk` returned 503, and two admission PDFs returned 404. The credit hours came from the CRP department's own documents instead: 140 for sessions 2021 to 2024, 144 from session 2025 ([outline](https://crp.uet.edu.pk/wp-content/uploads/2023/01/COURSE-Outline-of-B.Sc_.pdf), [newer scheme](https://crp.uet.edu.pk/wp-content/uploads/2026/07/Approved-Scheme-of-Study-of-B.Sc_.-City-and-Regional-Planning.pdf)).

Broke along the way, now fixed:

- Semester bars floated above their line, because the class name `bar` is shared with the top bar. They use `pole`.
- Semesters with different credit hours sat at different heights. They now share rows (CSS subgrid).
- The menu cut off "Attendance" on short laptop screens.

## What comes next

For the owner:

1. Download extension 1.2 from Help & setup, reload it in `chrome://extensions`, open the LMS and press **Save now**.
2. Look at Surveys, Requests and Fees. If anything is wrong, press **Fees missing or wrong?** in the extension and paste the copied text into the new session. Do not put that text in this repository.
3. Enter the CNIC once on the Fees page, if not done yet.
4. Add the Fall 2026 timetable.

For the next session:

1. If the owner pastes that text, fix the reading in `portal.ts` and `surveys.ts`, and add a test using made-up data.
2. Replace `docs/overview.png`, which still shows an older dashboard. Use sample data only.

Left out on purpose: phone sync, and the COVID-19 page of the LMS.

## Working rules

- Develop on `claude/dreamy-babbage-ut9ob1`. Ask before every push to `main`, because that goes live. No pull request unless asked.
- Commits carry only the owner's name. No Claude author, co-author or session lines.
- For dashboard redesigns, show a picture first and write code after approval.
- Check the staged diff for personal data before each commit.

```sh
npm install
npm run dev      # local site
npm run check    # types, warnings count as failures
npm test
npm run build    # site and extension zip, into dist/
```

The browser test scripts and the owner's real data were in a temporary folder outside the repository, and a new session will not have them.
