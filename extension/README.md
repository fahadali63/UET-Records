# UET Records (Chrome extension)

Saves your UET results, courses, attendance, dues and course surveys on your own computer when you visit
lms.uet.edu.pk, and hands them to the UET Records app. You can then see them without
signing in again, and when the LMS is down.

- Never reads or stores your password. It uses the session you are already signed in to.
- Only reads (`read`, `search_read`, `fields_get`), and only your own records. It never changes anything on the LMS.
- Records stay in this browser (`chrome.storage.local`) and in the app on the same computer.
  The one thing sent anywhere is your CNIC: the extension takes it from your LMS record, asks UET's own finance site
  (`fms.uet.edu.pk`) for your challans with it, and does not save it or pass it to the app.
- Reads by itself at most once every 30 minutes. **Save now** in the popup reads right away.

## Install

From the hosted app: **Help & setup → Download extension**, unzip, then open `chrome://extensions`, turn on
**Developer mode**, press **Load unpacked** and choose the unzipped folder. Reload the LMS if it was already open.

From source, for the app at http://localhost:5174:

    npm install
    npm run build:ext        # writes extension/dist
    npm run dev

## Dues and surveys

Read from Dues Management (Student Profile, Fee Challans, Dues Summary, Miscellaneous Challan, scholarships), Course
Surveys and Student Request on the LMS. These pages have no documented layout, so the reader finds them by menu name and uses the LMS's own
field labels. A row is kept only when it names you as its owner. CNIC, phone, address and bank fields are never asked for.

If something is missing or wrong, **Fees missing or wrong?** in the popup copies how those pages are built (field names,
none of your details). That is enough to fix the reader.

## Notifications

Checked every 3 hours from what is already saved, so no site is contacted for it. The app tells the extension your exam
dates, so it can remind you about those too. Turn all of it off in the popup.

## Which site may read the records

Only the app addresses set at build time. On Vercel that is the project's production address. Elsewhere, set it:

    APP_ORIGINS=https://you.example npm run build

Any page on these origins can read the records, so keep the list exact. If the site's address changes,
students need to download the extension again.

## What the LMS does not give students

- **Scores per assessment.** Only the assessments, their weights and the final result are open to
  student accounts. Type your own scores in on the Marks page.
- **Attendance**, for most courses. Log classes yourself on the Attendance page.
- **Official GPA.** SGPA and CGPA are worked out from your grades with UET's grade points.

## Phones

Chrome on Android doesn't run extensions. Use **Export file** on your laptop and import it in the
app on your phone (Help page). To move your own scores, logged classes and timetable too, use
**Settings → Save backup** instead.
