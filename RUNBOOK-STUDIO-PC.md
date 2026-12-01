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

## Part 0 — Once, before anything else

Four things. Nothing below works properly until they are done.

**1. Sign in to the app.** https://ga1il3e.github.io/filmcraft-studio/

Use **Create account**, not Sign in. The database moved to a new Supabase
project on 1 Dec 2026 and accounts do not travel between projects. Same email
(`susabhq@gmail.com`). You will get a confirmation email — click it. Your admin
role is restored automatically from the invite list.

*Until someone does this, the app shows nothing to anyone.*

**2. Roll the Supabase service key.**
Dashboard → Project Settings → API keys → roll the `sb_secret_...` key.
The old one was pasted into a chat, so treat it as burnt. Put the new value in:

```
E:\FilmCraft\Projects\_tools\.secrets\sync.env
```

on the line `SUPABASE_SERVICE_KEY=`. Send the new key to the Mac by something
private — not a chat window, not a commit.

**3. Turn Google Drive back on.** Your sync log has been saying this for days:

> *drive: skipped. The FilmCraft-Library folder is not reachable.*

Google Drive for desktop → Preferences → **Mirror**, not Stream → signed in as
the account that owns `FilmCraft-Library`. Two things depend on it: the Mac
gets the APL files through Drive, and your nightly database backup currently
has **no off-site copy at all**.

**4. Fix the sync interval.** Right-click and **Run as administrator**:

```
E:\FilmCraft\Projects\_tools\install_tasks.cmd
```

`start_everything.cmd`, which you ran last, registers the sync as *hourly*.
`install_tasks.cmd` sets it to every 15 minutes. Check it took:

```
schtasks /Query /TN "FilmCraft sync"
```

---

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
