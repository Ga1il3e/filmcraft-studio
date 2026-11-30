#!/usr/bin/env python3
r"""FilmCraft database backup: the only copy that exists.

Supabase's free plan takes no automatic backups at all, and everything the
agency has built - every video, deliverable, caption, check, calendar row,
poster and its brief - lives in that one database. This writes the whole thing
to a dated, gzipped JSON file in the archive, where Drive mirrors it off-site.

  python backup.py                 # write today's backup and prune old ones
  python backup.py --out DIR       # somewhere other than <Projects>\_backup
  python backup.py --restore FILE --table videos --dry-run

It reads through the same API the rest of the toolchain uses, so it needs no
Postgres password - only the service key already in sync.env.

What this does NOT cover: files in Supabase Storage (thumbnails, review copies,
poster PNGs). Those are all derived from masters that live in the archive and
on Drive, so they can be regenerated; the database cannot.
"""
import argparse
import datetime
import gzip
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

import fcenv

# Daily copies for two weeks, then one a week for three months. Enough to
# notice a bad migration or a deletion that nobody caught at the time.
KEEP_DAILY = 14
KEEP_WEEKLY = 12
PAGE = 1000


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
    import os
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "FILMCRAFT_PROJECTS", "FILMCRAFT_DRIVE"):
        if os.environ.get(k):
            env[k] = os.environ[k]
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY"):
        if not env.get(k):
            sys.exit(f"{k} missing in _tools/.secrets/sync.env")
    return env


def req(url, headers, method="GET", data=None, timeout=120):
    r = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            body = resp.read()
            return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {url.split('?')[0]} -> {e.code}: "
                           f"{e.read().decode('utf-8', 'ignore')[:300]}")


def tables(url, h):
    """Every table PostgREST exposes, with a column to sort by.

    Discovered rather than listed, so a table added next month is backed up
    without anyone remembering to add it here. The sort column is the table's
    first column, because `id` does not exist on all of them (settings is keyed
    by `key`, workers by `host`) and paging without an order can repeat or miss
    rows.
    """
    spec = req(f"{url}/rest/v1/", h) or {}
    out = {}
    for path, _ in sorted(spec.get("paths", {}).items()):
        name = path.lstrip("/")
        if not name or "/" in name or name.startswith("rpc"):
            continue
        # Swagger 2 puts schemas under definitions, OpenAPI 3 under
        # components.schemas; accept either and fall back to no ordering.
        schemas = spec.get("definitions") or (spec.get("components") or {}).get("schemas") or {}
        props = (schemas.get(name) or {}).get("properties") or {}
        out[name] = next(iter(props), None)
    return out


def fetch(url, h, table, order):
    """Whole table, a page at a time, so a big one cannot be silently cut off."""
    rows, start = [], 0
    by = f"&order={order}" if order else ""
    while True:
        page = req(f"{url}/rest/v1/{table}?select=*{by}&offset={start}&limit={PAGE}", h)
        if not page:
            break
        rows += page
        if len(page) < PAGE:
            break
        start += PAGE
    return rows


def prune(out: Path):
    """Keep every backup for two weeks, then Mondays only for three months."""
    files = sorted(out.glob("filmcraft-*.json.gz"))
    today = datetime.date.today()
    for f in files:
        try:
            d = datetime.date.fromisoformat(f.stem.replace("filmcraft-", "").replace(".json", ""))
        except ValueError:
            continue
        age = (today - d).days
        if age <= KEEP_DAILY:
            continue
        if d.weekday() == 0 and age <= KEEP_WEEKLY * 7:
            continue
        try:
            f.unlink()
            print(f"  pruned {f.name}")
        except OSError as e:
            print(f"  could not prune {f.name}: {e}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", help="where to write (default <Projects>/_backup)")
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()
    env = load_env()
    url = env["SUPABASE_URL"].rstrip("/")
    key = env["SUPABASE_SERVICE_KEY"]
    h = {"apikey": key, "Accept": "application/json"}
    if not key.startswith("sb_"):
        h["Authorization"] = "Bearer " + key

    projects = fcenv.find_projects(env.get("FILMCRAFT_PROJECTS"))
    out = Path(a.out) if a.out else projects / "_backup"
    out.mkdir(parents=True, exist_ok=True)

    found = tables(url, h)
    # An empty backup that reports success is worse than a loud failure.
    if not found:
        sys.exit("backup: the API listed no tables - refusing to write an empty backup")

    dump = {"taken_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "host": fcenv.host(), "project": url, "tables": {}}
    total = 0
    for t, order in found.items():
        if t == "media_inbox":
            continue   # a transport buffer of base64; worthless an hour later
        try:
            rows = fetch(url, h, t, order)
        except RuntimeError as e:
            print(f"  skipped {t}: {e}")
            continue
        dump["tables"][t] = rows
        total += len(rows)
        if not a.quiet:
            print(f"  {t}: {len(rows)}")

    path = out / f"filmcraft-{datetime.date.today().isoformat()}.json.gz"
    with gzip.open(path, "wt", encoding="utf-8") as f:
        json.dump(dump, f, ensure_ascii=False, separators=(",", ":"))
    kb = path.stat().st_size // 1024
    print(f"backup: {total} rows from {len(dump['tables'])} tables -> {path} ({kb} KB)")

    # Off-site: Drive mirrors the library folder, so a copy there survives the PC.
    drive = fcenv.find_drive(env.get("FILMCRAFT_DRIVE"))
    if drive:
        try:
            dest = drive / "_backup"
            dest.mkdir(parents=True, exist_ok=True)
            (dest / path.name).write_bytes(path.read_bytes())
            print(f"backup: copied to the Drive library")
        except OSError as e:
            print(f"backup: could not copy to Drive: {e}")
    else:
        print("backup: Drive is not mirrored here, so this copy is on this machine only")

    prune(out)


if __name__ == "__main__":
    main()
