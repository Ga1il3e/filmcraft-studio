#!/usr/bin/env python3
r"""Turn videos started in the app into real folders in the archive.

Someone can now press "New video" in FilmCraft Studio - on a phone, on the way
to a clinic - and the row lands in the database with `scaffold_pending` set and
a provisional folder name ("pending/..."). This script, run on whichever
machine holds the archive, creates the real folder and tells the database what
it is called.

  python scaffold.py                 # do whatever is waiting
  python scaffold.py --dry-run

Both machines may build folders for any clinic. Two things make that safe:
each pending row is claimed atomically, so only one machine ever builds it,
and the running number is floored by what the shared database already knows,
so the other machine's folders are counted even though they are not on this
disk. FILMCRAFT_CLINICS is therefore optional - it narrows which app-started
folders THIS machine builds, and is not a permission. Nobody is limited to a
clinic by it: anyone can produce for any clinic their archive holds.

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
import re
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
    h = {"apikey": key, "Content-Type": "application/json", "Prefer": "return=representation"}
    if not key.startswith("sb_"):
        h["Authorization"] = "Bearer " + key

    projects = fcenv.find_projects(env.get("FILMCRAFT_PROJECTS"))
    pj = projects / "progress.json"
    if not pj.exists():
        print(f"scaffold: no progress.json at {pj} - this machine does not hold the archive")
        return

    # FILMCRAFT_CLINICS narrows which app-started folders this machine builds.
    # It is a division of labour, not a permission: it does not limit what
    # anyone can see, review or produce. Unset means "build anything waiting",
    # which is safe because of the claim below.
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

    def db_max_nn(client):
        """The highest running number the database has for this clinic.

        The other machine's folders are not on this disk, so next_nn() cannot
        see them. Without this, two machines producing for the same clinic
        would both hand out the same number."""
        try:
            got = req(f"{url}/rest/v1/videos?client_id=eq.{client}&select=folder", h) or []
        except RuntimeError:
            return 0
        best = 0
        for r in got:
            m = re.match(r"\d{4}-\d{2}-\d{2}_(\d{2})_", r.get("folder") or "")
            if m:
                best = max(best, int(m.group(1)))
        return best

    for v in rows:
        client = v["client_id"]
        if client not in data.get("clients", {}):
            print(f"  skipped {v['title']!r}: unknown client {client}")
            continue

        # Claim it before building anything. The filter is part of the UPDATE,
        # so if the other machine got here first this returns nothing and we
        # leave the row alone rather than building a second folder for it.
        if not a.dry_run:
            try:
                won = req(f"{url}/rest/v1/videos?id=eq.{v['id']}&scaffold_pending=is.true", h, "PATCH",
                          json.dumps({"scaffold_pending": False}).encode()) or []
            except RuntimeError as e:
                print(f"  skipped {v['title']!r}: could not claim it: {e}")
                continue
            if not won:
                print(f"  {v['title']!r} is already being built by the other machine")
                continue
        # The app's folder is "pending/<slug>-<random>"; keep the slug, drop the rest.
        slug = (v.get("folder") or "").split("/", 1)[-1].rsplit("-", 1)[0] or None
        date = v.get("concept_date") or datetime.date.today().isoformat()
        try:
            entry = new_video.make(str(projects), data, client, v["title"], slug, v.get("format") or "",
                                   v.get("length_s"), bool(v.get("real_voice")), v.get("summary") or "",
                                   date, a.dry_run, nn_floor=db_max_nn(client))
        except SystemExit as e:
            # We hold the claim and built nothing. Give it back, or the row is
            # stranded: no folder, and no machine will ever pick it up again.
            print(f"  skipped {v['title']!r}: {e}")
            if not a.dry_run:
                try:
                    req(f"{url}/rest/v1/videos?id=eq.{v['id']}", h, "PATCH",
                        json.dumps({"scaffold_pending": True}).encode())
                except RuntimeError as e2:
                    print(f"    and could not release the claim: {e2}")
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
            # The folder is on disk and the claim is already taken, so the next
            # run will not build a second one. The row just does not know its
            # folder name yet; the next sync ingests it from disk anyway.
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
