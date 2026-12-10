# My FAST Timetable: auto-update setup (about 10 minutes, free)

This puts the app on a Google link that reads the newest timetable and date sheet
straight from your FAST email. When the academic office sends v1.1.6, the app
picks it up the next time you open it. Nobody has to update it by hand.

## What it looks for

- `.xlsx` attachments in your Gmail from the last 150 days
- Google Sheets links inside those emails (a linked sheet is read live, so edits show up too)
- Timetable / date sheet files shared with you in Google Drive

A file counts as a **timetable** if its name or the email subject has "TT" or
"time table", and as a **date sheet** if it has "date sheet" / "datesheet".
The newest one of each wins. Files from other campuses (ISB, KHI, PSH, CFD, Multan) are skipped.

## Steps

1. Sign in to **your FAST Google account** (the one that receives the timetable emails)
   and open https://script.google.com → **New project**. Name it "My FAST Timetable".
2. Replace everything in `Code.gs` with the contents of **Code.gs**.
3. Click **+** next to Files → **HTML**, name it exactly `index`, and paste in **index.html**.
4. Project Settings (gear icon) → tick **Show "appsscript.json" manifest file in editor**.
   Open `appsscript.json` and replace it with **appsscript.json**.
5. In the editor, choose the function `testFind` and click **Run**. Google asks for
   permission. Because this is your own unpublished script, it shows "Google hasn't verified
   this app": click **Advanced → Go to My FAST Timetable (unsafe)** → Allow.
   The log should list your timetable and date sheet files. If it lists nothing, see Troubleshooting.
6. **Deploy → New deployment →** type **Web app**.
   - Execute as: **Me**
   - Who has access: **Only myself** (private), or **Anyone within FAST** / **Anyone** to share with classmates
   - Click Deploy and copy the **Web app URL**. Bookmark it or add it to your phone's home screen.
7. Optional: choose `installHourlyCheck` and click **Run** once. You'll then get an email
   whenever a new timetable or date sheet version shows up.

## Sharing with friends

With "Execute as: Me" and access set to "Anyone within FAST", classmates use your link and
get the files from your inbox. They don't need to authorize anything, and each person's
course picks are saved in their own browser. The script only ever returns timetable and
date sheet spreadsheets, never your other mail.

## Troubleshooting

- **Nothing found:** open the timetable email and check the attachment or sheet name.
  If it's named differently, edit `TIMETABLE` / `DATESHEET` in `CONFIG` at the top of Code.gs.
  To only trust the official sender, set `FROM: 'from:(sender@lhr.nu.edu.pk)'`.
- **"Google Sheets export failed (403)":** the sheet's owner turned off downloading.
  Ask them for the .xlsx file, or use **Load new files** in the app.
- **Your FAST account blocks Apps Script:** some university Workspaces do. Forward the
  timetable emails to a personal Gmail and set up the script there instead.
- **After editing Code.gs:** Deploy → Manage deployments → edit → Version: **New version**,
  so the same link keeps working.
