#!/usr/bin/env python3
"""FilmCraft poster engine: poster brief (JSON) -> branded PNGs (feed 1080x1350, story 1080x1920).

  python3 render.py brief.json [brief2.json ...] --out out/
  python3 render.py --demo            # renders examples/*.json

A brief:
{
  "client": "APL" | "Kesar-Medispa" | "Pokhara-Gastro" | "Gandaki-Health-Care",
  "date": "2026-12-01",                 # posting date (shown on event posters)
  "type": "event" | "myth_fact" | "did_you_know" | "tips" | "research" | "spotlight" | "greeting" | "info",
  "kicker": "विश्व एड्स दिवस",          # small label above the headline (default per type)
  "headline": "HIV को [जाँच] गोप्य र सजिलो",   # [words] get the highlight box
  "sub": "one or two short lines",
  "points": ["…", "…"],                 # tips / event / spotlight / info / research ("what it means")
  "pairs": [{"myth": "…", "fact": "…"}],# myth_fact (1–2 pairs)
  "stat": "३ मध्ये १", "stat_caption": "…",   # did_you_know
  "source": "WHO 2024",                 # printed small; required for numbers and research
  "icon": "drop|microscope|liver|stomach|sun|shield|heart|bulb|calendar|flask|leaf|spark|hair|skin",
  "cta": "…"                            # overrides the clinic's call to action
}
"""
import argparse, base64, html, json, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
THEMES = json.loads((HERE / "themes.json").read_text(encoding="utf-8"))
SIZES = {"feed": (1080, 1350), "story": (1080, 1920)}
KICKER = {"event": "आजको दिन", "myth_fact": "भ्रम र यथार्थ", "did_you_know": "के तपाईंलाई थाहा छ?",
          "tips": "स्वास्थ्य सुझाव", "research": "नयाँ अनुसन्धान", "spotlight": "हाम्रो सेवा",
          "greeting": "शुभकामना", "info": "जानकारी"}
ICONS = {
  "drop": "M12 2.7s6 6.6 6 11.3a6 6 0 1 1-12 0c0-4.7 6-11.3 6-11.3z",
  "microscope": "M6 18h8M3 22h18M14 22a7 7 0 1 0 0-14h-1M9 14h2M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2zM12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3",
  "liver": "M3 9c0-3 3-5 7-5 5 0 11 1 11 5 0 3-3 5-7 6-3 1-5 3-7 5-2-3-4-7-4-11z",
  "stomach": "M9 2v4c0 2-3 2-3 6 0 5 3 9 8 9 4 0 6-3 6-6 0-4-4-5-6-3-1 1-2 1-2-1V2",
  "sun": "M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1l-1.4 1.4M20.5 3.5l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  "shield": "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  "heart": "M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z",
  "bulb": "M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z",
  "calendar": "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  "flask": "M9 2h6M10 2v6L4.5 18A2.5 2.5 0 0 0 6.7 22h10.6a2.5 2.5 0 0 0 2.2-4L14 8V2M7 15h10",
  "leaf": "M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10zM2 21c0-3 1.9-5.4 5.2-6",
  "spark": "M12 3l1.9 5.2L19 10l-5.1 1.8L12 17l-1.9-5.2L5 10l5.1-1.8z",
  "hair": "M7 21c-2-4-2-9 1-13s9-5 11-1M10 21c-1-4 0-8 3-10s6-1 6 2M14 21c0-3 1-5 3-6",
  "skin": "M12 3c4 0 7 3 7 7v4a7 7 0 0 1-14 0v-4c0-4 3-7 7-7zM9 11h.01M15 11h.01M9.5 15.5c1.5 1 3.5 1 5 0",
  "kidney": "M8 3C4 3 3 7 3 11s2 8 5 8c2 0 3-2 3-4V7c0-2-1-4-3-4zM16 3c4 0 5 4 5 8s-2 8-5 8c-2 0-3-2-3-4V7c0-2 1-4 3-4z",
  "lungs": "M12 3v9M12 8c-2 0-3 2-3 4v6c0 2-5 2-6-1-1-4 1-9 4-11 2-1 4 0 5 2M12 8c2 0 3 2 3 4v6c0 2 5 2 6-1 1-4-1-9-4-11-2-1-4 0-5 2",
  "eye": "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  "bone": "M17 10c2 0 4-2 4-4s-2-4-4-4-3 1-3 2l-8 8c-1 0-2-1-3-1-2 0-4 2-4 4s2 4 4 4 3-1 3-2l8-8c1 0 2 1 3 1z",
  "virus": "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3",
  "check": "M5 12l5 5L20 7", "x": "M6 6l12 12M18 6L6 18",
  "phone": "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z",
  "pin": "M12 22s7-7.5 7-12.5A7 7 0 0 0 5 9.5C5 14.5 12 22 12 22zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  "clock": "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2"
}
NE_DIG = str.maketrans("0123456789", "०१२३४५६७८९")
EN_MONTH = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
BS_MONTH = ["बैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कात्तिक", "मंसिर", "पुस", "माघ", "फागुन", "चैत"]


