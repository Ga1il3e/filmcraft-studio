
## FilmCraft Studio, change requests and the AI asset queue (added 29 Nov 2026)

**FilmCraft Studio** (https://ga1il3e.github.io/filmcraft-studio/) is the internal review app. Its database is Supabase project `qvxnjgboryymjotclvoz` (use the Supabase tool). Every skill does three things with it:

1. **Start of a session:** read open change requests for the clinic and act on them first:
   `select cr.id, v.folder, v.title, cr.body, cr.timecode_s from change_requests cr join videos v on v.id = cr.video_id where cr.status in ('open','in_progress') and v.client_id = '<Client>'`.
   Set `status = 'in_progress'` while working and `status = 'done', resolved_version = '<vN>'` when the new version is delivered.
2. **AI assets (Claude directs, Google AI Studio generates):** when a scene needs an AI still, clip or voice line and no Flow project is open, queue it instead of generating by hand:
   `insert into asset_jobs(client_id, kind, purpose, prompt, style, aspect, model, video_id) values ('<Client>', 'image'|'video'|'voice', 'video_still'|'video_clip'|'voice_over', '<prompt>', '<art_style from posters/themes.json>', '9:16', null, '<video id>')`.
   The PC worker (`_tools/ai_worker.py`) makes the file in `<Client>/Assets/` of the Drive library; poll `asset_jobs` for `status = 'done'` and `result_drive_file_id`, then fetch it with the Google Drive `download_file_content` tool and copy it into the job's `02-sources/ai/`. Brand, claims, NMC and consent rules apply to generated assets exactly as to Flow output. Full rules: `E:\FilmCraft\Projects\_tools\ASSET-PIPELINE.md`.
3. **End of a delivery:** run `E:\FilmCraft\Projects\_tools\run_sync.cmd` (or let the hourly task run). It pushes the video, its versions, captions and pre-posting checks into the app (status `in_review`) and copies the finished files to the Drive library. Captions an admin edited in the app are never overwritten.
