# Poster engine v3 — the agency format

v3 matches the posters the clinics' own designers publish: a light branded page, a
cut-out photo or 3D render as the hero, panels of flat icons with short Nepali
labels, a brand footer bar and a services strip. v1/v2 (dark card posters) stay in
`render_v1.py` / `render.py` and are no longer used for new work.

    python3 posters/render3.py briefs.json --out out --sheet contact.jpg

## 0. What makes a poster look finished

Judged against the clinics' real work, a cut-out floating on a white page reads as
a template. Theirs do four things that matter more than anything else in this file:

1. **The hero photograph bleeds off the top and side edges** and keeps its own
   environment (a wintry blur, a clinic interior). It is not a cut-out on white.
   Set `bleed: {art: "..."}` and the words move to the left column automatically.
2. **Panel cells hold photographs of the actual thing** — flaky skin, redness,
   cracked skin — filling the cell edge to edge. Mark the item `"photo": true`.
   **Never mix a rendered object and a line icon inside one panel.** A thin
   outline next to a glossy 3D render looks like a missing asset, and that one
   inconsistency undoes the whole poster. Either every cell in the panel has an
   `img`, or none does. `posters/examples/spots/` now covers the abstract ideas
   too — tick, cross, shield, clock, sleep, no-smoking, cold wind, snowflake —
   so there is rarely a reason to fall back to an icon.
3. **Density.** Theirs carry twelve to fifteen items across three bands: causes,
   signs, a wide tips strip, and one "when to see a doctor" line. Four cells and a
   lot of white space reads as unfinished, whatever the art is.
4. **Brand furniture**: a gold rule under the headline and the gold sweep band
   (`band: {en, ne}`) near the foot.

A cut-out hero (`hero`) still suits a 3D object — a tube, a blood sample, a plate
of food. For a person, use `bleed`.

## 1. Layout archetypes
Pick by what the content is, not by clinic. Each clinic has a default in
`themes.json → <client>.v3.archetype`.

