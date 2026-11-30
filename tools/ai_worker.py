#!/usr/bin/env python3
r"""FilmCraft AI worker: runs on the clinic PC. Claude (the director) queues asset jobs in the database;
this worker generates them with Google AI Studio (Gemini image models = "Nano Banana", Veo for video,
Gemini TTS for voice), saves the files into the Drive library and marks the job done.

  python ai_worker.py            # one pass: take every queued job, generate, save, update
  python ai_worker.py --loop     # keep running, check every 60 s (use with Task Scheduler "at logon")
  python ai_worker.py --test     # one small image to check the key, no database

Settings: the same sync.env as filmcraft_sync.py (E:\FilmCraft\Projects\_tools\.secrets\sync.env or ~\.filmcraft\sync.env):
  SUPABASE_URL, SUPABASE_SERVICE_KEY, FILMCRAFT_DRIVE   (already there)
  GEMINI_API_KEY=...   Google AI Studio key. Optional: if it is not in sync.env the worker
                       reuses the key Flow already keeps at ~\.flow-mcp\gemini-key, so the
                       key only ever exists in one place on this PC.

Files land in  <FILMCRAFT_DRIVE>\<Client>\Assets\<job-id>.<ext>  and Drive for desktop uploads them;
the Apps Script (drive_ids.gs) then links the Drive file id so the app can show them.
Until the Drive library is mounted the worker keeps generating and stages the files in
E:\FilmCraft\Projects\_assets\<Client>\Assets\, marks the job done with staged_local in
result_meta, and moves them into Drive by itself on the first pass after Drive appears.
"""
import argparse, base64, json, os, sys, time, urllib.request, urllib.error
from pathlib import Path

GEMINI = "https://generativelanguage.googleapis.com/v1beta"


def load_env():
    env = {}
    here = Path(__file__).resolve().parent
    for p in [here / ".secrets" / "sync.env", Path.home() / ".filmcraft" / "sync.env", Path.home() / ".config" / "filmcraft" / "sync.env"]:
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                if "=" in line and not line.strip().startswith("#"):
                    k, v = line.split("=", 1); env.setdefault(k.strip(), v.strip().strip('"'))
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "FILMCRAFT_DRIVE", "GEMINI_API_KEY"):
        if os.environ.get(k): env[k] = os.environ[k]
    # Google AI Studio key: sync.env first, otherwise reuse the key the Flow MCP
    # already keeps on this PC, so there is only ever one copy of it.
    if not env.get("GEMINI_API_KEY"):
        for f in [Path.home() / ".flow-mcp" / "gemini-key", Path.home() / ".gemini" / "gemini-key"]:
            try:
                if f.exists():
                    v = f.read_text(encoding="utf-8").strip()
                    if v:
                        env["GEMINI_API_KEY"] = v
                        env["_key_source"] = str(f)
                        break
            except OSError:
                pass
    return env


def http(url, method="GET", body=None, headers=None, timeout=300, raw=False):
    data = json.dumps(body).encode() if isinstance(body, (dict, list)) else body
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            b = r.read()
            return b if raw else (json.loads(b) if b else None)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {url.split('?')[0]} -> {e.code}: {e.read().decode('utf-8', 'ignore')[:600]}")


class DB:
    def __init__(self, env):
        self.url = env["SUPABASE_URL"].rstrip("/"); key = env["SUPABASE_SERVICE_KEY"]
        self.h = {"apikey": key, "Prefer": "return=representation"}
        if not key.startswith("sb_"): self.h["Authorization"] = f"Bearer {key}"
    def get(self, path): return http(f"{self.url}/rest/v1/{path}", headers=self.h) or []
    def patch(self, table, id, row): return http(f"{self.url}/rest/v1/{table}?id=eq.{id}", "PATCH", row, self.h)


