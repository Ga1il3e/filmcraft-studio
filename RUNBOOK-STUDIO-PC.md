# Running FilmCraft — the studio PC (Windows)

You and he both have full access to all four clinics. You start with **Pokhara
Gastro, Kesar Medispa and Gandaki**; APL's archive is on his Mac. The database
is shared; the archives are not.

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

---

## Where things stand — 2 December 2026

| | |
|---|---|
| ✅ | Database moved, verified row by row against the old project |
| ✅ | All media re-homed — 78 files, 132 MB; nothing points at the old project |
| ✅ | **You have signed in.** `susabhq@gmail.com`, admin. The invite trigger worked |
| ✅ | Four admins invited: you, Aagat, freelance, `chhetribigyan100@gmail.com` |
| ⬜ | **Service key not rolled** — the old one was pasted into a chat |
| ⬜ | **The `FilmCraft-Library` folder is in the Drive trash** — Mirror is on and correct; the folder simply is not there to mirror |
| ⬜ | **Sync still running hourly, not every 15 minutes** |
| ⬜ | Aagat has not signed in, and his Mac is not set up yet |

Your last sync was 23:44 on 1 Dec; the PC was off overnight. It will catch up.

---

## Part 0 — Three things still to do

**1. Roll the Supabase service key.**
Dashboard → Project Settings → API keys → roll the `sb_secret_...` key.
The old one was pasted into a chat, so treat it as burnt. Put the new value in:

```
E:\FilmCraft\Projects\_tools\.secrets\sync.env
```

on the line `SUPABASE_SERVICE_KEY=`. Send the new key to the Mac by something
private — not a chat window, not a commit.

**2. Restore `FilmCraft-Library` from the Drive trash.**

Mirror is switched on correctly — that was never the problem. The folder the
tools look for is **in the trash**, so there is nothing for Drive to mirror and
`find_drive()` returns nothing:

> https://drive.google.com/drive/folders/1S1MtGeV8QskBTyhP8vXxY9nUj3T8CdM4

Signed in as **susabhq@gmail.com** (it is owned by that account, so only it can
restore): drive.google.com → **Trash** → `FilmCraft-Library` → right-click →
**Restore**. The whole tree went in together — the four clinic folders, their
`Posters` and `Videos` subfolders and the poster PNGs — and restoring the top
folder brings the lot back.

It was trashed on 29 November. **Google empties the trash 30 days after that,
so it disappears for good around 29 December.** Worth doing today rather than
remembering later. While you are in there, check whether anything else went in
the same clear-out.

Then run `_tools\run_sync.cmd` once. The line that has been saying
*"drive: skipped"* should stop.

**3. Fix the sync interval.** Right-click and **Run as administrator**:

```
E:\FilmCraft\Projects\_tools\install_tasks.cmd
```

`start_everything.cmd`, which you ran last, registers the sync as *hourly*.
`install_tasks.cmd` sets it to every 15 minutes. Check it took:

```
schtasks /Query /TN "FilmCraft sync"
```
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

| Every | What | Where it writes |
|---|---|---|
| 15 min | `run_sync.cmd` → scaffold, archive→database, media upload, backup | `_tools\sync.log` |
| at logon | AI worker — picks up queued clip and voice jobs | `_tools\ai_worker.log` |
| in the sync | `backup.py` — dated gzip of every table, keeps 14 dailies + 12 Mondays | `_backup\` and Drive |

You should not need to run anything by hand. When you do want it now:

| Want | Double-click |
|---|---|
| Everything, now | `_tools\run_sync.cmd` |
| Just push images and review copies | `_tools\upload_images.cmd` |
| Start the AI worker by hand | `_tools\run_ai_worker.cmd` |

---

## Part 2 — Making a new video

Run **Claude Code locally on this PC**, not a cloud session. A cloud session
cannot reach `supabase.co` — it cannot sync, upload or query the database.

**Either** start it in the app (Videos → New video), which creates the concept
row and the next sync builds the folder — **or** just tell local Claude:

> "Make a new Pokhara Gastro video about winter constipation, format B,
> about 60 seconds."

Claude loads the clinic's skill (`pokhara-gastro-promo`), which carries the
formats, the brand, the voice rules and the medical-claim rules, then:

1. Creates `Projects\Pokhara-Gastro\YYYY-MM-DD_NN_slug\` with the standard
   `01-concept … 05-versions` folders and a concept entry in `progress.json`.
2. Writes the script and the shot plan into `01-concept` / `03-build`.
3. Generates visuals (Google Flow) and the voice, or uses the clinic's own
   recording if it is a real-voice film.
4. Builds the cut into `04-final` with captions, end card and post copy.
5. The next sync pushes the row, the thumbnail and a 720p review copy to the
   app, where both of you can see it.

Never edit `progress.json` by hand while the sync may be running.

---

## Part 3 — Posters

```
python posters\render3.py briefs.json --out out
```

Produces a 1080×1350 feed image and a 1080×1920 story image per brief.
A poster is readable on a phone only if it survives being shrunk to about a
third — that is why the type scale is what it is. Do not shrink it back.

Queue the hero art as an `image` job and it routes to Google Flow (Nano Banana
Pro, no credits) automatically. **Flow runs in Chrome on this PC only** — image
jobs queued from the Mac wait for a run here.

---

## Part 4 — Reviewing, including his work

Everything he makes on APL appears in your app within a sync cycle, and the
reverse. In the app you can:

- watch the review copy and approve, or send it back with a change request
- edit captions (your edit wins; the sync will not overwrite it)
- approve posters, mark posts published
- Settings → **Machines**: each machine reports when it last synced, how many
  files are waiting and whether Drive is mirrored. If his Mac is not listed,
  his sync has never completed.

A video cannot be approved while a hold is open — that is deliberate.

---

## Part 5 — When something looks wrong

| Symptom | Where to look |
|---|---|
| App shows nothing after signing in | You signed in instead of creating an account, or the confirmation email is unclicked |
| A new video is not in the app | `_tools\sync.log` — did the last run finish? |
| Thumbnails or posters are blank | `upload_images.cmd`, then check Settings → Machines |
| "not uploaded yet" on a file | The sync has not reached it; look for a `skipped` line in the log |
| Folders appearing for a clinic whose files you do not hold | `FILMCRAFT_CLINICS` lists a clinic that is not in your archive |
| Drive line says *skipped* | Part 0, step 3 |

Your `sync.env` reads `FILMCRAFT_CLINICS=Pokhara-Gastro,Kesar-Medispa,Gandaki-Health-Care` — the three whose archive is on this PC. Add APL to it the day this machine holds APL's folders too.

Keep the old Supabase project until you have both worked for a week. It is
untouched and costs nothing.
