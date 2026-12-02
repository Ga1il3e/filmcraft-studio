#!/usr/bin/env python3
r"""FilmCraft media sync: puts images where the app can actually show them.

The app can only display a Google Drive file if the person looking is signed into the
Drive account that owns it. So every image the app shows - video thumbnails, poster
feed/story images, AI assets - is also uploaded to Supabase Storage (bucket "media",
public URLs), and the app prefers those. Drive stays the archive.

  python media_sync.py            # upload whatever is waiting, then update the rows
  python media_sync.py --thumbs   # also make missing video thumbnails with ffmpeg

What it uploads:
  _assets\upload\poster_<poster id>_feed.png    -> posters.feed_url
  _assets\upload\poster_<poster id>_story.png   -> posters.story_url
  _assets\upload\thumb_<video id>.jpg           -> videos.thumb_url
  _assets\upload\prev_<video id>.mp4            -> videos.preview_url (720p review copy)
  _assets\<Client>\Assets\<job id>.<ext>        -> asset_jobs.result_url
  <Drive>\<Client>\Posters\*.png                -> posters.feed_url / story_url (by file name)
Uploaded files move to _assets\_uploaded\ so a second run does not repeat them.

Settings: the same sync.env as filmcraft_sync.py.
"""
import argparse, base64, datetime, json, mimetypes, os, re, shutil, subprocess, sys, urllib.request, urllib.error
from pathlib import Path

import fcenv

BUCKET = "media"


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


def load_env():
    env = {}
    here = Path(__file__).resolve().parent
    for p in [here / ".secrets" / "sync.env", Path.home() / ".filmcraft" / "sync.env",
              Path.home() / ".config" / "filmcraft" / "sync.env"]:
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                if "=" in line and not line.strip().startswith("#"):
                    k, v = line.split("=", 1); env.setdefault(k.strip(), v.strip().strip('"'))
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "FILMCRAFT_PROJECTS", "FILMCRAFT_DRIVE"):
        if os.environ.get(k): env[k] = os.environ[k]
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY"):
        if not env.get(k): sys.exit(f"{k} missing in _tools\\.secrets\\sync.env")
    return env


def req(url, method="GET", data=None, headers=None, timeout=180):
    r = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            b = resp.read()
            return json.loads(b) if b and resp.headers.get("content-type", "").startswith("application/json") else b
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {url.split('?')[0]} -> {e.code}: {e.read().decode('utf-8','ignore')[:400]}")


class DB:
    def __init__(self, env):
        self.url = env["SUPABASE_URL"].rstrip("/"); self.key = env["SUPABASE_SERVICE_KEY"]
        self.h = {"apikey": self.key, "Content-Type": "application/json"}
        if not self.key.startswith("sb_"): self.h["Authorization"] = "Bearer " + self.key

    def patch(self, table, row_id, body):
        return req(f"{self.url}/rest/v1/{table}?id=eq.{row_id}", "PATCH",
                   json.dumps(body).encode(), {**self.h, "Prefer": "return=minimal"})

    def heartbeat(self, body):
        """One row per machine, so the app can tell a quiet PC from a stopped one."""
        req(f"{self.url}/rest/v1/workers?on_conflict=host", "POST",
            json.dumps({**body, "at": now_iso()}).encode(),
            {**self.h, "Prefer": "resolution=merge-duplicates,return=minimal"})

    def claim(self, mid, host):
        """Take a relay-table file, unless another machine already has it.

        Returns False when someone else holds a claim less than ten minutes
        old; a worker that died mid-file therefore does not strand it."""
        stale = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=10)).isoformat()
        rows = req(f"{self.url}/rest/v1/media_inbox?id=eq.{mid}&chunk=eq.0"
                   f"&or=(claimed_by.is.null,claimed_at.lt.{stale})", "PATCH",
                   json.dumps({"claimed_by": host, "claimed_at": now_iso()}).encode(),
                   {**self.h, "Prefer": "return=representation"})
        return bool(rows)

    def upload(self, path: Path, key: str):
        ct = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        body = path.read_bytes()
        h = {**self.h, "Content-Type": ct, "x-upsert": "true"}
        try:
            req(f"{self.url}/storage/v1/object/{BUCKET}/{key}", "POST", body, h)
        except RuntimeError as e:
            # new-style sb_ keys want the apikey header alone for REST but Storage
            # may still ask for a bearer token; try that before giving up.
            if "401" not in str(e) and "403" not in str(e): raise
            h2 = {**h, "Authorization": "Bearer " + self.key}
            req(f"{self.url}/storage/v1/object/{BUCKET}/{key}", "POST", body, h2)
        return f"{self.url}/storage/v1/object/public/{BUCKET}/{key}"