# ---------------------------------------------------------------- generators
def gen_image(env, job):
    model = job.get("model") or "gemini-2.5-flash-image"
    prompt = job["prompt"]
    if job.get("style"): prompt += f"\n\nStyle: {job['style']}"
    if job.get("negative_prompt"): prompt += f"\n\nDo not include: {job['negative_prompt']}"
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": job.get("aspect") or "16:9"}}}
    body["generationConfig"].update((job.get("params") or {}).get("generationConfig", {}))
    r = http(f"{GEMINI}/models/{model}:generateContent?key={env['GEMINI_API_KEY']}", "POST", body, timeout=240)
    for cand in r.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            if "inlineData" in part:
                mime = part["inlineData"].get("mimeType", "image/png")
                return base64.b64decode(part["inlineData"]["data"]), ("jpg" if "jpeg" in mime else "png"), {"model": model, "mime": mime}
    raise RuntimeError("no image in response: " + json.dumps(r)[:400])


def gen_video(env, job):
    model = job.get("model") or "veo-3.1-fast-generate-preview"
    params = {"aspectRatio": job.get("aspect") or "9:16", **(job.get("params") or {}).get("parameters", {})}
    r = http(f"{GEMINI}/models/{model}:predictLongRunning?key={env['GEMINI_API_KEY']}", "POST",
             {"instances": [{"prompt": job["prompt"] + (f"\n\nStyle: {job['style']}" if job.get("style") else "")}], "parameters": params})
    name = r["name"]
    for _ in range(90):                      # up to ~15 min
        time.sleep(10)
        op = http(f"{GEMINI}/{name}?key={env['GEMINI_API_KEY']}")
        if op.get("done"):
            if "error" in op: raise RuntimeError(json.dumps(op["error"])[:400])
            samples = op.get("response", {}).get("generateVideoResponse", {}).get("generatedSamples", [])
            if not samples: raise RuntimeError("no video in response: " + json.dumps(op)[:400])
            uri = samples[0]["video"]["uri"]
            data = http(uri + ("&" if "?" in uri else "?") + f"key={env['GEMINI_API_KEY']}", raw=True, timeout=600)
            return data, "mp4", {"model": model, "operation": name}
    raise RuntimeError("video generation timed out")


def gen_voice(env, job):
    model = job.get("model") or "gemini-2.5-flash-preview-tts"
    p = job.get("params") or {}
    body = {"contents": [{"parts": [{"text": job["prompt"]}]}],
            "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": p.get("voice", "Kore")}}}}}
    r = http(f"{GEMINI}/models/{model}:generateContent?key={env['GEMINI_API_KEY']}", "POST", body, timeout=240)
    part = r["candidates"][0]["content"]["parts"][0]["inlineData"]
    pcm = base64.b64decode(part["data"])
    import io, wave
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(pcm)
    return buf.getvalue(), "wav", {"model": model, "voice": p.get("voice", "Kore"), "mime": part.get("mimeType")}


GEN = {"image": gen_image, "video": gen_video, "voice": gen_voice}


def staging_dir():
    """Where generated assets wait while the Drive library is not mounted."""
    d = Path(__file__).resolve().parent.parent / "_assets"
    d.mkdir(parents=True, exist_ok=True)
    return d


def drive_root(env):
    """The Drive library folder, or None when it is not mounted on this PC."""
    p = Path(env.get("FILMCRAFT_DRIVE") or r"G:\My Drive\FilmCraft-Library")
    try:
        return p if p.exists() else None
    except OSError:
        return None  # drive letter present but not a mounted file system


def promote_staged(db, drive):
    """Move assets that were staged on this PC into the Drive library."""
    stage = staging_dir(); moved = 0
    for src in stage.rglob("*"):
        if not src.is_file():
            continue
        rel = src.relative_to(stage)
        dst = drive / rel
        try:
            dst.parent.mkdir(parents=True, exist_ok=True)
            if dst.exists(): src.unlink()
            else: src.replace(dst)
            moved += 1
        except OSError as e:
            print("could not move", rel, e); continue
        jid = src.stem
        try:
            rows = db.get(f"asset_jobs?id=eq.{jid}&select=result_meta")
            if rows:
                meta = rows[0].get("result_meta") or {}
                meta.pop("staged_local", None); meta.pop("local_path", None)
                db.patch("asset_jobs", jid, {"result_meta": meta})
        except Exception as e:
            print("could not clear staged flag for", jid[:8], e)
    if moved: print(f"moved {moved} staged asset(s) into the Drive library", flush=True)
    return moved


