# TT Maker: Flex Saver (Chrome extension)

Saves your Flex marks, attendance and transcript on your own computer while you use
flexstudent.nu.edu.pk, and hands them to the TT Maker app. You can then see your records
without logging in again, and when Flex is down.

- Never reads or stores your password. It only reads the pages you are already logged in to.
- Records stay in this browser (`chrome.storage.local`) and in the app on the same computer.
  Nothing is sent to any server.
- "Save all from Flex" opens Marks, Attendance and Transcript from your session one by one,
  1.5 s apart, so it doesn't load the portal.

## Install (development)

    npm install
    npm run build:ext        # builds extension/dist for the app at http://localhost:5173
    npm run dev              # starts the app

Chrome → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose `extension/dist`.
Log in to Flex, open Marks / Attendance / Transcript (or press **Save all from Flex** in the
extension), then open http://localhost:5173/#records.

For a hosted app, build with its origin, for example:
`APP_ORIGINS=https://you.github.io npm run build:ext`. Only these origins can receive records,
so keep the list exact.

## If a page isn't read correctly

The page readers find tables by their column headers. When a page can't be read fully, the
extension keeps a copy of that page's HTML, on your computer only. **Export file** in the popup
includes it. Remove personal details before sharing it to get the reader fixed.

## Phones

Chrome on Android doesn't run extensions. Use **Export file** on your laptop and import it in
the app on your phone (Records page → "import it here").
