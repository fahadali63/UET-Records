# UET Records

Your UET Lahore results, attendance, GPA, timetable and exams in one place. It is saved on your own device,
so it opens without signing in again, offline, and when the LMS is down.

![Overview page, with made-up data](docs/overview.png)

This is a student project. It is not an official UET service.

## What it does

| Page | |
|---|---|
| **Overview** | The semester at a glance: next class, next exam, CGPA, and what needs attention |
| **Marks** | Results and assessment weights, your own scores, and what you need on the rest for a target grade |
| **Attendance** | How many more classes you can miss at UET's 75% minimum; log the classes teachers don't post |
| **GPA** | SGPA and CGPA by semester, transcript, and a what-if calculator |
| **Timetable** | Your week with clashes and free time; saves as an image to share or a phone wallpaper |
| **Exams** | Your papers by date, with a countdown and clashes |

![Timetable page, with made-up data](docs/timetable.png)

## How it gets your data

- **Courses, results, attendance** come from `lms.uet.edu.pk` through a small [Chrome extension](extension/README.md).
  It reads your own records with the session you are already signed in to. It never sees your password and never
  changes anything on the LMS.
- **Class and exam times** are not on the LMS. Add them by hand, or upload the timetable or
  date sheet as a PDF, Excel or CSV file.
- **Nothing is sent to a server.** There is no backend and no tracking. Use **Settings → Save backup** to move to
  another browser or phone.

### Importing a timetable or date sheet

**PDF.** The app finds your LMS courses in it and ticks your section. If a course is in several semesters' tables, it
takes the one for your semester, worked out from your roll number. It reads day-and-time grids (either way round,
including labs merged over several periods) and lists. The PDF needs real text and visible table lines: scans, photos
and tables without borders can't be read. A grid cell must name the course by its code or full title.

**Excel or CSV.** The file needs one heading row, then one row per class or paper. Column order doesn't matter, and the
app has a template to download.

| | Needed | Optional |
|---|---|---|
| Classes | Code, Day, Time (or Start and End) | Title, Section, Teacher, Room |
| Exams | Code, Date, Time (or Start and End) | Title, Section, Exam, Room |

You check the list before anything is added. Rows that can't be read are listed, not guessed. Importing a newer file shows what changed. A classmate can import the file you get from **CSV**.

## Good to know

- SGPA and CGPA are worked out from your grades using UET's grade points. They are not official.
- UET grades relative to the class, so the percentage behind each target grade is only a rough guide.
- The LMS doesn't show students their score in each assessment, so you type those in yourself.

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npm run build:ext
npm run dev
```

Load `extension/dist` as an unpacked extension in Chrome, then open http://localhost:5174.

| Command | |
|---|---|
| `npm test` | Unit tests |
| `npm run check` | Type checks |
| `npm run build` | Site in `dist/`, with the extension as a zip inside it |
| `npm run preview` | Serves the built site |

## Publish on Vercel

1. In Vercel, choose **Add New → Project** and import this repository. The settings come from `vercel.json`; no
   environment variables are needed.
2. Deploy, then open **Help & setup** on the site and install the extension from there. It is built for the project's
   production address.
3. If you add or change a custom domain, redeploy and download the extension again. Preview deployments show the app,
   but the extension only talks to the production address.

## Code

```
src/core/records/     LMS reader, GPA and attendance sums, updates
src/core/timetable/   Timetable and date sheet reader, clashes, changes
src/app/              Svelte 5 app
extension/            Chrome extension (Manifest V3)
tests/                Vitest
```