# ---------------------------------------------------------------- main loop
def run_once(env, db, drive):
    # Images are drawn in Google Flow (free), which a person drives from Chrome;
    # this worker must leave those jobs alone rather than burn them against the
    # paid API, which has no free tier for images and answers 429 limit: 0.
    jobs = db.get("asset_jobs?status=eq.queued&provider=neq.google-flow&order=created_at.asc&limit=10")
    if not jobs:
        waiting = db.get("asset_jobs?status=eq.queued&provider=eq.google-flow&select=id")
        print(f"no queued jobs for this worker" + (f" ({len(waiting)} waiting for a Flow run)" if waiting else ""))
        return 0
    done = 0
    for j in jobs:
        jid = j["id"]; kind = j["kind"]
        if kind not in GEN:
            db.patch("asset_jobs", jid, {"status": "failed", "error": f"kind {kind} not supported by this worker"}); continue
        db.patch("asset_jobs", jid, {"status": "running", "started_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "attempts": (j.get("attempts") or 0) + 1})
        print(f"{jid[:8]} {kind} ({j.get('purpose')}) for {j.get('client_id')} …", end=" ", flush=True)
        try:
            data, ext, meta = GEN[kind](env, j)
            client = j.get("client_id") or "_shared"
            rel = f"{client}/Assets/{jid}.{ext}"
            root, staged = (drive, False) if drive is not None else (staging_dir(), True)
            out = root / client / "Assets" / f"{jid}.{ext}"
            out.parent.mkdir(parents=True, exist_ok=True); out.write_bytes(data)
            extra = {"staged_local": True, "local_path": str(out)} if staged else {}
            db.patch("asset_jobs", jid, {"status": "done", "result_drive_path": rel, "result_meta": {**meta, "bytes": len(data), **extra},
                                         "finished_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "error": None})
            print(f"ok -> {out} ({len(data)//1024} KB)" + (" [staged on this PC]" if staged else "")); done += 1
        except Exception as e:
            msg = str(e)[:900]
            status = "queued" if (j.get("attempts") or 0) < 2 and ("429" in msg or "503" in msg) else "failed"
            db.patch("asset_jobs", jid, {"status": status, "error": msg})
            print("FAILED:", msg if len(msg) < 1200 else msg[:1200] + " …", flush=True)
            if "429" in msg and "limit: 0" in msg:
                print("  ^ this model has no free quota: enable billing on the Google Cloud project\n"
                      "    behind the API key, or set a different model in the app under Settings.",
                      flush=True)
    return done


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--loop", action="store_true"); ap.add_argument("--test", action="store_true")
    ap.add_argument("--every", type=int, default=60)
    a = ap.parse_args(); env = load_env()
    if a.test:
        if not env.get("GEMINI_API_KEY"): sys.exit("No Google AI Studio key found (sync.env or ~/.flow-mcp/gemini-key)")
        data, ext, meta = gen_image(env, {"prompt": "A calm, modern medical laboratory in Pokhara, Nepal, soft daylight, no people, no text", "aspect": "16:9"})
        Path("ai_worker_test." + ext).write_bytes(data); print("ok:", meta, "-> ai_worker_test." + ext); return
    # The key is the only hard requirement. Without the Drive library mounted the
    # worker still generates and stages the files in Projects\_assets, then moves
    # them into Drive by itself as soon as Drive appears.
    said = set()
    while True:
        env = load_env()
        if env.get("GEMINI_API_KEY"): break
        msg = "No Google AI Studio key: add GEMINI_API_KEY to _tools/.secrets/sync.env, or let Flow save one at ~/.flow-mcp/gemini-key"
        if msg not in said: print("waiting:", msg, flush=True); said.add(msg)
        if not a.loop: sys.exit(1)
        time.sleep(60)
    drive = drive_root(env)
    print("worker ready | key from:", env.get("_key_source", "sync.env"),
          "| output:", drive or f"{staging_dir()} (Drive not mounted yet)", flush=True)
    db = DB(env)
    while True:
        try:
            env = load_env()
            now = drive_root(env)
            if now is not None and drive is None:
                print("Drive library appeared:", now, flush=True)
            drive = now
            if drive is not None: promote_staged(db, drive)
            run_once(env, db, drive)
        except Exception as e:
            print("worker error:", e)
        if not a.loop: break
        time.sleep(a.every)


if __name__ == "__main__":
    main()