def bs_date(iso):
    """AD 'YYYY-MM-DD' -> 'मंसिर १६' using the nepali-date-converter npm package (in ../node_modules)."""
    js = ("const N=require('nepali-date-converter');const D=N.default||N;"
          f"const d=new D(new Date('{iso}T12:00:00'));console.log(d.getMonth()+','+d.getDate()+','+d.getYear())")
    try:
        out = subprocess.run(["node", "-e", js], capture_output=True, text=True, cwd=HERE.parent, timeout=20).stdout.strip()
        m, d, y = (int(x) for x in out.split(","))
        return f"{BS_MONTH[m]} {str(d).translate(NE_DIG)}"
    except Exception:
        return ""


def esc(s):
    return html.escape(str(s or ""))


def marks(s):
    """Escape, then turn [words] into highlight spans."""
    return re.sub(r"\[([^\]]+)\]", r'<span class="hl">\1</span>', esc(s))


def data_uri(p):
    p = Path(p) if Path(p).is_absolute() else HERE / p
    mime = {".png": "image/png", ".webp": "image/webp"}.get(p.suffix.lower(), "image/jpeg")
    return f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()


def font_css(theme):
    f = HERE / "fonts"
    def face(fam, file, w):
        fmt = "woff2" if file.endswith("woff2") else "truetype"
        return f"@font-face{{font-family:'{fam}';src:url('{(f / file).as_uri()}') format('{fmt}');font-weight:{w};font-display:block}}"
    faces = [face("Pop", f"poppins-latin-{w}-normal.woff2", w) for w in (600, 700, 800)]
    if theme["font"] == "noto":
        faces += [face("Deva", f"deva{w}.ttf", w) for w in (600, 700, 800)]
        faces += [face("Deva", "deva600.ttf", 500)]
    else:
        faces += [face("Deva", f"mukta-devanagari-{w}-normal.woff2", w) for w in (500, 600, 700, 800)]
    return "\n".join(faces)


def icon(name, size=64, color="currentColor", sw=1.8):
    d = ICONS.get(name or "spark", ICONS["spark"])
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round"><path d="{d}"/></svg>')


