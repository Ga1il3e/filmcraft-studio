#!/usr/bin/env python3
"""FilmCraft sync: archive (E:\\FilmCraft\\Projects) -> admin database + Google Drive library.

Only finished deliverables leave the PC. Sources, builds and old versions stay in the archive.

  python filmcraft_sync.py scan  [--projects DIR] [--out manifest.json]
  python filmcraft_sync.py push  [--manifest manifest.json]
  python filmcraft_sync.py copy  [--projects DIR] [--drive "G:\\My Drive\\FilmCraft-Library"] [--dry-run]
  python filmcraft_sync.py run   (scan + push + copy)

Settings come from %USERPROFILE%\\.filmcraft\\sync.env (never put keys inside E:\\FilmCraft):
  SUPABASE_URL=https://jwxrohqrbskfvfswzqpw.supabase.co
  SUPABASE_SERVICE_KEY=...        (Supabase dashboard -> Project settings -> API keys -> secret key)
  FILMCRAFT_PROJECTS=E:\\FilmCraft\\Projects
  FILMCRAFT_DRIVE=G:\\My Drive\\FilmCraft-Library

The database decides what to change (function public.ingest_manifest): captions edited in the app
are never overwritten, a new version moves the video back to "in review", holds are only added.
"""
import argparse, json, os, re, shutil, subprocess, sys, urllib.request, urllib.error
from pathlib import Path

CLIENTS = ["APL", "Gandaki-Health-Care", "Kesar-Medispa", "Pokhara-Gastro"]
VIDEO_EXT = {".mp4", ".mov", ".m4v"}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp"}
SKIP_WORDS = ("preview", "engine-test")          # never uploaded
SKIP_FILES = {"sha256sums", "sha256sums.txt", "cue_sheet.txt", "captions-review.md"}
MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


# ---------------------------------------------------------------- settings
def load_env():
    env = {}
    here = Path(__file__).resolve().parent
    candidates = [Path.home() / ".filmcraft" / "sync.env", Path.home() / ".config" / "filmcraft" / "sync.env",
                  here / ".secrets" / "sync.env"]
    p = next((c for c in candidates if c.exists()), candidates[0])
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, val = line.split("=", 1)
                env[k.strip()] = val.strip().strip('"')
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "FILMCRAFT_PROJECTS", "FILMCRAFT_DRIVE"):
        if os.environ.get(k):
            env[k] = os.environ[k]
    return env