| archetype | shape | use for |
| --- | --- | --- |
| `infographic` | title, hero, 4 icon panels in 2×2, red "when to see a doctor" strip | a condition explained whole: symptoms / causes / do / don't (Pokhara Gastro's house format) |
| `checklist` | title, big 3D hero, tick list, red CTA | one test or one service (APL's house format) |
| `beauty` | title left under the logo, photograph bleeding top right, causes grid + photo-swatch grid, tips strip, one-line doctor note, gold band | skin and hair topics (Kesar's house format) |
| `announcement` | big headline, portrait, one info box (times, offer) | a doctor's OPD hours, a camp, an offer |

### 0b. It is read on a phone, at about a third of the size

A 1080 px poster is about 400 px wide in a Facebook or Instagram feed. Everything
on it is shown at roughly **0.37x**. A 20 px label is 7 px on the phone: present,
unreadable, and the reason the first posters looked like icons with captions.

- Nothing readable is set below **24 px**, and body labels sit at **31-36 px**
  (11-13 px on the phone). The headline is 76 px, the phone number 30 px.
- `render3.py` will not scale a page below **0.88**. Past that it prints
  **"TOO MUCH CONTENT - drop a point"** and the brief has to lose something.
  Never answer that warning by shrinking the type: drop a cell.
- Therefore **two panels of two, or one of three** is the working budget for a
  feed poster that also carries an alert and a band. Four cells of four is a
  v2 habit and does not fit at a readable size.
- The services strip shows **four** services, not six.
- The fit runs only after `document.fonts.ready` and every image has decoded.
  Measuring before the Devanagari webfonts load fits the page against the wrong
  metrics, which is how the address and phone ended up below the page edge.

## 2. The brief
```json
{ "client":"Pokhara-Gastro", "date":"2026-12-03", "type":"infographic", "slug":"constipation",
  "title_ne":"[कब्जियत]", "title_en":"(Constipation)", "subtitle_ne":"दिसा राम्रोसँग नहुनु",
  "banner_ne":"सामान्य समस्या मात्रै नहुन सक्छ !",
  "icon":"colon",
  "hero":{"prompt":"…","art":"work/art/<job id>.png"},
  "panels":[{"title":"यसका लक्षणहरू","tone":"blue","cols":3,
             "items":[{"icon":"toilet","label":"दिसा गर्न गाह्रो हुने"}]}],
  "alert":{"title":"कहिले डाक्टरसँग परामर्श लिने ?","items":[{"icon":"blood","label":"रगत आउँदा"}]},
  "cta_ne":"…", "source":"AGA · NIDDK" }
```
- `[square brackets]` in `title_ne` become the coloured chip. One chip per title.
- `tone`: `blue` (neutral), `green` (do), `red` (don't / warning), `gold` (highlight).
- `cols`: 3 reads best; 4 only for short labels; 2 for the `beauty` archetype.
- Labels: 2–5 Nepali words. Anything longer belongs in the caption, not the poster.
- Every cell takes `img` — a cut-out 3D render — and that is what the clinics' own
  posters use. `icon` (a name from `posters/icons.py`) is the fallback for a cell
  with no picture yet; set it on the brief too, because it is the medallion shown
  in the hero zone until the hero art arrives.
- A poster with no `img` anywhere reads as a generic template. Generate the spots.

## 3. Art — the clinic's own photographs first, Flow only for the rest

**Read `posters/brand-assets.md` before writing a single art prompt.** The four
clinics have 72 photographs of their own doctors, buildings, signboards and
reception areas sitting in their template folders. For a long time the engine
generated stand-ins while Dr. Shankar Baral's portrait sat unused two folders
away. That is the first thing to check, every run:

1. Is the subject in `posters/brand-assets.md`? Use it.
2. Is there a ready cut-out in `posters/examples/people/` or `examples/spots/`?
   Use it.
3. Only then write a prompt — and only for what genuinely cannot be
   photographed: a symptom scene, a 3D object, a patient who must not be a real
   person.

A real doctor on their own clinic's poster is worth more than any render, and
the clinic recognises their own front door. Never put a generated doctor on a
Pokhara Gastro poster.

### 3b. Generating what is left — Nano Banana through Flow

**Google Flow is the art route, not the Gemini API.** Image generation on the Gemini
API has no free tier at all — a free-tier key answers `limit: 0` for
`gemini-2.5-flash-image` and every job 429s — while Flow makes images with Nano
Banana Pro at **0 credits** on the user's existing Google plan, and with a newer
model than the API offers. Flow runs in a Chrome window on the PC, through the
`flow` MCP, so it needs that window signed in with a project open.

1. `flow_status` — confirm signed in; `flow_new_project` if none is open.
2. `flow_generate` with `type: "image"`, `model: "Nano Banana Pro"`,
   `aspect_ratio` `3:4` for a person or `1:1` for an object,
   `download_quality: "upscaled"` (free 2K). Images cost 0 credits; **video does
   cost credits**, so never queue video without saying the total first.
3. Images land in `E:\FilmCraft\_flow-out\<project>\scene-NN.jpeg`. Stage them
   into the session, then `python3 posters/cutout.py raw.jpeg work/art/x.png`.
4. Put the cut-out path in the brief's `hero.art` and render.
5. Record it: an `asset_jobs` row with `provider = 'google-flow'`, `status
   'approved'`, the prompt, and `result_meta.credits = 0`; set the poster's
   `hero_job_id` and `art_prompt`.

**Prompt recipe.** Ask for a *catalogue cut-out*, and never name furniture — a
prompt that says "sitting on a sofa" and "pure white background" in the same breath
returns a sofa, and the cut-out then keeps a grey rectangle:

> Studio cut-out portrait of …, waist-up, static locked-off camera at eye level.
> **They stand alone against a completely empty solid pure white background, like a
> catalogue cut-out: no furniture, no floor line, no wall, no shadow anywhere on the
> background, nothing behind them at all.** Even soft daylight. Photorealistic
> documentary health photography. No text, no logos, no medicine.

For an object, the same tail plus "no shadow under them, no reflection, no surface,
no table, no gradient".

**Spot images.** Each panel cell wants its own small object (shower head, soap,
moisturiser jar, lip balm, liver, scale, DNA, endoscope…). `flow_agent_images`
makes up to 50 in one parallel batch at 0 credits — far faster than `flow_generate`,
which paces one per minute. Use the same tail as the hero: *"floating on a completely
empty pure white background with absolutely no shadow and no surface"*. Cut them out
with `fade=False` (an object is not cropped by the frame). The set in
`posters/examples/spots/` is reusable — check it before generating anything new.

**Cut-out thresholds** that worked: people 238, beauty portraits 232, 3D objects on a
soft grey sweep 224. Check the result over a coloured background before using it —
a halo or a grey rectangle means the threshold is too high or the prompt let a wall
in. `cutout.py` also fades the bottom when the subject is cropped by the frame, so
it does not end in a hard horizontal line.

Per clinic (`themes.json → v3.art_style`):
- **Pokhara Gastro** — a Nepali person, warm documentary photo, natural daylight.
- **APL** — photoreal 3D medical render (tube, heart, bone, glucometer), glossy studio light.
- **Kesar** — clean beauty photography, South Asian woman, soft even light.
- **Gandaki** — a Nepali person or family, documentary, often an older patient.

Never: a real doctor's face, a named medicine or pack, a before/after pair, a logo,
any text in the image, a child's face.

## 4. Claude judges every poster
Open each rendered feed PNG and score it. Anything that fails is fixed and
re-rendered before it reaches the app; it is never shipped "to be fixed later".

| # | check | fails when |
| --- | --- | --- |
| 1 | **Fits** | the reported text scale is below 0.78, or any text touches an edge |
| 2 | **Hierarchy** | the headline is not the first thing read, or two elements compete |
| 3 | **Brand** | a colour outside the clinic's `v3` palette, the wrong logo, the wrong tagline |
| 4 | **Nepali** | broken conjuncts, a wrong spelling (इन्डोस्कोपी, कोलोनोस्कोपी, ग्याष्ट्रो), English where Nepali belongs |
| 5 | **Art** | a cut-out halo or a grey fringe, a cropped limb, an uncanny face, a background that is not clean |
| 6 | **Density** | more than 14 cells, or a label over 5 words |
| 7 | **Truth** | a claim without a source, a number that the cited source does not carry |
| 8 | **Rules** | a medicine name or dose (NMC, April 2026), a cure promise, a real person without consent |
| 9 | **Contact** | phone, address and services strip all present and correct for that clinic |
| 10 | **Consistency** | put beside the other three clinics' posters of the same week, it looks like one studio made them |

`--sheet contact.jpg` builds the contact sheet used for check 10.

Not every clinic ends the same way: Kesar's posters finish on the gold band with a
single address line, so `themes.json → Kesar-Medispa.v3.services_strip` is false.
APL and Pokhara Gastro keep their services strip. A brief can override with
`"services": false`.

**Two layout traps the renderer already handles, worth knowing about.**
`transform: scale()` shrinks the picture but not the layout box, so a scaled page
used to push its own footer off the canvas — the poster rendered with no phone
number. And scaling below about 0.9 pulls everything toward the centre, leaving
indented white margins that read as a broken template. So the fit script takes the
room out of the hero's overlap with the panels first (up to 46% of the hero's
height, the way the clinics' own posters stack a person behind a card), and only
scales after that. A poster still below 0.9 has too much content: cut a cell or a
line rather than letting it shrink.

## 5. Where the files go
Feed 1080×1350 and story 1080×1920 per poster, into `out/<Client>/`. Upload to
Drive when it is mounted, and always to Supabase Storage (`media` bucket) via
`_tools/media_sync.py`, because the app shows the Storage URL.
