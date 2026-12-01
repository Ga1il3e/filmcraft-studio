# Handing FilmCraft to another account, or to another person

FilmCraft is four separate things and they move in four different ways. Work
through them in this order; each one is independent, and getting the order
right means nothing is ever broken for long.

| | What | Where it lives | How it moves |
| --- | --- | --- | --- |
| 1 | **The code** | GitHub `Ga1il3e/filmcraft-studio` (**public**) | add a collaborator for write access |
| 2 | **The data** | Supabase project `Film-Craft` | invite the new account to the org |
| 3 | **The archive** | `E:\FilmCraft` on the studio PC | Google Drive, or a disk |
| 4 | **The Claude side** | this account | **does not transfer — rebuild it** |

Nothing here is tied to a Claude account except (4). The app, the database and
the archive carry on working while you are logged out.

---

## 1. The code — GitHub

Repo **`Ga1il3e/filmcraft-studio`**, **public** — anyone can read it, and a
free GitHub account cannot serve Pages from a private repo, so it has to stay
that way while the app is hosted this way. Checked 1 Dec 2026: the raw files
answer without any credentials.

That is fine for the code and is how the live app is served, but be deliberate
about it: the clinic photographs, the brand assets, every poster brief and all
the production notes are in here and are world-readable. Nothing that is a
secret is (`.gitignore` covers `work/` and `node_modules/`; `sync.env` lives
outside the repo entirely), but "not secret" and "meant to be public" are not
the same thing. If the clinics would object, the options are a private repo
with the site hosted elsewhere, or moving the client material out of the repo.

Branch `main` is the source; branch `gh-pages` is what the live site serves.
Live at **https://ga1il3e.github.io/filmcraft-studio/**

Anyone can clone it already. Add the new account and the friend as
collaborators (Settings → Collaborators) so they can **push**. The repo holds everything that matters: the app, the
poster engine, the clinic photographs, the machine tools, and every doc.

**No secret is in the repo and none ever should be.** `.gitignore` covers
`work/` and `node_modules/`; `tools/sync.env.example` shows the shape of the
secrets file without any values.

## 2. The data — Supabase

Project **`Film-Craft`**, ref `qvxnjgboryymjotclvoz`, region ap-south-1,
org **freelanceorcristnepal-Org**, free plan. It was moved here from
susabhq's own project on 1 December 2026 so that the database belongs to the
shared account rather than to one person; `supabase/schema.sql` rebuilds it
from nothing, and `tools/MIGRATION.md` records how the move was done.

**Everyone signs in again, once.** Accounts do not move between Supabase
projects. Use **Create account** on the app with the same email as before -
the `claim_invite` trigger reads `invites` and makes the member row with the
right role automatically. The three admin emails are already invited.

One difference from the old project: the new one asks for an **email
confirmation** on sign-up (the old one did not). Either click the link in the
email, or turn it off in Authentication -> Sign In / Providers -> Email ->
"Confirm email". Leaving it on is the safer choice; note the free plan's
built-in mailer is rate-limited to a few messages an hour, so sign up one at
a time.

- The **publishable key** is already in the app's source and is meant to be
  public. Row-level security is what protects the data, not that key.
- The **service key** is not in the repo. It is in `_tools\.secrets\sync.env`
  on the PC. Copy that file; do not paste the key into a chat, an issue or a
  commit. If it is ever exposed, roll it in the Supabase dashboard and update
  that one file.
- Dashboard access is only needed to change the schema or read the logs.
  Neither producing videos and posters nor reviewing them needs it: the
  toolchain needs the service key, and the app needs an invite. Add someone to
  the Supabase organisation only if they will change the schema.

**Signing in to the studio app is separate from all of this.** Members live in
the app's own `members` table. To give someone access: Team → Invite, pick
admin or member, and tick the clinics they should see. An admin sees
everything; a member with clinics ticked sees only those.

## 3. The archive — `E:\FilmCraft`

Every master, every project folder, the templates and the toolchain. Tens of
gigabytes, so it does not move over a chat.

- Google Drive for desktop is already pointed at it. Turn on **Mirror** and
  share the `FilmCraft-Library` folder with the new account and the friend —
  then it syncs itself, and the nightly database backup gets an off-site copy
  at the same time.
- A disk is the fallback for the first load; Drive keeps it in step afterwards.
- `_tools\.secrets\sync.env` travels with it but is the one file to hand over
  deliberately rather than casually.

## 4. The Claude side — rebuild, do not expect it to follow

