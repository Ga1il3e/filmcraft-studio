# FilmCraft Studio — setup

Already done: the database (Supabase **filmcraft-admin**), the Drive library folder (**FilmCraft-Library**
in susabhq@gmail.com's Drive), the app (live at **https://ga1il3e.github.io/filmcraft-studio/**), the sync
script and the AI worker, all 30 videos loaded, the secret key saved in `_tools\.secrets\sync.env`.

What is left for you is below. Steps 1 and 2 take about two minutes; step 5 (Drive) can wait.

## 1. First sign-in
Open **https://ga1il3e.github.io/filmcraft-studio/** → **Create account** with **susabhq@gmail.com**
(already invited as admin) and a password of your choice. Then **Team → Invite** for the other admins and
clinic viewers; they choose **Create account** with the email you invited.
On a phone: open the link in Chrome → **Add to Home Screen**. It installs like an app.

## 2. Start the two background jobs
Double-click **`E:\FilmCraft\Projects\_tools\install_tasks.cmd`**. It registers both Windows tasks and
starts the worker:
- **FilmCraft sync** — every hour: new videos, captions and checks into the app; finished files into Drive.
- **FilmCraft AI worker** — at logon: picks up queued image / clip / voice jobs and generates them.

To check: `_tools\tasks.status.txt` lists both, `_tools\sync.log` and `_tools\ai_worker.log` show what they did.
(Doing it by hand: `schtasks /Create /TN "FilmCraft sync" /TR "E:\FilmCraft\Projects\_tools\run_sync.cmd" /SC HOURLY /F`
and the same with `/TN "FilmCraft AI worker" /TR "...\run_ai_worker.cmd" /SC ONLOGON /F`.)

## 3. Google AI Studio (the worker's generator)
Nothing to do if Flow already has a key on this PC (`C:\Users\aagat\.flow-mcp\gemini-key`) — the worker
reuses it, so the key exists in one place only.

To use a different key: https://aistudio.google.com → **Get API key** → **Create API key** (pick the Google
account that should own the usage; the free tier is enough for posters) → add the line
`GEMINI_API_KEY=AIza...` to `_tools\.secrets\sync.env`. That file never leaves the PC.

Check it works: double-click **`_tools\test_ai.cmd`**. It generates one image with the key and opens it.
Models used (change them in the app under **Settings → AI models**):
- images — `gemini-2.5-flash-image` ("Nano Banana"), for poster hero art and video stills;
- video — `veo-3.1-fast-generate-preview`, for short clips;
- voice — Gemini TTS, for Nepali narration.

## 4. Where generated files go
With Drive connected: `G:\My Drive\FilmCraft-Library\<Client>\Assets\` → Drive uploads them → the app shows
them under **AI studio**. Until then the worker still generates everything and stages it in
`E:\FilmCraft\Projects\_assets\<Client>\Assets\`; the app marks those jobs "Made, waiting on the PC for
Drive", and the worker moves them into Drive by itself on the first pass after Drive appears. Nothing is lost
and nothing needs re-generating.

## 5. Google Drive (when you're ready)
Install / open **Google Drive for desktop**, sign in as susabhq@gmail.com, and in its settings set
**My Drive syncing options → Mirror files** (not Stream), so `G:\My Drive\FilmCraft-Library` exists as a real
folder. The next hourly sync copies the 2.8 GB of finished videos and posters up, and the worker promotes its
staged assets. Nothing in `E:\FilmCraft` is moved or deleted — files are copied.

## 6. Optional: faster Drive links (Apps Script)
Drive file ids are linked once a day by the cloud task at 04:17. For linking every 5 minutes:
1. https://script.google.com → **New project**, name it "FilmCraft Drive IDs".
2. Replace the code with `_tools\drive_ids.gs`.
3. ⚙️ **Project Settings → Script properties**: `SUPABASE_URL` = `https://jwxrohqrbskfvfswzqpw.supabase.co`,
   `SUPABASE_SERVICE_KEY` = the secret key (from `_tools\.secrets\sync.env`),
   `LIBRARY_FOLDER_ID` = `1S1MtGeV8QskBTyhP8vXxY9nUj3T8CdM4`.
4. Choose the function **installTrigger** → **Run** → allow the permissions.

## 7. What runs without you
- **04:17 Kathmandu, every day** — the cloud task links Drive ids, then researches, writes, renders and
  uploads the day's posters for all four clinics and leaves them in **Daily posters** for approval.
- **Every hour** — the PC sync.
- **Every minute** — the AI worker checks for queued jobs.