def scene(t, b, W, H):
    """Code-drawn hero illustration in the clinic's colours, used when no AI art is supplied."""
    import math, random
    rnd = random.Random((b.get("headline") or "") + b["client"])
    acc, hi, g0 = t["accent"], t["highlight"], t["ground"][0]
    motif = t.get("motif", "pulse")
    cx, cy = W * 0.72, H * 0.42
    parts = [f'<defs><radialGradient id="glow" cx="50%" cy="50%"><stop offset="0" stop-color="{hi}" stop-opacity=".95"/><stop offset=".4" stop-color="{acc}" stop-opacity=".4"/><stop offset="1" stop-color="{acc}" stop-opacity="0"/></radialGradient>'
             f'<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="26"/></filter><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>',
             f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="{H*0.55:.0f}" fill="url(#glow)"/>']
    if motif == "molecule":
        nodes = [(cx + math.cos(a) * r, cy + math.sin(a) * r) for a, r in [(0.2, 150), (1.3, 190), (2.4, 160), (3.6, 200), (4.7, 170), (5.6, 210)]]
        for i, (x, y) in enumerate(nodes):
            x2, y2 = nodes[(i + 1) % len(nodes)]
            parts.append(f'<line x1="{x:.0f}" y1="{y:.0f}" x2="{x2:.0f}" y2="{y2:.0f}" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>')
            parts.append(f'<line x1="{x:.0f}" y1="{y:.0f}" x2="{cx:.0f}" y2="{cy:.0f}" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>')
        for i, (x, y) in enumerate(nodes):
            parts.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{16 + (i % 3) * 7}" fill="{hi if i % 2 else "#fff"}" fill-opacity=".9"/>')
    elif motif == "petal":
        for i in range(7):
            parts.append(f'<ellipse cx="{cx:.0f}" cy="{cy-120:.0f}" rx="58" ry="150" fill="#fff" fill-opacity=".13" transform="rotate({i*360/7+12:.0f} {cx:.0f} {cy:.0f})"/>')
        for r, op in ((230, .5), (300, .3), (370, .18)):
            parts.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="{r}" fill="none" stroke="{hi}" stroke-opacity="{op}" stroke-width="3" stroke-dasharray="14 18"/>')
    elif motif == "flow":
        for i in range(5):
            y0 = cy - 160 + i * 80; op = .32 - i * .05
            parts.append(f'<path d="M{W*0.3:.0f} {y0:.0f} C {W*0.5:.0f} {y0-120:.0f}, {W*0.7:.0f} {y0+140:.0f}, {W*1.05:.0f} {y0-40:.0f}" fill="none" stroke="{"#fff" if i%2 else hi}" stroke-opacity="{op:.2f}" stroke-width="{26-i*4}" stroke-linecap="round"/>')
    else:
        pts = []; x = W * 0.25
        while x < W * 1.05:
            pts.append((x, cy)); x += 70
            if rnd.random() < .35 and x < W:
                pts += [(x + 10, cy - 90), (x + 22, cy + 70), (x + 34, cy)]; x += 40
        d = "M" + " L".join(f"{p[0]:.0f} {p[1]:.0f}" for p in pts)
        parts.append(f'<path d="{d}" fill="none" stroke="{hi}" stroke-opacity=".6" stroke-width="22" filter="url(#blur)"/>')
        parts.append(f'<path d="{d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>')
    for i in range(16):
        x, y, r = rnd.uniform(W * .3, W), rnd.uniform(H * .05, H * .85), rnd.uniform(3, 11)
        parts.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.0f}" fill="#fff" fill-opacity="{rnd.uniform(.15,.6):.2f}"/>')
    # subject icon: a glass disc with the icon
    parts.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="118" fill="#fff" fill-opacity=".14" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>')
    parts.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="92" fill="{acc}" fill-opacity=".85"/>')
    parts.append(f'<g transform="translate({cx-66:.0f} {cy-66:.0f}) scale(5.5)"><path d="{ICONS.get(b.get("icon") or "spark", ICONS["spark"])}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>')
    return f'<svg class="scene" width="{W}" height="{H}" viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg">{"".join(parts)}</svg>'


def body_html(b, t):
    typ = b["type"]; pts = b.get("points") or []; out = []
    if typ == "event":
        y, m, d = b["date"].split("-")
        out.append(f"""<div class="evt"><div class="badge"><b>{int(d)}</b><span>{EN_MONTH[int(m)-1]} {y}</span><i>{esc(bs_date(b["date"]))}</i></div>
          <div class="occ">{esc(b.get("occasion") or b.get("kicker") or "")}</div></div>""")
    if typ == "greeting":
        out.append(f'<h1 class="head greet-h">{marks(b.get("headline"))}</h1>')
        if b.get("message"): out.append(f'<p class="greet">{marks(b["message"])}</p>')
        return "\n".join(out)
    out.append(f'<h1 class="head">{marks(b.get("headline"))}</h1>')
    if b.get("sub"): out.append(f'<p class="sub">{marks(b["sub"])}</p>')
    if typ == "myth_fact":
        for p in (b.get("pairs") or [])[:2]:
            out.append(f"""<div class="mf"><div class="myth"><span class="tag">{icon("x", 30, "#fff", 3)}भ्रम</span><p>{marks(p["myth"])}</p></div>
              <div class="fact"><span class="tag">{icon("check", 30, "#fff", 3)}यथार्थ</span><p>{marks(p["fact"])}</p></div></div>""")
    if typ == "did_you_know" and b.get("stat"):
        out.append(f'<div class="stat"><b>{esc(b["stat"])}</b><span>{marks(b.get("stat_caption"))}</span></div>')
    if typ == "research":
        out.append(f'<div class="mean">{icon("bulb", 34, t["accent"], 2.2)} तपाईंका लागि यसको अर्थ</div>')
    if pts:
        num = typ in ("tips", "spotlight", "info")
        items = "".join(f'<li><span class="n">{ne(i+1) if num else icon("check", 30, t["accent_ink"], 3)}</span><span>{marks(p)}</span></li>' for i, p in enumerate(pts[:5]))
        out.append(f'<ul class="list{" num" if num else ""}">{items}</ul>')
    return "\n".join(out)


