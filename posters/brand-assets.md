# The clinics' own photographs — look here before generating anything

Every clinic's real imagery lives in its template's brand folder on the studio
PC:

```
E:\FilmCraft\_<Clinic>-Template\brand\assets\img\
```

72 photographs were sitting there while the poster engine drew AI stand-ins.
**Check this index first.** A real doctor, a real signboard and a real reception
desk beat anything Flow can invent, and the clinics recognise their own
premises. Generate only what is genuinely not here: a symptom scene, a 3D
object, a patient who must not be a real person.

Cut-outs that are ready to drop into a brief live in `posters/examples/people/`
and `posters/examples/spots/`.

---

## Pokhara Gastro — the best-supplied clinic

`_PokharaGastro-Template/brand/assets/img/`

| file | what it is | use it for |
| --- | --- | --- |
| `doctor_potrait.JPG` | **Dr. Shankar Baral**, white coat, arms crossed, on white | hero cut-out — ready as `examples/people/dr-shankar-baral.png` |
| `Raw_Sources/3997ac37-….jpg` | **Dr. Shankar Baral**, grey suit, hands clasped, on white | hero cut-out — ready as `examples/people/dr-shankar-baral-suit.png` |
| `building.jpg`, `clinic_building.jpg` | the clinic building from the street | bleed photo on "Inside", "what to expect", location posters |
| `IMG_4877.JPG` | the illuminated signboard, close | bleed, or an end card |
| `IMG_4836.JPG` | the wall plaque in reception | texture, "Inside" posters |
| `clinic_location.jpg`, `IMG_8809.jpg` | the location map graphic | directions posters — already finished artwork, do not redraw |
| `Raw_Sources/20B57829-….png` | the clinic's own "Know Your Doctor" card | reference for the house look; **do not reuse the artwork itself** |
| `Raw_Sources/F345F2FD-….JPG` | a printed standee with Dr. Baral | reference only |
| `LOGO.PNG`, `clinic_logo.jpg`, `logo.JPG` | logo lockups | the brand mark is already in `themes.json` |

**Dr. Baral is the face of this clinic. Never put a generated doctor on a
Pokhara Gastro poster.**

## APL — premises and charts, no doctor

`_APL-Template/brand/assets/img/`

| file | what it is | use it for |
| --- | --- | --- |
| `APL-Raw-Sources/IMG_8178–8180.JPG` | Annapurna City Clinic frontage and signage | bleed photo |
| `APL-Raw-Sources/IMG_8175–8177.JPG` | the lab's own signboards, close | bleed, end card |
| `APL-Raw-Sources/IMG_8210–8217.JPG` | reception desk with a staff member | "Inside APL" — **shot sideways, rotate 90° before use** |
| `APL-Raw-Sources/IMG_8162–8174.JPG` | wall charts: test rate lists, blood-collection tube chart, sample-type table, body diagram | reference for what the lab actually offers; too dense to put on a poster |
| `emblem.png`, `logo-3x.png`, `logo-full-3x.png`, `source/*` | logo lockups | already in `themes.json` |

**No doctor or technician portrait exists.** Ask APL for one. Until then a
person on an APL poster has to be generated, and must never be captioned or
implied to be APL staff.

## Kesar Medispa — premises and before/after, no doctor portrait

`_Kesar-Template/brand/assets/img/`

| file | what it is | use it for |
| --- | --- | --- |
| `Kesar-Raw-Sources/storefront-01…04.jpg`, `IMG_8830–8833.JPG` | the storefront and signboard in daylight | bleed photo |
| `Kesar-Raw-Sources/IMG_8824–8829.JPG` | reception desk, waiting area, corridor | "Inside Kesar", calm backgrounds |
| `Hair_Transplant/IMG_*.JPG` | **real patients, before and after** | ⚠ identifiable people undergoing treatment. Written consent from each patient before any poster or film use — no exceptions, and no cropping that still identifies them. |
| `Kesar-Raw-Sources/IMG_8821–8823.JPG` | framed posters hanging in the clinic (Botox, dentistry) | **someone else's artwork on a wall** — never reuse as our imagery |
| `emblem.png`, `logo-3x.png`, `logo-full-3x.png`, `source/*` | logo lockups | already in `themes.json` |

Dr. Surendra Sapkota appears in the clinic's video takes but there is no still
portrait here. Ask for one.

## Gandaki Health Care — nothing but a logo

`_Gandaki-Template/brand/assets/img/` holds `emblem.png` and `logo-3x.png` and
nothing else. Gandaki's posters can only use generated art until the clinic
supplies photographs. **Ask for: the building, reception, and a portrait of
each visiting specialist.** Its visiting-doctor posters are the ones that most
need a real face.

---

## Rules

1. **Look here before writing an art prompt.** If the clinic has it, use it.
2. **A real person only ever appears on their own clinic's material**, and only
   for something that clinic has approved. Never move a face between clinics.
3. **Before/after photographs need the patient's written consent**, held by the
   clinic, every time.
4. Photographs of other people's artwork hanging in a clinic are not ours.
5. New cut-outs go to `posters/examples/people/` with a line in its README, so
   the next run finds them without being told.