def retire(f: Path, root: Path):
    done = root / "_uploaded"; done.mkdir(parents=True, exist_ok=True)
    try: f.replace(done / f.name)
    except OSError: pass


def make_thumbs(projects: Path, out: Path, db, rows):
    """One JPEG per video, a quarter of the way in, from the finished master."""
    made = 0
    for v in rows:
        dest = out / f"thumb_{v['id']}.jpg"
        if dest.exists() or v.get("thumb_url"): continue
        folder = projects / v["client_id"] / v["folder"] / "04-final"
        vids = sorted([p for p in folder.glob("*.mp4")], key=lambda p: p.stat().st_size, reverse=True) if folder.is_dir() else []
        if not vids: continue
        src = vids[0]
        try:
            dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                        "-of", "csv=p=0", str(src)], capture_output=True, text=True).stdout.strip() or 8)
        except Exception:
            dur = 8.0
        ss = max(1, int(dur / 4))
        out.mkdir(parents=True, exist_ok=True)
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(ss), "-i", str(src), "-frames:v", "1",
                            "-vf", "scale=640:-2", "-q:v", "4", "-y", str(dest)], capture_output=True)
        if r.returncode == 0: made += 1
        else: print("  thumbnail failed:", src.name)
    if made: print(f"thumbnails made: {made}")


def make_previews(projects: Path, out: Path, rows, cap_mb=28):
    """A small 720p H.264 copy of each master, just good enough to review and approve."""
    made = 0
    for v in rows:
        dest = out / f"prev_{v['id']}.mp4"
        if dest.exists() or v.get("preview_url"): continue
        folder = projects / v["client_id"] / v["folder"] / "04-final"
        vids = sorted(folder.glob("*.mp4"), key=lambda p: p.stat().st_size, reverse=True) if folder.is_dir() else []
        if not vids: continue
        out.mkdir(parents=True, exist_ok=True)
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(vids[0]),
                            "-vf", "scale='min(720,iw)':-2", "-c:v", "libx264", "-preset", "veryfast",
                            "-crf", "30", "-maxrate", "1200k", "-bufsize", "2400k",
                            "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
                            "-y", str(dest)], capture_output=True)
        if r.returncode != 0:
            print("  preview failed:", vids[0].name); dest.unlink(missing_ok=True); continue
        mb = dest.stat().st_size / 1e6
        if mb > cap_mb:
            print(f"  preview too big ({mb:.0f} MB), skipping {vids[0].name}"); dest.unlink(missing_ok=True); continue
        made += 1
    if made: print(f"previews made: {made}")


def drain_inbox(db, host=None):
    """Files a cloud session left in media_inbox: rebuild, upload, patch, delete."""
    import tempfile
    rows = req(f"{db.url}/rest/v1/media_inbox?select=id,chunk,chunks,target,target_id,field,file_name,mime,data"
               f"&order=id,chunk&limit=400", headers=db.h) or []
    if not rows: return 0
    byid = {}
    for r in rows: byid.setdefault(r["id"], []).append(r)
    done = 0
    for mid, parts in byid.items():
        parts.sort(key=lambda r: r["chunk"])
        if len(parts) != parts[0]["chunks"]:
            continue                       # still being written, leave it for the next run
        p0 = parts[0]
        if host and not db.claim(mid, host):
            continue                       # another machine is already on it
        raw = base64.b64decode("".join(x["data"] for x in parts))
        tmp = Path(tempfile.gettempdir()) / p0["file_name"]
        tmp.write_bytes(raw)
        key = f'{p0["target"]}/{p0["target_id"]}-{p0["field"]}{Path(p0["file_name"]).suffix}'
        url = db.upload(tmp, key)
        db.patch(p0["target"], p0["target_id"], {p0["field"]: url})
        req(f"{db.url}/rest/v1/media_inbox?id=eq.{mid}", "DELETE", None, {**db.h, "Prefer": "return=minimal"})
        tmp.unlink(missing_ok=True)
        done += 1
        print(f'inbox {p0["target"]} {str(p0["target_id"])[:8]} {p0["field"]} ({len(raw)//1024} KB)')
    return done