# ---------------------------------------------------------------- media helpers
def ffprobe_duration(path):
    exe = shutil.which("ffprobe")
    if not exe:
        return None
    try:
        out = subprocess.run([exe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                             capture_output=True, text=True, timeout=60).stdout.strip()
        return round(float(out), 2) if out else None
    except Exception:
        return None


def read_sha_sums(final_dir):
    sums = {}
    for name in ("SHA256SUMS", "SHA256SUMS.txt"):
        p = final_dir / name
        if p.exists():
            for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                m = re.match(r"([0-9a-f]{64})\s+\*?(.+)$", line.strip())
                if m:
                    sums[Path(m.group(2)).name] = m.group(1)
    return sums


def classify(final_dir, client, folder):
    """Current deliverables in 04-final: longest video = master, other videos = cut-downs."""
    if not final_dir.is_dir():
        return []
    sums = read_sha_sums(final_dir)
    items, videos = [], []
    for f in sorted(final_dir.iterdir()):
        if not f.is_file():
            continue
        low = f.name.lower()
        if low in SKIP_FILES or any(w in low for w in SKIP_WORDS):
            continue
        ext = f.suffix.lower()
        rec = {"file_name": f.name, "size_bytes": f.stat().st_size,
               "drive_path": f"{client}/Videos/{folder}/{f.name}", "sha256": sums.get(f.name)}
        if ext in VIDEO_EXT:
            rec["duration_s"] = ffprobe_duration(f)
            videos.append(rec)
        elif ext in IMAGE_EXT:
            if "thumbnail" in low:
                rec["kind"] = "thumbnail"
            elif "poster" in low:
                rec["kind"] = "poster"
            else:
                rec["kind"] = "cover"
            items.append(rec)
        elif low == "post-copy.md":
            rec["kind"] = "post_copy"
            items.append(rec)
    if videos:
        key = lambda r: (r.get("duration_s") or 0, r["size_bytes"])
        videos.sort(key=key, reverse=True)
        videos[0]["kind"], videos[0]["label"] = "master", "master"
        for r in videos[1:]:
            r["kind"] = "cutdown"
            d = r.get("duration_s")
            r["label"] = f"cut-down {round(d)} s" if d else "cut-down"
    return videos + items


# ---------------------------------------------------------------- post-copy parser
def _sections(md):
    parts, cur, buf = [], None, []
    for line in md.splitlines():
        if line.startswith("## "):
            if cur is not None:
                parts.append((cur, buf))
            cur, buf = line[3:].strip(), []
        elif cur is not None:
            buf.append(line)
    if cur is not None:
        parts.append((cur, buf))
    return parts


def _is_tag_line(s):
    toks = s.split()
    return bool(toks) and all(t.startswith("#") for t in toks)


LABEL = re.compile(r"^\*\*(?P<label>[^*]+?)\*\*\s*(?P<rest>.*)$")


def _parse_platform(lines):
    out = {"body": [], "hashtags": [], "first_comment": [], "cover_text": None, "notes": []}
    mode = "body"
    for raw in lines:
        s = raw.strip()
        m = LABEL.match(s)
        if m:
            label = m.group("label").lower().rstrip(":").strip()
            rest = m.group("rest").lstrip(":").strip()
            if "hashtag" in label:
                mode = "hashtags"
                if rest:
                    out["hashtags"].append(rest)
                continue
            if "comment" in label:
                mode = "first_comment"
                if rest:
                    out["first_comment"].append(rest)
                continue
            if label.startswith("cover") or "cover text" in label:
                if out["cover_text"] is None and rest:
                    out["cover_text"] = re.sub(r"\s+[—-]\s+use .*$", "", rest).strip().strip('"“”')
                mode = "notes"
                continue
            if label.startswith(("post text", "caption")):
                mode = "body"
                if rest and not rest.startswith("("):
                    out["body"].append(rest)
                continue
            mode = "notes"
            out["notes"].append(s)
            continue
        if _is_tag_line(s):
            out["hashtags"].append(s)
            continue
        if mode == "hashtags":
            if not s:
                continue
            mode = "notes"
        out[mode].append(raw.rstrip())

    def clean(xs):
        return re.sub(r"\n?-{3,}\s*$", "", "\n".join(xs).strip()).strip()

    return {
        "body": clean(out["body"]),
        "hashtags": " ".join(dict.fromkeys(" ".join(out["hashtags"]).split())),
        "first_comment": clean(out["first_comment"]) or None,
        "cover_text": out["cover_text"],
        "notes": clean(out["notes"]) or None,
    }


DATE_RE = re.compile(r"\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?:\s+(20\d\d))?\b")


def _first_date(text, ref=None):
    """First 'D Mon [YYYY]' in text; after the word 'suggested' if present. ref = folder date YYYY-MM-DD."""
    if not text:
        return None
    low = text.lower()
    if "suggested" in low:
        text = text[low.index("suggested"):]
    m = DATE_RE.search(text)
    if not m:
        return None
    month = MONTHS[m.group(2).lower()[:3]]
    if m.group(3):
        year = int(m.group(3))
    else:
        ry, rm = (int(ref[:4]), int(ref[5:7])) if ref else (2026, 1)
        year = ry + 1 if month < rm - 1 else ry
    return f"{year}-{month:02d}-{int(m.group(1)):02d}"


def parse_post_copy(md, ref=None):
    res = {"captions": [], "holds": [], "title": None, "suggested_post_date": None}
    for line in md.splitlines():
        if line.startswith("# "):
            res["title"] = line[2:].strip()
            break
    head = []
    for line in md.splitlines():
        if line.startswith("## "):
            break
        if not line.startswith("# "):
            head.append(line)
    post_lines = [l for l in head if re.search(r"\bpost(ing)?\b|when to post", l, re.I) and not re.search(r"post copy", l, re.I)]
    # "When to post:" may be a label with the dates on the following bullet lines
    for i, l in enumerate(head):
        if re.search(r"when to post", l, re.I):
            post_lines += head[i + 1:i + 4]
    res["suggested_post_date"] = _first_date("\n".join(post_lines), ref)

    have = set()
    for name, lines in _sections(md):
        low = name.lower()
        if low.startswith("before posting") or "please check" in low:
            for l in lines:
                m = re.match(r"\s*(?:[-*]|\d+[.)])\s+(?:\[[ x]\]\s*)?(.+)", l)
                if m:
                    res["holds"].append(re.sub(r"\s+", " ", m.group(1)).strip()[:500])
            continue
        if not res["suggested_post_date"] and ("when to post" in low or low.startswith("post")):
            res["suggested_post_date"] = _first_date("\n".join(lines), ref)
        targets = []
        if "facebook" in low:
            targets.append("facebook")
        if "instagram" in low or "reels" in low and "tiktok" not in low:
            targets.append("instagram")
        if "tiktok" in low:
            targets.append("tiktok")
        if not targets or "reminder" in low:
            continue
        parsed = _parse_platform(lines)
        for t in targets:
            if t not in have:
                have.add(t)
                res["captions"].append({"platform": t, "source": "post-copy.md", **parsed})
    if "instagram" not in have and "facebook" in have:
        fb = next(c for c in res["captions"] if c["platform"] == "facebook")
        res["captions"].append({**fb, "platform": "instagram", "first_comment": None,
                                "source": "derived from facebook", "notes": "Instagram copy taken from the Facebook post text."})
    return res


# ---------------------------------------------------------------- scan
def scan(projects):
    projects = Path(projects)
    log = json.loads((projects / "progress.json").read_text(encoding="utf-8"))
    by_folder = {}
    for e in log.get("entries", []):
        if e.get("video", "").startswith("_"):
            continue
        by_folder.setdefault(e["video"], []).append(e)

    videos = []
    for client in CLIENTS:
        cdir = projects / client
        if not cdir.is_dir():
            continue
        for vdir in sorted(p for p in cdir.iterdir() if p.is_dir() and re.match(r"\d{4}-\d{2}-\d{2}_\d+_", p.name)):
            folder = vdir.name
            entries = sorted(by_folder.get(folder, []), key=lambda e: e["date"])
            final = vdir / "04-final"
            pc = final / "post-copy.md"
            parsed = parse_post_copy(pc.read_text(encoding="utf-8"), folder[:10]) if pc.exists() else {"captions": [], "holds": [], "title": None, "suggested_post_date": None}

            versions, current = [], None
            for e in entries:
                ver = (e.get("version") or "").strip()
                if e["checkpoint"].lower() in ("delivered", "revised", "revision") and ver not in ("", "-"):
                    versions.append({"label": ver, "delivered_on": e["date"], "length_s": e.get("length_s"),
                                     "summary": e.get("summary"), "result": e.get("result")})
                    current = ver
            concept = next((e for e in entries if e["checkpoint"].lower() == "concept"), None)
            last = entries[-1] if entries else None
            title = (concept or last or {}).get("title") or parsed["title"] or folder
            if last and last.get("title") and not last["title"].lower().startswith("new opening hours"):
                title = last["title"] if len(last["title"]) > len(title) else title
            doc = None
            for e in entries:
                m = re.search(r"https://claude\.ai/artifact/\S+", (e.get("summary") or "") + " " + (e.get("result") or ""))
                if m:
                    doc = m.group(0).rstrip(".,)")
            delivs = classify(final, client, folder)
            if "engine-test" in folder or "template-test" in folder:
                status = "archived"
            elif current or any(d["kind"] == "master" for d in delivs):
                status = "in_review"
            else:
                status = "concept"
            if not current and any(d["kind"] == "master" for d in delivs):
                current = "v1"
                versions.append({"label": "v1", "delivered_on": folder[:10], "summary": "Found in 04-final (not in progress.json).",
                                 "length_s": next((d.get("duration_s") for d in delivs if d["kind"] == "master"), None)})
            master = next((d for d in delivs if d["kind"] == "master"), None)
            videos.append({
                "client": client, "folder": folder, "title": title,
                "status_hint": status, "current_version": current,
                "length_s": (master or {}).get("duration_s") or (versions[-1]["length_s"] if versions else None) or (concept or {}).get("length_s"),
                "summary": (concept or last or {}).get("summary"),
                "concept_doc_url": doc, "concept_date": folder[:10],
                "suggested_post_date": parsed["suggested_post_date"],
                "archive_path": f"{client}/{folder}",
                "versions": versions,
                "events": [{"date": e["date"], "checkpoint": e["checkpoint"].lower(), "version": e.get("version"),
                            "title": e.get("title"), "summary": e.get("summary"), "result": e.get("result"),
                            "lessons": e.get("lessons", [])} for e in entries],
                "deliverables": delivs,
                "captions": parsed["captions"],
                "holds": parsed["holds"],
            })
    return {"source": str(projects), "videos": videos}


# ---------------------------------------------------------------- push
def _request(env, method, path, body=None):
    url = env["SUPABASE_URL"].rstrip("/") + path
    key = env["SUPABASE_SERVICE_KEY"]
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"apikey": key, "Content-Type": "application/json"}
    if not key.startswith("sb_"):          # legacy JWT service_role key also goes in Authorization
        headers["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            txt = r.read().decode("utf-8")
            return json.loads(txt) if txt else None
    except urllib.error.HTTPError as e:
        sys.exit(f"Supabase {e.code}: {e.read().decode('utf-8', 'ignore')[:500]}")


def push(env, manifest):
    if not env.get("SUPABASE_URL") or not env.get("SUPABASE_SERVICE_KEY"):
        sys.exit("Missing SUPABASE_URL / SUPABASE_SERVICE_KEY in %USERPROFILE%\\.filmcraft\\sync.env")
    vids = manifest["videos"]
    total = {"videos": 0, "new": 0}
    for i in range(0, len(vids), 8):  # small batches keep each request well under limits
        r = _request(env, "POST", "/rest/v1/rpc/ingest_manifest", {"manifest": {"videos": vids[i:i + 8]}})
        for k in total:
            total[k] += (r or {}).get(k, 0)
    print(f"database: {total['videos']} videos synced, {total['new']} new")


# ---------------------------------------------------------------- copy to Drive
def skip_list(env):
    """Deliverables an admin marked 'don't post' in the app are not uploaded."""
    if not env.get("SUPABASE_URL") or not env.get("SUPABASE_SERVICE_KEY"):
        return set()
    rows = _request(env, "GET", "/rest/v1/deliverables?select=drive_path&will_post=eq.false") or []
    return {r["drive_path"] for r in rows}


def find_drive(preferred):
    """The mirrored FilmCraft-Library folder: the configured path, or the usual Drive for desktop places."""
    cands = [preferred, r"G:\My Drive\FilmCraft-Library", r"H:\My Drive\FilmCraft-Library",
             str(Path.home() / "My Drive" / "FilmCraft-Library"), str(Path.home() / "Google Drive" / "My Drive" / "FilmCraft-Library"),
             str(Path.home() / "Google Drive" / "FilmCraft-Library")]
    for c in cands:
        try:
            if c and Path(c).is_dir():
                return Path(c)
        except OSError:
            continue
    return None


def copy(env, manifest, projects, drive, dry):
    projects = Path(projects)
    found = find_drive(drive)
    if not found and not dry:
        print("drive: skipped. The FilmCraft-Library folder is not reachable (Google Drive for desktop not running, or set to Stream"
              " instead of Mirror, or not signed in). Videos are in the app; files will copy on the next run once Drive is up.")
        return
    drive = found or Path(drive)
    skip = skip_list(env)
    copied = same = skipped = 0
    for v in manifest["videos"]:
        if v["status_hint"] == "archived":
            continue
        src_dir = projects / v["client"] / v["folder"] / "04-final"
        dst_dir = drive / v["client"] / "Videos" / v["folder"]
        wanted = set()
        for d in v["deliverables"]:
            if d["drive_path"] in skip:
                skipped += 1
                continue
            wanted.add(d["file_name"])
            src, dst = src_dir / d["file_name"], dst_dir / d["file_name"]
            if dst.exists() and dst.stat().st_size == src.stat().st_size:
                same += 1
                continue
            print(("would copy " if dry else "copy ") + d["drive_path"])
            if not dry:
                dst_dir.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
            copied += 1
        # files replaced by a new version move to _replaced (Drive trash is the user's call)
        if dst_dir.exists():
            for old in dst_dir.iterdir():
                if old.is_file() and old.name not in wanted:
                    print(("would retire " if dry else "retire ") + f"{v['folder']}/{old.name}")
                    if not dry:
                        (drive / "_replaced").mkdir(exist_ok=True)
                        shutil.move(str(old), str(drive / "_replaced" / f"{v['folder']}__{old.name}"))
    print(f"drive: {copied} copied, {same} already up to date, {skipped} skipped (marked don't post)")


# ---------------------------------------------------------------- main
def main():
    env = load_env()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["scan", "push", "copy", "run"])
    ap.add_argument("--projects", default=env.get("FILMCRAFT_PROJECTS", r"E:\FilmCraft\Projects"))
    ap.add_argument("--drive", default=env.get("FILMCRAFT_DRIVE", r"G:\My Drive\FilmCraft-Library"))
    ap.add_argument("--manifest", default=None)
    ap.add_argument("--out", default=None)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    if a.cmd in ("push", "copy") and a.manifest:
        manifest = json.loads(Path(a.manifest).read_text(encoding="utf-8"))
    else:
        manifest = scan(a.projects)
        n = len(manifest["videos"])
        d = sum(len(v["deliverables"]) for v in manifest["videos"])
        c = sum(len(v["captions"]) for v in manifest["videos"])
        print(f"scan: {n} videos, {d} deliverables, {c} captions")
    if a.cmd == "scan":
        out = a.out or "manifest.json"
        Path(out).write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"wrote {out}")
    if a.cmd in ("push", "run"):
        push(env, manifest)
    if a.cmd in ("copy", "run"):
        copy(env, manifest, a.projects, a.drive, a.dry_run)


if __name__ == "__main__":
    main()
