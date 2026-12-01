#!/usr/bin/env python3
"""FilmCraft poster engine v3 - the agency look.

Light background, cut-out hero photo or 3D render from Google AI Studio (Nano
Banana), panels of flat icons with short Nepali labels, brand footer bar and a
services strip: the format the clinics' own designers use.

  python3 posters/render3.py briefs.json --out out            # feed + story
  python3 posters/render3.py briefs.json --out out --sizes feed
  python3 posters/render3.py briefs.json --out out --sheet contact.jpg

A brief (one object per poster):
  client, date, type, slug
  title_ne           big headline; put the highlighted words in [brackets]
  title_en           optional small line under it, e.g. "(Constipation)"
  subtitle_ne        one line under the title
  banner_ne          the red/blue punch line under the title (optional)
  hero   {art: path|url, prompt: "...", kind: person|object}
  panels [{title, tone: blue|green|red|gold, cols, items:[{icon, label, note}]}]
  alert  {title, items:[{icon,label}]}      wide panel at the bottom (optional)
  stat   {value, label}                     big number block (optional)
  cta_ne, source
"""
import argparse, base64, json, math, os, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from icons import icon, ICONS            # noqa: E402

SIZES = {"feed": (1080, 1350), "story": (1080, 1920)}


# ---------------------------------------------------------------- helpers
def b64(path: Path) -> str:
    mt = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
          ".webp": "image/webp", ".svg": "image/svg+xml",
          ".woff2": "font/woff2", ".ttf": "font/ttf"}[path.suffix.lower()]
    return f"data:{mt};base64," + base64.b64encode(path.read_bytes()).decode()


def font_face(name, file, weight):
    p = HERE / "fonts" / file
    if not p.exists(): return ""
    return (f"@font-face{{font-family:'{name}';src:url('{b64(p)}') format('"
            f"{'woff2' if p.suffix=='.woff2' else 'truetype'}');font-weight:{weight};font-display:block}}")


FONTS = "".join([
    font_face("Mukta", "mukta-devanagari-500-normal.woff2", 500),
    font_face("Mukta", "mukta-devanagari-600-normal.woff2", 600),
    font_face("Mukta", "mukta-devanagari-700-normal.woff2", 700),
    font_face("Mukta", "mukta-devanagari-800-normal.woff2", 800),
    font_face("MuktaL", "mukta-latin-500-normal.woff2", 500),
    font_face("MuktaL", "mukta-latin-700-normal.woff2", 700),
    font_face("MuktaL", "mukta-latin-800-normal.woff2", 800),
    font_face("Poppins", "poppins-latin-600-normal.woff2", 600),
    font_face("Poppins", "poppins-latin-700-normal.woff2", 700),
    font_face("Poppins", "poppins-latin-800-normal.woff2", 800),
    font_face("Deva", "deva700.ttf", 700),
    font_face("Deva", "deva800.ttf", 800),
])


