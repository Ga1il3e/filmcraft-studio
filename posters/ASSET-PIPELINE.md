# AI asset pipeline — Claude directs, Google AI Studio generates

Used by the daily poster engine and by every video skill.

| Step | Who | Where |
| --- | --- | --- |
| 1. Decide what the picture/clip/voice must show, write the prompt (English, one scene, Nepali people and places, no text/logos/medicine packs, never a real doctor or clinic) | Claude (director) | any session |
| 2. Queue it: `insert into asset_jobs(client_id, kind, purpose, prompt, style, aspect, model, poster_id/video_id)` | Claude via the Supabase tool | project `qvxnjgboryymjotclvoz` |
| 3. Generate: Gemini image models (Nano Banana) / Veo / Gemini TTS, save to `<Client>/Assets/<job id>.<ext>` in the Drive library, set `status=done` | `_tools/ai_worker.py` on the clinic PC (`run_ai_worker.cmd`, loop) | PC |
| 3b. While the Drive library is not mounted: the same files are staged in `E:\FilmCraft\Projects\_assets\<Client>\Assets\`, the job is still `done` with `staged_local: true` in `result_meta`, and the worker moves them into Drive by itself on the first pass after Drive appears | `ai_worker.py` | PC |
| 4. Link the Drive file id (`result_drive_file_id`) | Apps Script `drive_ids.gs`, every 5 min | Google |
| 5. Use it: Drive `download_file_content` → file → poster `art` / video insert; admins approve or reject in **AI studio** | Claude + admins | app |

The worker's key: `GEMINI_API_KEY` in `_tools/.secrets/sync.env`, or, if that is absent, the key Flow already keeps at
`~/.flow-mcp/gemini-key` — so the AI Studio key exists in exactly one place on the PC. `_tools/test_ai.cmd` generates one image to check it.

Kinds and defaults: `image` 16:9 (poster hero) or 9:16 (video still) with `gemini-2.5-flash-image`; `video` 9:16, 8 s, `veo-3.1-fast-generate-preview`;
`voice` Nepali text with `gemini-2.5-flash-preview-tts` (voice in `params.voice`, Kore by default). Models are set in `settings.posters`.

Rules that never change: Nepal Medical Council directive (no medicine names/doses on screen), no AI doctor or AI clinic interior, no before/after,
consent for any real person, the clinic skill's brand and claims rules win over any generated asset. Flow MCP remains available on the PC for
Google Flow stills/clips when a Flow project is open; the asset queue is the default path because it is reviewable in the app and needs no open window.
