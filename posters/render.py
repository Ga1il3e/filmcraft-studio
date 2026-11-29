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
  "check": "M5 12l5 5L20 7", "x": "M6 6l12 12M18 6L6 18"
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
    p = HERE / p
    mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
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


def body_html(b, t):
    typ = b["type"]
    pts = b.get("points") or []
    out = []
    if typ == "event":
        y, m, d = b["date"].split("-")
        out.append(f'''<div class="evt"><div class="badge"><b>{int(d)}</b><span>{EN_MONTH[int(m)-1]} {y}</span><i>{esc(bs_date(b["date"]))}</i></div>
          <div class="evt-t"><div class="occ">{esc(b.get("occasion") or b.get("kicker") or "")}</div></div></div>''')
    out.append(f'<h1 class="head">{marks(b.get("headline"))}</h1>')
    if b.get("sub"):
        out.append(f'<p class="sub">{marks(b["sub"])}</p>')
    if typ == "myth_fact":
        for p in (b.get("pairs") or [])[:2]:
            out.append(f'''<div class="mf"><div class="myth"><span class="tag">{icon("x", 34, "#fff", 3)}भ्रम</span><p>{marks(p["myth"])}</p></div>
              <div class="fact"><span class="tag">{icon("check", 34, "#fff", 3)}यथार्थ</span><p>{marks(p["fact"])}</p></div></div>''')
    if typ == "did_you_know" and b.get("stat"):
        out.append(f'<div class="stat"><b>{esc(b["stat"])}</b><span>{marks(b.get("stat_caption"))}</span></div>')
    if pts:
        cls = "list num" if typ in ("tips", "spotlight") else "list"
        items = "".join(f'<li><span class="n">{str(i+1).translate(NE_DIG) if "num" in cls else icon("check", 30, t["accent_ink"], 3)}</span><span>{marks(p)}</span></li>'
                        for i, p in enumerate(pts[:5]))
        if typ == "research":
            out.append('<div class="mean">तपाईंका लागि यसको अर्थ</div>')
        out.append(f'<ul class="{cls}">{items}</ul>')
    if typ == "greeting" and b.get("message"):
        out.append(f'<p class="greet">{marks(b["message"])}</p>')
    return "\n".join(out)


def page(b, size):
    t = THEMES[b["client"]]
    W, H = SIZES[size]
    story = size == "story"
    g0, g1, g2 = t["ground"]
    kicker = b.get("kicker") or KICKER.get(b["type"], "")
    if b["type"] == "event":
        kicker = b.get("kicker") or "आजको दिन"
    src = f'<div class="src">स्रोत: {esc(b["source"])}</div>' if b.get("source") else ""
    phone2 = f' · {esc(t["phone2"])}' if t.get("phone2") else ""
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{font_css(t)}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:{W}px;height:{H}px;overflow:hidden}}
body{{font-family:Deva,Pop,sans-serif;color:{t['ink']};background:
 radial-gradient(70% 45% at 100% 0%,{g2}cc,transparent 70%),radial-gradient(60% 40% at 0% 100%,{t['accent']}55,transparent 70%),
 linear-gradient(165deg,{g1} 0%,{g0} 100%);position:relative}}
