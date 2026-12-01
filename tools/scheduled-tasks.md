# The scheduled tasks, verbatim

Scheduled tasks belong to the Claude account that created them. Nothing carries
them to a new account, so they are written out here in full. Create each one on
the new account and paste the prompt exactly.

All three are safe to recreate: they are idempotent, they never touch a poster
that is approved, scheduled or posted, and the art run leaves its jobs queued
rather than failing them when the PC is not ready.

## 1. FilmCraft daily posters

**Schedule** `CRON_TZ=Asia/Kathmandu 17 4 * * *` (04:17 Nepal time, daily)
**Needs the PC** no — runs in the cloud
**Notifications** push on
**Connectors** Supabase, Google Drive

Writes, researches, renders and records the day's poster for each clinic, two
days ahead, and queues the art prompts for the run below. On Sundays it was
also going to propose the week's videos; that step is in the prompt but the
account has to be allowed to keep it.

See `prompts/daily-posters.txt`.

## 2. FilmCraft Flow art run

**Schedule** `CRON_TZ=Asia/Kathmandu 23 11 * * *` (11:23 Nepal time, daily)
**Needs the PC — yes.** Tick "requires this computer" when creating it, from a
conversation linked to the studio PC. Google Flow runs in Chrome there and
nowhere else.
**Notifications** push on
**Connectors** Supabase

Turns plain-words briefs into proper prompts, draws the poster art in Flow at
no credit cost, cuts it out, files it, and re-renders the posters that were
waiting. If Chrome is closed or the PC asleep it leaves everything queued and
says so.

See `prompts/flow-art-run.txt`.

## 3. Weekly video ideas

**Schedule** `CRON_TZ=Asia/Kathmandu 41 8 * * 0` (Sunday morning)
**Needs the PC** no
**Notifications** push on

Proposes one or two videos per clinic from the content calendar and what has
already gone out, as unstarted concept rows. They appear under "Ideas for you"
on the Videos page; a person takes one up or puts it aside, and nothing is
built until they do.

On the account that built this system, creating this task was refused by the
safety classifier, twice. If the new account is allowed to create it, use
`prompts/weekly-video-ideas.txt`. If not, ask Claude in a conversation to
"propose this week's video ideas" and it does the same work by hand.