This is the part people are surprised by. **Scheduled tasks, connectors,
skills and the project belong to the account that made them.** Logging in as
someone else gives you none of them.

On the new account, set up:

- **Connectors**: Supabase, Google Drive. (Gmail, Calendar, Sheets only if you
  use the other systems.)
- **Skills**: `apl-promo`, `kesar-medispa-promo`, `pokhara-gastro-promo`,
  `gandaki-doctor-promo`, `video-making`.
- **Scheduled tasks** — recreate all three. Their exact prompts are in
  `SYSTEM.md`:
  - *FilmCraft daily posters* — `CRON_TZ=Asia/Kathmandu 17 4 * * *`
  - *FilmCraft Flow art run* — `CRON_TZ=Asia/Kathmandu 23 11 * * *`,
    **requires the studio PC** (it drives Flow in Chrome there)
  - the weekly video ideas run, if the account is allowed to create it
- **The folder link**: in the Claude desktop app on the PC, + → Add folder →
  `E:\FilmCraft`. Without this a session cannot reach the archive at all.

The Flow art run is **bound to one computer**. On a new account it must be
created again from a conversation linked to that same PC.

---

## Can someone on a different machine do everything?

Depends which part.

**Reviewing and approving — yes, anywhere, nothing to install.** The studio is
a web page. Windows, Mac, phone. They need an invite and nothing else.

**Running the machine side — yes on Windows, yes on macOS.** The toolchain is
cross-platform: see `tools/MAC-SETUP.md`. They need Python 3 and ffmpeg, the
`Projects` folder, a copy of `sync.env`, and one run of `install_tasks.cmd`
(or `install_tasks.command` on a Mac). Each machine reports itself separately
under Settings → Machines, so you can see whose is running.

**Two things stay on one machine.**

- **Google Flow.** It runs in Chrome signed into the Google account that has
  Flow. Images are free there, which is the whole reason the art route exists.
  Whoever holds that account runs the art.
- **The archive.** Only one machine should hold the master copy; the others
  work from Drive. Two machines syncing the *same* folder is not useful and
  invites conflicts.

So the practical split: both of you review and approve from anywhere, one
machine is the studio (archive + Flow + the hourly sync), and the second
machine produces films and reaches the archive through Drive.

---

## Who needs what — nobody shares a login

The single rule: **share access, never credentials.** Nobody should ever be
handed the Google password, and the Supabase service key goes to machines, not
to people.

| | Studio app | GitHub | Supabase connector | Drive connector | service key |
| --- | --- | --- | --- | --- | --- |
| **Owner** (runs the studio PC) | admin | yes | yes | yes | yes — on that PC |
| **Second producer** (the Mac) | admin or member | yes | **no** | **no** | **no** |
| **Clinic reviewer** | member, their clinic only | no | no | no | no |

### Why the second producer needs neither connector

- The **Supabase connector** is the admin console: migrations, raw SQL, the
  dashboard. It is an owner's tool. Nothing in making a film touches it.
- The **Drive connector** reaches into the owner's Drive. A shared folder does
  the same job without the owner's account being involved.
- The **service key** bypasses row-level security completely. It belongs in
  `sync.env` on the machine that runs the hourly sync, and nowhere else. If it
  is ever pasted into a chat, an issue or a commit, roll it in the Supabase
  dashboard and update that one file.

### So how does the second machine's work get in?

Through the archive, not through the database.

1. Owner shares the Drive library folder with the second producer's **own**
   Google account. They sign Drive for desktop into their own account; the
   folder mirrors to their Mac.
2. They make films into `Projects/<Clinic>/<folder>/` exactly as the studio PC
   does — `04-final/`, `post-copy.md`, a Delivered entry in `progress.json`.
3. Drive carries it to the studio PC, whose sync ingests it and puts it in the
   app for review.

One machine runs the sync. The other produces. Neither needs the other's
password, and the second machine never holds a key that can read the whole
database.

### What the second producer's Claude account does need

- The repo, as a collaborator — that is where the skills' instructions, the
  poster engine and the clinic photographs live.
- The clinic skills: `apl-promo`, `kesar-medispa-promo`,
  `pokhara-gastro-promo`, `gandaki-doctor-promo`, `video-making`.
- Their own folder link: + → Add folder → their `FilmCraft` folder.
- Their own Google Flow, if they are generating art. Images are free, so a
  second Flow account costs nothing.

No Supabase. No Drive connector. No service key.
