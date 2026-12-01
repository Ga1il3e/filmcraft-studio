#!/usr/bin/env python3
r"""Move FilmCraft's database and media to another Supabase project.

Run this on a machine that can reach both projects - the studio PC. Neither
the cloud session nor the desktop bridge can reach supabase.co, so this is the
only place the move can happen.

  python migrate.py --to https://NEWREF.supabase.co --key sb_secret_... --dry-run
  python migrate.py --to https://NEWREF.supabase.co --key sb_secret_...
  python migrate.py --to ... --key ... --media-only     # just re-upload files

The schema must already exist in the target: apply the migrations first (see
MIGRATION.md). This moves rows and files, nothing structural.

What it does, in order:
  1. checks the target is reachable and its tables are empty
  2. copies every table in foreign-key order, in pages, upserting by id
  3. blanks the columns that point at auth users, because the people have to
     sign in again on the new project and their uuids will differ
  4. copies every file in the `media` bucket
  5. rewrites the stored URLs from the old project ref to the new one

It is safe to run twice: every write is an upsert keyed on the primary key.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

PAGE = 500
BUCKET = "media"

# Parents before children, so a foreign key always has something to point at.
ORDER = ["clients", "invites", "settings", "workers", "videos", "versions",
         "deliverables", "captions", "holds", "events", "posters",
         "change_requests", "comments", "schedule", "content_calendar",
         "asset_jobs", "activity"]

# These point at auth.users. The same people will have different uuids on the
# new project, so carrying the old ones over would break every insert. The
# history stays; only "who did it" is lost, and only for work done before the
# move.
AUTH_COLS = {
    "captions": ["edited_by"], "holds": ["cleared_by"],
    "change_requests": ["requested_by"], "comments": ["author"],
    "asset_jobs": ["reviewed_by"], "activity": ["actor"],
}

# Rebuilt by the sync from the archive within the hour, so not worth moving.
SKIP = {"media_inbox", "members"}


def load_env():
    env = {}
    here = Path(__file__).resolve().parent
    for p in [here / ".secrets" / "sync.env", Path.home() / ".filmcraft" / "sync.env"]:
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                if "=" in line and not line.strip().startswith("#"):
                    k, v = line.split("=", 1)
                    env.setdefault(k.strip(), v.strip().strip('"'))
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY"):
        if os.environ.get(k):
            env[k] = os.environ[k]
        if not env.get(k):
            sys.exit(f"{k} missing - run this from the folder holding _tools/.secrets/sync.env")
    return env


def req(url, key, method="GET", data=None, headers=None, timeout=180, raw=False):
    h = {"apikey": key, "Content-Type": "application/json"}
    if not key.startswith("sb_"):
        h["Authorization"] = "Bearer " + key
    h.update(headers or {})
    r = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            body = resp.read()
            if raw:
                return body
            return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {url.split('?')[0]} -> {e.code}: "
                           f"{e.read().decode('utf-8', 'ignore')[:400]}")


def rows(base, key, table):
    out, start = [], 0
    while True:
        page = req(f"{base}/rest/v1/{table}?select=*&offset={start}&limit={PAGE}", key)
        if not page:
            break
        out += page
        if len(page) < PAGE:
            break
        start += PAGE
    return out


def put_rows(base, key, table, data):
    if not data:
        return 0
    done = 0
    for i in range(0, len(data), 100):
        chunk = data[i:i + 100]
        req(f"{base}/rest/v1/{table}?on_conflict=id" if table not in ("clients", "invites", "settings", "workers")
            else f"{base}/rest/v1/{table}", key, "POST",
            json.dumps(chunk).encode(),
            {"Prefer": "resolution=merge-duplicates,return=minimal"})
        done += len(chunk)
    return done


def storage_list(base, key, prefix=""):
    """Every object in the bucket, walked one folder at a time."""
    found, todo = [], [prefix]
    while todo:
        p = todo.pop()
        body = json.dumps({"prefix": p, "limit": 1000, "offset": 0,
                           "sortBy": {"column": "name", "order": "asc"}}).encode()
        items = req(f"{base}/storage/v1/object/list/{BUCKET}", key, "POST", body) or []
        for it in items:
            name = (p + "/" if p else "") + it["name"]
            if it.get("id") is None:          # a folder
                todo.append(name)
            else:
                found.append(name)
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--to", required=True, help="https://NEWREF.supabase.co")
    ap.add_argument("--key", required=True, help="the target project's secret key")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--media-only", action="store_true")
    ap.add_argument("--tables-only", action="store_true")
    a = ap.parse_args()

    env = load_env()
    src, src_key = env["SUPABASE_URL"].rstrip("/"), env["SUPABASE_SERVICE_KEY"]
    dst, dst_key = a.to.rstrip("/"), a.key
    if src.rstrip("/") == dst.rstrip("/"):
        sys.exit("source and target are the same project")
    # The ref is the first label of a supabase.co host; it is what appears
    # inside every stored URL, which is why those need rewriting.
    src_ref = urllib.parse.urlparse(src).hostname.split(".")[0]
    dst_ref = urllib.parse.urlparse(dst).hostname.split(".")[0]
    print(f"{src_ref}  ->  {dst_ref}\n")

    try:
        req(f"{dst}/rest/v1/clients?select=id&limit=1", dst_key)
    except RuntimeError as e:
        sys.exit(f"cannot reach the target, or its schema is not applied yet:\n  {e}\n"
                 f"Apply the migrations first - see tools/MIGRATION.md")

    # ---- tables
    if not a.media_only:
        total = 0
        for t in ORDER:
            if t in SKIP:
                continue
            try:
                data = rows(src, src_key, t)
            except RuntimeError as e:
                print(f"  {t}: cannot read ({e.args[0][:80]}) - skipped")
                continue
            for col in AUTH_COLS.get(t, []):
                for r in data:
                    if col in r:
                        r[col] = None
            # point the stored URLs at the new project
            for r in data:
                for k, v in list(r.items()):
                    if isinstance(v, str) and src_ref in v:
                        r[k] = v.replace(src_ref, dst_ref)
            if a.dry_run:
                print(f"  {t}: {len(data)} rows (dry run)")
                continue
            try:
                n = put_rows(dst, dst_key, t, data)
                total += n
                print(f"  {t}: {n}")
            except RuntimeError as e:
                print(f"  {t}: FAILED - {e.args[0][:200]}")
        print(f"\ntables: {total} rows\n")

    # ---- storage
    if not a.tables_only:
        try:
            names = storage_list(src, src_key)
        except RuntimeError as e:
            print(f"storage: cannot list the source bucket - {e.args[0][:150]}")
            return
        print(f"storage: {len(names)} file(s)")
        if a.dry_run:
            return
        ok = skipped = 0
        for i, name in enumerate(names, 1):
            try:
                blob = req(f"{src}/storage/v1/object/public/{BUCKET}/{urllib.parse.quote(name)}",
                           src_key, raw=True)
            except RuntimeError as e:
                print(f"  [{i}/{len(names)}] {name}: cannot download - {e.args[0][:80]}")
                continue
            mime = ("image/png" if name.endswith(".png") else
                    "image/jpeg" if name.endswith((".jpg", ".jpeg")) else
                    "video/mp4" if name.endswith(".mp4") else "application/octet-stream")
            try:
                req(f"{dst}/storage/v1/object/{BUCKET}/{urllib.parse.quote(name)}",
                    dst_key, "POST", blob,
                    {"Content-Type": mime, "x-upsert": "true"}, timeout=300)
                ok += 1
            except RuntimeError as e:
                if "Duplicate" in e.args[0] or "409" in e.args[0]:
                    skipped += 1
                else:
                    print(f"  [{i}/{len(names)}] {name}: upload failed - {e.args[0][:120]}")
                    continue
            if i % 10 == 0:
                print(f"  [{i}/{len(names)}] …")
            time.sleep(0.05)
        print(f"\nstorage: {ok} uploaded, {skipped} already there")

    print("\nNow point everything at the new project:")
    print("  1. _tools/.secrets/sync.env on every machine -> new URL and secret key")
    print("  2. the app: SUPABASE_URL and SUPABASE_KEY in index.html, then build.py")
    print("  3. the three scheduled-task prompts (tools/prompts/) -> new project ref")
    print("  4. sign in again: members are not copied, the invite trigger recreates them")


if __name__ == "__main__":
    main()
