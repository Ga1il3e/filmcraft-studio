# FilmCraft on a Mac

There are two levels here. Most people only need the first.

## 1. Reviewing and approving — nothing to install

The studio is a web page: **https://ga1il3e.github.io/filmcraft-studio/**

Open it in Safari or Chrome, sign in with the email you were invited on, and you
can do everything the Windows PC can do in the app: watch review copies, approve
or send back videos, edit captions, approve posters, mark posts as published.
It works the same on a phone. Share → Add to Home Screen (or Chrome → Install)
puts it on the dock or home screen like an app.

Nothing below is needed for this.

## 2. Running the toolchain — only if this Mac also produces

A second machine can make thumbnails, review copies and AI clips, sync the
archive and write backups, exactly as the studio PC does. Set it up only if
this Mac holds project files of its own; two machines syncing the *same* folder
is not useful.

### Install

1. **Python 3 and ffmpeg.** In Terminal:
   ```
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   brew install python ffmpeg
   ```
   (Skip the first line if you already have Homebrew.)

2. **The project folder.** Put `Projects` wherever you keep work — say
   `~/FilmCraft/Projects`. The tools find themselves: they take the folder they
   sit in, so no path needs editing. It must contain `_tools/` and the clinic
   folders.

3. **Secrets.** Copy `_tools/.secrets/sync.env` from the Windows PC (or ask for
   it) into the same place here. It holds the Supabase URL and service key.
   Never commit it, never put it in a client folder.

4. **Make the launchers runnable**, once:
   ```
   chmod +x ~/FilmCraft/Projects/_tools/*.command
   ```

5. **Register the background jobs:**
   ```
   ~/FilmCraft/Projects/_tools/install_tasks.command
   ```
   This writes two launchd agents — `com.filmcraft.sync` hourly and
   `com.filmcraft.aiworker` at login — starts them, and records what it did in
   `_tools/tasks.status.txt`. Safe to run again.

   macOS may refuse the first double-click from Finder ("unidentified
   developer"). Right-click → Open, or run it from Terminal as above.

### Day to day

| What you want | Double-click |
|---|---|
| Push images and review copies up now | `upload_images.command` |
| Run the whole sync now | `run_sync.command` |
| Start the AI worker by hand | `run_ai_worker.command` |

Logs land next to them: `_tools/sync.log`, `_tools/ai_worker.log`,
`_tools/launchd.log`.

### Google Drive

If Drive for desktop is installed and set to **Mirror**, the tools find the
library by themselves — they look in `~/Library/CloudStorage/GoogleDrive-*/My
Drive/FilmCraft-Library` and the older `~/Google Drive/...` locations. Nothing
to configure. Without Drive, everything still works; finished files simply stay
on this Mac until Drive appears.

### Checking it is alive

Open **Settings** in the app. Each machine that has run the sync shows up with
how long ago it reported, how many files are waiting and whether Drive is
mirrored. If this Mac is not listed, the sync has never completed here — look
at `_tools/sync.log`.

### What this Mac will *not* do

The poster art is drawn in **Google Flow**, which runs in Chrome on the studio
PC. Image jobs queued from the app wait for a Flow run there; the worker on this
Mac skips them on purpose rather than failing them. Clips (Veo) and voices
(Gemini TTS) do run here if the Google AI Studio key is in `sync.env`.
