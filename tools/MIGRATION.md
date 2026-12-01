# Moving to another Supabase project

Run everything here **on the studio PC**. It is the only machine that can
reach both projects — neither the cloud session nor the desktop bridge can
reach supabase.co at all.

Budget twenty minutes. The app keeps working on the old project until step 4,
so there is no rush between steps.

---

## 1. Schema — four pastes, no password needed

The schema cannot go through the API; it has to run as SQL. Rather than share
the database password, copy it out of the old project and into the new one.

In the **old** project's SQL editor, run each of these in turn. Each returns a
single cell: copy it, paste it into the **new** project's SQL editor, run it,
then come back for the next.

```sql
-- 1 of 4
select array_to_string(array_agg(array_to_string(statements, E'\n') order by version), E'\n\n')
from supabase_migrations.schema_migrations where version <= '20261129123504';
-- 2 of 4
select array_to_string(array_agg(array_to_string(statements, E'\n') order by version), E'\n\n')
from supabase_migrations.schema_migrations
where version > '20261129123504' and version <= '20261129133625';
-- 3 of 4
select array_to_string(array_agg(array_to_string(statements, E'\n') order by version), E'\n\n')
from supabase_migrations.schema_migrations
where version > '20261129133625' and version <= '20261130115232';
-- 4 of 4
select array_to_string(array_agg(array_to_string(statements, E'\n') order by version), E'\n\n')
from supabase_migrations.schema_migrations where version > '20261130115232';
```

Order matters: each batch builds on the one before. If a statement fails,
stop and read it — do not skip ahead.

One thing the migrations do **not** create is the storage bucket's public
read policy if your new project starts from a different template. After the
pastes, check Storage → `media` exists and is public.

## 2. Rows and files

```
cd E:\FilmCraft\Projects
python _tools\migrate.py --to https://NEWREF.supabase.co --key sb_secret_... --dry-run
python _tools\migrate.py --to https://NEWREF.supabase.co --key sb_secret_...
```

It copies every table in foreign-key order, then every file in the `media`
bucket, and rewrites the stored URLs from the old project ref to the new one.
Safe to run twice — every write is an upsert on the primary key.

Two things it deliberately does not carry:

- **`members`** — those rows point at `auth.users`, and everyone's uuid will
  be different on the new project. The `invites` table comes across, and the
  sign-up trigger recreates each member the first time they sign in.
- **`media_inbox`** — a transport buffer, worthless an hour later.

Columns that recorded *who* did something (`edited_by`, `requested_by`,
`author`, `cleared_by`, `actor`) are blanked for the same reason. The history
stays; only the attribution on work done before the move is lost.

## 3. Point everything at the new project

- **Every machine**: `_tools\.secrets\sync.env` → new `SUPABASE_URL` and
  `SUPABASE_SERVICE_KEY`.
- **The app**: `SUPABASE_URL` and `SUPABASE_KEY` (the *publishable* key) in
  `index.html`, then `python build.py`, then publish.
- **The three scheduled tasks**: the project ref appears in each prompt in
  `tools/prompts/`. Update and recreate them.
- **`HANDOVER.md`**: the ref is quoted there too.

## 4. Sign in again

Each person signs in on the app with the same email. The invite trigger gives
them their member row back, with the role the invite carries. Check Team
afterwards and re-tick anyone's clinic list.

## 5. Afterwards

Roll the old project's service key if it was ever shared, and pause or delete
the old project once a day has passed with no complaints.

---

# Two people, two machines, one system

This is what the move is for, so it is worth being precise about what is
shared and what is not.

**Shared:** the database, the storage bucket, the app. Both people see every
video, poster, caption and check, and can review each other's work.

**Not shared:** the archive folders. Each machine keeps its own `Projects`
folder holding only the clinics it works on. This is deliberate.

### Why the archive is not shared

`progress.json` is a single mutable file that `new_video.py`, `scaffold.py`
and `progress.py` all write to. Sync the same copy between two machines and
Drive will produce conflicted copies, and the running numbers in folder names
will collide. Keep one per machine.

The database is what makes the system shared, not the folder.

### Setting it up

On each machine, in `_tools\.secrets\sync.env`:

```
SUPABASE_URL=https://NEWREF.supabase.co
SUPABASE_SERVICE_KEY=sb_secret_...
FILMCRAFT_CLINICS=APL                       # that machine's clinics
```

`FILMCRAFT_CLINICS` is what stops the two machines treading on each other:
without it, both would build folders for videos started for the other's
clinics. Leave it out only on a single-machine setup.

Then `install_tasks.cmd` (or `.command` on a Mac) on each.

### What happens then

- Each machine's sync scans **its own** folders and ingests them. The ingest
  upserts by folder name and never deletes, so neither machine can remove or
  overwrite the other's work.
- Each uploads its own thumbnails and review copies; the relay table has a
  ten-minute claim so two machines cannot both spend bandwidth on one file.
- Each writes its own row to `workers`, so Settings → Machines shows both,
  with how long ago each reported.
- A video started in the app is scaffolded by whichever machine owns that
  clinic, and nobody else.

### The service key, honestly

Both machines need it, because the sync writes through it and it bypasses
row-level security. That is a co-owner level of trust, not a teammate level.
It belongs in `sync.env` on each machine and nowhere else — never in a chat,
an issue or a commit. If either of you leaves, roll it and update both files.
