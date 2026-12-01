# FilmCraft — how the whole system fits together

```
 clinic PC (E:\FilmCraft)                      cloud                               people
 ───────────────────────                       ─────                               ──────
 video skills (Claude)  ──delivers──▶ 04-final ──run_sync.cmd──▶ Supabase DB ◀──── FilmCraft Studio (admins approve,
 Flow MCP / AI worker   ◀──asset_jobs (queued by Claude)──────────┘      ▲          edit captions, request changes,
 Google Drive desktop   ──mirrors──▶ FilmCraft-Library (Drive) ──Apps Script links ids──┘          plan posters, publish)
                                                                 ▲
 daily poster engine (scheduled Claude task, 04:17 NPT) ─renders+uploads─┘
```

| Piece | What | Where it runs | Code |
| --- | --- | --- | --- |
| Review app | Today, review queue, videos, poster board, publish checklist, AI studio, calendar per clinic, change requests, activity, analytics, team, settings; live updates; PWA | GitHub Pages (`gh-pages`) | `index.html` → `build.py` → `dist/index.html` |
| Database | videos, versions, deliverables, captions, holds, events, change_requests, comments, posters, schedule, content_calendar, asset_jobs, activity, settings, members, invites; RLS; triggers (holds gate, change-request status, activity log) | Supabase `qvxnjgboryymjotclvoz` | migrations applied via the Supabase tool |
| Sync | archive → DB + Drive library (finished files only) | clinic PC, hourly | `tools/filmcraft_sync.py`, `tools/run_sync.cmd` |
| AI worker | asset_jobs → Gemini image / Veo / Gemini TTS → `<Client>/Assets` | clinic PC, loop | `tools/ai_worker.py`, `tools/run_ai_worker.cmd` |
| Drive linker | fills Drive file ids for deliverables, posters, assets | Google Apps Script, 5 min | `tools/drive_ids.gs` |
| Poster engine | brief JSON → branded feed+story PNG; hero = AI art or code-drawn scene | cloud (scheduled task) | `posters/render.py`, `posters/themes.json`, rules in `posters/POSTER-ENGINE.md`, `posters/ASSET-PIPELINE.md` |
| Content calendar | 80 clinic-specific health days / festivals / seasons with poster ideas (Dec 2026 – Nov 2027) | DB `content_calendar` | seeded 29 Nov 2026 |

Setup for a new PC or a new admin: `SETUP.md`. Secrets live only in `E:\FilmCraft\Projects\_tools\.secrets\sync.env` (SUPABASE_SERVICE_KEY, GEMINI_API_KEY) and the Apps Script properties.