def rehome(db, projects: Path, assets: Path, drive):
    r"""Put the media back after the database moves to another Supabase project.

    Every row stores a whole public URL, so the day SUPABASE_URL changes, every
    poster, thumbnail and preview in the app points at a project this key can no
    longer write to and may not be able to read for long. Nothing has to be
    copied between the two projects to fix that: the originals never left this
    machine. They are in _assets\_uploaded (where retire() put them), in the
    Drive library, and in each video's 04-final. So the repair is to upload them
    again under the same key and patch the row.

    Where an original really is gone, the dead URL is cleared instead, which is
    what lets --thumbs and --previews rebuild it from the master on the next run.
    """
    host = db.url.split("//", 1)[-1].strip("/")
    done = assets / "_uploaded"
    n = 0
    lost = []

    def foreign(u):
        return bool(u) and host not in u

    def put(table, rid, field, src, key):
        nonlocal n
        try:
            url = db.upload(src, key)
            db.patch(table, rid, {field: url})
            n += 1
            print(f"re-homed {table} {str(rid)[:8]} {field}")
        except Exception as e:
            print(f"  could not re-home {table} {str(rid)[:8]} {field}: {type(e).__name__}: {e}")

    def give_up(table, rid, field, what):
        lost.append(what)
        try:
            db.patch(table, rid, {field: None})
        except Exception:
            pass

    try:
        posters = req(f"{db.url}/rest/v1/posters?select=id,feed_url,story_url,"
                      f"feed_file_name,story_file_name", headers=db.h) or []
    except RuntimeError as e:
        print(" ", e); posters = []
    for p in posters:
        for size in ("feed", "story"):
            if not foreign(p.get(f"{size}_url")): continue
            src = done / f'poster_{p["id"]}_{size}.png'
            if not src.is_file() and drive:
                nm = p.get(f"{size}_file_name")
                hits = list(drive.glob(f"*/Posters/{nm}")) if nm else []
                if hits: src = hits[0]
            if src.is_file(): put("posters", p["id"], f"{size}_url", src, f'posters/{p["id"]}-{size}.png')
            else: give_up("posters", p["id"], f"{size}_url", f'poster {str(p["id"])[:8]} {size}')

    try:
        videos = req(f"{db.url}/rest/v1/videos?select=id,thumb_url,preview_url", headers=db.h) or []
    except RuntimeError as e:
        print(" ", e); videos = []
    for v in videos:
        if foreign(v.get("thumb_url")):
            src = done / f'thumb_{v["id"]}.jpg'
            if src.is_file(): put("videos", v["id"], "thumb_url", src, f'thumbs/{v["id"]}.jpg')
            else: give_up("videos", v["id"], "thumb_url", f'thumbnail {str(v["id"])[:8]}')
        if foreign(v.get("preview_url")):
            src = done / f'prev_{v["id"]}.mp4'
            if src.is_file(): put("videos", v["id"], "preview_url", src, f'previews/{v["id"]}.mp4')
            else: give_up("videos", v["id"], "preview_url", f'preview {str(v["id"])[:8]}')

    try:
        jobs = req(f"{db.url}/rest/v1/asset_jobs?select=id,result_url", headers=db.h) or []
    except RuntimeError as e:
        print(" ", e); jobs = []
    for j in jobs:
        if not foreign(j.get("result_url")): continue
        hits = sorted(assets.glob(f'*/Assets/{j["id"]}.*'))
        if hits: put("asset_jobs", j["id"], "result_url", hits[0], f'assets/{hits[0].name}')
        else: give_up("asset_jobs", j["id"], "result_url", f'asset {str(j["id"])[:8]}')

    if n: print(f"re-homed {n} file(s) into {host}")
    if lost:
        print(f"  {len(lost)} had no original left here; their links were cleared so "
              f"--thumbs/--previews can rebuild them: " + ", ".join(lost[:6])
              + (" ..." if len(lost) > 6 else ""))
    return n


