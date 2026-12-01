#!/usr/bin/env python3
r"""Turn videos started in the app into real folders in the archive.

Someone can now press "New video" in FilmCraft Studio - on a phone, on the way
to a clinic - and the row lands in the database with `scaffold_pending` set and
a provisional folder name ("pending/..."). This script, run on whichever
machine holds the archive, creates the real folder and tells the database what
it is called.

  python scaffold.py                 # do whatever is waiting
  python scaffold.py --dry-run

The running number (the NN in 2026-12-01_07_slug) has to come from the disk,
not from the app, because a folder made by hand on the PC would not be in the
database. So the app only proposes; this decides, and patches the row.

It runs from the sync launchers, before filmcraft_sync.py, so a video started
in the app gets its folder and is ingested in the same run.
"""
import argparse
import datetime
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

import fcenv
import new_video


def load_env():
    env = {}
    here = Path(__file__).resolve().parent
    for p in [here / ".secrets" / "sync.env", Path.home() / ".filmcraft" / "sync.env",
              Path.home() / ".config" / "filmcraft" / "sync.env"]:
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                if "=" in line and not line.strip().startswith("#"):
                    k, v = line.split("=", 1)
                    env.setdefault(k.strip(), v.strip().strip('"'))
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "FILMCRAFT_PROJECTS", "FILMCRAFT_CLINICS"):
        if os.environ.get(k):
            env[k] = os.environ[k]
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY"):
        if not env.get(k):
            sys.exit(f"{k} missing in _tools/.secrets/sync.env")
    return env


def req(url, h, method="GET", data=None, timeout=60):
    r = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            body = resp.read()
            return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {url.split('?')[0]} -> {e.code}: "
                           f"{e.read().decode('utf-8', 'ignore')[:300]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    env = load_env()
    url = env["SUPABASE_URL"].rstrip("/")
    key = env["SUPABASE_SERVICE_KEY"]
    h = {"apikey": key, "Content-Type": "application/json"}
    if not key.startswith("sb_"):
        h["Authorization"] = "Bearer " + key

    projects = fcenv.find_projects(env.get("FILMCRAFT_PROJECTS"))
    pj = projects / "progress.json"
    if not pj.exists():
        print(f"scaffold: no progress.json at {pj} - this machine does not hold the archive")
        return

    # Two people, two machines, one database: without this each machine would
    # build folders for the other's clinics. FILMCRAFT_CLINICS in sync.env says
    # which clinics this machine is responsible for; unset means all of them,
    # which is right for a single-machine setup.
    mine = [c.strip() for c in (env.get("FILMCRAFT_CLINICS") or "").split(",") if c.strip()]
    scope = ("&client_id=in.(" + ",".join(mine) + ")") if mine else ""
    rows = req(f"{url}/rest/v1/videos?scaffold_pending=is.true{scope}"
               f"&select=id,client_id,folder,title,format,length_s,summary,real_voice,concept_date"
               f"&order=created_at", h) or []
    if not rows:
        print("scaffold: nothing waiting" + (f" for {', '.join(mine)}" if mine else ""))
        return

    data = json.loads(pj.read_text(encoding="utf-8"))
    made = 0
    for v in rows:
        client = v["client_id"]
        if client not in data.get("clients", {}):
            print(f"  skipped {v['title']!r}: unknown client {client}")
            continue
        # The app's folder is "pending/<slug>-<random>"; keep the slug, drop the rest.
        slug = (v.get("folder") or "").split("/", 1)[-1].rsplit("-", 1)[0] or None
        date = v.get("concept_date") or datetime.date.today().isoformat()
        try:
            entry = new_video.make(str(projects), data, client, v["title"], slug, v.get("format") or "",
                                   v.get("length_s"), bool(v.get("real_voice")), v.get("summary") or "",
                                   date, a.dry_run)
        except SystemExit as e:
            print(f"  skipped {v['title']!r}: {e}")
            continue
        folder = entry["video"]
        if a.dry_run:
            print(f"  would patch {v['id'][:8]} -> {folder}")
            continue
        try:
            req(f"{url}/rest/v1/videos?id=eq.{v['id']}", h, "PATCH",
                json.dumps({"folder": folder, "scaffold_pending": False,
                            "archive_path": f"{client}/{folder}"}).encode())
        except RuntimeError as e:
            # The folder is on disk now; leaving the flag set would make the next
            # run create a second one, so say so loudly rather than silently.
            print(f"  MADE {folder} but could not patch the row: {e}")
            continue
        made += 1
        print(f"  {client}/{folder}")

    if a.dry_run or not made:
        return
    data["updated"] = datetime.date.today().isoformat()
    tmp = pj.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    pj.write_text(tmp.read_text(encoding="utf-8"), encoding="utf-8")   # in place: no delete needed
    try:
        tmp.unlink()
    except OSError:
        pass
    prog = projects / "_tools" / "progress.py"
    if prog.exists():
        r = subprocess.run([sys.executable, str(prog)], cwd=str(projects), capture_output=True, text=True)
        print("  PROGRESS pages rebuilt" if r.returncode == 0 else "  progress.py failed: " + r.stderr[-300:])
    print(f"scaffold: {made} folder(s) created from the app")


if __name__ == "__main__":
    main()
