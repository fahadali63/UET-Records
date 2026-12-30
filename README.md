# UET Records

Your UET Lahore results, attendance, GPA, timetable and exams in one place. It is saved on your own device,
so it opens without signing in again, offline, and when the LMS is down.

![Overview page, with made-up data](docs/overview.png)

This is a student project. It is not an official UET service.

## What it does

| Page | |
|---|---|
| **Overview** | The next 4 weeks on a ruler, a carousel of your courses with what each grade would do to your CGPA, results by semester, and your degree as one dot per credit hour |
| **Marks** | Results and assessment weights, your own scores, and what you need on the rest for a target grade |
| **Attendance** | How many more classes you can miss at UET's 75% minimum; log the classes teachers don't post |
| **GPA** | SGPA and CGPA by semester, transcript, a what-if calculator, and the average you need to finish at a CGPA you choose |
| **Print DMC** | Your results on a single A4 page, to print or save as a PDF, with a space for the department to sign and stamp. It says it needs that verification |
| **Fees** | Your challans, what is still to pay and by when, with dues summary, scholarships and student profile |
| **Surveys** | Which course surveys are open, and which you have filled in |
| **Requests** | What you filed under Student Services on the LMS, and where it stands |
| **Timetable** | Your week with clashes and free time; saves as an image to share or a phone wallpaper |
| **Exams** | Your papers by date, with a countdown and clashes |

![Timetable page, with made-up data](docs/timetable.png)

## How it gets your data

- **Your name and registration number** are asked first. The number sets your semester and department, and opens the records
  saved under it on that device. You can add a photo, and change all of it in **Settings**. On a new device, open your backup.
- **Fees** come from the LMS's Dues Management pages (through the extension) and from UET's finance site,
  `fms.uet.edu.pk`, which finds challans by CNIC. Enter your CNIC once on the Fees page and the app checks it by itself.
- **Courses, results, attendance, dues and surveys** come from `lms.uet.edu.pk` through a small [Chrome extension](extension/README.md).
  It reads your own records with the session you are already signed in to. It never sees your password and never
  changes anything on the LMS.
- **Class and exam times** are not on the LMS. Add them by hand, or upload your department's timetable or
  date sheet as a PDF, a scan or photo, or an Excel or CSV file.
- **Your records are not sent anywhere.** There is no tracking and no database. One small function (`api/fees.ts`) passes
  your CNIC on to UET's finance site, because browsers do not let a page read another site. It stores and logs nothing.
  The CNIC is kept only on your device, and not in backups. Use **Settings → Save backup** to move to
  another browser or phone.

### Importing a timetable or date sheet

**PDF.** The app finds your LMS courses in it and ticks them. It opens on your semester, worked out from your roll
number. It reads:

- date sheets with one table per semester, with or without course codes;
- day-and-time grids, either way round, including labs merged over several periods;
- room-based timetables (Class Rooms, Semester, Day, then the periods) with cells such as "Urban Design (Th) ON".

Courses given only by title are matched to your LMS courses, allowing for short forms ("Plg") and "&". If a date sheet
gives only starting times, you choose how long papers last. Tables need visible lines.

**Scan or photo.** A picture, or a PDF that is only a scan, is read on your device with Tesseract. The first time, this
loads about 7 MB from the site. Take the picture straight on, with the whole table in it. Single letters can come out
wrong and small print can be missed, so the app lists what it could not read; check every class against the picture.

**Excel or CSV.** The file needs one heading row, then one row per class or paper. Column order doesn't matter, and the
app has a template to download.

| | Needed | Optional |
|---|---|---|
| Classes | Code, Day, Time (or Start and End) | Title, Section, Teacher, Room |
| Exams | Code, Date, Time (or Start and End) | Title, Section, Exam, Room |

You check the list before anything is added. Rows that can't be read are listed, not guessed. Importing a newer file shows what changed. A classmate can import the file you get from **CSV**.

## Reminders

- **Add to calendar** on the Overview saves your exams, fee deadlines, surveys and classes as one `.ics` file with alerts.
  Any calendar app opens it, and your phone then reminds you with this app closed.
- **The extension** notifies you 3 days before, 1 day before and on the day, and when something new is saved from the LMS.
  Turn it off in its popup.

## Good to know

- The credit hours in a degree are built in for City and Regional Planning only, from the department's published schemes
  (140 for sessions 2021 to 2024, 144 from 2025). Everyone else enters theirs once on the GPA page.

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