def refresh_drive_posters(db, drive: Path, posters=None):
    r"""Push a re-rendered poster back into the Drive library.

    Everything else here copies Drive -> Storage. Nothing went the other way,
    so a poster that was re-rendered kept its FIRST render in Drive for good:
    the app showed the new one (it reads feed_url) while "Open this size in
    Drive" opened the old one. The APL Lp(a) poster was a v3 page on screen and
    the original dark-card render in the library.

    The file is rewritten IN PLACE. Drive for desktop then updates the existing
    file, so its Drive id - which posters.feed_drive_file_id and every link
    already point at - stays the same. Deleting and re-creating it would mint a
    new id and break those links instead.

    Only files that are already in the library are refreshed. A missing one is
    reported, not created: a new file would get an id the row does not know.
    Size is compared with a HEAD first, so a run where nothing changed costs
    one cheap request per poster and downloads nothing.
    """
    changed = missing = 0
    if posters is None:
        try:
            posters = req(f"{db.url}/rest/v1/posters?select=id,client_id,feed_file_name,"
                          f"story_file_name,feed_url,story_url", headers=db.h) or []
        except RuntimeError as e:
            print(" ", e); return 0
    for p in posters:
        for size in ("feed", "story"):
            url, name = p.get(f"{size}_url"), p.get(f"{size}_file_name")
            if not url or not name: continue
            dest = drive / p["client_id"] / "Posters" / name
            if not dest.is_file():
                missing += 1
                print(f"  not in the library yet, left alone: {p['client_id']}/{name}")
                continue
            try:
                head = urllib.request.Request(url, method="HEAD")
                with urllib.request.urlopen(head, timeout=60) as r:
                    remote = int(r.headers.get("content-length") or 0)
                if remote and remote == dest.stat().st_size: continue
                with urllib.request.urlopen(url, timeout=180) as r:
                    body = r.read()
                if not body or body[:8] != b"\x89PNG\r\n\x1a\n":
                    print(f"  not a PNG, left alone: {name}"); continue
                with open(dest, "wb") as fh:      # in place: keeps the Drive id
                    fh.write(body)
                changed += 1
                print(f"refreshed in Drive: {p['client_id']}/{name}")
            except Exception as e:
                print(f"  could not refresh {name}: {type(e).__name__}: {e}")
    if missing: print(f"  {missing} poster file(s) not in the library to refresh")
    return changed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--thumbs", action="store_true", help="make missing video thumbnails with ffmpeg first")
    ap.add_argument("--previews", action="store_true",
                    help="also make 720p review copies so the app can play them without Drive")
    ap.add_argument("--max-preview-mb", type=int, default=28)
    ap.add_argument("--no-drive-refresh", action="store_true",
                    help="do not push re-rendered posters back into the Drive library")
    ap.add_argument("--no-rehome", action="store_true",
                    help="skip the check for media still pointing at a previous Supabase project")
    a = ap.parse_args()
    env = load_env(); db = DB(env)
    projects = fcenv.find_projects(env.get("FILMCRAFT_PROJECTS"))
    assets = projects / "_assets"; up = assets / "upload"; up.mkdir(parents=True, exist_ok=True)

    drive = fcenv.find_drive(env.get("FILMCRAFT_DRIVE"))

    # Before anything else: if the database has been pointed at a different
    # Supabase project, every stored URL is now dead. Fix that first, or the
    # work below uploads into a bucket whose links nobody can see.
    if not a.no_rehome:
        try:
            rehome(db, projects, assets, drive)
        except Exception as e:
            print(f"  re-home check skipped: {type(e).__name__}: {e}")

    if a.thumbs:
        rows = req(f"{db.url}/rest/v1/videos?select=id,client_id,folder,thumb_url", headers=db.h) or []
        if not shutil.which("ffmpeg"): print("ffmpeg not on PATH, skipping thumbnails")
        else: make_thumbs(projects, up, db, rows)
    if a.previews:
        rows = req(f"{db.url}/rest/v1/videos?select=id,client_id,folder,preview_url", headers=db.h) or []
        if not shutil.which("ffmpeg"): print("ffmpeg not on PATH, skipping previews")
        else: make_previews(projects, up, rows, a.max_preview_mb)

    n = 0
    # posters and video thumbnails staged in _assets\upload
    # One unreadable or half-written file must not end the run: the sync is
    # unattended and the rest of the queue still has to go up.
    for f in sorted(up.glob("*")):
        if not f.is_file(): continue
        try:
            mb = f.stat().st_size // 1_000_000   # read before retire() moves it
            m = re.match(r"poster_([0-9a-f-]{36})_(feed|story)\.png$", f.name, re.I)
            if m:
                pid, size = m.group(1), m.group(2)
                url = db.upload(f, f"posters/{pid}-{size}.png")
                db.patch("posters", pid, {f"{size}_url": url}); retire(f, assets); n += 1
                print(f"poster {pid[:8]} {size}"); continue
            m = re.match(r"prev_([0-9a-f-]{36})\.mp4$", f.name, re.I)
            if m:
                vid = m.group(1)
                url = db.upload(f, f"previews/{vid}.mp4")
                db.patch("videos", vid, {"preview_url": url}); retire(f, assets); n += 1
                print(f"preview {vid[:8]} ({mb} MB)"); continue
            m = re.match(r"thumb_([0-9a-f-]{36})\.jpg$", f.name, re.I)
            if m:
                vid = m.group(1)
                url = db.upload(f, f"thumbs/{vid}.jpg")
                db.patch("videos", vid, {"thumb_url": url}); retire(f, assets); n += 1
                print(f"thumbnail {vid[:8]}"); continue
        except Exception as e:
            print(f"  skipped {f.name}: {type(e).__name__}: {e}"); continue

    # AI assets the worker staged while Drive was not mounted
    for f in sorted(assets.glob("*/Assets/*")):
        if not f.is_file(): continue
        jid = f.stem
        if not re.fullmatch(r"[0-9a-f-]{36}", jid, re.I): continue
        try:
            rows = req(f"{db.url}/rest/v1/asset_jobs?id=eq.{jid}&select=id,result_url", headers=db.h) or []
        except RuntimeError as e:
            print(" ", e); continue
        if not rows or rows[0].get("result_url"): continue
        try:
            url = db.upload(f, f"assets/{f.name}")
            db.patch("asset_jobs", jid, {"result_url": url}); n += 1
            print(f"asset {jid[:8]}")
        except Exception as e:
            print(f"  skipped asset {jid[:8]}: {type(e).__name__}: {e}")

    # posters sitting in the Drive library (once Drive for desktop is mirrored)
    mounted = drive is not None
    if mounted:
        try:
            posters = req(f"{db.url}/rest/v1/posters?select=id,client_id,feed_file_name,story_file_name,feed_url,story_url",
                          headers=db.h) or []
        except RuntimeError as e:
            posters = []; print(" ", e)
        by_name = {}
        for p in posters:
            for size in ("feed", "story"):
                nm = p.get(f"{size}_file_name")
                if nm and not p.get(f"{size}_url"): by_name[nm] = (p["id"], size)
        for f in drive.glob("*/Posters/*.png"):
            hit = by_name.get(f.name)
            if not hit: continue
            pid, size = hit
            try:
                url = db.upload(f, f"posters/{pid}-{size}.png")
                db.patch("posters", pid, {f"{size}_url": url}); n += 1
                print(f"poster {pid[:8]} {size} (from Drive)")
            except Exception as e:
                print(f"  skipped {f.name}: {type(e).__name__}: {e}")

    # ...and the same posters the other way: a re-render only reaches Storage,
    # so without this the library keeps whatever was uploaded first.
    if mounted and not a.no_drive_refresh:
        try:
            refresh_drive_posters(db, drive)
        except Exception as e:
            print(f"  Drive library not refreshed: {type(e).__name__}: {e}")

    try:
        n += drain_inbox(db, fcenv.host())
    except Exception as e:
        print(f"  relay table not drained: {type(e).__name__}: {e}")
    print(f"media: {n} file(s) uploaded" if n else "media: nothing new to upload")

    # The app has no other way to tell a quiet PC from a stopped one.
    try:
        waiting = sum(1 for f in up.glob("*") if f.is_file())
        db.heartbeat({"host": fcenv.host(), "os": sys.platform, "uploaded": n,
                      "waiting": waiting, "drive_mounted": mounted})
    except Exception as e:
        print(f"  could not record the heartbeat: {type(e).__name__}: {e}")


if __name__ == "__main__":
    main()
