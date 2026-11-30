# Poster engine v3 — the agency format

v3 matches the posters the clinics' own designers publish: a light branded page, a
cut-out photo or 3D render as the hero, panels of flat icons with short Nepali
labels, a brand footer bar and a services strip. v1/v2 (dark card posters) stay in
`render_v1.py` / `render.py` and are no longer used for new work.

    python3 posters/render3.py briefs.json --out out --sheet contact.jpg

## 1. Layout archetypes
Pick by what the content is, not by clinic. Each clinic has a default in
`themes.json → <client>.v3.archetype`.

| archetype | shape | use for |
| --- | --- | --- |
| `infographic` | title, hero, 4 icon panels in 2×2, red "when to see a doctor" strip | a condition explained whole: symptoms / causes / do / don't (Pokhara Gastro's house format) |
| `checklist` | title, big 3D hero, tick list, red CTA | one test or one service (APL's house format) |
| `beauty` | title left, tall portrait right, 2 panels, gold tagline band | skin and hair topics (Kesar's house format) |
| `announcement` | big headline, portrait, one info box (times, offer) | a doctor's OPD hours, a camp, an offer |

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
- `icon`: a name from `posters/icons.py` (57 of them). It is also the fallback
  medallion shown until the hero art arrives, so always set it.

## 3. Art — Claude directs, Nano Banana draws
Google's API is not reachable from the cloud session, so generation runs on the PC
(`_tools/ai_worker.py`, key from `sync.env` or `~/.flow-mcp/gemini-key`).

1. Claude writes the prompt and queues it:
   `insert into asset_jobs (client_id, kind, purpose, prompt, style, aspect, model, poster_id)`
   with `kind='image'`, `purpose='poster_hero'`, `model='gemini-2.5-flash-image'`,
   `aspect` `3:4` for a person, `1:1` for an object.
2. The worker generates and saves to `_assets/<Client>/Assets/<job id>.png`
   (or the Drive library when it is mounted).
3. Claude cuts the subject out — `python3 posters/cutout.py in.png out.png` — which
   flood-fills the white from the border, so white inside the subject survives.
4. The cut-out path goes in `hero.art` and the poster is rendered.

**Prompt recipe.** One subject, one sentence of action, then the fixed tail:

> …, waist-up, three-quarter view, soft natural daylight from the left, photorealistic
> editorial health photography, sharp focus, **pure white seamless background with no
> shadow on the background, no text, no logos, no medicine, no props.**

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

## 5. Where the files go
Feed 1080×1350 and story 1080×1920 per poster, into `out/<Client>/`. Upload to
Drive when it is mounted, and always to Supabase Storage (`media` bucket) via
`_tools/media_sync.py`, because the app shows the Storage URL.
