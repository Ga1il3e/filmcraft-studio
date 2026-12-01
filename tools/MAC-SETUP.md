# FilmCraft on the MacBook

Two levels. Reviewing needs nothing installed. Producing needs an afternoon.

---

## 1. Reviewing and approving — nothing to install

The studio is a web page: **https://ga1il3e.github.io/filmcraft-studio/**

**The first time, use "Create account", not "Sign in."** The database moved to a
new Supabase project on 1 December 2026 and accounts do not travel between
projects. Sign up with the email you were invited on and the right role is
restored automatically. You will get a confirmation email; click the link.

After that: watch review copies, approve or send back videos, edit captions,
approve posters, mark posts as published. It works the same on a phone — Share →
Add to Home Screen.

Nothing below is needed for this.

---

## 2. Producing on this Mac

### What this Mac is responsible for

**All four, in principle; APL to start with.** You are an admin, so you can
see, review, approve and produce for every clinic. What decides where you can
*produce* is simply which archives and templates are on this Mac — APL's are,
to begin with.

`FILMCRAFT_CLINICS` in `sync.env` (step 5) lists the clinics whose archive this
machine holds, so that a video started in the app gets its folder built on a
machine that has the footage. It is a division of labour, not a permission.
Both machines may safely hold the same clinic: each pending video is claimed
atomically, and running numbers are floored by the shared database.

> **Never put `Projects` in a shared Drive folder.** The database is what is
> shared. `progress.json` is a single file that three tools write to; two
> machines editing it through Drive gives you conflicted copies and colliding
> folder numbers. Each machine keeps its own archive.

### Install

1. **Homebrew, Python, ffmpeg.** In Terminal:
   ```
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   brew install python ffmpeg
   ```
   (Skip the first line if Homebrew is already there.)

2. **The code.**
   ```
   git clone https://github.com/Ga1il3e/filmcraft-studio ~/filmcraft-studio
   ```
   Public, so this works without credentials. Ask Susab for collaborator access
   when you need to push.

3. **The archive.** You need APL's working files, which are not in the repo:
   - `Projects/APL/` — the project folders
   - `Projects/_tools/` — the toolchain
   - `_APL-Template/` — the template the films are built from

   They come over Google Drive (the library is shared with the freelance
   account). Put them at `~/FilmCraft/Projects` and `~/FilmCraft/_APL-Template`.
   The tools locate themselves from the folder they sit in, so no path inside
   them needs editing.

4. **Secrets.** Create `~/FilmCraft/Projects/_tools/.secrets/sync.env`.
   Do **not** copy the Windows one wholesale — its paths and its clinic list are
   wrong for this machine.

   ```
   SUPABASE_URL=https://qvxnjgboryymjotclvoz.supabase.co
   SUPABASE_SERVICE_KEY=<ask Susab — never paste this into a chat or a commit>
   FILMCRAFT_PROJECTS=/Users/<you>/FilmCraft/Projects
   FILMCRAFT_DRIVE=/Users/<you>/Library/CloudStorage/GoogleDrive-freelance.orcristnepal@gmail.com/My Drive/FilmCraft-Library
   GEMINI_API_KEY=<ask Susab>

   # This machine builds folders for APL and nothing else.
   FILMCRAFT_CLINICS=APL
   ```

5. **Make the launchers runnable**, once:
   ```
   chmod +x ~/FilmCraft/Projects/_tools/*.command
   ```

6. **Register the background jobs:**
   ```
   ~/FilmCraft/Projects/_tools/install_tasks.command
   ```
   Writes two launchd agents — `com.filmcraft.sync` and
   `com.filmcraft.aiworker` at login — starts them, and records what it did in
   `_tools/tasks.status.txt`. Safe to run again.

   macOS may refuse the first double-click from Finder ("unidentified
   developer"). Right-click → Open, or run it from Terminal as above.

### Claude on this Mac

Run **Claude Code locally**, not a cloud session. A cloud session cannot reach
`supabase.co` at all — its egress proxy refuses the host — so it cannot run the
sync, upload media or query the database. Locally, Claude reaches Supabase, the
archive, ffmpeg and the Google APIs directly.

Two things to give it:

- **The Supabase connector**, signed in with the freelance gmail. That account
  owns the project, so the connector sees it.
- **The clinic skills.** Four zips at `E:\FilmCraft\_skills-upload\` on the PC:
  `apl-promo`, `pokhara-gastro-promo`, `kesar-medispa-promo`,
  `gandaki-doctor-promo`. Upload them to your Claude account. Without
  `apl-promo`, Claude does not know how an APL film is made — the formats, the
  brand, the rules about pricing and doctor claims.

### Day to day

| What you want | Run |
|---|---|
| Push images and review copies up now | `upload_images.command` |
| Run the whole sync now | `run_sync.command` |
| Start the AI worker by hand | `run_ai_worker.command` |

Logs land next to them: `_tools/sync.log`, `_tools/ai_worker.log`,
`_tools/launchd.log`.

### Checking it is alive

Open **Settings** in the app. Every machine that has completed a sync appears
with how long ago it reported, how many files are waiting and whether Drive is
mirrored. If this Mac is not listed, the sync has never finished here — read
`_tools/sync.log`.

### What this Mac will *not* do

Poster art is drawn in **Google Flow**, which runs in Chrome on the studio PC.
Image jobs queued from the app wait for a Flow run there; the worker here skips
them on purpose rather than failing them. Clips (Veo) and voices (Gemini TTS) do
run here if the Google AI Studio key is in `sync.env`.

`_pc-tools` on the PC holds Windows builds of ffmpeg, whisper.cpp and the Flow
MCP. `brew install ffmpeg` covers the one that matters; the rest have macOS
equivalents if you need them.