.ring{{position:absolute;border-radius:50%;border:2px solid {t['highlight']}33}}
.wrap{{position:absolute;inset:{70 if story else 54}px {54}px;display:flex;flex-direction:column;gap:{30 if story else 22}px}}
.top{{display:flex;align-items:center;gap:18px}}
.plate{{background:#fff;border-radius:26px;padding:12px 20px;height:{170 if story else 148}px;display:flex;align-items:center;box-shadow:0 10px 30px #0004}}
.plate img{{height:100%;width:auto;max-width:440px;object-fit:contain}}
.kick{{margin-left:auto;background:{t['accent']};color:{t['accent_ink']};font-weight:700;font-size:{34 if story else 30}px;padding:10px 26px;border-radius:999px;display:flex;gap:10px;align-items:center;box-shadow:0 8px 24px #0005;white-space:nowrap}}
.kick i{{width:12px;height:12px;border-radius:50%;background:{t['dot']};display:inline-block;box-shadow:0 0 0 3px #fff8}}
.card{{flex:1;background:{t['paper']};border-radius:44px;padding:{58 if story else 46}px {52}px;display:flex;flex-direction:column;gap:{26 if story else 20}px;position:relative;overflow:hidden;box-shadow:0 24px 60px #0006}}
.card .ico{{position:absolute;right:-26px;top:-26px;opacity:.09;color:{t['accent']}}}
#fit{{display:flex;flex-direction:column;gap:{26 if story else 20}px;font-size:calc(var(--s,1) * {40 if story else 36}px)}}
.head{{font-size:2.15em;line-height:1.22;font-weight:800;color:{t['ink']};letter-spacing:-.005em}}
.hl{{background:{t['highlight']};color:{t['highlight_ink']};padding:0 .22em;border-radius:.18em;box-decoration-break:clone;-webkit-box-decoration-break:clone}}
.sub{{font-size:1em;line-height:1.5;color:{t['muted']};font-weight:500}}
.list{{list-style:none;display:flex;flex-direction:column;gap:.55em}}
.list li{{display:flex;gap:.6em;align-items:flex-start;font-size:1em;line-height:1.42;font-weight:600}}
.list .n{{flex:none;width:1.55em;height:1.55em;border-radius:50%;background:{t['accent']};color:{t['accent_ink']};display:grid;place-items:center;font-weight:800;font-size:.95em;margin-top:.05em}}
.list .n svg{{width:.85em;height:.85em}}
.mf{{display:flex;flex-direction:column;gap:.45em}}
.mf>div{{border-radius:26px;padding:.6em .8em}}
.myth{{background:#00000010}} .myth p{{color:{t['muted']};text-decoration:line-through;text-decoration-thickness:2px;text-decoration-color:#0004}}
.fact{{background:{t['soft']}}}
.mf p{{font-size:1em;line-height:1.45;font-weight:600;margin-top:.25em}}
.tag{{display:inline-flex;align-items:center;gap:.3em;font-weight:800;font-size:.8em;padding:.12em .6em .12em .35em;border-radius:999px;color:#fff;background:#6b7280}}
.fact .tag{{background:{t['accent']}}} .tag svg{{width:.9em;height:.9em}}
.stat{{display:flex;flex-direction:column;gap:.1em;padding:.4em .7em;border-left:10px solid {t['accent']};background:{t['soft']};border-radius:0 26px 26px 0}}
.stat b{{font-size:2.9em;line-height:1.05;font-weight:800;color:{t['accent'] if b['client']!='Kesar-Medispa' else '#7A1282'}}}
.stat span{{font-size:1em;line-height:1.4;font-weight:600}}
.evt{{display:flex;gap:.7em;align-items:center}}
.badge{{flex:none;width:4.4em;border-radius:26px;overflow:hidden;text-align:center;background:#fff;box-shadow:0 6px 18px #0002;border:2px solid {t['soft']}}}
.badge b{{display:block;font-family:Pop,Deva;font-size:2.3em;line-height:1.25;color:{t['accent'] if b['client']!='Kesar-Medispa' else '#7A1282'}}}
.badge span{{display:block;background:{t['accent']};color:{t['accent_ink']};font-family:Pop;font-weight:700;font-size:.62em;padding:.2em 0}}
.badge i{{display:block;font-style:normal;font-size:.62em;font-weight:700;padding:.25em 0;color:{t['muted']}}}
.occ{{font-size:1.15em;font-weight:800;line-height:1.25;color:{t['accent'] if b['client']!='Kesar-Medispa' else '#7A1282'}}}
.mean{{font-size:.8em;font-weight:800;color:{t['accent'] if b['client']!='Kesar-Medispa' else '#7A1282'};letter-spacing:.01em}}
.greet{{font-size:1.25em;line-height:1.5;font-weight:600}}
.src{{margin-top:auto;font-size:{22 if story else 20}px;color:{t['muted']};font-weight:500}}
.foot{{display:flex;flex-direction:column;gap:10px;color:#fff}}
.call{{display:flex;align-items:center;gap:16px;flex-wrap:wrap}}
.phone{{background:#fff;color:{t['ink']};border-radius:999px;padding:8px 26px 8px 10px;display:flex;align-items:center;gap:14px;font-family:Pop;font-weight:800;font-size:{40 if story else 36}px;box-shadow:0 8px 24px #0005}}
.phone .pi{{width:{58 if story else 52}px;height:{58 if story else 52}px;border-radius:50%;background:{t['accent']};display:grid;place-items:center}}
.cta{{font-weight:700;font-size:{30 if story else 27}px;line-height:1.3}}
.addr{{font-size:{24 if story else 22}px;opacity:.9;line-height:1.35}}
.disc{{font-size:{19 if story else 17}px;opacity:.7;line-height:1.35}}
</style></head><body>
<div class="ring" style="width:900px;height:900px;right:-420px;top:-380px"></div>
<div class="ring" style="width:640px;height:640px;left:-360px;bottom:{-220 if story else -300}px"></div>
<div class="wrap">
 <div class="top"><div class="plate"><img src="{data_uri(t['logo'])}"></div><div class="kick"><i></i>{esc(kicker)}</div></div>
 <div class="card"><div class="ico">{icon(b.get("icon"), 340 if story else 300, t['accent'], 1.4)}</div>
  <div id="fit">{body_html(b, t)}</div>{src}</div>
 <div class="foot">
  <div class="call"><div class="phone"><span class="pi"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg></span>{esc(t['phone'])}</div>
   <div class="cta">{esc(b.get("cta") or t['cta_ne'])}</div></div>
  <div class="addr">{esc(t['name_ne'])} · {esc(t['address_ne'])}<br>{esc(t['hours_ne'])}{phone2}</div>
  <div class="disc">{esc(t['disclaimer_ne'])}</div>
 </div>
</div>
<script>
document.fonts.ready.then(()=>{{const f=document.getElementById('fit'),c=f.parentElement;let s=1.5;
 const room=()=>c.clientHeight-parseFloat(getComputedStyle(c).paddingTop)*2-(c.querySelector('.src')?.offsetHeight||0)-10;
 f.style.setProperty('--s',s);while(f.scrollHeight>room()&&s>.55){{s-=.02;f.style.setProperty('--s',s)}}
 document.body.dataset.scale=s.toFixed(2);document.body.dataset.ready=1}});
</script></body></html>"""


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")
    return s[:40] or "poster"


def render(briefs, out):
    from playwright.sync_api import sync_playwright
    out = Path(out); results = []
    with sync_playwright() as p:
        exe = "/usr/bin/google-chrome" if Path("/usr/bin/google-chrome").exists() else None
        br = p.chromium.launch(executable_path=exe, args=["--no-sandbox", "--allow-file-access-from-files"])
        for b in briefs:
            name = f'{b["date"]}_{b["client"]}_{b["type"]}_{slug(b.get("slug") or b.get("topic_en") or b["type"])}'
            d = out / b["client"]; d.mkdir(parents=True, exist_ok=True)
            rec = {"brief": b, "files": {}}
            for size in ("feed", "story"):
                W, H = SIZES[size]
                hp = d / f"{name}_{size}.html"; hp.write_text(page(b, size), encoding="utf-8")
                pg = br.new_page(viewport={"width": W, "height": H})
                pg.goto(hp.as_uri()); pg.wait_for_function("document.body.dataset.ready==='1'", timeout=20000)
                png = d / f"{name}_{size}.png"; pg.screenshot(path=str(png)); rec["files"][size] = str(png)
                rec[f"scale_{size}"] = float(pg.evaluate("document.body.dataset.scale")); pg.close(); hp.unlink()
            results.append(rec)
            low = min(rec["scale_feed"], rec["scale_story"])
            print(f'{name}: ok (text scale feed {rec["scale_feed"]}, story {rec["scale_story"]}){"  << too much text, shorten it" if low < .75 else ""}')
        br.close()
    return results


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("briefs", nargs="*")
    ap.add_argument("--out", default=str(HERE / "out"))
    ap.add_argument("--demo", action="store_true")
    a = ap.parse_args()
    files = sorted((HERE / "examples").glob("*.json")) if a.demo else [Path(x) for x in a.briefs]
    briefs = []
    for f in files:
        data = json.loads(Path(f).read_text(encoding="utf-8"))
        briefs += data if isinstance(data, list) else [data]
    res = render(briefs, a.out)
    (Path(a.out) / "last_run.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
