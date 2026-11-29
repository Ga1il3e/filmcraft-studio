#!/usr/bin/env python3
r"""FilmCraft AI worker: runs on the clinic PC. Claude (the director) queues asset jobs in the database;
this worker generates them with Google AI Studio (Gemini image models = "Nano Banana", Veo for video,
Gemini TTS for voice), saves the files into the Drive library and marks the job done.

  python ai_worker.py            # one pass: take every queued job, generate, save, update
  python ai_worker.py --loop     # keep running, check every 60 s (use with Task Scheduler "at logon")
  python ai_worker.py --test     # one small image to check the key, no database

Settings: the same sync.env as filmcraft_sync.py (E:\FilmCraft\Projects\_tools\.secrets\sync.env or ~\.filmcraft\sync.env):
  SUPABASE_URL, SUPABASE_SERVICE_KEY, FILMCRAFT_DRIVE   (already there)
  GEMINI_API_KEY=...                                     (Google AI Studio -> Get API key)

Files land in  <FILMCRAFT_DRIVE>\<Client>\Assets\<job-id>.<ext>  and Drive for desktop uploads them;
the Apps Script (drive_ids.gs) then links the Drive file id so the app can show them.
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


# ---------------------------------------------------------------- main loop
def run_once(env, db, drive):
    jobs = db.get("asset_jobs?status=eq.queued&order=created_at.asc&limit=10")
    if not jobs:
        print("no queued jobs"); return 0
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
            out = drive / client / "Assets" / f"{jid}.{ext}"
            out.parent.mkdir(parents=True, exist_ok=True); out.write_bytes(data)
            db.patch("asset_jobs", jid, {"status": "done", "result_drive_path": rel, "result_meta": {**meta, "bytes": len(data)},
                                         "finished_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "error": None})
            print(f"ok → {rel} ({len(data)//1024} KB)"); done += 1
        except Exception as e:
            msg = str(e)[:900]
            status = "queued" if (j.get("attempts") or 0) < 2 and ("429" in msg or "503" in msg) else "failed"
            db.patch("asset_jobs", jid, {"status": status, "error": msg})
            print("FAILED:", msg[:200])
    return done


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--loop", action="store_true"); ap.add_argument("--test", action="store_true")
    ap.add_argument("--every", type=int, default=60)
    a = ap.parse_args(); env = load_env()
    if not env.get("GEMINI_API_KEY"): sys.exit("GEMINI_API_KEY missing in sync.env (Google AI Studio → Get API key)")
    if a.test:
        data, ext, meta = gen_image(env, {"prompt": "A calm, modern medical laboratory in Pokhara, Nepal, soft daylight, no people, no text", "aspect": "16:9"})
        Path("ai_worker_test." + ext).write_bytes(data); print("ok:", meta, "→ ai_worker_test." + ext); return
    db = DB(env); drive = Path(env.get("FILMCRAFT_DRIVE", r"G:\My Drive\FilmCraft-Library"))
    if not drive.exists(): sys.exit(f"Drive folder not found: {drive} (is Google Drive for desktop running?)")
    while True:
        try: run_once(env, db, drive)
        except Exception as e: print("worker error:", e)
        if not a.loop: break
        time.sleep(a.every)


if __name__ == "__main__":
    main()
