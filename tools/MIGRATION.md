# Moving the database to another Supabase project

Everything here was written and tested on 1 December 2026, while moving
`filmcraft-admin` (ref `jwxrohqrbskfvfswzqpw`, org "Orcrist OS", account
susabhq@gmail.com) towards a project on a second account.

Read "Do you actually need to move?" first. The move is real work and most of
the reasons people reach for it turn out to be solved by something smaller.

---

## Do you actually need to move?

The move exists to let a second person work on the same system from their own
machine. Three different kinds of access get confused with each other, and only
one of them needs anything from Supabase's dashboard:

| What the second person wants | What they need | Needs a Supabase account? |
|---|---|---|
| See the videos and posters, review and comment, start new work in the app | a row in `invites` with their email | **No** |
| Run the toolchain on their machine: sync, scaffold, posters, uploads | `SUPABASE_SERVICE_KEY` in their `sync.env` | **No** |
| Point their own Claude's Supabase connector at the database, change the schema | membership of the org that owns the project | Yes |

So a colleague can do the whole job - generate videos and posters, have them
appear for both of you - with an invite row and a service key, and never touch
the Supabase dashboard at all. If dashboard access is genuinely wanted, the
cheap answer is to invite them to the existing organisation
(`Dashboard → the org → Team → Invite members`; the free plan allows it), which
keeps every URL, key, row and file exactly as it is.

Move the project only when the database has to **belong** to a different
account. Note the cost of that: whoever ends up owning it is the only one who
can change the schema afterwards.

---

## What moves, and what cannot

| | |
|---|---|
| Schema | `supabase/schema.sql` - every migration in one file |
| Rows | copied table by table, in foreign-key order |
| Storage (76 files, ~128 MB) | **not copied** - re-uploaded from this machine, see below |
| Users (`auth.users`) | **cannot move.** Everyone signs in again and the `claim_invite` trigger rebuilds their `members` row from `invites` |
| Columns recording *who* did something | blanked, because they point at user ids that no longer exist |

`members` and `media_inbox` are deliberately not copied: the first is rebuilt
on first sign-in, the second is a transport buffer that is empty between runs.

---

## 1. Schema

`supabase/schema.sql` in this repo is the whole structure in one file: tables,
enums, row-level security, the `private` helper functions, the triggers and the
`media` storage bucket. It is verified two ways - it replays clean into an empty
Postgres, and the structural fingerprint of the result (222 columns, 59
constraints, 12 functions, 62 indexes, 61 policies, 14 triggers) md5-matches
the live project exactly.

Open the **new** project's SQL editor, paste the file, run it once. It is not
idempotent - run it against an empty project only.

It ends by inserting the admin invites. Check the email list at the bottom
before running it, because that list decides who can get in.

## 2. Rows

```
python _tools\migrate.py --to https://<new-ref>.supabase.co --key <new secret key> --dry-run
```

Drop `--dry-run` when the counts look right. It walks the tables in
foreign-key order, blanks the auth-user columns, rewrites the old project ref
wherever it appears inside a stored value, and upserts - so it is safe to run
twice, and safe to run again later to catch anything added in between.

It must run on a machine that can reach both projects. The studio PC can; the
Linux helper VM and the cloud session cannot (their egress proxy refuses
`*.supabase.co`), which is also why the schema goes in through the dashboard.

## 3. Storage

Nothing is copied between the projects. Every row stores a whole public URL, so
once `sync.env` points at the new project, `media_sync.py` notices that the
posters and thumbnails point at a host it is not talking to, and uploads them
again from the originals that never left this machine: `_assets\_uploaded`, the
Drive library, and each video's `04-final`. Where an original is genuinely gone
it clears the dead link instead, so `--thumbs --previews` can rebuild it from
the master.

That means step 3 is just: finish step 4, then wait for the next sync (it runs
every 15 minutes), or run `_tools\run_sync.cmd` once to see it happen.

## 4. Repoint everything

| Where | What |
|---|---|
| `_tools\.secrets\sync.env` on **each** machine | `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` |
| `index.html` lines 190-191 | `SUPABASE_URL`, `SUPABASE_KEY` (the *publishable* key, not the secret) |
| `python build.py` then push | so the live app at ga1il3e.github.io picks it up |
| `_tools\prompts\*.txt` | the three scheduled-task prompts name the project |
| `HANDOVER.md` | the access table |

Then **roll the old secret key** in the old project, and roll the new one if it
has been pasted anywhere it should not live.

## 5. Check it

```
python _tools\backup.py                 # writes a dated dump; refuses to write an empty one
python work\check.py                    # walks 11 routes of the live app and clicks things
```

Open the app, sign in, and confirm a poster thumbnail actually renders - that is
the one thing that proves storage, the row and the policy all agree.

---

## Two machines on one database

This already works and needs no coordination service. The sync upserts by
folder and never deletes, the relay table hands out claims so two machines
cannot spend bandwidth on the same file, and each machine writes its own row to
`workers`, which is what Settings → Machines shows.

Two things need care:

**Set `FILMCRAFT_CLINICS` on each machine.** Without it both machines try to
build folders for every clinic and race for the next folder number.

```
FILMCRAFT_CLINICS=APL                                          # the MacBook
FILMCRAFT_CLINICS=Pokhara-Gastro,Kesar-Medispa,Gandaki-Health-Care   # the studio PC
```

**Do not Drive-sync the `Projects` folder between the two machines.** The
database is what is shared. `progress.json` is a single mutable file that three
tools write to, and two machines editing it through Drive produces conflicted
copies and colliding folder numbers. Each machine keeps its own archive; the
Drive library (finished files only) is the part that is shared.