def ne(n): return str(n).translate(NE_DIG)


def page(b, size):
    t = THEMES[b["client"]]; W, H = SIZES[size]; story = size == "story"
    g0, g1, g2 = t["ground"]; kicker = b.get("kicker") or KICKER.get(b["type"], "")
    plate_h = 150 if story else 132; top_pad = 56 if story else 48
    hero_h = int(H * (0.34 if story else 0.31))
    src = f'<div class="src">स्रोत: {esc(b["source"])}</div>' if b.get("source") else ""
    phone2 = f' · {esc(t["phone2"])}' if t.get("phone2") else ""
    art = b.get("art"); artp = (Path(art) if art and Path(art).is_absolute() else HERE / art) if art else None
    hero = (f'<img class="art" src="{data_uri(artp)}" style="object-position:center {esc(b.get("art_focus") or "center")}">' if artp and artp.exists()
            else scene(t, b, W, hero_h + 140))
    kesar = b["client"] == "Kesar-Medispa"; accent_text = "#7A1282" if kesar else t["accent"]
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{font_css(t)}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:{W}px;height:{H}px;overflow:hidden}}
body{{font-family:Deva,Pop,sans-serif;color:{t['ink']};position:relative;background:linear-gradient(170deg,{g1} 0%,{g0} 55%,{g0} 100%)}}
.hero{{position:absolute;left:0;top:0;width:{W}px;height:{hero_h+140}px;overflow:hidden;background:radial-gradient(90% 70% at 85% 15%,{g2},{g1} 55%,{g0} 100%)}}
.hero .art{{width:100%;height:100%;object-fit:cover}}
.hero::after{{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 40%,{g0}d0 78%,{g0} 100%),linear-gradient(90deg,{g0}aa,transparent 50%)}}
.scene{{position:absolute;left:0;top:0}}
.grain{{position:absolute;inset:0;opacity:.08;mix-blend-mode:overlay;pointer-events:none}}
.wrap{{position:absolute;inset:{top_pad}px 52px {42 if story else 38}px;display:flex;flex-direction:column}}
.top{{display:flex;align-items:center;gap:16px;z-index:2}}
.plate{{background:#fff;border-radius:24px;padding:12px 20px;height:{plate_h}px;display:flex;align-items:center;box-shadow:0 14px 34px #0005}}
.plate img{{height:100%;width:auto;max-width:420px;object-fit:contain}}
.kick{{margin-left:auto;background:{t['accent']};color:{t['accent_ink']};font-weight:700;font-size:{32 if story else 29}px;padding:10px 24px;border-radius:999px;display:flex;gap:10px;align-items:center;box-shadow:0 10px 26px #0006;white-space:nowrap}}
.kick i{{width:12px;height:12px;border-radius:50%;background:{t['highlight']};box-shadow:0 0 0 3px #fff6}}
.spacer{{height:{hero_h - top_pad - plate_h - 10}px;flex:none}}
.card{{flex:1;min-height:0;background:{t['paper']};border-radius:40px;padding:{50 if story else 40}px 50px;display:flex;flex-direction:column;position:relative;overflow:hidden;box-shadow:0 30px 70px #0007;z-index:2}}
.card::before{{content:"";position:absolute;left:0;top:0;right:0;height:10px;background:linear-gradient(90deg,{t['accent']},{t['highlight']})}}
#fit{{display:flex;flex-direction:column;gap:{24 if story else 18}px;font-size:calc(var(--s,1) * {40 if story else 36}px)}}
.head{{font-size:2.1em;line-height:1.2;font-weight:800;color:{t['ink']};letter-spacing:-.005em;text-wrap:balance}}
.hl{{background:{t['highlight']};color:{t['highlight_ink']};padding:0 .22em;border-radius:.18em;box-decoration-break:clone;-webkit-box-decoration-break:clone}}
.sub{{font-size:1em;line-height:1.45;color:{t['muted']};font-weight:500}}
.list{{list-style:none;display:flex;flex-direction:column;gap:.45em}}
.list li{{display:flex;gap:.6em;align-items:flex-start;font-size:1em;line-height:1.4;font-weight:600;background:#fff;border:1.5px solid {t['soft']};border-radius:.8em;padding:.42em .7em;box-shadow:0 4px 14px #0000000d}}
.list .n{{flex:none;width:1.55em;height:1.55em;border-radius:50%;background:{t['accent']};color:{t['accent_ink']};display:grid;place-items:center;font-weight:800;font-size:.95em;margin-top:.02em}}
.list .n svg{{width:.85em;height:.85em}}
.mf{{display:grid;grid-template-columns:1fr 1fr;gap:.4em}}
.mf>div{{border-radius:.8em;padding:.5em .65em}}
.myth{{background:#0000000a;border:1.5px dashed #0003}} .myth p{{color:{t['muted']}}}
.fact{{background:{t['soft']};border:1.5px solid {t['accent']}55}}
.mf p{{font-size:.9em;line-height:1.38;font-weight:600;margin-top:.3em}}
.tag{{display:inline-flex;align-items:center;gap:.3em;font-weight:800;font-size:.72em;padding:.1em .6em .1em .35em;border-radius:999px;color:#fff;background:#6b7280}}
.fact .tag{{background:{t['accent']}}} .tag svg{{width:.9em;height:.9em}}
.stat{{display:flex;flex-direction:column;gap:.05em;padding:.5em .8em;background:linear-gradient(135deg,{t['soft']},#fff);border-radius:.9em;border:1.5px solid {t['accent']}44;box-shadow:0 10px 30px #00000012}}
.stat b{{font-size:3em;line-height:1.05;font-weight:800;color:{accent_text};letter-spacing:-.01em}}
.stat span{{font-size:1em;line-height:1.4;font-weight:600}}
.evt{{display:flex;gap:.7em;align-items:center}}
.badge{{flex:none;width:4.3em;border-radius:.8em;overflow:hidden;text-align:center;background:#fff;box-shadow:0 10px 26px #0002;border:2px solid {t['soft']}}}
.badge b{{display:block;font-family:Pop,Deva;font-size:2.3em;line-height:1.2;color:{accent_text}}}
.badge span{{display:block;background:{t['accent']};color:{t['accent_ink']};font-family:Pop;font-weight:700;font-size:.6em;padding:.2em 0}}
.badge i{{display:block;font-style:normal;font-size:.6em;font-weight:700;padding:.25em 0;color:{t['muted']}}}
.occ{{font-size:1.1em;font-weight:800;line-height:1.25;color:{accent_text}}}
.mean{{display:flex;align-items:center;gap:.4em;font-size:.82em;font-weight:800;color:{accent_text}}}
.greet-h{{font-size:2.6em;text-align:center;margin-top:.3em}} .greet{{font-size:1.2em;line-height:1.55;font-weight:600;text-align:center;color:{t['muted']}}}
.src{{margin-top:auto;padding-top:14px;font-size:{21 if story else 19}px;color:{t['muted']};font-weight:500}}
.foot{{display:flex;flex-direction:column;gap:8px;color:#fff;padding-top:{22 if story else 18}px;z-index:2}}
.call{{display:flex;align-items:center;gap:16px;flex-wrap:wrap}}
.phone{{background:#fff;color:{t['ink']};border-radius:999px;padding:8px 26px 8px 10px;display:flex;align-items:center;gap:14px;font-family:Pop;font-weight:800;font-size:{40 if story else 36}px;box-shadow:0 10px 28px #0006}}
.phone .pi{{width:{56 if story else 50}px;height:{56 if story else 50}px;border-radius:50%;background:{t['accent']};display:grid;place-items:center}}
.cta{{font-weight:700;font-size:{30 if story else 27}px;line-height:1.3}}
.addr{{display:flex;flex-direction:column;gap:4px;font-size:{23 if story else 21}px;opacity:.92;line-height:1.35}}
.addr span{{display:flex;gap:10px;align-items:flex-start}} .addr svg{{flex:none;margin-top:5px;opacity:.9}}
.disc{{font-size:{18 if story else 16}px;opacity:.65;line-height:1.35}}
</style></head><body>
<div class="hero">{hero}</div>
<svg class="grain" width="{W}" height="{H}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>
<div class="wrap">
 <div class="top"><div class="plate"><img src="{data_uri(t['logo'])}"></div><div class="kick"><i></i>{esc(kicker)}</div></div>
 <div class="spacer"></div>
 <div class="card"><div id="fit">{body_html(b, t)}</div>{src}</div>
 <div class="foot">
  <div class="call"><div class="phone"><span class="pi">{icon("phone", 28, "#fff", 2.2)}</span>{esc(t['phone'])}</div><div class="cta">{esc(b.get("cta") or t['cta_ne'])}</div></div>
  <div class="addr"><span>{icon("pin", 24, "#fff", 2)}{esc(t['name_ne'])} · {esc(t['address_ne'])}</span><span>{icon("clock", 24, "#fff", 2)}{esc(t['hours_ne'])}{phone2}</span></div>
  <div class="disc">{esc(t['disclaimer_ne'])}</div>
 </div>
</div>
<script>
document.fonts.ready.then(()=>{{const f=document.getElementById('fit'),c=f.parentElement;let s=1.45;
 const room=()=>c.clientHeight-parseFloat(getComputedStyle(c).paddingTop)*2-(c.querySelector('.src')?.offsetHeight||0)-6;
 f.style.setProperty('--s',s);while(f.scrollHeight>room()&&s>.5){{s-=.02;f.style.setProperty('--s',s)}}
 document.body.dataset.scale=s.toFixed(2);document.body.dataset.ready=1}});
</script></body></html>"""


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")
    return s[:40] or "poster"


def render(briefs, out, sizes=("feed", "story")):
    from playwright.sync_api import sync_playwright
    out = Path(out); results = []
    with sync_playwright() as p:
        exe = "/usr/bin/google-chrome" if Path("/usr/bin/google-chrome").exists() else None
        br = p.chromium.launch(executable_path=exe, args=["--no-sandbox", "--allow-file-access-from-files"])
        for b in briefs:
            name = f'{b["date"]}_{b["client"]}_{b["type"]}_{slug(b.get("slug") or b.get("topic_en") or b["type"])}'
            d = out / b["client"]; d.mkdir(parents=True, exist_ok=True)
            rec = {"brief": b, "files": {}, "name": name}
            for size in sizes:
                W, H = SIZES[size]
                hp = d / f"{name}_{size}.html"; hp.write_text(page(b, size), encoding="utf-8")
                pg = br.new_page(viewport={"width": W, "height": H})
                pg.goto(hp.as_uri()); pg.wait_for_function("document.body.dataset.ready==='1'", timeout=20000)
                png = d / f"{name}_{size}.png"; pg.screenshot(path=str(png)); rec["files"][size] = str(png)
                rec[f"scale_{size}"] = float(pg.evaluate("document.body.dataset.scale")); pg.close(); hp.unlink()
            results.append(rec)
            low = min(rec[f"scale_{k}"] for k in sizes)
            print(f'{name}: ok (text scale ' + ", ".join(f"{k} {rec[f'scale_{k}']}" for k in sizes) + f'){"  << too much text, shorten it" if low < .72 else ""}')
        br.close()
    return results


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("briefs", nargs="*")
    ap.add_argument("--out", default=str(HERE / "out"))
    ap.add_argument("--demo", action="store_true"); ap.add_argument("--sizes", default="feed,story")
    a = ap.parse_args()
    files = sorted((HERE / "examples").glob("*.json")) if a.demo else [Path(x) for x in a.briefs]
    briefs = []
    for f in files:
        data = json.loads(Path(f).read_text(encoding="utf-8"))
        briefs += data if isinstance(data, list) else [data]
    res = render(briefs, a.out, tuple(a.sizes.split(",")))
    Path(a.out).mkdir(parents=True, exist_ok=True)
    (Path(a.out) / "last_run.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
