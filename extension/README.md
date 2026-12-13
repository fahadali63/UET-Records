# UET Records (Chrome extension)

Saves your UET results, courses and attendance on your own computer when you visit
lms.uet.edu.pk, and hands them to the UET Records app. You can then see them without
signing in again, and when the LMS is down.

- Never reads or stores your password. It uses the session you are already signed in to.
- Only reads (`read`, `search_read`), and only your own records. It never changes anything on the LMS.
- Records stay in this browser (`chrome.storage.local`) and in the app on the same computer.
  Nothing is sent to any server.
- Reads by itself at most once every 30 minutes. **Save now** in the popup reads right away.

## Install

    npm install
    npm run build:ext        # builds extension/dist for the app at http://localhost:5174
    npm run dev              # starts the app

Chrome → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose `extension/dist`.
Sign in to the LMS (reload it if it was already open), then open http://localhost:5174.

For a hosted app, build with its origin: `APP_ORIGINS=https://you.github.io npm run build:ext`.
Any page on these origins can read the records, so keep the list exact.

## What the LMS does not give students

- **Scores per assessment.** Only the assessments, their weights and the final result are open to
  student accounts. Type your own scores in on the Marks page.
- **Attendance**, for most courses. Log classes yourself on the Attendance page.
- **Official GPA.** SGPA and CGPA are worked out from your grades with UET's grade points.

## Phones

Chrome on Android doesn't run extensions. Use **Export file** on your laptop and import it in the
app on your phone (Help page).