def esc(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


def hi(text, cls="hl"):
    """[bracketed] words become highlighted chips."""
    out, i = [], 0
    for m in re.finditer(r"\[([^\]]+)\]", str(text)):
        out.append(esc(text[i:m.start()]))
        out.append(f'<span class="{cls}">{esc(m.group(1))}</span>')
        i = m.end()
    out.append(esc(text[i:]))
    return "".join(out)


def art_src(a, base: Path):
    """A brief's image: a local path, a data URI or an http(s) URL."""
    if not a: return None
    if isinstance(a, dict): a = a.get("art") or a.get("src")
    if not a: return None
    if str(a).startswith(("data:", "http://", "https://")): return a
    p = Path(a)
    if not p.is_absolute(): p = base / p
    return b64(p) if p.exists() else None


# ---------------------------------------------------------------- backgrounds
def wash(kind, t, w, h):
    """The faint pattern behind everything, per clinic."""
    b2 = t["brand2"]
    if kind == "mountain":
        return (f'<svg class="wash" viewBox="0 0 {w} {h}" preserveAspectRatio="none">'
                f'<path d="M0 {h*0.80:.0f} L{w*0.18:.0f} {h*0.70:.0f} L{w*0.30:.0f} {h*0.76:.0f} '
                f'L{w*0.48:.0f} {h*0.655:.0f} L{w*0.64:.0f} {h*0.75:.0f} L{w*0.80:.0f} {h*0.69:.0f} '
                f'L{w} {h*0.78:.0f} L{w} {h} L0 {h} Z" fill="{b2}" opacity=".10"/>'
                f'<path d="M0 {h*0.86:.0f} L{w*0.24:.0f} {h*0.78:.0f} L{w*0.42:.0f} {h*0.84:.0f} '
                f'L{w*0.62:.0f} {h*0.755:.0f} L{w*0.82:.0f} {h*0.83:.0f} L{w} {h*0.80:.0f} '
                f'L{w} {h} L0 {h} Z" fill="{b2}" opacity=".08"/></svg>')
    if kind == "pulse":
        y = h * 0.5
        return (f'<svg class="wash" viewBox="0 0 {w} {h}" preserveAspectRatio="none">'
                f'<path d="M0 {y:.0f} H{w*0.30:.0f} l{w*0.03:.0f} -{h*0.05:.0f} l{w*0.03:.0f} {h*0.10:.0f} '
                f'l{w*0.03:.0f} -{h*0.07:.0f} l{w*0.02:.0f} {h*0.02:.0f} H{w}" fill="none" '
                f'stroke="{b2}" stroke-width="6" opacity=".13"/></svg>')
    if kind == "petal":
        c = []
        for i, (cx, cy, r, o) in enumerate([(0.86, 0.10, 0.26, .10), (0.08, 0.34, 0.18, .08),
                                            (0.92, 0.62, 0.20, .07), (0.14, 0.88, 0.24, .08)]):
            c.append(f'<circle cx="{w*cx:.0f}" cy="{h*cy:.0f}" r="{w*r:.0f}" fill="{b2}" opacity="{o}"/>')
        return f'<svg class="wash" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{"".join(c)}</svg>'
    # grid
    return (f'<svg class="wash" viewBox="0 0 {w} {h}" preserveAspectRatio="none">'
            f'<defs><pattern id="g" width="54" height="54" patternUnits="userSpaceOnUse">'
            f'<path d="M54 0H0v54" fill="none" stroke="{b2}" stroke-width="1" opacity=".16"/></pattern></defs>'
            f'<rect width="{w}" height="{h}" fill="url(#g)"/>'
            f'<circle cx="{w*0.9:.0f}" cy="{h*0.12:.0f}" r="{w*0.22:.0f}" fill="{b2}" opacity=".07"/></svg>')


# ---------------------------------------------------------------- blocks
def logo_block(t, base: Path, theme):
    """The logo already carries the clinic's name, so only the tagline goes beside it."""
    src = art_src(t.get("logo") or theme.get("logo"), HERE)   # brand assets live beside this file
    img = f'<img class="logo" src="{src}" alt=""/>' if src else ""
    name = "" if t.get("logo_has_name") and src else f'<b>{esc(theme.get("name_en",""))}</b>'
    tag = f'<i>{esc(t.get("tagline_en",""))}</i>' if t.get("tagline_en") else ""
    side = f'<div class="bname">{name}{tag}</div>' if (name or tag) else ""
    return f'<div class="brandrow">{img}{side}</div>'


def cell_art(it, base: Path, t):
    """A rendered object beats a line icon: the clinics' own posters use pictures."""
    src = art_src(it.get("img"), base)
    if src:
        return f'<span class="cim"><img src="{src}" alt=""/></span>'
    return f'<span class="icw">{icon(it.get("icon", "check"))}</span>'


def panel_block(p, t, base: Path = None):
    base = base or HERE
    tone = {"blue": t["pill_bg"], "green": t["good"], "red": t["hot"], "gold": t["gold"]}.get(p.get("tone", "blue"), t["pill_bg"])
    ink = t["badge_ink"] if p.get("tone") == "gold" else "#fff"
    cols = p.get("cols") or min(4, max(1, len(p.get("items", []))))
    items = []
    for it in p.get("items", []):
        ic = cell_art(it, base, t)
        note = f'<small>{esc(it["note"])}</small>' if it.get("note") else ""
        cls = "cell photo" if it.get("photo") else "cell"
        items.append(f'<div class="{cls}">{ic}'
                     f'<span class="lbl">{esc(it.get("label",""))}</span>{note}</div>')
    return (f'<section class="panel"><h3 class="pill" style="background:{tone};color:{ink}">'
            f'{esc(p.get("title",""))}</h3>'
            f'<div class="cells" style="grid-template-columns:repeat({cols},1fr)">{"".join(items)}</div></section>')


def list_block(p, t, base: Path = None):
    """A tick list, the way APL's posters read."""
    base = base or HERE
    rows = []
    for it in p.get("items", []):
        src = art_src(it.get("img"), base)
        mark = (f'<span class="lim"><img src="{src}" alt=""/></span>' if src
                else f'<span class="tick">{icon(it.get("icon","check"))}</span>')
        rows.append(f'<li>{mark}<span>{hi(it.get("label",""))}</span></li>')
    head = (f'<h3 class="pill" style="background:{t["pill_bg"]};color:#fff">{esc(p["title"])}</h3>'
            if p.get("title") else "")
    return f'<section class="panel list">{head}<ul>{"".join(rows)}</ul></section>'


def strip_block(p, t, base: Path = None):
    """One wide row of small items under a centred pill, like the tips band."""
    base = base or HERE
    cells = []
    for it in p.get("items", []):
        src = art_src(it.get("img"), base)
        mark = (f'<span class="sim"><img src="{src}" alt=""/></span>' if src
                else f'<span class="icw">{icon(it.get("icon","check"))}</span>')
        cells.append(f'<div class="scell">{mark}<span>{esc(it.get("label",""))}</span></div>')
    head = (f'<h3 class="pill mid" style="background:{t["pill_bg"]};color:#fff">{esc(p["title"])}</h3>'
            if p.get("title") else "")
    return f'<section class="strip">{head}<div class="scells">{"".join(cells)}</div></section>'


def band_block(b, t):
    """The gold sweep near the foot, with the clinic's line in it."""
    return (f'<div class="band"><b>{esc(b.get("en",""))}</b>'
            f'<span>{esc(b.get("ne",""))}</span></div>')


def alert_block(a, t, base: Path = None):
    base = base or HERE
    def one(it):
        src = art_src(it.get("img"), base)
        mark = (f'<span class="aim"><img src="{src}" alt=""/></span>' if src
                else f'<span class="icw">{icon(it.get("icon","warning"))}</span>')
        return f'<div class="acell">{mark}<span>{esc(it.get("label",""))}</span></div>'
    rows = a.get("items", [])
    items = "".join(one(it) for it in rows)
    if len(rows) == 1:
        items = f'<div class="acells one">{items}</div>'
        return (f'<section class="alert"><h3 class="pill" style="background:{t["hot"]};color:#fff">'
                f'{esc(a.get("title",""))}</h3>{items}</section>')
    return (f'<section class="alert"><h3 class="pill" style="background:{t["hot"]};color:#fff">'
            f'{esc(a.get("title",""))}</h3><div class="acells">{items}</div></section>')


def services_strip(t):
    # Six service names across 1080px can only be set at a size that is 8px on
    # a phone - which is not a strip, it is a smudge. Four, bigger, in the
    # clinic's own order.
    cells = "".join(f'<div class="svc">{icon(n)}<span>{esc(l)}</span></div>'
                    for n, l in list(t.get("services", []))[:4])
    return f'<div class="services">{cells}<div class="svtag">{esc(t.get("tagline_ne",""))}</div></div>'


def footer_bar(t, theme):
    bits = [f'<span>{icon("pin")}{esc(theme.get("address_ne",""))}</span>',
            f'<span>{icon("phone")}{esc(theme.get("phone",""))} · {esc(theme.get("phone2",""))}</span>']
    if theme.get("email"): bits.append(f'<span>{icon("mail")}{esc(theme["email"])}</span>')
    return f'<div class="footbar">{"".join(bits)}</div>'


# ---------------------------------------------------------------- stylesheet
def css(t, w, h, story):
    g1, g2, g3 = t["bg"]
    base = 1 if not story else 1.04
    # The bleed photograph and the header column are measured from one pair of
    # numbers, because a clinic's logo sitting on the photograph is the single
    # thing that makes a poster look unfinished. PAD is the page padding, GUT
    # the clear gutter between picture and words; COL is what is left, and both
    # the brand mark and the headline are held inside it.
    PAD = int(40 * base)
    GUT = int(w * 0.035)
    BLEED_W = int(w * 0.47)
    BLEED_H = int(h * 0.365)
    COL = w - BLEED_W - PAD - GUT
    return f"""
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:{w}px;height:{h}px}}
body{{font-family:'Mukta','MuktaL',sans-serif;color:{t['ink']};
  background:linear-gradient(170deg,{g1} 0%,{g2} 55%,{g3} 100%);overflow:hidden;position:relative}}
.wash{{position:absolute;inset:0;width:100%;height:100%}}
.page{{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;
  padding:{44*base:.0f}px {40*base:.0f}px 0}}
/* The address and the phone number are the only part of a poster that a
   reader has to act on, so they can never be the part that falls off. The
   footer is immovable and the body yields: if a brief overruns even at the
   legibility floor, the body is clipped and the renderer says so, rather than
   quietly shipping a poster with no way to contact the clinic. */
.fit{{transform-origin:top center;flex:0 0 auto}}

/* header */
.head{{display:flex;align-items:flex-start;gap:20px;position:relative;z-index:3}}
.brandrow{{display:flex;align-items:center;gap:14px;flex:0 0 auto}}
.logo{{height:{t['logo_h']}px;width:auto;max-width:360px;object-fit:contain;object-position:left center}}
.bname{{display:flex;flex-direction:column;line-height:1.14;max-width:220px;padding-left:12px;border-left:2px solid {t['panel_line']}}}
.bname b{{font-family:'Poppins',sans-serif;font-weight:800;font-size:30px;color:{t['brand']};letter-spacing:-.2px}}
.bname i{{font-style:normal;font-size:20px;color:{t['ink2']};font-weight:600}}

.title{{flex:1;text-align:right}}
.title h1{{font-family:'Deva','Mukta',sans-serif;font-weight:800;font-size:76px;line-height:1.14;color:{t['ink']};letter-spacing:-.5px}}
.title.latin h1{{font-family:'Poppins',sans-serif;font-size:64px;line-height:1.1}}
.hl{{background:{t['badge_bg']};color:{t['badge_ink']};padding:.02em .30em;border-radius:14px;
  display:inline-block;box-shadow:0 8px 20px -10px rgba(0,0,0,.45)}}
.title .en{{font-family:'Poppins',sans-serif;font-weight:700;font-size:34px;color:{t['ink2']};margin-top:6px}}
.title .sub{{font-size:34px;font-weight:600;color:{t['ink2']};margin-top:8px;line-height:1.35}}
.banner{{display:inline-block;margin-top:14px;background:{t['hot']};color:#fff;font-weight:800;
  font-size:42px;line-height:1.25;padding:11px 28px;border-radius:999px;
  box-shadow:0 14px 28px -16px rgba(0,0,0,.6)}}

/* hero */
.heroRow{{display:flex;align-items:flex-end;gap:12px;margin:-18px -40px -10px;padding:0 18px;
  position:relative;z-index:2}}
.hero{{flex:0 0 auto}}
.hero img{{max-height:{int(h*0.40)}px;max-width:{int(w*0.58)}px;object-fit:contain;display:block;
  filter:drop-shadow(0 26px 34px rgba(10,30,70,.22))}}
/* a photograph that runs off the top and side edges, the way the clinics do it */
.bleed{{position:absolute;top:0;height:{BLEED_H}px;width:{BLEED_W}px;z-index:1;overflow:hidden}}
.bleed.right{{right:0;border-bottom-left-radius:{int(w*0.22)}px}}
.bleed.left{{left:0;border-bottom-right-radius:{int(w*0.22)}px}}
.bleed img{{width:100%;height:100%;object-fit:cover;object-position:center 22%}}
.bleed.cut{{height:{int(h*0.42)}px;overflow:visible;border-radius:0}}
.bleed.cut img{{width:100%;height:100%;object-fit:contain;object-position:bottom center;
  filter:drop-shadow(0 26px 30px rgba(10,30,70,.20))}}
.bleed.cut::after{{display:none}}
.bleed::after{{content:"";position:absolute;inset:0;
  background:linear-gradient(to left,rgba(255,255,255,0) 38%,{t['bg'][1]}cc 80%,{t['bg'][1]} 100%)}}
.bleed.left::after{{background:linear-gradient(to right,rgba(255,255,255,0) 38%,{t['bg'][1]}cc 80%,{t['bg'][1]} 100%)}}
/* with a photo bleeding into the top right, the words take the left column and
   the body starts below the picture, the way the clinics lay it out */
.hasbleed .head{{display:block;min-height:{BLEED_H - 52}px}}
.bleedcut .head{{min-height:{int(h*0.355)}px}}
.hasbleed .title{{max-width:{COL}px;margin:0;text-align:left}}
.hasbleed .brandrow{{max-width:{COL}px}}
.hasbleed .title .en,.hasbleed .title .sub{{max-width:{COL}px}}
.bleed-left .title{{margin-left:auto;text-align:right}}
.bleed-left .brandrow{{justify-content:flex-end;margin-left:auto}}
.bleed-left .rule{{margin-left:auto}}
.bleed-left .head{{text-align:right}}
.hasbleed .title h1{{font-size:56px}}
.hasbleed .title.latin h1{{font-size:50px}}
.hasbleed .brandrow{{margin-bottom:{int(h*0.035)}px}}
.hasbleed .heroRow{{display:none}}
.rule{{height:4px;width:190px;margin:12px 0 0 0;border-radius:3px;
  background:linear-gradient(90deg,{t['gold']},{t['gold']}00)}}

/* one wide row of tips */
.strip{{background:{t['panel']};border:1.5px solid {t['panel_line']};border-radius:22px;
  padding:16px 14px 13px;box-shadow:0 18px 34px -26px rgba(10,30,70,.45)}}
.pill.mid{{display:block;width:fit-content;margin:-30px auto 13px}}
.scells{{display:flex;gap:8px}}
.scell{{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}}
.scell span{{font-size:32px;font-weight:600;line-height:1.2;color:{t['ink']}}}
.sim{{height:{int(h*0.042)}px;display:flex;align-items:center;justify-content:center}}
.sim img{{max-height:100%;max-width:100%;object-fit:contain}}

/* the gold sweep with the clinic's line */
.band{{background:linear-gradient(100deg,{t['brand']},{t['brand2']});color:#fff;border-radius:999px;
  padding:13px 30px;display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap;
  border:2px solid {t['gold']};box-shadow:0 16px 30px -18px rgba(10,30,70,.6)}}
.band b{{font-family:'Poppins',sans-serif;font-style:italic;font-size:36px;font-weight:700}}
.band span{{font-size:32px;font-weight:600;opacity:.95}}

.medal{{width:{int(h*0.19)}px;height:{int(h*0.19)}px;border-radius:50%;display:flex;align-items:center;
  justify-content:center;color:{t['brand2']};background:radial-gradient(circle at 34% 30%,#fff,{t['panel_soft']});
  border:2px solid {t['panel_line']};box-shadow:0 24px 44px -26px rgba(10,30,70,.5)}}
.ic.big{{width:{int(h*0.105)}px;height:{int(h*0.105)}px}}
.spot img{{max-height:{int(h*0.26)}px;max-width:{int(w*0.44)}px;object-fit:contain;
  filter:drop-shadow(0 22px 30px rgba(10,30,70,.25))}}

/* panels */
.body{{display:flex;flex-direction:column;gap:14px;margin-top:10px;position:relative;z-index:3}}
.grid2{{display:grid;grid-template-columns:1fr 1fr;gap:14px}}
.panel{{background:{t['panel']};border:1.5px solid {t['panel_line']};border-radius:22px;
  padding:15px 14px 13px;box-shadow:0 18px 34px -26px rgba(10,30,70,.45)}}
.pill{{display:inline-block;font-weight:800;font-size:34px;line-height:1.2;padding:7px 22px;
  border-radius:999px;margin:-30px 0 12px;box-shadow:0 10px 20px -12px rgba(0,0,0,.5)}}
.cells{{display:grid;gap:9px}}
.cell{{background:{t['panel_soft']};border-radius:18px;padding:12px 9px 11px;text-align:center;
  display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:8px}}
.cells{{align-items:stretch}}
.icw{{color:{t['brand2']};display:flex;align-items:center;justify-content:center}}
.cell .icw{{height:{int(h*0.076)}px;width:100%}}
.cell .icw .ic{{width:74px;height:74px}}
.ic{{width:52px;height:52px;display:block}}
.cim{{display:flex;align-items:center;justify-content:center;width:100%;height:{int(h*0.088)}px}}
.cim img{{max-height:100%;max-width:92%;object-fit:contain;
  filter:drop-shadow(0 10px 12px rgba(10,30,70,.16))}}
/* a photographic swatch fills its cell instead of floating in it */
.cell.photo{{padding:0;overflow:hidden;background:{t['panel']}}}
.cell.photo .cim{{height:{int(h*0.125)}px;width:100%}}
.cell.photo .cim img{{width:100%;height:100%;max-width:none;object-fit:cover;filter:none}}
.cell.photo .lbl{{padding:11px 10px 13px;font-size:34px}}
.lim{{flex:0 0 auto;width:118px;height:118px;display:flex;align-items:center;justify-content:center;
  background:{t['panel_soft']};border-radius:18px}}
.lim img{{max-width:86%;max-height:86%;object-fit:contain;
  filter:drop-shadow(0 6px 8px rgba(10,30,70,.15))}}
.aim{{flex:0 0 auto;width:62px;height:62px;display:flex;align-items:center;justify-content:center}}
.aim img{{max-width:100%;max-height:100%;object-fit:contain}}
.lbl{{font-size:34px;font-weight:600;line-height:1.26;color:{t['ink']}}}
.cell small{{font-size:26px;color:{t['ink2']};font-weight:500;line-height:1.2}}
.panel.list ul{{list-style:none;display:flex;flex-direction:column;gap:11px}}
.panel.list li{{display:flex;align-items:center;gap:18px;font-size:36px;font-weight:600;line-height:1.34}}
.tick{{color:{t['good']};flex:0 0 auto}}
.tick .ic{{width:42px;height:42px}}

.alert{{background:#fff;border:1.5px solid {t['hot']}33;border-radius:22px;padding:16px 16px 14px;
  box-shadow:0 18px 34px -26px rgba(10,30,70,.45)}}
.acells{{display:flex;gap:12px}}
.acells.one .acell{{background:transparent;padding:4px 2px;font-size:34px}}
.acell{{flex:1;display:flex;align-items:center;gap:10px;background:{t['hot']}0f;border-radius:14px;
  padding:13px 14px;font-size:31px;font-weight:600;line-height:1.25}}
.acell .icw{{color:{t['hot']}}}
.acell .ic{{width:44px;height:44px}}

.stat{{display:flex;align-items:center;gap:18px;background:{t['panel_soft']};border-radius:20px;padding:14px 22px;
  border:1.5px solid {t['panel_line']}}}
.stat b{{font-family:'Poppins',sans-serif;font-size:88px;line-height:1;color:{t['hot']}}}
.stat span{{font-size:36px;font-weight:600;color:{t['ink']};line-height:1.3}}

.cta{{text-align:center;font-weight:800;font-size:38px;color:{t['hot']};margin-top:2px}}
.src{{font-size:24px;color:{t['ink2']};opacity:.85;margin-top:2px}}

/* foot */
.foot{{margin:auto -40px 0;position:relative;z-index:3;flex:0 0 auto}}
.footbar{{background:linear-gradient(90deg,{t['footer'][0]},{t['footer'][1]});color:{t['footer_ink']};
  display:flex;align-items:center;justify-content:center;gap:12px 30px;padding:14px 26px;flex-wrap:wrap}}
.footbar span{{display:flex;align-items:center;gap:10px;font-size:30px;font-weight:600;white-space:nowrap}}
.footbar .ic{{width:30px;height:30px;flex:0 0 auto}}
.services{{background:#fff;display:flex;align-items:center;gap:8px;padding:12px 26px;border-top:1px solid {t['panel_line']}}}
.svc{{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;color:{t['brand2']};text-align:center}}
.svc .ic{{width:36px;height:36px}}
.svc span{{font-family:'Poppins',sans-serif;font-size:24px;font-weight:600;color:{t['ink2']};line-height:1.14;
  max-width:100%;overflow-wrap:anywhere;hyphens:auto}}
.svtag{{flex:0 0 auto;font-weight:800;font-size:30px;color:{t['brand']};padding-left:14px;
  border-left:2px solid {t['panel_line']}}}
.disc{{background:{t['panel_soft']};color:{t['ink2']};font-size:22px;text-align:center;padding:7px 26px}}
"""


# ---------------------------------------------------------------- page
def page(b, theme, t, size, base: Path):
    w, h = SIZES[size]
    story = size == "story"
    hero = art_src(b.get("hero"), base)
    spot = art_src(b.get("spot"), base)
    latin = (t.get("headline_font") == "latin")

    title = f'<h1>{hi(b.get("title_ne") or b.get("headline") or "")}</h1>'
    if b.get("title_en"): title += f'<div class="en">{esc(b["title_en"])}</div>'
    if b.get("subtitle_ne"): title += f'<div class="sub">{esc(b["subtitle_ne"])}</div>'
    if b.get("banner_ne"): title += f'<div class="banner">{esc(b["banner_ne"])}</div>'
    if b.get("rule") or b.get("bleed"): title += '<div class="rule"></div>'

    head = (f'<header class="head">{logo_block(t, base, theme)}'
            f'<div class="title{" latin" if latin else ""}">{title}</div></header>')

    pics = ""
    bleed = art_src((b.get("bleed") or {}).get("art"), base) if isinstance(b.get("bleed"), dict) else art_src(b.get("bleed"), base)
    if bleed:
        side = "right" if t.get("hero_side") != "left" else "left"
        cut = " cut" if (isinstance(b.get("bleed"), dict) and b["bleed"].get("cut")) or b.get("bleed_cut") else ""
        pics = f'<div class="bleed {side}{cut}"><img src="{bleed}" alt=""/></div>'
    elif hero or spot:
        a = f'<div class="hero"><img src="{hero}" alt=""/></div>' if hero else ""
        c = f'<div class="hero spot"><img src="{spot}" alt=""/></div>' if spot else ""
        pics = (f'<div class="heroRow" style="justify-content:'
                f'{"flex-start" if t.get("hero_side")=="left" else "flex-end"}">{a}{c}</div>')
    elif b.get("icon"):
        # No generated art yet: a brand medallion keeps the poster whole.
        pics = (f'<div class="heroRow" style="justify-content:'
                f'{"flex-start" if t.get("hero_side")=="left" else "flex-end"}">'
                f'<div class="medal">{icon(b["icon"], "ic big")}</div></div>')

    body = []
    panels = b.get("panels") or []
    pairs = [p for p in panels if p.get("kind") not in ("list", "strip")]
    lists = [p for p in panels if p.get("kind") == "list"]
    if b.get("stat"):
        body.append(f'<div class="stat"><b>{esc(b["stat"]["value"])}</b>'
                    f'<span>{esc(b["stat"]["label"])}</span></div>')
    for p in lists:
        body.append(list_block(p, t, base))
    if len(pairs) >= 2:
        for i in range(0, len(pairs) - len(pairs) % 2, 2):
            body.append(f'<div class="grid2">{panel_block(pairs[i], t, base)}{panel_block(pairs[i+1], t, base)}</div>')
        if len(pairs) % 2:
            body.append(panel_block(pairs[-1], t, base))
    elif pairs:
        body.append(panel_block(pairs[0], t, base))
    for p in [x for x in panels if x.get("kind") == "strip"]:
        body.append(strip_block(p, t, base))
    if b.get("alert"):
        body.append(alert_block(b["alert"], t, base))
    if b.get("band"):
        body.append(band_block(b["band"], t))
    if (b.get("cta_ne") or theme.get("cta_ne")) and not b.get("band"):
        body.append(f'<div class="cta">{esc(b.get("cta_ne") or theme["cta_ne"])}</div>')
    if b.get("source"):
        body.append(f'<div class="src">स्रोत: {esc(b["source"])}</div>')

    show_svc = b.get("services", t.get("services_strip", True))
    foot = (f'<div class="foot">{services_strip(t) if show_svc else ""}{footer_bar(t, theme)}'
            f'<div class="disc">{esc(theme.get("disclaimer_ne",""))}</div></div>')

    return f"""<!doctype html><html lang="ne"><head><meta charset="utf-8">
<style>{FONTS}{css(t, w, h, story)}</style></head><body>
{wash(t.get("wash","grid"), t, w, h)}
<div class="page{(' hasbleed bleed-' + ('left' if t.get('hero_side')=='left' else 'right')) if bleed else ''}{' bleedcut' if bleed and (((isinstance(b.get('bleed'), dict) and b['bleed'].get('cut')) or b.get('bleed_cut'))) else ''}">{pics}<div class="fit" id="fit">{head}
<div class="body">{''.join(body)}</div></div>{foot}</div>
<script>
 (async function(){{
   const fit=document.getElementById('fit'), page=fit.parentElement, foot=page.querySelector('.foot');
   // Measure nothing until the Devanagari webfonts and every cut-out are in.
   // Fitting against fallback metrics is fitting against a different poster:
   // the footer measured short, the body was allowed to stay tall, and the
   // address and phone ended up below the page edge once the real fonts
   // arrived. Every poster the engine has made was fitted this way.
   try {{ await document.fonts.ready; }} catch(e) {{}}
   await Promise.all([...document.images].map(i => i.decode ? i.decode().catch(()=>{{}}) : null).filter(Boolean));
   await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
   const others=()=>[...page.children].filter(c=>c!==fit&&c!==foot&&getComputedStyle(c).position!=='absolute').reduce((a,c)=>{{const cs=getComputedStyle(c);return a+c.offsetHeight+parseFloat(cs.marginTop||0)+parseFloat(cs.marginBottom||0)}},0);
   const room=()=>page.clientHeight-foot.offsetHeight-others()-{44 if not story else 46};
   // Only ever shrink: scaling up overflows the width, because the page is a
   // fixed canvas. Slack at the bottom is taken up by the body's own spacing.
   // Scaling the whole page below about 0.9 makes it shrink toward the centre and
   // read as indented. The clinics' posters instead let the hero overlap the panels,
   // so take the room out of that overlap first and only scale if it is still tight.
   const heroRow=fit.querySelector('.heroRow');
   if(heroRow){{
     const hh=heroRow.offsetHeight, cap=Math.round(hh*0.46);
     for(let up=0; up<cap && fit.getBoundingClientRect().height>room(); up+=8){{
       heroRow.style.marginBottom=(-10-up)+'px';
     }}
   }}
   // A floor on shrinking. A poster is read at about 0.37x in a phone feed, so
   // scaling the page down is the same as making the words unreadable - and it
   // used to be allowed to go to 0.28. Below FLOOR the brief is simply carrying
   // too much, and the renderer says so instead of shipping something nobody
   // can read.
   const FLOOR=0.88;
   let s=1;
   for(let i=0;i<48 && s>FLOOR && fit.getBoundingClientRect().height>room();i++){{ s-=0.015; fit.style.transform='scale('+s+')'; }}
   // transform:scale shrinks the picture but NOT the layout box, so the footer was
   // still pushed down by the full height and clipped off the page. Give back the
   // difference as negative margin.
   // The bleed photo sits on the page, not inside .fit, so it does not scale.
   // Keep the header tall enough that the body still clears it after scaling.
   const bl=page.querySelector('.bleed'), head=fit.querySelector('.head');
   if(bl && head){{
     const need=bl.offsetHeight-52;
     head.style.minHeight=(need/s)+'px';
     for(let i=0;i<40 && s>FLOOR && fit.getBoundingClientRect().height>room();i++){{
       s-=0.015; fit.style.transform='scale('+s+')'; head.style.minHeight=(need/s)+'px';
     }}
   }}
   const h0=fit.offsetHeight;
   if(s<0.999) fit.style.marginBottom=(-(h0*(1-s)))+'px';
   // Leftover room is wasted room. Spread the blocks first, then let the cells
   // themselves breathe, and only centre what is still over - an empty band
   // down one side is what made these look unfinished.
   let slack=room()-fit.getBoundingClientRect().height;
   if(s>0.999 && slack>20){{
     const body=fit.querySelector('.body');
     body.style.gap=Math.min(120,14+slack/3)+'px';
     slack=room()-fit.getBoundingClientRect().height;
     if(slack>30){{
       const cells=[...fit.querySelectorAll('.cell,.acell,.scell,.panel.list li')];
       if(cells.length){{
         const add=Math.min(26,Math.floor(slack/Math.max(3,cells.length/2)));
         cells.forEach(c=>{{ c.style.paddingTop=add+'px'; c.style.paddingBottom=add+'px'; }});
         slack=room()-fit.getBoundingClientRect().height;
       }}
     }}
     if(slack>20) fit.style.marginTop=Math.min(120,slack/2)+'px';
   }}
   document.body.dataset.scale=s.toFixed(3);
   document.body.dataset.floored=(s<=FLOOR+0.001)?'1':'0';
   document.body.dataset.ready='1';
 }})();
</script></body></html>"""


# ---------------------------------------------------------------- render
def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")


def render(briefs, out, sizes=("feed", "story"), sheet=None, base=None):
    from playwright.sync_api import sync_playwright
    base = Path(base or HERE)
    themes = json.loads((HERE / "themes.json").read_text(encoding="utf-8"))
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    work = out / "_html"; work.mkdir(exist_ok=True)
    made = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--force-color-profile=srgb", "--font-render-hinting=none"])
        for b in briefs:
            theme = themes[b["client"]]
            t = theme.get("v3")
            if not t: raise SystemExit(f"no v3 theme for {b['client']}")
            name = f'{b.get("date","")}_{b["client"]}_{b.get("type","post")}_{slug(b.get("slug") or b.get("title_en") or "poster")}'
            scales, floored = {}, {}
            for size in sizes:
                w, h = SIZES[size]
                hp = work / f"{name}_{size}.html"
                hp.write_text(page(b, theme, t, size, base), encoding="utf-8")
                pg = br.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
                pg.goto(hp.resolve().as_uri())
                pg.wait_for_function("document.body.dataset.ready==='1'", timeout=30000)
                d = out / b["client"]; d.mkdir(parents=True, exist_ok=True)
                f = d / f"{name}_{size}.png"
                pg.screenshot(path=str(f))
                scales[size] = float(pg.evaluate("document.body.dataset.scale"))
                floored[size] = pg.evaluate("document.body.dataset.floored") == "1"
                pg.close(); made.append(f)
            # Floored means the fit hit its legibility limit and the content
            # still did not go in: the brief is carrying too much and a person
            # has to drop a point, not squint at it.
            flag = (" ⚠ TOO MUCH CONTENT - drop a point from "
                    + "/".join(k for k, v in floored.items() if v)) if any(floored.values()) else ""
            print(f'{name}: ok (' + ", ".join(f"{k} {v:.2f}" for k, v in scales.items()) + ")" + flag)
        br.close()
    if sheet:
        contact(made, sheet)
    return made


def contact(files, path, per_row=4, cell=(360, 450)):
    from PIL import Image
    feeds = [f for f in files if f.name.endswith("_feed.png")] or files
    rows = math.ceil(len(feeds) / per_row)
    im = Image.new("RGB", (cell[0] * min(per_row, len(feeds)), cell[1] * rows), "white")
    for i, f in enumerate(feeds):
        im.paste(Image.open(f).convert("RGB").resize(cell), ((i % per_row) * cell[0], (i // per_row) * cell[1]))
    im.save(path, quality=88)
    print("contact sheet:", path)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("briefs"); ap.add_argument("--out", default="out")
    ap.add_argument("--sizes", default="feed,story"); ap.add_argument("--sheet")
    ap.add_argument("--base", help="folder that relative art paths are resolved against")
    a = ap.parse_args()
    bs = json.loads(Path(a.briefs).read_text(encoding="utf-8"))
    render(bs if isinstance(bs, list) else [bs], a.out, tuple(a.sizes.split(",")),
           a.sheet, a.base or Path(a.briefs).resolve().parent)
