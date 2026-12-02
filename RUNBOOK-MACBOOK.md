# Running FilmCraft — the MacBook

You have the same access Susab has: **all four clinics**. APL is simply the
one you start with, because its archive is the one on this Mac. The database is
shared; the archives are not.

## Who can do what

**Both of you have full access to all four clinics.** You are both admins: you
can see, review, approve, send back and produce for APL, Pokhara Gastro, Kesar
Medispa and Gandaki alike. Nothing in the system limits either of you to a
clinic.

`FILMCRAFT_CLINICS` in `sync.env` is **not** a permission. It answers one
narrow question: when someone presses "New video" in the app, which machine
builds the folder on disk? It should list the clinics whose **archive this
machine actually holds**, because a folder is no use on a machine without that
clinic's footage and template.

So: to produce for another clinic, you need that clinic's archive and template
on your machine, then add it to that line. That is a question of where the
files are, not of who is allowed. Two machines may now safely hold the same
clinic — each pending video is claimed atomically so only one machine builds
it, and running numbers are floored by what the shared database already knows,
so the two never hand out the same number.

The practical reason to still divide the clinics between you is simpler: if you
both edit the same clinic's films, the masters end up in two places. Splitting
them is a working habit, not a wall.

APL is a **pathology laboratory**. There is no doctor — the people in its films
and posters are lab staff. Never put a doctor in APL work.

---

## Where things stand — 2 December 2026

The database is live and holds all the work: 38 videos, 12 posters, every
caption and every review copy. Susab has signed in. **You have not yet**, and
this Mac is not set up — so everything in Part 0 is still ahead of you.

Your email `aagatbhattarai4@gmail.com` is already invited as an admin. Nobody
needs to do anything else before you start.

**One thing is blocking step 4.** The `FilmCraft-Library` folder in Google
Drive is in the trash, so there is nothing to sync down to this Mac yet. Susab
has to restore it from his Drive trash first — he owns it, so only he can.

---

## Part 0 — First time (about an afternoon)

**1. Sign in to the app.** https://ga1il3e.github.io/filmcraft-studio/

Use **Create account**, not Sign in. The database moved to a new Supabase
project on 1 Dec 2026, and user accounts are the one thing that cannot be
copied across — the new project began with no users at all, so your old login
does not exist there. Pressing Sign in will say "invalid credentials", which
looks like a broken app but only means the account was never made.

Creating it: your email, a new password (it need not match the old one), then
click the confirmation email. A trigger reads the invite list and gives you the
admin role automatically — nobody has to grant you anything.

**Use the email you were invited on.** The invited addresses are
`susabhq@gmail.com`, `aagatbhattarai4@gmail.com` and
`freelance.orcristnepal@gmail.com`. Sign up with anything else and you get a
valid account with no member row: the app opens completely empty and looks
broken when it is only unrecognised. If that happens, add the address to
`invites` and sign up again.

After this once, it is ordinary Sign in forever.

You can review and approve from here with nothing installed. Everything below
is only needed because this Mac also *produces*.

**2. Homebrew, Python, ffmpeg.**

```
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
brew install python ffmpeg
```

**3. The code.**

```
git clone https://github.com/Ga1il3e/filmcraft-studio ~/filmcraft-studio
```

Public, so no credentials needed. Ask Susab for collaborator access when you
need to push.

**4. The APL files.** Not in the repo — they come over Google Drive, which is
shared with the freelance account. You need:

```
~/FilmCraft/Projects/APL/        the project folders
~/FilmCraft/Projects/_tools/     the toolchain
~/FilmCraft/_APL-Template/       the template the films are built from
```

The tools work out their own location, so nothing inside them needs editing.

**5. Secrets.** Create `~/FilmCraft/Projects/_tools/.secrets/sync.env`.
**Do not copy the Windows one** — its paths and its clinic list are wrong here.

```
SUPABASE_URL=https://qvxnjgboryymjotclvoz.supabase.co
SUPABASE_SERVICE_KEY=<ask Susab, privately>
FILMCRAFT_PROJECTS=/Users/<you>/FilmCraft/Projects
FILMCRAFT_DRIVE=/Users/<you>/Library/CloudStorage/GoogleDrive-freelance.orcristnepal@gmail.com/My Drive/FilmCraft-Library
GEMINI_API_KEY=<ask Susab>

# The clinics whose archive this machine holds. Add more as you take them on.
FILMCRAFT_CLINICS=APL
```

This is a division of labour, not a permission — see "Who can do what" above.
Leave it out entirely and this machine will build whatever is waiting, which is
safe but only useful for clinics whose files you actually have.

**6. Launchers and background jobs.**

```
chmod +x ~/FilmCraft/Projects/_tools/*.command
~/FilmCraft/Projects/_tools/install_tasks.command
```

macOS may refuse the first double-click from Finder ("unidentified developer").
Right-click → Open, or run it from Terminal as above.

**7. Claude on this Mac.** Run **Claude Code locally**, not a cloud session —
a cloud session cannot reach `supabase.co` at all, so it cannot sync, upload or
query the database. Give it two things:

- the **Supabase connector**, signed in with the freelance gmail (that account
  owns the project)
