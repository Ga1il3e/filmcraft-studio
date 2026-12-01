#!/usr/bin/env python3
"""Start one or many new videos in the FilmCraft archive (E:\\FilmCraft\\Projects) in one step.

For each video it creates  <Projects>/<Client>/YYYY-MM-DD_NN_<slug>/  with 01-concept 02-sources/{ai,voice,music,
client-supplied} 03-build 04-final 05-versions, a CHECKPOINT.md, a concept entry in progress.json, and then
rebuilds the PROGRESS.md pages with _tools/progress.py. NN is the client's next running number.
A real-voice video (a doctor or staff member speaking in their own words) also gets 03-build/script.txt and
terms.txt to fill BEFORE any transcription (TOOLCHAIN.md -> "Real-voice captions").

One video:
  python3 new_video.py <Projects> <Client> "<Title>" [--slug s] [--format "A · Know Your Test"] [--length 45]
                       [--real-voice] [--summary "..."] [--date 2026-11-02] [--dry-run]
Many videos (a topic plan): a CSV with a header row
  client,title,slug,format,length_s,real_voice,summary
  python3 new_video.py <Projects> --batch topics.csv [--dry-run]

<Client> is a key of progress.json "clients": APL, Gandaki-Health-Care, Kesar-Medispa, Pokhara-Gastro.
Runs on the PC's shell (device_bash, $HOME/mnt/FilmCraft/Projects) or anywhere the Projects folder is mounted.
"""
import argparse, csv, datetime, json, os, re, subprocess, sys

SUB = ['01-concept', '02-sources/ai', '02-sources/voice', '02-sources/music', '02-sources/client-supplied',
       '03-build', '04-final', '05-versions']


def slugify(t):
    s = re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')
    return s[:48].strip('-') or 'video'


def next_nn(cdir):
    nn = [int(m.group(1)) for d in (os.listdir(cdir) if os.path.isdir(cdir) else [])
          if (m := re.match(r'\d{4}-\d{2}-\d{2}_(\d{2})_', d))]
    return max(nn, default=0) + 1


def checkpoint_md(client_name, title, fmt, length, real_voice, summary, date):
    rv = ("\n**Real voice:** yes. Before any transcription: get the speaker's script into `03-build/script.txt` "
          "(one caption-sized line per line), review it, fill `03-build/terms.txt` (TOOLCHAIN.md → \"Real-voice captions\").\n"
          if real_voice else "")
    return f"""# {client_name} · {title} — checkpoint

**Status:** concept ({date}).
**Format:** {fmt or '—'}{f', ~{length} s' if length else ''}.
**Concept doc:** — (export to `01-concept/concept-doc-export.md` and link it here).
{rv}
## In one line

{summary or '—'}

## Files

- `01-concept/` concept doc export, scripts, prompts, briefs
- `02-sources/` ai · voice · music · client-supplied (everything as received; rejected tries as `REJECTED-<reason>`)
- `03-build/` video.json versions, helper scripts, transcripts{', script.txt, terms.txt' if real_voice else ''}
- `04-final/` current deliverables · `05-versions/` every superseded delivery

## Still open

—

## Versions

| Version | Date | Length | What changed | Folder |
| --- | --- | --- | --- | --- |
| concept | {date} | {f'~{length} s planned' if length else ''} | Concept | 01-concept/ |
"""


def make(projects, data, client, title, slug, fmt, length, real_voice, summary, date, dry, nn_floor=0):
    if client not in data['clients']:
        sys.exit(f'unknown client {client!r}; use one of: {", ".join(data["clients"])}')
    cdir = os.path.join(projects, client)
    # next_nn only sees this disk. With two machines producing for the same
    # clinic, the other one's folders are invisible here, so the caller can
    # raise the floor from what the shared database already knows about.
    nn = max(next_nn(cdir), int(nn_floor) + 1)
    name = f'{date}_{nn:02d}_{slug or slugify(title)}'
    vdir = os.path.join(cdir, name)
    print(('would create ' if dry else 'created ') + vdir)
    entry = {'date': date, 'client': client, 'video': name, 'title': title, 'checkpoint': 'concept', 'version': '',
             'length_s': float(length) if length else None, 'summary': summary or f'{fmt or "New video"}: {title}.',
             'result': 'Folder created; concept to write.', 'files': ['CHECKPOINT.md'], 'lessons': []}
    if dry:
        return entry
    for s in SUB:
        os.makedirs(os.path.join(vdir, s), exist_ok=True)
    cp = os.path.join(vdir, 'CHECKPOINT.md')
    if not os.path.exists(cp):
        open(cp, 'w', encoding='utf-8').write(checkpoint_md(data['clients'][client]['name'], title, fmt, length, real_voice, summary, date))
    if real_voice:
        sp, tp = os.path.join(vdir, '03-build', 'script.txt'), os.path.join(vdir, '03-build', 'terms.txt')
        if not os.path.exists(sp):
            open(sp, 'w', encoding='utf-8').write('# The speaker\'s script, one caption-sized line per line (paste as text).\n')
        if not os.path.exists(tp):
            open(tp, 'w', encoding='utf-8').write('# spelling | how it is said | note   (one term per line)\n')
    data['entries'].append(entry)
    return entry


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('projects'); ap.add_argument('client', nargs='?'); ap.add_argument('title', nargs='?')
    ap.add_argument('--slug'); ap.add_argument('--format', default=''); ap.add_argument('--length')
    ap.add_argument('--real-voice', action='store_true'); ap.add_argument('--summary', default='')
    ap.add_argument('--date', default=datetime.date.today().isoformat()); ap.add_argument('--batch')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    pj = os.path.join(a.projects, 'progress.json')
    data = json.load(open(pj, encoding='utf-8'))
    rows = []
    if a.batch:
        for r in csv.DictReader(open(a.batch, encoding='utf-8-sig')):
            rows.append((r['client'].strip(), r['title'].strip(), (r.get('slug') or '').strip(), (r.get('format') or '').strip(),
                         (r.get('length_s') or '').strip(), (r.get('real_voice') or '').strip().lower() in ('1', 'y', 'yes', 'true'),
                         (r.get('summary') or '').strip()))
    elif a.client and a.title:
        rows.append((a.client, a.title, a.slug, a.format, a.length, a.real_voice, a.summary))
    else:
        ap.error('give <Client> "<Title>", or --batch topics.csv')
    for client, title, slug, fmt, length, rv, summary in rows:
        make(a.projects, data, client, title, slug, fmt, length, rv, summary, a.date, a.dry_run)
    if a.dry_run:
        return
    data['updated'] = a.date
    tmp = pj + '.tmp'
    json.dump(data, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    open(pj, 'w', encoding='utf-8').write(open(tmp, encoding='utf-8').read())   # rewrite in place (no delete needed)
    try:
        os.remove(tmp)
    except OSError:
        pass
    prog = os.path.join(a.projects, '_tools', 'progress.py')
    if os.path.exists(prog):
        r = subprocess.run([sys.executable, prog], cwd=a.projects, capture_output=True, text=True)
        print('PROGRESS pages rebuilt' if r.returncode == 0 else 'progress.py failed: ' + r.stderr[-300:])
    print(f'{len(rows)} video(s) logged in progress.json. Mirror it to project doc progress/progress.json.')


if __name__ == '__main__':
    main()
