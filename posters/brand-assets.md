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

**The cloud poster engine cannot reach `E:\` at all.** That is the real reason
it kept generating stand-ins: the photographs existed but were somewhere it
could not look. Anything it should be able to use is copied, downscaled, into
the repo — `posters/examples/people/` (cut-outs), `examples/bleed/` (premises
and portraits) and `examples/spots/` (3D objects). When a clinic sends
something new, put it in the template folder *and* in the repo, or the engine
will carry on inventing.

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

## APL — a pathology lab: no doctor, and that is correct

`_APL-Template/brand/assets/img/`

| file | what it is | use it for |
| --- | --- | --- |
| `APL-Raw-Sources/IMG_8178–8180.JPG` | Annapurna City Clinic frontage and signage | bleed photo |
| `APL-Raw-Sources/IMG_8175–8177.JPG` | the lab's own signboards, close | bleed, end card |
| `APL-Raw-Sources/IMG_8210–8217.JPG` | the reception counter with a staff member, several with a namaste | "Inside APL", a welcoming bleed. They are upright: they carry EXIF rotation, and it was the indexing tool that ignored it, not the camera. |
| `APL-Raw-Sources/IMG_8162–8174.JPG` | wall charts: test rate lists, blood-collection tube chart, sample-type table, body diagram | reference for what the lab actually offers; too dense to put on a poster |
| `emblem.png`, `logo-3x.png`, `logo-full-3x.png`, `source/*` | logo lockups | already in `themes.json` |

APL is a **pathology lab**, not a clinic: blood, stool and urine samples, run by
lab technicians. There is no doctor and there should not be one on its posters —
a white-coated doctor would misrepresent what the place is.

What is missing is **the lab staff at work**: a technician at the bench, a
sample being drawn, an analyser running. Those are the pictures a path lab's
posters actually want, and none exist. Ask APL for them. Until then APL posters
lead with the test itself (the 3D spots in `examples/spots/` are built for
exactly this) or with the premises, and any generated person must never be
captioned or implied to be APL staff.

## Kesar Medispa — premises and before/after, no doctor portrait

`_Kesar-Template/brand/assets/img/`

| file | what it is | use it for |
| --- | --- | --- |
| `Kesar-Raw-Sources/storefront-01…04.jpg`, `IMG_8830–8833.JPG` | the storefront and signboard in daylight | bleed photo |
| `Kesar-Raw-Sources/IMG_8824–8829.JPG` | reception desk, waiting area, corridor | "Inside Kesar", calm backgrounds |
| `Hair_Transplant/IMG_*.JPG` | **real patients, before and after** | ⚠ identifiable people undergoing treatment. Written consent from each patient before any poster or film use — no exceptions, and no cropping that still identifies them. |
| `Kesar-Raw-Sources/IMG_8821–8823.JPG` | framed posters hanging in the clinic (Botox, dentistry) | **someone else's artwork on a wall** — never reuse as our imagery |
| `emblem.png`, `logo-3x.png`, `logo-full-3x.png`, `source/*` | logo lockups | already in `themes.json` |

**Dr. Surendra Sapkota has no still portrait** — he exists only in the films we
cut. A frame from `2026-11-22_08_basic-skincare-dr-sapkota` is kept as
`examples/bleed/kesar-dr-sapkota.jpg`: seated, grey jacket, speaking to camera,
warm clinic interior behind him. It is a **bleed photograph, not a cut-out** —
he is sitting in a real room, so separating him from it would look worse than
keeping it. Pick a fresh frame from a later film when the clothes date.

## Gandaki Health Care — a logo, and no face on any general poster

`_Gandaki-Template/brand/assets/img/` holds `emblem.png` and `logo-3x.png` and
nothing else.

Gandaki hosts **several visiting specialists**, so no one doctor is the face of
the clinic. **Never put a doctor on a general Gandaki poster** — showing one
implies they are in that day, which is the clinic's whole offer and the one
thing not to get wrong. A doctor appears only on a poster that is *about that
doctor's visit*, with their own portrait and their own dates.

Everything else Gandaki needs — the building, reception — has to be asked for.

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
