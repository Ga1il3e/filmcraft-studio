# FilmCraft daily poster engine

One poster a day per clinic (APL, Kesar Medispa, Pokhara Gastro, Gandaki Health Care), feed 1080×1350 + story 1080×1920,
in each clinic's own video brand (`themes.json`, copied from `E:\FilmCraft\_<Client>-Template\brand`).
Posters are made **two days ahead** so admins can approve them in FilmCraft Studio before they go out.

## 1. Pick today's poster for each clinic (post date = today + 2, Asia/Kathmandu)

1. **Planned first.** A `posters` row for that client and date with `status = 'draft'` (an admin pressed "Plan this poster" in the Calendar): make that one, using its `notes` (the idea) and `calendar_id`.
2. **Event day.** Else a `content_calendar` row for that client and date: make an `event` poster from its `occasion` and `idea`.
   Priority 1 = always; priority 2 = use unless the clinic had an event poster in the last 2 days.
   A row with `date_note` (lunar date not confirmed): still make it, and put "Confirm the date on Hamro Patro" in `checks`.
   Gandaki has no calendar rows.
3. **Rotation.** Else by weekday of the post date:

   | Day | Type | What it is |
   | --- | --- | --- |
   | Sun | `myth_fact` | 1–2 common local myths and the facts |
   | Mon | `tips` | 3–5 practical, seasonal tips |
   | Tue | `did_you_know` | one striking number with its source |
   | Wed | `research` | a study or guideline published in the last 12 months, in plain Nepali, with "what it means for you" |
   | Thu | `spotlight` | one of the clinic's own services (from its services file), what to expect, how to book |
   | Fri | `info` | general knowledge: how an organ works, what a test measures, when to see a doctor |
   | Sat | `tips` | a second tips day, different topic from Monday |

   Gandaki: rotation only, general family health and "when to see a specialist"; visiting-doctor announcements come with the doctor videos.
4. **No repeats.** Read the clinic's posters of the last 90 days (`topic`, `headline`) and pick a different topic. Follow the season (winter: cold, dry skin, heavy food; monsoon: water-borne illness, fungal skin, dengue; festivals).

## 2. Research and write

- Topic field per clinic: APL = lab tests, screening, infections, prevention (lab only: no doctors, no consultations, no prices unless confirmed).
  Kesar = skin, hair, laser, beauty (English for medical/treatment terms; results vary; no before/after).
  Pokhara Gastro = stomach, gut, liver, pancreas, endoscopy (Dr. Shankar Baral). Gandaki = general family health.
- **Search before writing** for `did_you_know`, `research`, `myth_fact` and any number: use WHO, CDC, NHS, AAD, AASLD, WGO, Nepal DoHS/NHRC, peer-reviewed journals. Put the source in `source` (short) and `sources` (full, with link).
- **Never:** medicine names or doses (Nepal Medical Council directive, April 2026), cure promises, "normal values", prices or offers the clinic hasn't confirmed, invented statistics, fear-mongering. Every poster ends with the clinic's call to action and the disclaimer (the template adds them).
- **Nepali**, short: headline ≤ 9 words with one `[highlight]`; points ≤ 12 words each; 3–5 points. Use each clinic's spellings (ग्याष्ट्रो, इन्डोस्कोपी, केशर मेडिस्पा).
- Captions: Facebook (hook line, 3–5 lines with emoji bullets, address, phones, hours, disclaimer), Instagram (shorter), TikTok (≤ 150 characters), hashtags (4–7, the clinic's fixed tags from `themes.json`).
- `checks`: anything an admin must confirm (a test the clinic may not offer, a lunar date, a claim to OK with the doctor).

## 3. Render, check, upload, record

```bash
cd ~/filmcraft-studio && npm install --silent && python3 posters/render.py work/briefs.json --out work/out
```
- The renderer prints the text scale. Below 0.75 means too much text: shorten and re-render.
- **Look at every feed PNG** (Read the file) before uploading: text fits, highlight sits on the right words, nothing overlaps.
- Copy the PNGs to `/home/claude/upload/` and upload with Google Drive `create_file`
  (`base64Content = "sha256:<hex>:/home/claude/upload/<file>"`, `contentMimeType = image/png`, `disableConversionToGoogleType = true`)
  into the clinic's Posters folder:
  APL `1B4CA7v0uAre_xNjuUn1vpIfxByVqs5b6` · Gandaki `1Bi7R1Qolu2o-GFKSAAC2zgyv5oknJJ9l` · Kesar `1OkIqHzyVYytvgyQrr2dvha5r68VTws8A` · Pokhara Gastro `10VFonqqv5KeLraWoZYSEc0KjL_-InrCy`.
- Insert (or update the planned draft) in `posters` (Supabase project `jwxrohqrbskfvfswzqpw`):
  `client_id, post_date, poster_type, occasion, topic (English, short), headline, status = 'in_review', feed/story_drive_file_id, feed/story_file_name,
  caption_facebook, caption_instagram, caption_tiktok, hashtags, sources, checks, calendar_id, brief (the JSON brief)`.
  Unique key: (client_id, post_date, poster_type). Then set `content_calendar.poster_id` for an event poster.
- Never overwrite a poster an admin already approved, scheduled or posted.

## Files

- `themes.json` — colours, fonts, logo, phones, address, hours, disclaimer, rules per clinic
- `render.py` — brief JSON → PNGs (Chrome via Playwright; Mukta / Noto Sans Devanagari + Poppins from `fonts/`)
- `brand/<Client>/logo.*` — logos from the video templates
- `examples/` — sample briefs (1 Dec 2026: World AIDS Day, fatty-liver myths, winter showers, winter care for elders)