- the **clinic skills** — four zips at `E:\FilmCraft\_skills-upload\` on the PC.
  You need `apl-promo` at minimum. Without it Claude does not know how an APL
  film is made: the formats, the brand, the rules about pricing and claims.
---

## How the two of you stay in sync

Nothing is shared live. Everything passes through the database, on a timer.
Knowing where the handover points are is the difference between the system
feeling instant and feeling broken.

```
  your machine                 the database                 their machine
  -----------                  ------------                 -------------
  Claude builds the film
  into 04-final
        |
        |  next sync run  ----> videos / versions /
        |                       deliverables / captions
        |                              |
        |  media_sync uploads  ----> thumbnail + 720p
        |  the review copy           review copy
        |                              |
        |                              +----> appears in their app
        |                                     within one sync cycle
        |                                           |
        |                                     they watch it and
        |                                     approve, or send a
        |                                     change request
        |                                           |
        |  <---- the row flips to changes_requested -+
        |        (a trigger does this, not a person)
        v
  you see it in your app
```

**The clock is the sync interval.** Nothing crosses between you until a sync
runs on the producing machine. If you want the other person to see something
now, run the sync by hand rather than waiting.

**What crosses, and what does not:**

| Crosses between you | Stays on one machine |
|---|---|
| Every video and poster row, status, caption, hold | The project folders and the masters |
| The 720p review copy and the thumbnail | `progress.json` |
| Approvals, change requests, comments | Source footage, Flow output, build files |
| Who synced last (Settings → Machines) | |

So they can *watch and judge* anything you make, within a cycle. They cannot
*open the project* unless the files reach them through Google Drive. That is
the intended split: the database is shared, the archives are not.

**Starting a video, either way:**

- **In the app** (Videos → New video) — the row lands immediately and both of
  you see it as a concept. The next sync on whichever machine holds that
  clinic's archive builds the real folder and renames the row. Only one machine
  builds it even if both are watching that clinic: the row is claimed first.
- **By telling local Claude** — the folder is made at once on that machine, and
  the next sync pushes the row up.

Either is fine. The app route is better from a phone; the Claude route is
better when you are already working.

**A video cannot be approved while a hold is open.** That is enforced in the
database, not in the app, so neither of you can click past it.


## Part 1 — What runs by itself

| Every | What | Log |
|---|---|---|
| 15 min | `com.filmcraft.sync` → scaffold, archive→database, media upload, backup | `_tools/sync.log` |
| at login | `com.filmcraft.aiworker` → queued clip and voice jobs | `_tools/ai_worker.log` |

By hand when you want it now:

| Want | Run |
|---|---|
| Everything, now | `_tools/run_sync.command` |
| Just push images and review copies | `_tools/upload_images.command` |
| Start the AI worker | `_tools/run_ai_worker.command` |

---

## Part 2 — Making an APL video

Tell local Claude what you want:

> "Make a new APL Know Your Test video about the liver panel (LFT),
> format A, about 50 seconds."

Claude loads `apl-promo` and then:

1. Creates `Projects/APL/YYYY-MM-DD_NN_slug/` with `01-concept … 05-versions`
   and a concept entry in `progress.json`.
2. Writes the script and shot plan.
3. Generates the visuals and the voice.
4. Builds the cut into `04-final` with captions, end card and post copy.
5. The next sync pushes the row, a thumbnail and a 720p review copy to the app,
   where Susab can watch and approve it.

Never edit `progress.json` by hand while the sync may be running.

**APL house rules, which the skill enforces — know them anyway:**
no doctor; no prices unless APL confirmed them in writing; test preparation
rules (fasting hours and so on) come from APL's own instruction board, not from
the internet.

---

## Part 3 — Posters

```
python3 posters/render3.py briefs.json --out out
```

Hero art is queued as an image job and drawn in **Google Flow, which runs in
Chrome on the studio PC only**. Jobs you queue here wait for a run there. The
poster still renders with a placeholder until the art lands.

---

## Part 4 — Reviewing Susab's work

Everything he makes appears in your app within a sync cycle, and the reverse.
Watch review copies, approve or send back with a change request, edit captions,
approve posters. Settings → **Machines** shows whether each machine is syncing.

---

## Part 5 — What not to do

- **Never put `Projects` in a shared Drive folder.** The database is what is
  shared. `progress.json` is one file that three tools write to; two machines
  editing it through Drive gives conflicted copies and colliding folder numbers.
- **Do not add a clinic to `FILMCRAFT_CLINICS` before its archive and template are on this Mac.** The line says what this machine holds; listing a clinic you do not have means folders get built where the footage is not.
- **Never commit `sync.env`** or paste the service key into a chat. It is
  outside the repo on purpose.
- **Never hand-edit a video's row in Supabase** to fix something the archive
  should say — the sync will put it back.

---

## Part 6 — When something looks wrong

| Symptom | Where to look |
|---|---|
| App shows nothing after signing in | You used Sign in instead of Create account, or the confirmation email is unclicked |
| This Mac missing from Settings → Machines | The sync has never finished here — read `_tools/sync.log` |
| A new video is not in the app | Same log; did the last run complete? |
| Thumbnails blank | `upload_images.command` |
| Folders appearing here for a clinic you do not have | `FILMCRAFT_CLINICS` lists a clinic whose archive is not on this Mac |
| `install_tasks.command` refuses to open | Right-click → Open, or run it from Terminal |
