
import { render, Component } from 'preact';
import { useState, useEffect, useMemo, useCallback } from 'preact/hooks';
import { html } from 'htm/preact';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://qvxnjgboryymjotclvoz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_GxhGqP-AOYjicsiA4IezXw_zjKw7QcU';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });

let NepaliDate = null;
import('nepali-date-converter').then(m => { NepaliDate = m.default || m.NepaliDate; window.dispatchEvent(new Event('bs-ready')); }).catch(() => {});
const BS_MONTHS = ['बैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुस','माघ','फागुन','चैत'];
const NE_DIGITS = s => String(s).replace(/\d/g, d => '०१२३४५६७८९'[d]);
function bs(dateStr) { try { if (!NepaliDate) return ''; const d = new NepaliDate(new Date(dateStr + 'T12:00:00')); return NE_DIGITS(d.getDate()) + ' ' + BS_MONTHS[d.getMonth()]; } catch { return ''; } }

const CLIENTS = [['', 'All'], ['APL', 'APL'], ['Gandaki-Health-Care', 'Gandaki'], ['Kesar-Medispa', 'Kesar'], ['Pokhara-Gastro', 'Pokhara Gastro']];
const CLIENT_NAME = Object.fromEntries(CLIENTS.slice(1));
const STATUS = { concept: 'Concept', in_production: 'In production', in_review: 'In review', changes_requested: 'Changes requested', approved: 'Approved', scheduled: 'Scheduled', posted: 'Posted', on_hold: 'On hold', archived: 'Archived', draft: 'Draft', rejected: 'Rejected', queued: 'Queued', running: 'Generating', done: 'Ready to review', failed: 'Failed', cancelled: 'Cancelled' };
const PLATFORMS = [['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['instagram', 'Instagram']];
const fmtDate = s => s ? new Date(s.length > 10 ? s : s + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtLen = s => { if (s == null) return '—'; s = Math.round(+s); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`; };
const iso = d => d.toISOString().slice(0, 10);
const parseTc = t => { if (!t) return null; const m = String(t).trim().match(/^(\d+):(\d{1,2})$/); return m ? +m[1] * 60 + +m[2] : (isNaN(+t) ? null : +t); };

let toastSet = null;
let toastTimer = null;
function toast(msg, err, action) {
  clearTimeout(toastTimer);
  toastSet && toastSet({ msg, err, action });
  toastTimer = setTimeout(() => toastSet && toastSet(null), action ? 9000 : err ? 6000 : 2500);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* One unchanging URL means a browser - and an installed home-screen copy in
   particular - can hold a build for days without anyone noticing. Every build
   is stamped, the stamp is published beside the page, and the app compares
   them on wake and every ten minutes. */
const BUILD = (document.querySelector('meta[name=build]') || {}).content || 'dev';
function watchForUpdate(onStale) {
  let stopped = false;
  const check = async () => {
    if (stopped || document.hidden || !navigator.onLine) return;
    try {
      const r = await fetch('version.txt?cb=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const live = (await r.text()).trim();
      if (live && BUILD !== 'dev' && live !== BUILD) { stopped = true; onStale(live); }
    } catch { /* offline, or the file is not published yet: try again later */ }
  };
  check();
  setInterval(check, 600000);
  addEventListener('visibilitychange', check);
}
/* A dropped connection on a phone should not look like an empty page: retry the
   read twice, quietly, before giving up. */
async function q(p, { retries = 2, quiet = false } = {}) {
  let last;
  for (let i = 0; i <= retries; i++) {
    const { data, error } = await (typeof p === 'function' ? p() : p);
    if (!error) return data;
    last = error;
    const retryable = !error.code || /network|timeout|fetch|503|502|429/i.test(error.message || '');
    if (!retryable || i === retries || typeof p !== 'function') break;
    await sleep(400 * (i + 1));
  }
  if (!quiet) { toast(last.message, true); last.shown = true; }
  throw last;
}
/* One tap means one row. A slow connection used to let an impatient second tap
   file the same change request, schedule the same post or queue the same job
   twice; a running action refuses to start again and says so on the button. */
function useAction(fn) {
  const [busy, setBusy] = useState(false);
  const run = async (...a) => {
    if (busy) return;
    setBusy(true);
    try { return await fn(...a); }
    catch (e) { if (!(e && e.shown)) toast((e && e.message) || 'Something went wrong', true); }
    finally { setBusy(false); }
  };
  return [run, busy];
}
/* Irreversible things ask first, in the app's own voice. */
let askSet = null;
function ask(title, body, confirmLabel = 'Yes, continue', danger = false) {
  return new Promise(res => askSet && askSet({ title, body, confirmLabel, danger, res }));
}
/* A Drive image only loads for a viewer signed into that Drive account, so every
   image the app shows is also uploaded to Supabase Storage; Drive is the fallback. */
const dimg = (id, w) => 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + w;
const CLIENT_TINT = { 'APL': ['#3d3a8c', '#e9282a'], 'Gandaki-Health-Care': ['#0f6e6e', '#5fd0b8'], 'Kesar-Medispa': ['#5b2a86', '#d9a441'], 'Pokhara-Gastro': ['#16407a', '#4aa3df'] };
const CLIENT_SHORT = { 'APL': 'APL', 'Gandaki-Health-Care': 'GHC', 'Kesar-Medispa': 'KM', 'Pokhara-Gastro': 'PG' };
/* video id -> Drive file id of its cover (or master frame when there is no cover) */
async function thumbMap(videoIds) {
  if (!videoIds.length) return {};
  const [rows, vids] = await Promise.all([
    q(sb.from('deliverables').select('video_id,kind,drive_file_id').in('video_id', videoIds).eq('is_current', true).in('kind', ['cover', 'master', 'poster']).not('drive_file_id', 'is', null)),
    q(sb.from('videos').select('id,thumb_url').in('id', videoIds).not('thumb_url', 'is', null)),
  ]);
  const rank = { cover: 0, poster: 1, master: 2 }, m = {};
  rows.forEach(r => { if (!m[r.video_id] || rank[r.kind] < rank[m[r.video_id].kind]) m[r.video_id] = r; });
  const out = Object.fromEntries(Object.entries(m).map(([k, r]) => [k, dimg(r.drive_file_id, 400)]));
  vids.forEach(v => { out[v.id] = v.thumb_url; });   // a real still beats a Drive link
  return out;
}
function Thumb({ id, client, size }) {
  const [bad, setBad] = useState(false);
  const [a, b] = CLIENT_TINT[client] || ['#2f7d32', '#8fd06a'];
  const cls = 'thumb thumb-' + (size || 'm');
  const src = !id ? null : (/^https?:/.test(id) ? id : dimg(id, 400));
  if (src && !bad) return html`<img class=${cls} loading="lazy" src=${src} alt="" onError=${() => setBad(true)}/>`;
  return html`<span class=${cls + ' ph'} style=${`background:linear-gradient(160deg,${a},${b})`} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 7.5v9l7.5-4.5z" fill="currentColor"/></svg><small>${CLIENT_SHORT[client] || ''}</small></span>`;
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy failed: select the text and copy it by hand', true); } }

function useRoute() {
  const [r, setR] = useState(location.hash.slice(1) || '/');
  useEffect(() => { const f = () => setR(location.hash.slice(1) || '/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
const bus = new EventTarget();
let liveStarted = false;
function startLive() {
  if (liveStarted) return; liveStarted = true;
  let t = null, ch = null;
  const fire = detail => { clearTimeout(t); t = setTimeout(() => bus.dispatchEvent(new CustomEvent('change', { detail })), 400); };
  const open = () => { ch = sb.channel('studio-live-' + Date.now()).on('postgres_changes', { event: '*', schema: 'public' }, fire).subscribe(); };
  open();
  /* A phone that slept comes back with a dead socket, and the page then sits
     there looking current while it is hours old. On waking, reopen the channel
     and refetch everything on screen. */
  const revive = () => {
    if (document.hidden || !navigator.onLine) return;
    if (!ch || ch.state !== 'joined') { try { ch && sb.removeChannel(ch); } catch {} open(); }
    fire({ woke: true });
  };
  addEventListener('visibilitychange', revive);
  addEventListener('online', revive);
}
function useData(fn, deps, { live = true } = {}) {
  const [d, setD] = useState(null); const [n, setN] = useState(0); const [err, setErr] = useState(null);
  useEffect(() => { let ok = true; setErr(null);
    fn().then(x => ok && setD(x)).catch(e => { if (ok) { setD(undefined); setErr(e); } });
    return () => { ok = false; }; }, [...deps, n]);
  useEffect(() => { if (!live) return; const f = () => setN(x => x + 1); bus.addEventListener('change', f); return () => bus.removeEventListener('change', f); }, [live]);
  return [d, () => setN(x => x + 1), err];
}
function Failed({ err, retry }) {
  return html`<div class="card center" style="padding:30px;text-align:center">
    <h3 style="margin:0 0 6px">Could not load this</h3>
    <p class="meta" style="margin:0 0 14px">${(err && err.message) || 'The connection dropped.'}</p>
    <button class="btn pri" onClick=${retry}>Try again</button></div>`;
}
const Skel = ({ n = 3, h = 88 }) => html`<div class="skel-wrap" aria-busy="true">${Array.from({ length: n }, () => html`<div class="skel" style=${`height:${h}px`}></div>`)}</div>`;
const TYPE_LABEL = { event: 'Event day', myth_fact: 'Myth vs fact', did_you_know: 'Did you know?', tips: 'Tips', research: 'New research', spotlight: 'Service spotlight', greeting: 'Greeting', info: 'Information' };
const PSTATUS = ['draft', 'in_review', 'changes_requested', 'approved', 'scheduled', 'posted', 'rejected'];
const rel = s => { const m = (Date.now() - new Date(s)) / 6e4; return m < 1 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : fmtDate(s); };
const St = ({ s }) => html`<span class=${'st st-' + s}>${STATUS[s] || s}</span>`;
const Chips = ({ value, onChange }) => html`<div class="chips">${CLIENTS.map(([id, n]) => html`<button class=${'chip' + (value === id ? ' on' : '')} onClick=${() => onChange(id)}>${n}</button>`)}</div>`;

/* ------------------------------------------------ login */
function ResetPassword() {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  async function go(e) {
    e.preventDefault(); setErr('');
    if (pw.length < 8) return setErr('Use at least 8 characters.');
    if (pw !== pw2) return setErr('The two passwords do not match.');
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(error.message);
    setDone(true); setTimeout(() => { location.hash = '#/'; }, 1600);
  }
  if (done) return html`<div class="center"><div class="card"><h2>Password changed</h2>
    <p class="sub">Taking you to the app…</p></div></div>`;
  return html`<div class="center"><form class="card" onSubmit=${go} noValidate>
    <h2>Choose a new password</h2><p class="sub">At least 8 characters.</p>
    <label for="np">New password</label><input id="np" type="password" value=${pw} onInput=${e => setPw(e.target.value)} autocomplete="new-password"/>
    <label for="np2">Repeat it</label><input id="np2" type="password" value=${pw2} onInput=${e => setPw2(e.target.value)} autocomplete="new-password"/>
    ${err && html`<p style="color:var(--bad);font-size:14px">${err}</p>`}
    <p><button class="btn pri" style="width:100%" disabled=${busy}>${busy ? 'Saving…' : 'Save password'}</button></p>
  </form></div>`;
}

function Login() {
  const [mode, setMode] = useState('in'); const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [note, setNote] = useState('');
  async function forgot() {
    setErr(''); setNote('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Type your email above first, then choose "Forgot password".');
    setBusy(true);
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname + '#/reset' });
    setBusy(false);
    if (error) return setErr(error.message);
    setNote('If that email has an account, a reset link is on its way. Open it on this device.');
  }
  async function go(e) {
    e.preventDefault(); setErr(''); setNote('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address');
    if (pw.length < 8) return setErr('Password needs at least 8 characters');
    setBusy(true);
    const { data, error } = mode === 'in'
      ? await sb.auth.signInWithPassword({ email: email.trim(), password: pw })
      : await sb.auth.signUp({ email: email.trim(), password: pw });
    setBusy(false);
    if (!error && mode === 'in') { try { localStorage.setItem('fc.lastEmail', email.trim()); } catch {} }
    if (error) return setErr(error.message === 'Invalid login credentials' ? 'Wrong email or password. First time here? Choose "Create account".' : error.message);
    if (mode === 'up' && !data.session) setNote('Account created. Email confirmation is switched on in Supabase, so confirm from your inbox, or ask the admin to switch it off.');
  }
  return html`<div class="center"><form class="card" onSubmit=${go} noValidate>
    <h2>FilmCraft Studio</h2><p class="sub">Internal review and approval for clinic videos and posters.</p>
    <div class="tabs">${[['in', 'Sign in'], ['up', 'Create account']].map(([k, n]) => html`<button type="button" class=${mode === k ? 'on' : ''} onClick=${() => { setMode(k); setErr(''); }}>${n}</button>`)}</div>
    <label for="em">Email</label><input id="em" type="email" value=${email} onInput=${e => setEmail(e.target.value)} autocomplete="email"/>
    <label for="pw">Password</label><input id="pw" type="password" value=${pw} onInput=${e => setPw(e.target.value)} autocomplete=${mode === 'in' ? 'current-password' : 'new-password'}/>
    ${mode === 'up' && html`<p class="meta">Use the email an admin invited. Other emails can create an account but see nothing.</p>`}
    ${err && html`<p style="color:var(--bad);font-size:14px">${err}</p>`}${note && html`<p style="font-size:14px">${note}</p>`}
    <p><button class="btn pri" style="width:100%" disabled=${busy}>${busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}</button></p>
    ${mode === 'in' && html`<p style="text-align:center;margin:0"><button type="button" class="linkish" onClick=${forgot}>Forgot password</button></p>`}
  </form></div>`;
}

/* ------------------------------------------------ dashboard */
const ICON = {
  today: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 18l-2.2-2.1a1.4 1.4 0 0 1 2.2-1.7 1.4 1.4 0 0 1 2.2 1.7z',
  queue: 'M12 3l1.8 4.6L18 9.5l-4.2 1.9L12 16l-1.8-4.6L6 9.5l4.2-1.9zM19 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM5 15l.6 1.4L7 17l-1.4.6L5 19l-.6-1.4L3 17l1.4-.6z',
  videos: 'M3 5h18v14H3zM7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4',
  posters: 'M4 4h16v16H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15 9.5a1.5 1.5 0 1 0 0-.01',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01',
  requests: 'M4 5h16v11H9l-5 4zM9 10.5h6',
  team: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  ai: 'M12 3l1.5 4 4 1.5-4 1.5L12 14l-1.5-4-4-1.5 4-1.5zM5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  publish: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  analytics: 'M3 20h18M6 16V9M11 16V4M16 16v-6M21 16v-3',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  sun: 'M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1l-1.4 1.4M20.5 3.5l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z'
};
const Icon = ({ n }) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICON[n]}/></svg>`;
const Logo = () => html`<svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true"><defs><radialGradient id="lg" cx="50%" cy="45%"><stop offset="55%" stop-color="#ffffff"/><stop offset="75%" stop-color="#c9f2a6"/><stop offset="100%" stop-color="#7fd05a"/></radialGradient></defs><circle cx="23" cy="23" r="21" fill="url(#lg)"/><circle cx="23" cy="3.5" r="3" fill="#b6ef8a"/><path d="M19 15.5v15l12-7.5z" fill="#2f7d32"/></svg>`;
const firstName = me => { const n = (me.display_name || me.email.split('@')[0]).split(/[\s._-]/)[0]; return n.charAt(0).toUpperCase() + n.slice(1); };

function Dashboard({ client, me }) {
  const [d] = useData(async () => {
    let v = sb.from('videos').select('id,title,status,client_id,suggested_post_date,current_version,updated_at').neq('status', 'archived');
    if (client) v = v.eq('client_id', client);
    const [videos, holds, reqs, sched, posters] = await Promise.all([
      q(v), q(sb.from('holds').select('video_id').eq('cleared', false)),
      q(sb.from('change_requests').select('id,video_id,poster_id,videos(client_id),posters(client_id)').in('status', ['open', 'in_progress'])),
      q(sb.from('schedule').select('*,videos(title,client_id),posters(topic,client_id)').is('posted_at', null)),
      q(sb.from('posters').select('id,topic,headline,post_date,status,client_id').gte('post_date', iso(new Date())))]);
    return { videos, holds, reqs, sched, posters, th: await thumbMap(videos.map(v => v.id).concat(sched.map(s => s.video_id).filter(Boolean))) };
  }, [client]);
  const hello = html`<h2>Here's what your day looks like, ${firstName(me)}.</h2><p class="sub">Reviews, posts and next steps for ${client ? CLIENT_NAME[client] : 'all four clinics'} — all in one place.</p>`;
  if (!d) return html`${hello}<${Skel} n=${2} h=${260}/>`;
  const ids = new Set(d.videos.map(v => v.id));
  const by = s => d.videos.filter(v => v.status === s).length;
  const waiting = by('in_review') + by('changes_requested');
  const openHolds = d.holds.filter(h => ids.has(h.video_id)).length;
  const reqs = d.reqs.filter(r => !client || (r.videos || r.posters || {}).client_id === client);
  const today = iso(new Date()), week = iso(new Date(Date.now() + 7 * 864e5));
  const soon = [
    ...d.videos.filter(v => v.suggested_post_date >= today && v.suggested_post_date <= week).map(v => ({ date: v.suggested_post_date, t: v.title, href: '#/videos/' + v.id, k: CLIENT_NAME[v.client_id], vid: v.id, c: v.client_id })),
    ...d.sched.filter(s => s.scheduled_for && s.scheduled_for.slice(0, 10) <= week && (!client || (s.videos || s.posters || {}).client_id === client)).map(s => ({ date: s.scheduled_for.slice(0, 10), t: (s.videos?.title || s.posters?.topic) + ' · ' + s.platform, href: s.video_id ? '#/videos/' + s.video_id : '#/posters', k: 'scheduled', vid: s.video_id, c: (s.videos || s.posters || {}).client_id })),
    ...d.posters.filter(p => p.post_date <= week && (!client || p.client_id === client)).map(p => ({ date: p.post_date, t: 'Poster: ' + (p.headline || p.topic), href: '#/posters', k: CLIENT_NAME[p.client_id], c: p.client_id }))
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  const postersToday = d.posters.filter(p => p.post_date === today && (!client || p.client_id === client));
  const dayName = s => s === today ? 'Today' : new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return html`${hello}
  <div class="two">
   <div class="card hero">
    <div class="halo"><div><b>${waiting}</b><span>${waiting === 1 ? 'video waiting' : 'videos waiting'}</span></div></div>
    <h3>Review queue</h3>
    <p class="meta" style="font-size:17px;margin:0 0 18px">${waiting ? 'Watch it, check the captions, clear the checks, then approve.' : 'All caught up. Nothing is waiting for you.'}</p>
    <a class="btn pri big" href="#/queue" style="text-decoration:none">Open review queue</a>
   </div>
   <div class="card">
    <div class="row"><h3 class="sp" style="margin:0">Posting this week</h3><a href="#/calendar" style="font-size:18px">Open calendar</a></div>
    <p class="meta" style="font-size:17px;margin:6px 0 20px">Nothing goes out until its checks are clear.</p>
    ${soon.length ? soon.map(s => html`<a class="list-row" href=${s.href}><${Thumb} id=${s.vid && d.th[s.vid]} client=${s.c} size="s"/><b style="width:100px;flex:none;font-size:15px">${dayName(s.date)}</b><span class="sp">${s.t}</span><span class="meta">${s.k}</span></a>`)
      : html`<p class="empty">Nothing planned for the next 7 days. Set a post date on a video to see it here.</p>`}
    <div class="row" style="margin-top:18px;gap:8px">
     <span class="st st-in_review">${openHolds} open check${openHolds === 1 ? '' : 's'}</span>
     <span class="st st-approved">${by('approved')} approved</span><span class="st st-scheduled">${by('scheduled')} scheduled</span><span class="st st-posted">${by('posted')} posted</span>
    </div>
   </div>
  </div>
  <div class="two" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
   <a class="card vc" href="#/requests"><div class="row"><h3 class="sp" style="margin:0">Change requests</h3><span style="color:var(--acc);font-size:18px">Open</span></div>
    <p class="meta" style="font-size:17px;margin:4px 0 14px">Fixes asked for in review. Claude picks these up at the start of each editing session.</p>
    <div class="list-row"><b style="font-size:28px">${reqs.length}</b><span>${reqs.length === 1 ? 'request open' : 'requests open'}</span></div></a>
   <a class="card vc" href="#/posters"><div class="row"><h3 class="sp" style="margin:0">Daily posters</h3><span style="color:var(--acc);font-size:18px">Open</span></div>
    <p class="meta" style="font-size:17px;margin:4px 0 14px">Today's posters for each clinic, ready to approve and post.</p>
    <div class="list-row"><b style="font-size:28px">${postersToday.length}</b><span>${postersToday.length === 1 ? 'poster for today' : 'posters for today'}</span></div></a>
  </div>
  <div class="card"><div class="row"><h3 class="sp" style="margin:0">Recent activity</h3><a href="#/activity">All activity</a></div><${Feed} client=${client} limit=${8}/></div>`;
}

/* ------------------------------------------------ lists */
function VideoCard({ v, holds, thumb }) {
  return html`<a class="card vc vcard" href=${'#/videos/' + v.id}>
    <${Thumb} id=${thumb} client=${v.client_id} size="l"/>
    <div class="body">
     <div class="row"><span class="meta">${CLIENT_NAME[v.client_id]}</span><span class="sp"></span><${St} s=${v.status}/></div>
     <div class="t">${v.title}</div>
     <div class="meta">${v.current_version || 'no version'} · ${fmtLen(v.length_s)} · post ${fmtDate(v.suggested_post_date)}</div>
     ${holds > 0 && html`<div><span class="badge">${holds} open check${holds > 1 ? 's' : ''}</span></div>`}
    </div>
  </a>`;
}
function Queue({ client }) {
  const [d] = useData(async () => {
    let v = sb.from('videos').select('*').in('status', ['in_review', 'changes_requested']).order('updated_at', { ascending: false });
    if (client) v = v.eq('client_id', client);
    const [videos, holds] = await Promise.all([q(v), q(sb.from('holds').select('video_id').eq('cleared', false))]);
    const hc = {}; holds.forEach(h => hc[h.video_id] = (hc[h.video_id] || 0) + 1);
    return { videos, hc, th: await thumbMap(videos.map(v => v.id)) };
  }, [client]);
  if (!d) return html`<h2>Review queue</h2><${Skel} n=${3} h=${150}/>`;
  return html`<h2>Review queue</h2><p class="sub">${d.videos.length} videos waiting for a decision.</p>
   ${d.videos.length ? html`<div class="grid">${d.videos.map(v => html`<${VideoCard} v=${v} holds=${d.hc[v.id] || 0} thumb=${d.th[v.id]}/>`)}</div>` : html`<p class="empty">Nothing to review.</p>`}`;
}
/* A video can be started from the app - on a phone, on the way to a clinic.
   The row lands with scaffold_pending set and a provisional folder; the next
   sync on whichever machine holds the archive creates the real folder (the
   running number has to come from the disk, not from here, because a folder
   made by hand would not be in the database) and patches the row. */
const FORMATS = {
  'APL': ['A · Know Your Test', 'B · Package or offer', 'C · Inside APL', 'D · Greeting'],
  'Pokhara-Gastro': ['A · Doctor talk', 'B · Narrated explainer', 'C · What to expect', 'D · Greeting'],
  'Kesar-Medispa': ['A · Treatment spotlight', 'B · Offer', 'C · Doctor intro', 'D · Inside Kesar', 'E · Greeting'],
  'Gandaki-Health-Care': ['A · Visiting doctor', 'B · Doctor talk', 'C · Condition explainer', 'D · Greeting'],
};
function NewVideo({ client, onClose, onDone }) {
  const [v, setV] = useState({ client_id: client || 'APL', title: '', format: '', length_s: 60,
    suggested_post_date: '', summary: '', real_voice: false });
  const set = (k, x) => setV({ ...v, [k]: x });
  const [create, busy] = useAction(async () => {
    const title = v.title.trim();
    if (!title) return toast('Give it a title', true);
    const slug = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video').slice(0, 48);
    const rand = Math.random().toString(36).slice(2, 6);
    const row = await q(sb.from('videos').insert({
      client_id: v.client_id, title, format: v.format || null,
      length_s: v.length_s ? +v.length_s : null, summary: v.summary.trim() || null,
      suggested_post_date: v.suggested_post_date || null, real_voice: v.real_voice,
      status: 'concept', concept_date: iso(new Date()),
      folder: `pending/${slug}-${rand}`, scaffold_pending: true }).select().single());
    toast('Started. The folder appears on the archive machine within the hour.');
    onDone(row);
  });
  const fmts = FORMATS[v.client_id] || [];
  return html`<${Modal} title="New video" onClose=${onClose}>
    <div class="row"><div class="sp"><label>Clinic</label><select value=${v.client_id} onChange=${e => setV({ ...v, client_id: e.target.value, format: '' })}>${CLIENTS.slice(1).map(([id, nm]) => html`<option value=${id}>${nm}</option>`)}</select></div>
     <div class="sp"><label>Format</label><select value=${v.format} onChange=${e => set('format', e.target.value)}><option value="">—</option>${fmts.map(f => html`<option value=${f}>${f}</option>`)}</select></div></div>
    <label>Title</label><input value=${v.title} placeholder="Gastritis vs ulcer" onInput=${e => set('title', e.target.value)}/>
    <div class="row"><div class="sp"><label>Length (seconds)</label><input type="number" min="5" max="600" value=${v.length_s} onInput=${e => set('length_s', e.target.value)}/></div>
     <div class="sp"><label>Target post date</label><input type="date" value=${v.suggested_post_date} onInput=${e => set('suggested_post_date', e.target.value)}/></div></div>
    <label>In one line</label><textarea style="min-height:70px" value=${v.summary} placeholder="What this film is for, in a sentence." onInput=${e => set('summary', e.target.value)}></textarea>
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px;color:var(--ink)"><input type="checkbox" style="width:18px" checked=${v.real_voice} onChange=${e => set('real_voice', e.target.checked)}/> A doctor or staff member speaks in their own words</label>
    <p class="meta" style="margin:10px 0 0">${v.real_voice ? 'The folder will include 03-build/script.txt and terms.txt, which must be filled before any transcription.' : 'Creates the archive folder (01-concept … 05-versions) and a CHECKPOINT.md, and logs the concept in progress.json.'}</p>
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" onClick=${onClose}>Cancel</button><button class="btn pri" disabled=${busy} onClick=${create}>${busy ? 'Starting…' : 'Start video'}</button></div><//>`;
}

function Library({ client, me }) {
  const [term, setTerm] = useState(''); const [st, setSt] = useState(''); const [arch, setArch] = useState(false);
  const [nw, setNw] = useState(false);
  const [page, setPage] = useState(0); const PER = 60;
  useEffect(() => setPage(0), [client]);
  const [d0, reloadLib, libErr] = useData(async () => {
    let v = sb.from('videos').select('*', { count: 'exact' }).order('concept_date', { ascending: false }).range(0, (page + 1) * PER - 1);
    if (client) v = v.eq('client_id', client);
    const { data: rows, count, error } = await v;
    if (error) throw error;
    return { rows, count: count || rows.length, th: await thumbMap(rows.map(x => x.id)) };
  }, [client, page]);
  const d = d0 && d0.rows;
  if (libErr) return html`<h2>Videos</h2><${Failed} err=${libErr} retry=${reloadLib}/>`;
  if (!d) return html`<h2>Videos</h2><${Skel} n=${6} h=${64}/>`;
  const rows = d.filter(v => !(v.status === 'concept' && !v.scaffold_pending && (v.folder || '').startsWith('pending/')) && (arch || v.status !== 'archived') && (!st || v.status === st) && (!term || (v.title + ' ' + v.folder).toLowerCase().includes(term.toLowerCase())));
  const more = d0.count > d.length;
  const waiting = d.filter(v => v.scaffold_pending).length;
  /* Ideas the weekly planner proposed. Nothing is built until someone takes
     one up, so an idea nobody wants costs a line on the page and no disk. */
  const ideas = d.filter(v => v.status === 'concept' && !v.scaffold_pending && (v.folder || '').startsWith('pending/'));
  async function startIdea(v) {
    await q(sb.from('videos').update({ scaffold_pending: true }).eq('id', v.id));
    toast('Started. Its folder is made on the next sync.'); reloadLib();
  }
  async function dropIdea(v) {
    await q(sb.from('videos').update({ status: 'archived' }).eq('id', v.id));
    toast('Put aside', false, async () => { await q(sb.from('videos').update({ status: 'concept' }).eq('id', v.id)); reloadLib(); });
    reloadLib();
  }
  return html`<div class="row"><h2 class="sp">Videos</h2>${me && me.role === 'admin' && html`<button class="btn pri" onClick=${() => setNw(true)}>New video</button>`}</div>
   <p class="sub">${rows.length} shown${d0.count > d.length ? ` · ${d0.count} in total` : ''}.${waiting ? ` ${waiting} waiting for its folder to be made on the archive machine.` : ''}</p>
   ${ideas.length > 0 && html`<div class="card" style="margin-bottom:16px">
     <h3 style="margin:0 0 4px">Ideas for you</h3>
     <p class="meta" style="margin:0 0 10px">Proposed from each clinic's calendar and what has already gone out. Take one up and its folder is made; put it aside and nothing happens.</p>
     ${ideas.map(v => html`<div class="list-row" key=${v.id}>
       <div class="sp"><b>${v.title}</b><div class="meta">${CLIENT_NAME[v.client_id]}${v.format ? ' · ' + v.format : ''}${v.length_s ? ' · ' + fmtLen(v.length_s) : ''}${v.suggested_post_date ? ' · post ' + fmtDate(v.suggested_post_date) : ''}</div>
        ${v.summary && html`<div class="meta" style="margin-top:2px">${v.summary}</div>`}</div>
       ${me && me.role === 'admin' && html`<button class="btn sm pri" onClick=${() => startIdea(v)}>Start it</button><button class="btn sm" onClick=${() => dropIdea(v)}>Not this one</button>`}</div>`)}
   </div>`}
   <div class="row" style="margin-bottom:12px"><input style="max-width:280px" placeholder="Search title or folder" value=${term} onInput=${e => setTerm(e.target.value)}/>
    <select style="max-width:200px" value=${st} onChange=${e => setSt(e.target.value)}><option value="">All statuses</option>${Object.entries(STATUS).slice(0, 9).map(([k, n]) => html`<option value=${k}>${n}</option>`)}</select>
    <label style="margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" style="width:18px" checked=${arch} onChange=${e => setArch(e.target.checked)}/> show archived</label><span class="sp"></span>
    <button class="btn sm" onClick=${() => { const esc = x => '"' + String(x ?? '').replace(/"/g, '""') + '"'; const csv = [['client', 'folder', 'title', 'status', 'version', 'length_s', 'post_date'].join(','), ...rows.map(v => [v.client_id, v.folder, v.title, v.status, v.current_version, v.length_s, v.suggested_post_date].map(esc).join(','))].join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'filmcraft-videos.csv'; a.click(); }}>Export CSV</button></div>
   <div class="card" style="padding:0 8px"><table class="stack"><thead><tr><th>Video</th><th>Client</th><th>Status</th><th>Version</th><th>Length</th><th>Post</th></tr></thead><tbody>
   ${rows.map(v => html`<tr class="click" onClick=${() => location.hash = '/videos/' + v.id}><td><div class="tcell"><${Thumb} id=${d0.th[v.id]} client=${v.client_id} size="m"/><div><b>${v.title}</b><div class="meta">${v.scaffold_pending ? 'folder not made yet' : v.folder}</div></div></div></td><td>${CLIENT_NAME[v.client_id]}</td><td><${St} s=${v.status}/></td><td>${v.current_version || '—'}</td><td>${fmtLen(v.length_s)}</td><td>${fmtDate(v.suggested_post_date)}</td></tr>`)}
   </tbody></table></div>
   ${!rows.length && html`<p class="empty">Nothing matches. Clear the search or the status filter.</p>`}
   ${more && html`<p style="text-align:center;margin-top:14px">
     <button class="btn" onClick=${() => setPage(page + 1)}>Load ${Math.min(60, d0.count - d.length)} more</button></p>`}
   ${nw && html`<${NewVideo} client=${client} onClose=${() => setNw(false)} onDone=${() => { setNw(false); reloadLib(); }}/>`}`;
}

/* ------------------------------------------------ media */
function Media({ d, cover, preview }) {
  if (!d) return html`<div class="player">No file</div>`;
  const wide = /16x9|1920x1080/i.test(d.file_name);
  // The review copy lives in Supabase Storage, so it plays for everyone, signed
  // into the Drive account or not. Drive is only the archive.
  const rev = preview || d.preview_url;
  if (rev) return html`<div class=${'player' + (wide ? ' wide' : '')}>
    <video src=${rev} poster=${d.thumb_url || ''} controls playsinline preload="metadata"></video>
    <span class="revtag">review copy</span></div>`;
  if (!d.drive_file_id) return html`<div class=${'player' + (wide ? ' wide' : '')} style=${d.thumb_url ? `background:#000 center/contain no-repeat url(${JSON.stringify(d.thumb_url)})` : ''}><div style="padding:20px;background:rgba(0,0,0,.55);border-radius:10px">No review copy yet<div style="margin-top:6px;font-size:13px;color:#ccc;max-width:320px">The clinic PC makes a 720p copy of each cut and uploads it here. Until it has, this file can only be opened from the Drive folder below.</div><div class="mono" style="margin-top:8px;color:#bbb">${d.drive_path}</div></div></div>`;
  const img = /\.(png|jpe?g|webp)$/i.test(d.file_name);
  return html`<div class=${'player' + (wide ? ' wide' : '')}>${img
    ? html`<img src=${'https://drive.google.com/thumbnail?id=' + encodeURIComponent(d.drive_file_id) + '&sz=w1200'} alt=${d.file_name}/>`
    : html`<iframe src=${'https://drive.google.com/file/d/' + encodeURIComponent(d.drive_file_id) + '/preview'} allow="autoplay" allowfullscreen title=${d.file_name}></iframe>`}</div>`;
}

/* ------------------------------------------------ captions */
function CaptionEditor({ cap, platform, admin, onSaved }) {
  const blank = { body: '', hashtags: '', first_comment: '', cover_text: '' };
  const [c, setC] = useState({ ...blank, ...(cap || {}) });
  useEffect(() => setC({ ...blank, ...(cap || {}) }), [cap?.id, cap?.updated_at, platform]);
  const set = k => e => setC({ ...c, [k]: e.target.value });
  const dirty = ['body', 'hashtags', 'first_comment', 'cover_text'].some(k => (c[k] || '') !== ((cap || {})[k] || ''));
  const [save, saving] = useAction(async () => {
    const row = { body: c.body, hashtags: c.hashtags, first_comment: c.first_comment || null, cover_text: c.cover_text || null };
    if (cap?.id) await q(sb.from('captions').update(row).eq('id', cap.id));
    else await q(sb.from('captions').insert({ ...row, video_id: c.video_id, platform }));
    toast('Caption saved'); onSaved();
  });
  const full = (c.body || '') + (c.hashtags ? '\n\n' + c.hashtags : '');
  const first = (c.body || '').split('\n')[0];
  return html`<div>
    <div class="row"><span class="meta">${cap ? (cap.source === 'app' ? 'Edited in app' : 'From ' + cap.source) : 'No caption yet'}</span><span class="sp"></span>
      <button class="btn sm" onClick=${() => copy(full)}>Copy post</button><button class="btn sm" onClick=${() => copy(c.hashtags || '')}>Copy hashtags</button>
      ${platform === 'facebook' && c.first_comment && html`<button class="btn sm" onClick=${() => copy(c.first_comment)}>Copy first comment</button>`}</div>
    <label>${platform === 'tiktok' ? 'Caption' : 'Post text'} · ${[...full].length} characters${platform === 'tiktok' ? ' of 2,200' : ''}${platform === 'tiktok' && [...first].length > 150 ? ' · first line is over 150, it will be cut off' : ''}</label>
    <textarea readOnly=${!admin} value=${c.body} onInput=${set('body')} style=${platform === 'tiktok' ? 'min-height:110px' : ''}></textarea>
    <label>Hashtags</label><input readOnly=${!admin} value=${c.hashtags} onInput=${set('hashtags')}/>
    ${platform === 'facebook' && html`<label>First comment (pin it)</label><textarea readOnly=${!admin} style="min-height:70px" value=${c.first_comment || ''} onInput=${set('first_comment')}></textarea>`}
    ${platform === 'tiktok' && html`<label>Cover text</label><input readOnly=${!admin} value=${c.cover_text || ''} onInput=${set('cover_text')}/>`}
    ${c.notes && html`<p class="meta" style="white-space:pre-wrap">${c.notes.replace(/\*\*/g, '')}</p>`}
    ${admin && html`<p><button class="btn pri" disabled=${!dirty || saving} onClick=${save}>${saving ? 'Saving…' : 'Save caption'}</button></p>`}
  </div>`;
}

/* ------------------------------------------------ modal */
function Modal({ title, children, onClose }) {
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return html`<div class="modal" onClick=${e => e.target === e.currentTarget && onClose()}><div class="card" role="dialog" aria-label=${title}><h3 style="margin-top:0">${title}</h3>${children}</div></div>`;
}
function RequestChanges({ target, me, onDone, onClose }) {
  const [body, setBody] = useState(''); const [tc, setTc] = useState(''); const [err, setErr] = useState('');
  const [go, busy] = useAction(async () => {
    if (!body.trim()) return setErr('Describe what should change');
    if (tc && parseTc(tc) == null) return setErr('Timecode looks like 0:42');
    await q(sb.from('change_requests').insert({ ...target, body: body.trim(), timecode_s: parseTc(tc), requested_by: me.user_id }));
    toast('Change request sent'); onDone();
  });
  return html`<${Modal} title="Request changes" onClose=${onClose}>
    <label>What should change?</label><textarea style="min-height:120px" value=${body} onInput=${e => { setBody(e.target.value); setErr(''); }}></textarea>
    <label>At (optional, m:ss)</label><input value=${tc} placeholder="0:42" onInput=${e => { setTc(e.target.value); setErr(''); }}/>
    ${err && html`<p style="color:var(--bad);font-size:14px">${err}</p>`}
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" onClick=${onClose}>Cancel</button><button class="btn pri" disabled=${busy} onClick=${go}>${busy ? 'Sending…' : 'Send request'}</button></div>
  <//>`;
}
function ScheduleDlg({ target, deliverables, posted, onDone, onClose, existing }) {
  const [pf, setPf] = useState('facebook'); const [when, setWhen] = useState(''); const [url, setUrl] = useState(''); const [del, setDel] = useState(''); const [err, setErr] = useState('');
  const [go, busy] = useAction(async () => {
    if (!posted && !when) return setErr('Pick a date and time');
    if (!posted && new Date(when) < new Date()) return setErr('That time has already passed');
    if (posted) {
      const ex = (existing || []).find(s => s.platform === pf && !s.posted_at);
      const row = { posted_at: new Date().toISOString(), post_url: url || null };
      if (ex) await q(sb.from('schedule').update(row).eq('id', ex.id)); else await q(sb.from('schedule').insert({ ...target, platform: pf, ...row }));
    } else {
      await q(sb.from('schedule').insert({ ...target, platform: pf, scheduled_for: new Date(when).toISOString(), deliverable_id: del || null }));
    }
    onDone(posted ? 'posted' : 'scheduled');
  });
  return html`<${Modal} title=${posted ? 'Mark as posted' : 'Schedule a post'} onClose=${onClose}>
    <label>Platform</label><select value=${pf} onChange=${e => setPf(e.target.value)}>${PLATFORMS.map(([k, n]) => html`<option value=${k}>${n}</option>`)}</select>
    ${posted ? html`<label>Post link (optional)</label><input value=${url} onInput=${e => setUrl(e.target.value)} placeholder="https://facebook.com/…"/>`
      : html`<label>Date and time</label><input type="datetime-local" value=${when} onInput=${e => { setWhen(e.target.value); setErr(''); }}/>
      ${deliverables && html`<label>File</label><select value=${del} onChange=${e => setDel(e.target.value)}><option value="">Master</option>${deliverables.filter(d => d.kind === 'cutdown').map(d => html`<option value=${d.id}>${d.label || d.file_name}</option>`)}</select>`}`}
    ${err && html`<p style="color:var(--bad);font-size:14px">${err}</p>`}
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" onClick=${onClose}>Cancel</button><button class="btn pri" disabled=${busy} onClick=${go}>${busy ? 'Saving…' : posted ? 'Mark posted' : 'Schedule'}</button></div>
  <//>`;
}

/* ------------------------------------------------ video detail */
function VideoDetail({ id, me }) {
  const admin = me.role === 'admin';
  const [d, reload] = useData(async () => {
    const [v, dl, caps, holds, ev, vers, cm, cr, sc, aj] = await Promise.all([
      q(sb.from('videos').select('*').eq('id', id).single()),
      q(sb.from('deliverables').select('*').eq('video_id', id).eq('is_current', true)),
      q(sb.from('captions').select('*').eq('video_id', id)),
      q(sb.from('holds').select('*').eq('video_id', id).order('created_at')),
      q(sb.from('events').select('*').eq('video_id', id).order('event_date', { ascending: false })),
      q(sb.from('versions').select('*').eq('video_id', id).order('delivered_on', { ascending: false })),
      q(sb.from('comments').select('*,members(email,display_name)').eq('video_id', id).order('created_at')),
      q(sb.from('change_requests').select('*,members(email,display_name)').eq('video_id', id).order('created_at', { ascending: false })),
      q(sb.from('schedule').select('*').eq('video_id', id).order('created_at', { ascending: false })),
      q(sb.from('asset_jobs').select('*').eq('video_id', id).order('created_at', { ascending: false }))]);
    const order = { master: 0, cutdown: 1, cover: 2, poster: 3, thumbnail: 4, post_copy: 5, other: 6 };
    dl.sort((a, b) => order[a.kind] - order[b.kind] || (b.duration_s || 0) - (a.duration_s || 0));
    return { v, dl, caps, holds, ev, vers, cm, cr, sc, aj };
  }, [id]);
  const [sel, setSel] = useState(null); const [pf, setPf] = useState('facebook'); const [tab, setTab] = useState('comments');
  const [dlg, setDlg] = useState(null); const [comment, setComment] = useState(''); const [newHold, setNewHold] = useState('');
  if (d === undefined) return html`<p class="empty">This video could not be loaded.</p>`;
  if (!d) return html`<${Skel} n=${1} h=${60}/><div class="detail" style="margin-top:14px"><${Skel} n=${1} h=${600}/><${Skel} n=${3} h=${180}/></div>`;
  const { v } = d; const cur = sel ? d.dl.find(x => x.id === sel) : d.dl.find(x => x.kind === 'master') || d.dl[0];
  const open = d.holds.filter(h => !h.cleared).length;
  async function setStatus(s) {
    const was = v.status;
    const warn = { approved: ['Approve this video?', 'It moves to Publish and the clinic can be told it is ready.', 'Approve'],
                   archived: ['Archive this video?', 'It leaves the queue and the lists. You can unarchive it later.', 'Archive'],
                   posted:   ['Mark as posted?', 'This records it as live on social media.', 'Mark posted'] }[s];
    if (warn && !await ask(warn[0], warn[1], warn[2], s === 'archived')) return;
    const { error } = await sb.from('videos').update({ status: s }).eq('id', id);
    if (error) return toast(error.message.includes('holds') ? 'Clear all holds first: ' + open + ' still open' : error.message, true);
    reload();
    toast(STATUS[s], false, async () => {
      await q(sb.from('videos').update({ status: was }).eq('id', id)); toast('Put back to ' + STATUS[was]); reload();
    });
  }
  async function toggleHold(h) { await q(sb.from('holds').update({ cleared: !h.cleared }).eq('id', h.id)); reload(); }
  async function addHold() { if (!newHold.trim()) return; await q(sb.from('holds').insert({ video_id: id, text: newHold.trim() })); setNewHold(''); reload(); }
  async function willPost(x) { await q(sb.from('deliverables').update({ will_post: !x.will_post }).eq('id', x.id)); toast(x.will_post ? 'Will not be uploaded' : 'Will be uploaded'); reload(); }
  async function addComment() { if (!comment.trim()) return; await q(sb.from('comments').insert({ video_id: id, body: comment.trim(), author: me.user_id })); setComment(''); reload(); }
  async function setPost(e) { await q(sb.from('videos').update({ suggested_post_date: e.target.value || null }).eq('id', id)); toast('Post date saved'); reload(); }
  async function setReq(r, status) { await q(sb.from('change_requests').update({ status, resolved_at: ['done', 'rejected'].includes(status) ? new Date().toISOString() : null }).eq('id', r.id)); reload(); }
  const who = m => m?.display_name || m?.email || 'someone';
  useEffect(() => { const f = e => { if (dlg || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return; if (e.key === 'a' && admin && !open && v.status !== 'approved') setStatus('approved'); else if (e.key === 'r') setDlg('req'); else if (e.key === 'Escape') location.hash = '/queue'; }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [dlg, open, v.status]);
  return html`
  <div class="row" style="margin-bottom:4px"><a href="#/videos">← Videos</a><span class="meta">· ${CLIENT_NAME[v.client_id]}</span></div>
  <h2>${v.title}</h2>
  <div class="row sub" style="margin-top:6px"><${St} s=${v.status}/><span>${v.current_version || 'no version'}</span><span>· ${fmtLen(v.length_s)}</span>
   <span>· post</span>${admin ? html`<input type="date" style="width:auto;padding:3px 8px" value=${v.suggested_post_date || ''} onChange=${setPost}/>` : html`<span>${fmtDate(v.suggested_post_date)}</span>`}
   ${v.suggested_post_date && html`<span class="meta">${bs(v.suggested_post_date)}</span>`}
   ${v.concept_doc_url && html`<a href=${v.concept_doc_url} target="_blank" rel="noopener">Concept doc</a>`}</div>
  <div class="row" style="margin-bottom:18px">
   ${admin && html`<button class="btn pri" disabled=${open > 0 || v.status === 'approved'} title=${open ? 'Clear all holds first' : ''} onClick=${() => setStatus('approved')}>Approve</button>`}
   <button class="btn" onClick=${() => setDlg('req')}>Request changes</button>
   ${admin && html`<button class="btn" disabled=${open > 0} onClick=${() => setDlg('sched')}>Schedule</button><button class="btn" disabled=${open > 0} onClick=${() => setDlg('posted')}>Mark posted</button>
   <span class="sp"></span>${v.status !== 'on_hold' ? html`<button class="btn sm bad" onClick=${() => setStatus('on_hold')}>Put on hold</button>` : html`<button class="btn sm" onClick=${() => setStatus('in_review')}>Back to review</button>`}
   <button class="btn sm" onClick=${() => setStatus(v.status === 'archived' ? 'in_review' : 'archived')}>${v.status === 'archived' ? 'Unarchive' : 'Archive'}</button>`}
  </div>
  <div class="detail">
   <div>
    <${Media} d=${cur} preview=${cur && cur.kind === 'master' ? v.preview_url : null}/>
    <div class="row" style="gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap">
      ${v.preview_url && html`<${DL} url=${v.preview_url} label="Review copy (720p)" name=${(v.folder || 'video') + '_review.mp4'}/>`}
      ${cur && html`<${DL} driveId=${cur.drive_file_id} label=${'Master' + (cur.size_bytes ? ' ' + (cur.size_bytes / 1048576).toFixed(0) + ' MB' : '')} name=${cur.file_name}/>`}
    </div>
    <p class="meta" style="text-align:center;margin-top:4px">The review copy downloads from here. Masters are too large for the app's storage, so they stay in the Drive library.</p>
    <div class="files card" style="margin-top:10px;padding:6px 12px">
     ${d.dl.length ? d.dl.map(x => html`<div class="row" style="gap:4px"><button class=${'sp' + (cur && x.id === cur.id ? ' on' : '')} onClick=${() => setSel(x.id)}>
        <span class="sp">${x.kind === 'master' ? 'Master' : x.kind === 'cutdown' ? (x.label || 'Cut-down') : x.kind.replace('_', ' ')}<div class="meta">${x.file_name}${x.duration_s ? ' · ' + fmtLen(x.duration_s) : ''}${x.size_bytes ? ' · ' + (x.size_bytes / 1048576).toFixed(1) + ' MB' : ''}</div></span></button>
        ${x.drive_file_id && html`<a class="btn sm" href=${'https://drive.google.com/file/d/' + x.drive_file_id + '/view'} target="_blank" rel="noopener" title="Opens in the Drive library">↗</a>`}
        ${admin && x.kind !== 'post_copy' && html`<label style="margin:0;display:flex;gap:4px;align-items:center;font-size:12px" title="Upload to Drive and use for posting"><input type="checkbox" style="width:16px" checked=${x.will_post} onChange=${() => willPost(x)}/>post</label>`}</div>`)
       : html`<p class="empty">No finished files yet.</p>`}
    </div>
   </div>
   <div>
    <div class="card">
     <div class="tabs">${PLATFORMS.map(([k, n]) => html`<button class=${pf === k ? 'on' : ''} onClick=${() => setPf(k)}>${n}</button>`)}</div>
     <${CaptionEditor} cap=${d.caps.find(c => c.platform === pf) || { video_id: id }} platform=${pf} admin=${admin} onSaved=${reload}/>
    </div>
    <div class="card" style="margin-top:14px">
     <div class="row"><h3 style="margin:0">Before posting</h3><span class="sp"></span><span class="meta">${open ? open + ' open' : 'all clear'}</span></div>
     ${d.holds.length ? d.holds.map(h => html`<label class=${'hold' + (h.cleared ? ' done' : '')}><input type="checkbox" checked=${h.cleared} disabled=${!admin} onChange=${() => toggleHold(h)}/><span>${h.text.replace(/\*\*/g, '')}</span></label>`) : html`<p class="empty">No checks for this video.</p>`}
     ${admin && html`<div class="row" style="margin-top:10px"><input class="sp" placeholder="Add a check, e.g. Doctor OK on wording" value=${newHold} onInput=${e => setNewHold(e.target.value)} onKeyDown=${e => e.key === 'Enter' && addHold()}/><button class="btn" onClick=${addHold}>Add</button></div>`}
    </div>
    ${d.sc.length > 0 && html`<div class="card" style="margin-top:14px"><h3 style="margin-top:0">Posting</h3>${d.sc.map(s => html`<div class="row" style="padding:4px 0"><b style="width:90px">${s.platform}</b><span class="sp">${s.posted_at ? 'Posted ' + fmtDate(s.posted_at) : 'Scheduled ' + new Date(s.scheduled_for).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>${s.post_url && html`<a href=${s.post_url} target="_blank" rel="noopener">link</a>`}</div>`)}</div>`}
    <div class="card" style="margin-top:14px">
     <div class="tabs">${[['comments', `Comments (${d.cm.length})`], ['requests', `Change requests (${d.cr.length})`], ['assets', `AI assets (${d.aj.length})`], ['timeline', 'Timeline']].map(([k, n]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => setTab(k)}>${n}</button>`)}</div>
     ${tab === 'assets' && html`<div><p class="meta">Stills, clips and voice lines generated for this video through Google AI Studio. Claude writes the prompt from the concept; the PC worker makes the file; it lands in <span class="mono">${v.client_id}/Assets</span> in Drive.</p>
        ${d.aj.map(j => html`<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)">${(j.result_url || j.result_drive_file_id) && j.kind === 'image' ? html`<img src=${j.result_url || dimg(j.result_drive_file_id, 300)} style="width:96px;aspect-ratio:16/9;object-fit:cover;border-radius:8px" alt=""/>` : html`<${St} s=${j.status}/>`}<span class="sp" style="font-size:14px">${j.kind} · ${j.purpose} · ${j.prompt}</span>${j.result_drive_file_id && html`<a href=${'https://drive.google.com/file/d/' + j.result_drive_file_id + '/view'} target="_blank" rel="noopener">open</a>`}</div>`)}
        ${admin && html`<p style="margin-top:10px"><button class="btn" onClick=${() => setDlg('asset')}>Queue an AI asset</button></p>`}</div>`}
     ${tab === 'comments' && html`<div>${d.cm.map(c => html`<div style="padding:6px 0;border-bottom:1px solid var(--line)"><div class="meta">${who(c.members)} · ${fmtDate(c.created_at)}</div><div style="white-space:pre-wrap">${c.body}</div></div>`)}
        <div class="row" style="margin-top:10px"><input class="sp" placeholder="Write a comment" value=${comment} onInput=${e => setComment(e.target.value)} onKeyDown=${e => e.key === 'Enter' && addComment()}/><button class="btn" onClick=${addComment}>Post</button></div></div>`}
     ${tab === 'requests' && html`<div>${d.cr.length ? d.cr.map(r => html`<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row"><span class="meta">${who(r.members)} · ${fmtDate(r.created_at)}${r.timecode_s != null ? ' · at ' + fmtLen(r.timecode_s) : ''}</span><span class="sp"></span>
        ${admin ? html`<select style="width:auto;padding:2px 8px" value=${r.status} onChange=${e => setReq(r, e.target.value)}>${['open', 'in_progress', 'done', 'rejected'].map(s => html`<option value=${s}>${s.replace('_', ' ')}</option>`)}</select>` : html`<span class="meta">${r.status}</span>`}</div>
        <div style="white-space:pre-wrap">${r.body}</div>${r.resolved_version && html`<div class="meta">Fixed in ${r.resolved_version}</div>`}</div>`) : html`<p class="empty">No change requests.</p>`}</div>`}
     ${tab === 'timeline' && html`<div class="tl">${d.ev.map(e => html`<div><b>${fmtDate(e.event_date)} · ${e.checkpoint}${e.version ? ' · ' + e.version : ''}</b><p>${e.summary}</p>${e.result && html`<p class="meta">${e.result}</p>`}${e.lessons?.length > 0 && html`<ul>${e.lessons.map(l => html`<li>${l}</li>`)}</ul>`}</div>`)}${!d.ev.length && html`<p class="empty">No history yet.</p>`}</div>`}
    </div>
    <p class="meta">Shortcuts: <span class="kbd">A</span> approve · <span class="kbd">R</span> request changes · <span class="kbd">Esc</span> back to queue · Archive: <span class="mono">E:\\FilmCraft\\Projects\\${(v.archive_path || '').replace(/\//g, '\\')}</span></p>
   </div>
  </div>
  ${dlg === 'req' && html`<${RequestChanges} target=${{ video_id: id }} me=${me} onClose=${() => setDlg(null)} onDone=${() => { setDlg(null); reload(); }}/>`}
  ${dlg === 'asset' && html`<${NewJob} init=${{ kind: 'image', purpose: 'video_still', aspect: '9:16', client_id: v.client_id, video_id: id, prompt: '' }} me=${me} onClose=${() => setDlg(null)} onDone=${() => { setDlg(null); reload(); }}/>`}
  ${(dlg === 'sched' || dlg === 'posted') && html`<${ScheduleDlg} target=${{ video_id: id }} deliverables=${d.dl} existing=${d.sc} posted=${dlg === 'posted'} onClose=${() => setDlg(null)} onDone=${s => { setDlg(null); setStatus(s); }}/>`}`;
}

/* ------------------------------------------------ posters */
function PosterImg({ id, url, w = 600, cls = '' }) {
  const [bad, setBad] = useState(false);
  const src = url || (id ? dimg(id, w) : null);
  if (!src || bad) return html`<div class=${'player ' + cls} style="aspect-ratio:4/5;border-radius:10px;font-size:13px">Image not uploaded yet</div>`;
  return html`<img class=${cls} loading="lazy" src=${src} alt="" onError=${() => setBad(true)}/>`;
}
function Lightbox({ p, me, onClose, onChanged }) {
  const admin = me.role === 'admin';
  const [size, setSize] = useState('feed'); const [edit, setEdit] = useState(null); const [dlg, setDlg] = useState(null); const [prompt, setPrompt] = useState(p.art_prompt || '');
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const id = size === 'feed' ? p.feed_drive_file_id : p.story_drive_file_id;
  const url = size === 'feed' ? p.feed_url : p.story_url;
  async function setStatus(st) {
    const was = p.status;
    const warn = { approved: ['Approve this poster?', 'It moves to Publish, ready to go out.', 'Approve'],
                   archived: ['Archive this poster?', 'It leaves the board.', 'Archive'] }[st];
    if (warn && !await ask(warn[0], warn[1], warn[2], st === 'archived')) return;
    await q(sb.from('posters').update({ status: st }).eq('id', p.id)); onChanged();
    toast(STATUS[st], false, async () => {
      await q(sb.from('posters').update({ status: was }).eq('id', p.id)); toast('Put back to ' + STATUS[was]); onChanged();
    });
  }
  async function save() { await q(sb.from('posters').update({ caption_facebook: edit.caption_facebook, caption_instagram: edit.caption_instagram, caption_tiktok: edit.caption_tiktok, hashtags: edit.hashtags, headline: edit.headline, checks: edit.checks }).eq('id', p.id)); toast('Saved'); setEdit(null); onChanged(); }
  /* Describe the picture, not the prompt: the art run writes that from the
     recipe and the clinic's style, and picks the aspect from the subject. */
  const [regen, regenning] = useAction(async () => {
    const data = await q(sb.from('asset_jobs').insert({ client_id: p.client_id, kind: 'image', purpose: 'poster_hero',
      brief: prompt.trim() || null, aspect: '3:4', poster_id: p.id, requested_by: me.email }).select('id').single());
    await q(sb.from('posters').update({ hero_job_id: data.id }).eq('id', p.id));
    toast('Asked for. The art run draws it and re-renders this poster.'); setDlg(null); onChanged();
  });
  return html`<div class="lb" onClick=${e => e.target === e.currentTarget && onClose()}>
   <div class="img"><${PosterImg} id=${id} url=${url} w=${1600}/></div>
   <div class="side">
    <div class="row"><h3 class="sp" style="margin:0">${p.headline || p.topic}</h3><button class="btn sm" onClick=${onClose} aria-label="Close">✕</button></div>
    <p class="meta">${CLIENT_NAME[p.client_id]} · ${fmtDate(p.post_date)} ${bs(p.post_date)} · ${TYPE_LABEL[p.poster_type] || p.poster_type || ''}</p>
    <div class="row" style="margin:8px 0 14px"><${St} s=${p.status}/><span class="sp"></span><div class="tabs" style="margin:0"><button class=${size === 'feed' ? 'on' : ''} onClick=${() => setSize('feed')}>Feed 4:5</button><button class=${size === 'story' ? 'on' : ''} onClick=${() => setSize('story')}>Story 9:16</button></div></div>
    ${/* The picture above is the Storage copy (p.feed_url/story_url), which the
         render run refreshes every time. The Drive file keeps whatever was
         uploaded first, so linking the Drive id here showed an older poster
         than the one on screen. Open what is actually displayed, and fall
         back to Drive only when nothing has been uploaded to Storage yet. */''}
    ${(url || id) && html`<p class="meta"><a href=${url || ('https://drive.google.com/file/d/' + id + '/view')} target="_blank" rel="noopener"
       title=${url ? 'Opens the image shown here, full size' : "Not uploaded here yet - opens in Drive, which needs the clinic's Google account"}
      >${url ? 'Open this size full size' : 'Open this size in Drive'}</a>${url && id ? html` · <a href=${'https://drive.google.com/file/d/' + id + '/view'} target="_blank" rel="noopener" title="The archive copy in the Drive library; it can be older than the poster shown here">Drive archive</a>` : ''}</p>`}
    ${p.checks && html`<div class="card" style="padding:10px 14px;margin:8px 0;background:rgba(255,214,120,.35)"><b style="font-size:14px">Check before posting</b>${p.checks.split('\n').filter(Boolean).map(c => html`<div style="font-size:14px">• ${c}</div>`)}</div>`}
    ${edit ? html`<label>Headline</label><input value=${edit.headline || ''} onInput=${e => setEdit({ ...edit, headline: e.target.value })}/>
      <label>Facebook</label><textarea style="min-height:120px" value=${edit.caption_facebook || ''} onInput=${e => setEdit({ ...edit, caption_facebook: e.target.value })}></textarea>
      <label>Instagram</label><textarea style="min-height:80px" value=${edit.caption_instagram || ''} onInput=${e => setEdit({ ...edit, caption_instagram: e.target.value })}></textarea>
      <label>TikTok</label><input value=${edit.caption_tiktok || ''} onInput=${e => setEdit({ ...edit, caption_tiktok: e.target.value })}/>
      <label>Hashtags</label><input value=${edit.hashtags || ''} onInput=${e => setEdit({ ...edit, hashtags: e.target.value })}/>
      <label>Checks (one per line)</label><textarea style="min-height:60px" value=${edit.checks || ''} onInput=${e => setEdit({ ...edit, checks: e.target.value })}></textarea>
      <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn" onClick=${() => setEdit(null)}>Cancel</button><button class="btn pri" onClick=${save}>Save</button></div>`
    : html`<label>Facebook</label><p style="white-space:pre-wrap;margin:0;font-size:15px">${p.caption_facebook || '—'}</p>
      <label>Instagram</label><p style="white-space:pre-wrap;margin:0;font-size:15px">${p.caption_instagram || p.caption_facebook || '—'}</p>
      ${p.caption_tiktok && html`<label>TikTok</label><p style="margin:0;font-size:15px">${p.caption_tiktok}</p>`}
      <p class="meta" style="margin-top:8px">${p.hashtags}</p>${p.sources && html`<p class="meta">Source: ${p.sources}</p>`}${p.notes && html`<p class="meta">Idea: ${p.notes}</p>`}
      <label>Download</label>
      <div class="row" style="gap:8px">
        <${DL} url=${p.feed_url} driveId=${p.feed_drive_file_id} label="Feed 4:5"
          name=${`${p.post_date}_${CLIENT_SHORT[p.client_id] || p.client_id}_feed.png`}/>
        <${DL} url=${p.story_url} driveId=${p.story_drive_file_id} label="Story 9:16"
          name=${`${p.post_date}_${CLIENT_SHORT[p.client_id] || p.client_id}_story.png`}/>
      </div>
      <div class="row" style="margin-top:10px"><button class="btn sm" onClick=${() => copy((p.caption_facebook || '') + '\n\n' + (p.hashtags || ''))}>Copy Facebook</button><button class="btn sm" onClick=${() => copy((p.caption_instagram || p.caption_facebook || '') + '\n\n' + (p.hashtags || ''))}>Copy Instagram</button>${p.caption_tiktok && html`<button class="btn sm" onClick=${() => copy(p.caption_tiktok + ' ' + (p.hashtags || ''))}>Copy TikTok</button>`}${admin && html`<button class="btn sm" onClick=${() => setEdit({ ...p })}>Edit</button>`}</div>
      <div class="row" style="margin-top:16px;gap:8px">${admin && p.status !== 'approved' && html`<button class="btn pri" onClick=${() => setStatus('approved')}>Approve</button>`}<button class="btn" onClick=${() => setDlg('req')}>Request changes</button>
       ${admin && html`<button class="btn" onClick=${() => setDlg('sched')}>Schedule</button><button class="btn" onClick=${() => setDlg('posted')}>Mark posted</button><button class="btn sm" onClick=${() => setDlg('art')}>Regenerate art</button><button class="btn sm bad" onClick=${() => setStatus('rejected')}>Reject</button>`}</div>`}
   </div>
   ${dlg === 'req' && html`<${RequestChanges} target=${{ poster_id: p.id }} me=${me} onClose=${() => setDlg(null)} onDone=${() => { setDlg(null); onChanged(); }}/>`}
   ${(dlg === 'sched' || dlg === 'posted') && html`<${ScheduleDlg} target=${{ poster_id: p.id }} posted=${dlg === 'posted'} onClose=${() => setDlg(null)} onDone=${st => { setDlg(null); setStatus(st); }}/>`}
   ${dlg === 'art' && html`<${Modal} title="Different art for this poster" onClose=${() => setDlg(null)}>
     <p class="meta">You do not have to say anything. The art run already has this poster's headline, topic and brief, and will write a fresh prompt from them in the clinic's style.</p>
     <label>Only if you want to steer it</label>
     <textarea style="min-height:90px" value=${prompt} onInput=${e => setPrompt(e.target.value)} placeholder="Optional — e.g. a man this time, or outdoors"></textarea>
     <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" onClick=${() => setDlg(null)}>Cancel</button><button class="btn pri" disabled=${regenning} onClick=${regen}>${regenning ? 'Asking…' : prompt.trim() ? 'Ask for it' : 'Just try again'}</button></div><//>`}
  </div>`;
}
function Posters({ client, me }) {
  const admin = me.role === 'admin';
  const [view, setView] = useState(() => { try { return localStorage.getItem('fc-pview') || 'board'; } catch { return 'board'; } });
  const [d, reload] = useData(async () => { let p = sb.from('posters').select('*').order('post_date', { ascending: false }).limit(300); if (client) p = p.eq('client_id', client); return q(p); }, [client]);
  const [open, setOpen] = useState(null); const [sel, setSel] = useState(new Set());
  if (!d) return html`<h2>Daily posters</h2><${Skel} n=${3} h=${160}/>`;
  const p = open && d.find(x => x.id === open);
  const today = iso(new Date());
  const toggle = id => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  async function bulk(st) {
    if (!sel.size) return;
    const ids = [...sel];
    const prev = Object.fromEntries(d.filter(x => sel.has(x.id)).map(x => [x.id, x.status]));
    if (!await ask(`${STATUS[st]}: ${ids.length} poster${ids.length > 1 ? 's' : ''}?`,
                   'Check you have opened each one. Bulk approval is how an unread poster reaches a clinic.',
                   STATUS[st], st === 'archived')) return;
    await q(sb.from('posters').update({ status: st }).in('id', ids)); setSel(new Set()); reload();
    toast(`${ids.length} posters → ${STATUS[st]}`, false, async () => {
      for (const [pid, was] of Object.entries(prev)) await q(sb.from('posters').update({ status: was }).eq('id', pid));
      toast('Put back'); reload();
    });
  }
  const setV = v => { setView(v); try { localStorage.setItem('fc-pview', v); } catch {} };
  const card = x => html`<div class=${'pc' + (sel.has(x.id) ? ' sel' : '')} key=${x.id} onClick=${() => setOpen(x.id)} style=${x.post_date === today ? 'border-color:var(--acc)' : ''}>
    ${admin && html`<input class="ck" type="checkbox" checked=${sel.has(x.id)} onClick=${e => e.stopPropagation()} onChange=${() => toggle(x.id)} aria-label="Select"/>`}
    <${PosterImg} id=${x.feed_drive_file_id} url=${x.feed_url} w=${500}/>
    <div class="row" style="margin-top:8px"><span class="meta">${x.post_date === today ? 'Today' : fmtDate(x.post_date)}</span><span class="sp"></span>${view !== 'board' && html`<${St} s=${x.status}/>`}</div>
    <div style="font-weight:700;line-height:1.3;margin-top:2px">${x.headline || x.topic}</div>
    <div class="meta">${CLIENT_SHORT[x.client_id]} · ${TYPE_LABEL[x.poster_type] || x.poster_type || ''}${x.hero_job_id && !x.render_version > 1 ? ' · art pending' : ''}</div></div>`;
  return html`<div class="row"><h2 class="sp">Daily posters</h2>
    <div class="tabs" style="margin:0"><button class=${view === 'board' ? 'on' : ''} onClick=${() => setV('board')}>Board</button><button class=${view === 'grid' ? 'on' : ''} onClick=${() => setV('grid')}>Grid</button></div></div>
   <p class="sub">${d.length ? `${d.length} posters. One per clinic each day, made two days ahead; approve here and they are ready to post.` : 'Posters appear here each morning once the daily poster engine has run.'}</p>
   ${sel.size > 0 && html`<div class="card row" style="margin-bottom:14px;padding:10px 16px"><b>${sel.size} selected</b><span class="sp"></span><button class="btn pri sm" onClick=${() => bulk('approved')}>Approve</button><button class="btn sm" onClick=${() => bulk('in_review')}>Back to review</button><button class="btn sm bad" onClick=${() => bulk('rejected')}>Reject</button><button class="btn sm" onClick=${() => setSel(new Set())}>Clear</button></div>`}
   ${view === 'board' ? html`<div class="kanban">${PSTATUS.filter(st => st !== 'rejected' || d.some(x => x.status === 'rejected')).map(st => { const rows = d.filter(x => x.status === st); return html`<div key=${st}><h4><${St} s=${st}/><span>${rows.length}</span></h4>${rows.map(card)}${!rows.length && html`<p class="empty" style="font-size:13px;padding:10px 6px">Nothing here</p>`}</div>`; })}</div>`
   : html`<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))">${d.map(card)}</div>`}
   ${p && html`<${Lightbox} p=${p} me=${me} onClose=${() => setOpen(null)} onChanged=${reload}/>`}`;
}

/* ------------------------------------------------ AI jobs */
function Jobs({ client, me }) {
  const [jobLimit, setJobLimit] = useState(60);
  useEffect(() => setJobLimit(60), [client]);
  const admin = me.role === 'admin';
  const [d, reload] = useData(async () => { let j = sb.from('asset_jobs').select('*,posters!asset_jobs_poster_id_fkey(headline,topic),videos(title)').order('created_at', { ascending: false }).limit(jobLimit); if (client) j = j.eq('client_id', client); return q(j); }, [client, jobLimit]);
  const [f, setF] = useState(''); const [nw, setNw] = useState(null);
  if (!d) return html`<h2>AI studio</h2><${Skel} n=${4} h=${72}/>`;
  const rows = d.filter(j => !f || j.status === f);
  const counts = {}; d.forEach(j => counts[j.status] = (counts[j.status] || 0) + 1);
  async function set(j, status, extra = {}) { await q(sb.from('asset_jobs').update({ status, ...extra }).eq('id', j.id)); reload(); }
  const res = j => (j.result_url || j.result_drive_file_id) ? html`<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-start">
      ${j.kind === 'image'
        ? html`<img src=${j.result_url || dimg(j.result_drive_file_id, 400)} style="width:120px;aspect-ratio:16/9;object-fit:cover;border-radius:10px;background:#000" alt=""/>`
        : html`<a class="btn sm" href=${j.result_url || ('https://drive.google.com/file/d/' + j.result_drive_file_id + '/view')} target="_blank" rel="noopener">Open result</a>`}
      <${DL} url=${j.result_url} driveId=${j.result_drive_file_id} label="Download"
        name=${`${j.client_id || 'asset'}-${j.id.slice(0, 8)}.${j.kind === 'image' ? 'png' : j.kind === 'voice' ? 'wav' : 'mp4'}`}/></div>`
    : j.result_drive_path ? html`<span class="meta" title=${(j.result_meta && j.result_meta.local_path) || j.result_drive_path}>${j.result_meta && j.result_meta.staged_local ? 'Made, waiting on the PC for Drive' : 'Saved on the PC, linking to Drive…'}</span>` : html`<div class="player" style="width:120px;aspect-ratio:16/9;border-radius:10px;font-size:12px">${j.status === 'queued' ? (j.provider === 'google-flow' ? 'Waiting for the art run' : 'Waiting for the PC worker') : j.status === 'running' ? 'Generating…' : '—'}</div>`;
  return html`<div class="row"><h2 class="sp">AI studio</h2>${admin && html`<button class="btn pri" onClick=${() => setNw({ kind: 'image', purpose: 'poster_hero', client_id: client || 'APL' })}>Ask for an asset</button>`}</div>
   <p class="sub">Say what you need in plain words. The daily art run turns it into a proper prompt — the poster recipe and the clinic's art style, so you do not have to hold either in your head — then draws it in Google Flow at no credit cost. Clips and voices are made by the worker on the clinic PC.</p>
   <div class="chips">${['', 'queued', 'running', 'done', 'approved', 'failed', 'rejected'].map(st => html`<button class=${'chip' + (f === st ? ' on' : '')} onClick=${() => setF(st)}>${st ? STATUS[st] : 'All'}${st && counts[st] ? ` (${counts[st]})` : ''}</button>`)}</div>
   ${!rows.length ? html`<p class="empty">Nothing queued. The daily poster engine asks for its own art; press “Ask for an asset” for anything else.</p>` : rows.map(j => html`<div class="card" key=${j.id} style="margin-bottom:12px;padding:16px 20px"><div class="row" style="align-items:flex-start">
     ${res(j)}
     <div class="sp" style="min-width:200px"><div class="row"><${St} s=${j.status}/><span class="meta">${j.kind === 'image' ? 'Picture' : j.kind === 'video' ? 'Clip' : 'Voice'}${j.purpose === 'poster_hero' ? ' for a poster' : ''}</span><span class="sp"></span><span class="meta">${CLIENT_SHORT[j.client_id] || ''} · ${rel(j.created_at)}</span></div>
      ${j.brief && html`<p style="margin:6px 0;font-size:15px;white-space:pre-wrap">${j.brief}</p>`}
      ${j.prompt && html`<details style="margin:6px 0"><summary class="meta" style="cursor:pointer">${j.brief ? 'Prompt the art run wrote' : 'Prompt'}</summary><p style="margin:6px 0;font-size:14px;white-space:pre-wrap;color:var(--muted)">${j.prompt}</p></details>`}
      ${!j.prompt && j.status === 'queued' && html`<p class="meta">Waiting for the art run to write the prompt.</p>`}
      ${j.posters && html`<p class="meta">For poster: ${j.posters.headline || j.posters.topic}</p>`}${j.videos && html`<p class="meta">For video: ${j.videos.title}</p>`}
      ${j.error && html`<p class="meta" style="color:var(--bad)">${j.error}</p>`}
      ${admin && html`<div class="row" style="margin-top:8px">${j.status === 'done' && html`<button class="btn sm pri" onClick=${() => set(j, 'approved', { reviewed_by: me.user_id })}>Approve</button><button class="btn sm bad" onClick=${() => set(j, 'rejected', { reviewed_by: me.user_id })}>Reject</button>`}
       ${['failed', 'rejected', 'cancelled'].includes(j.status) && html`<button class="btn sm" onClick=${() => set(j, 'queued', { error: null })}>Retry</button>`}
       ${['queued', 'running'].includes(j.status) && html`<button class="btn sm" onClick=${() => set(j, 'cancelled')}>Cancel</button>`}
       <button class="btn sm" onClick=${() => setNw({ kind: j.kind, purpose: j.purpose, client_id: j.client_id || 'APL' })}>Ask again</button></div>`}
     </div></div></div>`)}
   ${nw && html`<${NewJob} init=${nw} me=${me} onClose=${() => setNw(null)} onDone=${() => { setNw(null); reload(); }}/>`}
   ${d.length >= jobLimit && html`<p style="text-align:center;margin-top:14px"><button class="btn" onClick=${() => setJobLimit(jobLimit + 120)}>Load older jobs</button></p>`}`;
}

function NewJob({ init, me, onClose, onDone }) {
  const [nw, setNw] = useState({ client_id: 'APL', kind: 'image', ...init, brief: '' });
  const set = (k, v) => setNw({ ...nw, [k]: v });
  const voice = nw.kind === 'voice';
  /* A voice line is literal text, so it is the prompt. A picture or a clip is
     a request: the art run writes the prompt from it, using the recipe and the
     clinic's style, and saves what it wrote back to the row. */
  const [create, busy] = useAction(async () => {
    const text = (nw.brief || '').trim();
    if (!text) return toast(voice ? 'Write the line to speak' : 'Say what you need', true);
    await q(sb.from('asset_jobs').insert({
      client_id: nw.client_id || null, kind: nw.kind,
      purpose: nw.purpose || (nw.kind === 'voice' ? 'voice_over' : nw.kind === 'video' ? 'video_clip' : 'poster_hero'),
      prompt: voice ? text : null, brief: voice ? null : text,
      aspect: nw.aspect || (nw.kind === 'video' ? '9:16' : '1:1'),
      video_id: nw.video_id || null, poster_id: nw.poster_id || null,
      requested_by: me.email }));
    toast(voice ? 'Queued for the PC worker' : 'Queued. The art run writes the prompt and draws it.');
    onDone();
  });
  return html`<${Modal} title=${nw.video_id ? 'Ask for an asset for this video' : nw.poster_id ? 'Ask for art for this poster' : 'Ask for an asset'} onClose=${onClose}>
     <div class="row"><div class="sp"><label>Clinic</label><select value=${nw.client_id} onChange=${e => set('client_id', e.target.value)}>${CLIENTS.slice(1).map(([id, n]) => html`<option value=${id}>${n}</option>`)}</select></div>
      <div class="sp"><label>What kind</label><select value=${nw.kind} onChange=${e => set('kind', e.target.value)}><option value="image">Picture</option><option value="video">Video clip</option><option value="voice">Nepali voice line</option></select></div></div>
     <label>${voice ? 'The line to speak, in Nepali' : 'What do you need? Plain words are fine.'}</label>
     <textarea style="min-height:120px" value=${nw.brief} placeholder=${voice ? 'आजै सम्पर्क गर्नुहोस्।' : 'A tired-looking Nepali woman in her fifties, for the thyroid poster'} onInput=${e => set('brief', e.target.value)}></textarea>
     <p class="meta" style="margin:10px 0 0">${voice
       ? 'Spoken by the worker on the clinic PC in the house voice, usually within the hour.'
       : nw.kind === 'video' ? 'A clip costs credits. The art run writes the prompt from this, then the PC worker generates it.'
       : 'Drawn in Google Flow, free. The daily art run turns this into a proper prompt — following the poster recipe and this clinic\'s art style — and you can see what it wrote before approving the picture.'}</p>
     <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" onClick=${onClose}>Cancel</button><button class="btn pri" disabled=${busy} onClick=${create}>${busy ? 'Queueing…' : 'Queue it'}</button></div><//>`;
}

/* Downloads.
   An <a download> is ignored when the file is on another origin, which ours
   always is - the pages are on github.io and the files in Supabase Storage. So
   the browser used to just open the thing in a tab and play it. Storage sets
   Content-Disposition when asked with ?download=, which is a real download and
   still streams rather than buffering the whole file in memory. A Google Drive
   file cannot be forced that way at all, and only opens for someone signed in
   to that Drive, so it is labelled as opening in Drive rather than pretending. */
const SB_HOST = (() => { try { return new URL(SUPABASE_URL).host; } catch { return ''; } })();
function dlHref(url, name) {
  try {
    const u = new URL(url, location.href);
    if (SB_HOST && u.host === SB_HOST) { u.searchParams.set('download', name || ''); return u.toString(); }
  } catch { /* not a URL we can rewrite */ }
  return url;
}
function DL({ url, driveId, name, label, cls, title }) {
  if (url) return html`<a class=${cls || 'btn sm'} href=${dlHref(url, name)} download=${name || ''} title=${title || name || ''}>⬇ ${label}</a>`;
  if (driveId) return html`<a class=${cls || 'btn sm'} href=${'https://drive.google.com/file/d/' + driveId + '/view'} target="_blank" rel="noopener"
     title="Not uploaded here yet - opens in Drive, which needs the clinic's Google account">↗ ${label} in Drive</a>`;
  return html`<span class=${(cls || 'btn sm') + ' muted'} style="opacity:.6" title="The file has not been uploaded yet">${label}: not uploaded yet</span>`;
}

/* ---- post pack ------------------------------------------------------------
   Meta Business Suite takes one post at a time and will not read a CSV, so the
   week is always going to be clicked in by hand. What it should not involve is
   hunting for files and copying three caption fields per post. This builds one
   zip of the week: every image named by date and clinic, and a sheet with the
   captions beside them.
   The zip is written here rather than with a library: PNGs are already
   compressed, so stored entries cost nothing and save a dependency. */
const CRCT = (() => { const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
  return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRCT[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipBlob(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  const u16 = v => [v & 255, (v >>> 8) & 255];
  const u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  let off = 0, cd = 0;
  for (const f of files) {
    const name = enc.encode(f.name), len = f.data.length, crc = crc32(f.data);
    const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(len), ...u32(len), ...u16(name.length), ...u16(0)]);
    parts.push(local, name, f.data);
    const rec = new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(len), ...u32(len), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]);
    dir.push(rec, name); cd += rec.length + name.length;
    off += local.length + name.length + len;
  }
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cd), ...u32(off), ...u16(0)]);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}
const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
const csv = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
function saveBlob(blob, name) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
}

/* ------------------------------------------------ publish today */
function Publish({ client, me }) {
  const admin = me.role === 'admin';
  const [day, setDay] = useState(iso(new Date()));
  const [d, reload] = useData(async () => {
    const cf = x => client ? x.eq('client_id', client) : x;
    const [sched, posters, videos, caps, dl] = await Promise.all([
      q(sb.from('schedule').select('*,videos(id,title,client_id,status),posters(id,headline,topic,client_id,status,feed_drive_file_id,story_drive_file_id,feed_url,story_url,caption_facebook,caption_instagram,caption_tiktok,hashtags)').gte('scheduled_for', day + 'T00:00:00').lt('scheduled_for', day + 'T23:59:59').is('posted_at', null)),
      q(cf(sb.from('posters').select('*').eq('post_date', day).in('status', ['approved', 'scheduled']))),
      q(cf(sb.from('videos').select('*').eq('suggested_post_date', day).in('status', ['approved', 'scheduled']))),
      q(sb.from('captions').select('*')), q(sb.from('deliverables').select('*').eq('is_current', true).eq('will_post', true))]);
    return { sched: sched.filter(x => !client || (x.videos || x.posters || {}).client_id === client), posters, videos, caps, dl };
  }, [day, client]);
  if (!d) return html`<h2>Publish</h2><${Skel} n=${3} h=${120}/>`;
  const vcap = (vid, pf) => d.caps.find(c => c.video_id === vid && c.platform === pf);
  const files = vid => d.dl.filter(x => x.video_id === vid && ['master', 'cutdown', 'cover'].includes(x.kind));
  async function posted(target, platform) {
    if (!await ask('Mark as posted on ' + platform + '?', 'This records it as live. Only do it once it really is.', 'Yes, it is live')) return;
    const ex = d.sched.find(s => s.platform === platform && ((target.video_id && s.video_id === target.video_id) || (target.poster_id && s.poster_id === target.poster_id)));
    const row = { posted_at: new Date().toISOString() };
    if (ex) await q(sb.from('schedule').update(row).eq('id', ex.id)); else await q(sb.from('schedule').insert({ ...target, platform, ...row }));
    const tbl = target.video_id ? 'videos' : 'posters'; await q(sb.from(tbl).update({ status: 'posted' }).eq('id', target.video_id || target.poster_id));
    toast('Marked as posted on ' + platform); reload();
  }
  /* Everything approved for the next seven days, in one file. */
  const [pack, packing] = useAction(async () => {
    const to = new Date(day + 'T12:00:00'); to.setDate(to.getDate() + 6);
    const cf = x => client ? x.eq('client_id', client) : x;
    const [ps, vs, cs] = await Promise.all([
      q(cf(sb.from('posters').select('*').gte('post_date', day).lte('post_date', iso(to)).in('status', ['approved', 'scheduled']).order('post_date'))),
      q(cf(sb.from('videos').select('*').gte('suggested_post_date', day).lte('suggested_post_date', iso(to)).in('status', ['approved', 'scheduled']).order('suggested_post_date'))),
      q(sb.from('captions').select('*'))]);
    if (!ps.length && !vs.length) return toast('Nothing approved in those seven days', true);
    const files = [], sheet = [['Post date', 'Clinic', 'Kind', 'Title', 'Platform', 'Caption', 'Hashtags', 'First comment', 'File']];
    const missed = [];
    for (const p of ps) {
      const base = `${p.post_date}_${CLIENT_SHORT[p.client_id] || p.client_id}`;
      const got = {};
      for (const [size, url] of [['feed', p.feed_url], ['story', p.story_url]]) {
        if (!url) { missed.push(`${base} ${size}`); continue; }
        try {
          const r = await fetch(url);
          if (!r.ok) throw new Error(r.status);
          files.push({ name: `${base}_${size}.png`, data: new Uint8Array(await r.arrayBuffer()) });
          got[size] = `${base}_${size}.png`;
        } catch { missed.push(`${base} ${size}`); }
      }
      const title = p.headline || p.topic || '';
      sheet.push([p.post_date, CLIENT_NAME[p.client_id] || p.client_id, 'Poster', title, 'Facebook', p.caption_facebook || '', p.hashtags || '', '', got.feed || '']);
      sheet.push([p.post_date, CLIENT_NAME[p.client_id] || p.client_id, 'Poster', title, 'Instagram', p.caption_instagram || p.caption_facebook || '', p.hashtags || '', '', got.feed || '']);
      if (got.story) sheet.push([p.post_date, CLIENT_NAME[p.client_id] || p.client_id, 'Story', title, 'Instagram story', '', '', '', got.story]);
    }
    /* Masters are tens of megabytes each and already sit in Drive, so the pack
       lists them with their link rather than carrying them. */
    for (const v of vs) {
      for (const [pf, nm] of PLATFORMS) {
        const c = cs.find(x => x.video_id === v.id && x.platform === pf);
        sheet.push([v.suggested_post_date, CLIENT_NAME[v.client_id] || v.client_id, 'Video', v.title, nm,
          (c && c.body) || '', (c && c.hashtags) || '', (c && c.first_comment) || '',
          location.origin + location.pathname + '#/videos/' + v.id]);
      }
    }
    files.push({ name: 'captions.csv', data: new TextEncoder().encode(csv(sheet)) });
    files.push({ name: 'README.txt', data: new TextEncoder().encode(
      `FilmCraft post pack\r\n${fmtDate(day)} to ${fmtDate(iso(to))}\r\n\r\n` +
      `Images are named <date>_<clinic>_<feed|story>.png.\r\nOpen captions.csv for the text that goes with each one.\r\n\r\n` +
      `Business Suite takes one post at a time and will not schedule more than\r\n30 days ahead, so work down the sheet in date order.\r\n` +
      `Videos are listed with a link to the app rather than carried here; the\r\nmaster files are too large for a zip.\r\n` +
      (missed.length ? `\r\nNot included (no image uploaded yet):\r\n  ` + missed.join('\r\n  ') + '\r\n' : '')) });
    saveBlob(zipBlob(files), `filmcraft-posts-${day}.zip`);
    toast(missed.length ? `Pack ready, ${missed.length} image(s) not uploaded yet` : 'Pack ready');
  });

  const items = [
    ...d.videos.map(v => ({ key: 'v' + v.id, kind: 'video', title: v.title, client: v.client_id, status: v.status, href: '#/videos/' + v.id, target: { video_id: v.id },
      caps: PLATFORMS.map(([pf, n]) => ({ pf, n, text: (c => c ? c.body + (c.hashtags ? '\n\n' + c.hashtags : '') : '')(vcap(v.id, pf)), first: vcap(v.id, pf)?.first_comment })), files: files(v.id) })),
    ...d.posters.map(p => ({ key: 'p' + p.id, kind: 'poster', title: p.headline || p.topic, client: p.client_id, status: p.status, href: '#/posters', target: { poster_id: p.id },
      caps: [{ pf: 'facebook', n: 'Facebook', text: (p.caption_facebook || '') + '\n\n' + (p.hashtags || '') }, { pf: 'instagram', n: 'Instagram', text: (p.caption_instagram || p.caption_facebook || '') + '\n\n' + (p.hashtags || '') }, { pf: 'tiktok', n: 'TikTok', text: (p.caption_tiktok || '') + ' ' + (p.hashtags || '') }],
      files: [(p.feed_url || p.feed_drive_file_id) && { kind: 'cover', label: 'Feed 4:5', url: p.feed_url, drive_file_id: p.feed_drive_file_id, file_name: p.feed_file_name }, (p.story_url || p.story_drive_file_id) && { kind: 'cover', label: 'Story 9:16', url: p.story_url, drive_file_id: p.story_drive_file_id, file_name: p.story_file_name }].filter(Boolean) }))];
  const extra = d.sched.filter(s => !items.some(it => (it.target.video_id && it.target.video_id === s.video_id) || (it.target.poster_id && it.target.poster_id === s.poster_id)));
  const shift = n => { const x = new Date(day + 'T12:00:00'); x.setDate(x.getDate() + n); setDay(iso(x)); };
  return html`<div class="row"><h2 class="sp">Publish</h2><button class="btn" onClick=${() => shift(-1)} aria-label="Previous day">←</button><input type="date" style="width:auto" value=${day} onChange=${e => setDay(e.target.value)}/><button class="btn" onClick=${() => shift(1)} aria-label="Next day">→</button>
   <button class="btn pri" disabled=${packing} onClick=${pack} title="Every approved image and caption for the next seven days, in one zip">${packing ? 'Building…' : '⬇ Week pack'}</button></div>
   <p class="sub">${fmtDate(day)} · ${bs(day)}. Everything approved for this day: copy the caption, download the file, post it, then mark it posted. Nothing here needs approval any more.</p>
   ${!items.length && !extra.length && html`<div class="card"><p class="empty">Nothing approved for this day. Approve videos in the review queue or posters on the board, or set their post date to ${fmtDate(day)}.</p></div>`}
   ${items.map(it => html`<div class="card" key=${it.key} style="margin-bottom:16px">
     <div class="row"><${St} s=${it.status}/><span class="meta">${it.kind} · ${CLIENT_NAME[it.client]}</span><span class="sp"></span><a href=${it.href}>Open</a></div>
     <h3 style="margin:6px 0 10px">${it.title}</h3>
     <div class="row" style="gap:8px;margin-bottom:10px">${it.files.map(f => html`<${DL} url=${f.url} driveId=${f.drive_file_id} name=${f.file_name}
        label=${(f.label || f.kind) + (f.duration_s ? ' ' + fmtLen(f.duration_s) : '')}/>`)}</div>
     <div class="two" style="margin:0;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">${it.caps.map(c => html`<div class="list-row" style="flex-direction:column;align-items:stretch;margin:0">
       <div class="row"><b>${c.n}</b><span class="sp"></span><button class="btn sm" disabled=${!c.text.trim()} onClick=${() => copy(c.text)}>Copy</button>${c.first && html`<button class="btn sm" onClick=${() => copy(c.first)}>1st comment</button>`}${admin && html`<button class="btn sm pri" onClick=${() => posted(it.target, c.pf)}>Posted ✓</button>`}</div>
       <p class="meta" style="white-space:pre-wrap;max-height:120px;overflow:auto;margin:6px 0 0">${c.text.trim() || 'No caption for this platform'}</p></div>`)}</div></div>`)}
   ${extra.length > 0 && html`<h3>Also scheduled this day</h3>${extra.map(s => html`<div class="list-row"><span class="sp">${s.videos?.title || s.posters?.headline || s.posters?.topic} · ${s.platform}</span><span class="meta">${new Date(s.scheduled_for).toLocaleTimeString('en-GB', { timeStyle: 'short' })}</span></div>`)}`}`;
}

/* ------------------------------------------------ activity + analytics */
function Feed({ client, limit = 30 }) {
  const [d] = useData(async () => { let a = sb.from('activity').select('*').order('at', { ascending: false }).limit(limit); if (client) a = a.eq('client_id', client); return q(a); }, [client, limit]);
  if (!d) return html`<${Skel} n=${4} h=${40}/>`;
  if (!d.length) return html`<p class="empty">No activity yet.</p>`;
  const href = a => a.video_id ? '#/videos/' + a.video_id : a.poster_id ? '#/posters' : a.job_id ? '#/ai' : null;
  return html`<div class="feed">${d.map(a => html`<div key=${a.id}><span class="dot" style=${a.kind.startsWith('request') ? 'background:var(--bad)' : a.kind.startsWith('job') ? 'background:#7b4bd6' : ''}></span>
    <div class="sp">${href(a) ? html`<a href=${href(a)} style="color:var(--ink)">${a.summary}</a>` : a.summary}<div class="meta">${a.actor_label || 'system'} · ${rel(a.at)}${a.client_id ? ' · ' + CLIENT_SHORT[a.client_id] : ''}</div></div></div>`)}</div>`;
}
function Activity({ client }) {
  const [n, setN] = useState(100);
  useEffect(() => setN(100), [client]);
  return html`<h2>Activity</h2><p class="sub">Everything that changed, newest first.</p>
    <div class="card"><${Feed} client=${client} limit=${n}/></div>
    <p style="text-align:center;margin-top:14px"><button class="btn" onClick=${() => setN(n + 200)}>Load older</button></p>`;
}
function Analytics({ client }) {
  const [d] = useData(async () => {
    const cf = x => client ? x.eq('client_id', client) : x;
    const [v, p, j, s] = await Promise.all([q(cf(sb.from('videos').select('client_id,status,concept_date,length_s'))), q(cf(sb.from('posters').select('client_id,status,poster_type,post_date'))),
      q(cf(sb.from('asset_jobs').select('client_id,status,kind'))), q(sb.from('schedule').select('platform,posted_at,scheduled_for,videos(client_id),posters(client_id)'))]);
    return { v, p, j, s: s.filter(x => !client || (x.videos || x.posters || {}).client_id === client) };
  }, [client]);
  if (!d) return html`<h2>Analytics</h2><${Skel} n=${3} h=${120}/>`;
  const by = (rows, k) => { const m = {}; rows.forEach(r => m[r[k]] = (m[r[k]] || 0) + 1); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const Bars = ({ rows, label }) => { const max = Math.max(1, ...rows.map(r => r[1])); return html`<div>${rows.map(([k, n]) => html`<div class="bar"><b>${label ? label(k) : k}</b><i style=${`width:${Math.round(n / max * 100)}%;max-width:60%`}></i><span>${n}</span></div>`)}</div>`; };
  const weeks = {}; d.v.forEach(x => { if (!x.concept_date) return; const dt = new Date(x.concept_date + 'T12:00:00'); dt.setDate(dt.getDate() - dt.getDay()); const k = iso(dt); weeks[k] = (weeks[k] || 0) + 1; });
  const posted = d.s.filter(x => x.posted_at).length, sched = d.s.filter(x => !x.posted_at && x.scheduled_for).length;
  const mins = Math.round(d.v.reduce((a, x) => a + (+x.length_s || 0), 0) / 60);
  return html`<h2>Analytics</h2><p class="sub">${d.v.length} videos (${mins} minutes of finished film), ${d.p.length} posters, ${d.j.length} AI jobs${client ? ' for ' + CLIENT_NAME[client] : ''}.</p>
   <div class="kpis"><div class="card kpi"><b>${d.v.length}</b><span>Videos</span></div><div class="card kpi"><b>${d.v.filter(x => ['approved', 'scheduled', 'posted'].includes(x.status)).length}</b><span>Approved or beyond</span></div><div class="card kpi"><b>${posted}</b><span>Posts published</span></div><div class="card kpi"><b>${sched}</b><span>Posts scheduled</span></div><div class="card kpi"><b>${d.p.filter(x => x.status === 'approved').length}</b><span>Posters approved</span></div><div class="card kpi"><b>${d.j.filter(x => ['done', 'approved'].includes(x.status)).length}</b><span>AI assets made</span></div></div>
   <div class="two"><div class="card"><h3>Videos by status</h3><${Bars} rows=${by(d.v, 'status')} label=${k => STATUS[k] || k}/></div><div class="card"><h3>Videos by clinic</h3><${Bars} rows=${by(d.v, 'client_id')} label=${k => CLIENT_NAME[k] || k}/></div></div>
   <div class="two"><div class="card"><h3>Posters by type</h3><${Bars} rows=${by(d.p, 'poster_type')} label=${k => TYPE_LABEL[k] || k || '—'}/></div><div class="card"><h3>New videos per week</h3><${Bars} rows=${Object.entries(weeks).sort()} label=${k => 'w/c ' + fmtDate(k).slice(5)}/></div></div>`;
}

/* ------------------------------------------------ settings */
function SettingsPage({ me }) {
  const [d, reload] = useData(async () => { const [s, c] = await Promise.all([q(sb.from('settings').select('*')), q(sb.from('clients').select('*').order('id'))]); const w = await q(sb.from('workers').select('*').order('at', { ascending: false }), { quiet: true }).catch(() => []);
    return { s: Object.fromEntries(s.map(x => [x.key, x.value])), c, w }; }, [], { live: false });
  const [p, setP] = useState(null);
  if (me.role !== 'admin') return html`<p class="empty">Only admins can change settings.</p>`;
  if (!d) return html`<h2>Settings</h2><${Skel} n=${2} h=${140}/>`;
  const cur = p || d.s.posters || {};
  const setK = (k, v) => setP({ ...cur, [k]: v });
  const [save, saving] = useAction(async () => { await q(sb.from('settings').upsert({ key: 'posters', value: cur, updated_at: new Date().toISOString() })); toast('Saved. The next poster run uses these settings.'); setP(null); reload(); });
  const clinicsOn = new Set(cur.clinics || []);
  /* The machines make the thumbnails, review copies, backups and AI assets.
     When one stops, the app just quietly stops filling in — so say so here.
     One row per machine: the studio PC and the Mac report separately. */
  const OSNAME = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' };
  const fresh = w => (Date.now() - new Date(w.at)) / 6e4 < 150;
  return html`<h2>Settings</h2><p class="sub">How the daily poster engine and the AI worker behave. Clinic facts (phones, hours, addresses) come from each video template's brand files.</p>
   <div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Machines</h3>
     ${!(d.w || []).length ? html`<p class="meta">No machine has reported in yet. On Windows run <span class="mono">_tools\\install_tasks.cmd</span>; on a Mac run <span class="mono">_tools/install_tasks.command</span>. Each one then checks in every hour.</p>`
     : (d.w || []).map(w => html`<div key=${w.host} style="margin-bottom:10px">
       <p style="margin:0 0 4px"><span class=${'st st-' + (fresh(w) ? 'approved' : 'changes_requested')}>${fresh(w) ? 'Running' : 'Not reporting'}</span>
        <b style="margin-left:8px">${w.host}</b><span class="meta" style="margin-left:6px">${OSNAME[w.os] || w.os || ''} · last heard from ${rel(w.at)}</span></p>
       <p class="meta" style="margin:0">${w.waiting ? `${w.waiting} file(s) still waiting to upload. ` : 'Nothing waiting to upload. '}${w.drive_mounted ? 'Drive library is mirrored.' : 'Drive is not mirrored here, so files stay on that machine.'}</p>
       ${!fresh(w) && html`<p class="meta" style="color:var(--bad);margin:4px 0 0">Thumbnails, review copies and backups from this machine have stopped.</p>`}</div>`)}
   </div>
   <div class="two"><div class="card"><h3>Daily posters</h3>
     <label>Posters per clinic per day</label><input type="number" min="0" max="3" value=${cur.per_day ?? 1} onInput=${e => setK('per_day', +e.target.value)}/>
     <label>Make them this many days ahead</label><input type="number" min="0" max="7" value=${cur.lead_days ?? 2} onInput=${e => setK('lead_days', +e.target.value)}/>
     <label>Clinics</label>${CLIENTS.slice(1).map(([id, n]) => html`<label style="display:flex;gap:8px;align-items:center;margin:4px 0;color:var(--ink)"><input type="checkbox" checked=${clinicsOn.has(id)} onChange=${e => { const s2 = new Set(clinicsOn); e.target.checked ? s2.add(id) : s2.delete(id); setK('clinics', [...s2]); }}/> ${n}</label>`)}
     <label style="display:flex;gap:8px;align-items:center;margin-top:10px;color:var(--ink)"><input type="checkbox" checked=${cur.use_ai_art !== false} onChange=${e => setK('use_ai_art', e.target.checked)}/> Use AI-generated hero art (drawn in Google Flow, free; a run needs Chrome open on the clinic PC)</label>
     <p><button class="btn pri" disabled=${!p || saving} onClick=${save}>${saving ? 'Saving…' : 'Save settings'}</button></p></div>
    <div class="card"><h3>Clinics</h3>${d.c.map(c => html`<div class="list-row"><${Thumb} client=${c.id} size="s"/><div class="sp"><b>${c.name}</b><div class="meta">${c.skill} · template ${c.template}</div></div><a class="meta" href=${'https://drive.google.com/drive/folders/' + c.drive_folder_id} target="_blank" rel="noopener">Drive</a></div>`)}
     <p class="meta" style="margin-top:10px">Phones, hours and addresses live in each clinic's template (<span class="mono">brand/brand.json</span>) and in <span class="mono">posters/themes.json</span>; change them there so videos and posters stay in step.</p></div></div>
   <p class="meta" style="margin:-6px 0 14px">This studio is build <span class="mono">${BUILD}</span>.</p>
   <div class="card" style="margin-top:20px"><h3>How the pieces run</h3><div class="feed">
    <div><span class="dot" style="background:#7b4bd6"></span><div class="sp"><b>04:17 Nepal time, every morning.</b> The poster engine writes, researches and renders the day's posters, and asks for their art.</div></div>
    <div><span class="dot" style="background:#7b4bd6"></span><div class="sp"><b>11:23 Nepal time, every morning.</b> The art run draws what was asked for in Google Flow, free, and re-renders the posters that were waiting. It needs the studio PC awake with Chrome open; if it is not, everything stays queued.</div></div>
    <div><span class="dot"></span><div class="sp"><b>Hourly, on each machine.</b> Folders for videos started here get made, finished videos are pushed into the library and this app, thumbnails and review copies are uploaded, and the database is backed up.</div></div>
    <div><span class="dot"></span><div class="sp"><b>At login.</b> The AI worker turns queued clips and voices into files. Pictures are not its job — they go to Flow.</div></div></div></div>`;
}

/* ------------------------------------------------ command palette */
function Palette({ onClose, pages }) {
  const [qv, setQv] = useState(''); const [i, setI] = useState(0); const [vids, setVids] = useState([]);
  useEffect(() => { const t = setTimeout(async () => { if (qv.trim().length < 2) return setVids([]); const { data } = await sb.from('videos').select('id,title,client_id,status').ilike('title', '%' + qv.trim() + '%').limit(8); setVids(data || []); }, 200); return () => clearTimeout(t); }, [qv]);
  const items = [...pages.filter(([, n]) => n.toLowerCase().includes(qv.toLowerCase())).map(([k, n]) => ({ t: n, s: 'Go to page', href: '#/' + k })), ...vids.map(v => ({ t: v.title, s: CLIENT_NAME[v.client_id] + ' · ' + (STATUS[v.status] || v.status), href: '#/videos/' + v.id }))];
  useEffect(() => setI(0), [qv, vids.length]);
  const go = it => { if (it) { location.hash = it.href.slice(1); onClose(); } };
  const key = e => { if (e.key === 'ArrowDown') setI(x => Math.min(items.length - 1, x + 1)); else if (e.key === 'ArrowUp') setI(x => Math.max(0, x - 1)); else if (e.key === 'Enter') go(items[i]); else if (e.key === 'Escape') onClose(); };
  return html`<div class="pal" onClick=${e => e.target === e.currentTarget && onClose()}><div class="box" onKeyDown=${key}>
    <input autofocus placeholder="Jump to a page or search videos…" value=${qv} onInput=${e => setQv(e.target.value)} aria-label="Search"/>
    ${items.slice(0, 12).map((it, n) => html`<div class=${'it' + (n === i ? ' on' : '')} onMouseEnter=${() => setI(n)} onClick=${() => go(it)}><span class="sp">${it.t}</span><span class="meta">${it.s}</span></div>`)}
    ${!items.length && html`<div class="it meta">Nothing matches</div>`}
    <div class="it meta" style="font-size:12px"><span class="kbd">↑↓</span> move <span class="kbd">↵</span> open <span class="kbd">Esc</span> close</div></div></div>`;
}

/* ------------------------------------------------ calendar */
const KIND = { awareness: 'Awareness day', festival: 'Festival', season: 'Season', campaign: 'Campaign' };
const CAL_CLIENTS = ['APL', 'Kesar-Medispa', 'Pokhara-Gastro'];
function Calendar({ client, me }) {
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [, force] = useState(0); useEffect(() => { const f = () => force(x => x + 1); addEventListener('bs-ready', f); return () => removeEventListener('bs-ready', f); }, []);
  const [open, setOpen] = useState(null);
  const start = new Date(month); start.setDate(1 - ((start.getDay() + 7) % 7));
  const days = Array.from({ length: 42 }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return x; });
  const a = iso(days[0]), b = iso(days[41]);
  const [d, reload] = useData(async () => {
    const cf = x => client ? x.eq('client_id', client) : x;
    const [v, p, s, c] = await Promise.all([
      q(cf(sb.from('videos').select('id,title,status,suggested_post_date,client_id').gte('suggested_post_date', a).lte('suggested_post_date', b))),
      q(cf(sb.from('posters').select('id,topic,headline,post_date,status,client_id,poster_type').gte('post_date', a).lte('post_date', b))),
      q(sb.from('schedule').select('*,videos(title,client_id),posters(topic,client_id)').or(`scheduled_for.gte.${a},posted_at.gte.${a}`)),
      q(cf(sb.from('content_calendar').select('*').gte('day', a).lte('day', b).order('day')))]);
    return { v, p, s: s.filter(x => !client || (x.videos || x.posters || {}).client_id === client), c };
  }, [a, client]);
  const items = {}; const add = (k, it) => (items[k] = items[k] || []).push(it);
  if (d) {
    d.c.forEach(x => add(x.day, { t: (client ? '' : CLIENT_SHORT[x.client_id] + ' · ') + x.occasion, cls: 'occ', occ: x, c: x.client_id }));
    d.s.forEach(x => { const day = (x.posted_at || x.scheduled_for || '').slice(0, 10); if (day) add(day, { t: (x.posted_at ? '✓ ' : '') + x.platform + ': ' + (x.videos?.title || x.posters?.topic || ''), cls: x.posted_at ? 'post' : '', href: x.video_id ? '#/videos/' + x.video_id : '#/posters' }); });
    d.v.forEach(x => add(x.suggested_post_date, { t: x.title, href: '#/videos/' + x.id }));
    d.p.forEach(x => add(x.post_date, { t: 'Poster: ' + (x.headline || x.topic), href: '#/posters', cls: 'pst' }));
  }
  const today = iso(new Date());
  const mv = n => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const inMonth = d ? d.c.filter(x => new Date(x.day + 'T12:00:00').getMonth() === month.getMonth()) : [];
  async function plan(o) {
    const row = { client_id: o.client_id, post_date: o.day, poster_type: 'event', occasion: o.occasion, topic: o.occasion, status: 'draft', notes: o.idea, calendar_id: o.id };
    const { data, error } = await sb.from('posters').upsert(row, { onConflict: 'client_id,post_date,poster_type' }).select('id').single();
    if (error) return toast(error.message, true);
    await q(sb.from('content_calendar').update({ poster_id: data.id }).eq('id', o.id));
    toast('Added to Daily posters as a draft. The poster engine will design it.'); setOpen(null); reload();
  }
  const tint = c => (CLIENT_TINT[c] || ['#2f7d32', '#8fd06a'])[0];
  return html`<div class="row"><h2 class="sp">${month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2><button class="btn" onClick=${() => mv(-1)} aria-label="Previous month">←</button><button class="btn" onClick=${() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</button><button class="btn" onClick=${() => mv(1)} aria-label="Next month">→</button></div>
  <p class="sub">${client === 'Gandaki-Health-Care' ? "Gandaki's calendar follows the visiting doctors' dates, so it has no awareness days yet." : client ? CLIENT_NAME[client] + "'s own health days, festivals and seasons, with a poster idea for each. Nepali dates shown small." : 'Every clinic’s health days, plus posting plans. Pick a clinic above to see only its days.'}</p>
  <div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => html`<div class="hd">${x}</div>`)}
   ${days.map(x => { const k = iso(x); return html`<div class=${'d' + (x.getMonth() !== month.getMonth() ? ' out' : '') + (k === today ? ' today' : '')}><div class="n"><span>${x.getDate()}</span><span class="bs">${bs(k)}</span></div>
     ${(items[k] || []).map(it => it.occ ? html`<button class="it occ" style=${`border-left:3px solid ${tint(it.c)}`} title=${it.t} onClick=${() => setOpen(it.occ)}>${it.occ.priority === 1 ? '★ ' : ''}${it.t}</button>`
       : it.href ? html`<a class=${'it ' + (it.cls || '')} href=${it.href} title=${it.t}>${it.t}</a>` : html`<span class=${'it ' + it.cls} title=${it.t}>${it.t}</span>`)}</div>`; })}</div>
  ${inMonth.length > 0 && html`<h3 style="margin-top:28px">Poster ideas this month</h3>
   <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${inMonth.map(o => html`<div class="card" style=${`border-left:6px solid ${tint(o.client_id)}`}>
    <div class="row"><b style="font-size:15px">${fmtDate(o.day)}</b><span class="meta">${bs(o.day)}</span><span class="sp"></span>${o.priority === 1 && html`<span class="st st-in_review">★ key date</span>`}</div>
    <div class="t" style="font-weight:700;font-size:18px;margin:6px 0 2px">${o.occasion}</div>
    <div class="meta">${client ? '' : CLIENT_NAME[o.client_id] + ' · '}${KIND[o.kind] || o.kind}</div>
    <p style="font-size:15px;margin:8px 0">${o.idea}</p>
    ${o.date_note && html`<p class="meta" style="color:var(--warn)">⚠ ${o.date_note}</p>`}
    ${o.poster_id ? html`<a href="#/posters">Poster planned →</a>` : me.role === 'admin' && html`<button class="btn sm" onClick=${() => plan(o)}>Plan this poster</button>`}
   </div>`)}</div>`}
  ${open && html`<${Modal} title=${open.occasion} onClose=${() => setOpen(null)}>
    <p class="meta">${CLIENT_NAME[open.client_id]} · ${fmtDate(open.day)} · ${bs(open.day)} · ${KIND[open.kind] || open.kind}${open.priority === 1 ? ' · ★ key date' : ''}</p>
    <p>${open.idea}</p>${open.date_note && html`<p class="meta" style="color:var(--warn)">⚠ ${open.date_note}</p>`}
    <div class="row" style="margin-top:14px"><span class="sp"></span>${open.poster_id ? html`<a class="btn" href="#/posters">See poster</a>` : me.role === 'admin' && html`<button class="btn pri" onClick=${() => plan(open)}>Plan this poster</button>`}</div>
  <//>`}`;
}

/* ------------------------------------------------ change requests */
function Requests({ client, me }) {
  const [d, reload] = useData(async () => q(sb.from('change_requests').select('*,videos(id,title,client_id),posters(topic,client_id),members(email,display_name)').in('status', ['open', 'in_progress']).order('created_at', { ascending: false })), []);
  if (!d) return html`<p class="empty">Loading…</p>`;
  const rows = d.filter(r => !client || (r.videos || r.posters || {}).client_id === client);
  async function setS(r, s) { await q(sb.from('change_requests').update({ status: s, resolved_at: ['done', 'rejected'].includes(s) ? new Date().toISOString() : null }).eq('id', r.id)); reload(); }
  return html`<h2>Change requests</h2><p class="sub">${rows.length} open. Claude reads this list at the start of each editing session.</p>
   ${rows.length ? html`<div class="card" style="padding:0 8px"><table class="stack"><thead><tr><th>For</th><th>Request</th><th>By</th><th>Status</th></tr></thead><tbody>${rows.map(r => html`<tr>
     <td>${r.videos ? html`<a href=${'#/videos/' + r.videos.id}>${r.videos.title}</a>` : 'Poster: ' + (r.posters?.topic || '')}<div class="meta">${CLIENT_NAME[(r.videos || r.posters || {}).client_id]}</div></td>
     <td style="white-space:pre-wrap">${r.body}${r.timecode_s != null ? html`<div class="meta">at ${fmtLen(r.timecode_s)}</div>` : ''}</td>
     <td class="meta">${r.members?.display_name || r.members?.email || ''}<br/>${fmtDate(r.created_at)}</td>
     <td>${me.role === 'admin' ? html`<select value=${r.status} onChange=${e => setS(r, e.target.value)}>${['open', 'in_progress', 'done', 'rejected'].map(s => html`<option value=${s}>${s.replace('_', ' ')}</option>`)}</select>` : r.status}</td></tr>`)}</tbody></table></div>` : html`<p class="empty">No open requests.</p>`}`;
}

/* ------------------------------------------------ team */
function Team({ me }) {
  const [d, reload] = useData(async () => {
    const [m, i, c] = await Promise.all([
      q(sb.from('members').select('*').order('created_at')),
      q(sb.from('invites').select('*').order('created_at')),
      q(sb.from('clients').select('id,name').order('id'))]);
    return { m, i, c };
  }, []);
  const [email, setEmail] = useState(''); const [role, setRole] = useState('viewer'); const [err, setErr] = useState('');
  if (me.role !== 'admin') return html`<p class="empty">Only admins can manage the team.</p>`;
  if (!d) return html`<${Skel} n=${3} h=${90}/>`;
  const memberEmails = new Set(d.m.map(x => x.email.toLowerCase()));
  async function invite(e) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email');
    await q(sb.from('invites').upsert({ email: email.trim().toLowerCase(), role }));
    setEmail(''); setErr(''); toast('Invited: they can sign in now'); reload();
  }
  async function setRoleM(x, r) {
    if (r === 'admin' && !await ask('Make ' + x.email + ' an admin?',
        'Admins can approve, edit and publish everything, for every clinic.', 'Make admin')) return;
    await q(sb.from('members').update({ role: r }).eq('user_id', x.user_id)); reload();
  }
  async function setName(x, n) { await q(sb.from('members').update({ display_name: n || null }).eq('user_id', x.user_id)); reload(); }
  async function toggleClinic(x, cid) {
    const cur = x.client_ids || [];
    const next = cur.includes(cid) ? cur.filter(v => v !== cid) : [...cur, cid];
    await q(sb.from('members').update({ client_ids: next.length ? next : null }).eq('user_id', x.user_id));
    toast(next.length ? x.email.split('@')[0] + ' sees ' + next.length + ' clinic' + (next.length > 1 ? 's' : '') : x.email.split('@')[0] + ' sees every clinic');
    reload();
  }
  async function remove(x) {
    if (x.user_id === me.user_id) return;
    if (!await ask('Remove ' + x.email + '?', 'They lose access at once. Their comments and history stay.', 'Remove', true)) return;
    await q(sb.from('members').delete().eq('user_id', x.user_id));
    await q(sb.from('invites').delete().eq('email', x.email.toLowerCase()), { quiet: true }).catch(() => {});
    toast('Removed'); reload();
  }
  return html`<h2>Team</h2><p class="sub">Admins edit and approve. Viewers read, comment and request changes.
    Tick clinics to limit what someone sees; tick none and they see all four.</p>
   <form class="card row" onSubmit=${invite} style="margin-bottom:16px">
    <input class="sp" style="min-width:220px" placeholder="email@example.com" aria-label="Email to invite"
      value=${email} onInput=${e => { setEmail(e.target.value); setErr(''); }}/>
    <select style="width:auto" aria-label="Role" value=${role} onChange=${e => setRole(e.target.value)}>
      <option value="viewer">Viewer</option><option value="admin">Admin</option></select>
    <button class="btn pri">Invite</button>
    ${err && html`<span style="color:var(--bad);font-size:14px;width:100%">${err}</span>`}</form>
   <div class="card" style="padding:0 8px"><table class="stack"><thead><tr>
     <th>Email</th><th>Name</th><th>Role</th><th>Clinics they see</th><th></th></tr></thead><tbody>
    ${d.m.map(x => html`<tr>
      <td>${x.email}</td>
      <td><input value=${x.display_name || ''} onChange=${e => setName(x, e.target.value)} placeholder="Display name" aria-label="Display name"/></td>
      <td><select disabled=${x.user_id === me.user_id} value=${x.role} onChange=${e => setRoleM(x, e.target.value)} aria-label="Role">
        <option value="viewer">Viewer</option><option value="admin">Admin</option></select></td>
      <td>${x.role === 'admin' ? html`<span class="meta">all (admin)</span>` : html`<div class="clinics">
        ${d.c.map(c => html`<label class=${'ctick' + ((x.client_ids || []).includes(c.id) ? ' on' : '')}>
          <input type="checkbox" checked=${(x.client_ids || []).includes(c.id)} onChange=${() => toggleClinic(x, c.id)}/>
          ${CLIENT_SHORT[c.id] || c.id}</label>`)}
        ${!(x.client_ids || []).length && html`<span class="meta">all</span>`}</div>`}</td>
      <td>${x.user_id !== me.user_id && html`<button class="btn sm bad" onClick=${() => remove(x)}>Remove</button>`}</td></tr>`)}
    ${d.i.filter(x => !memberEmails.has(x.email.toLowerCase())).map(x => html`<tr>
      <td>${x.email}</td><td class="meta">invited, not signed in yet</td><td>${x.role}</td><td></td>
      <td><button class="btn sm" onClick=${async () => { await q(sb.from('invites').delete().eq('email', x.email)); reload(); }}>Cancel</button></td></tr>`)}
   </tbody></table></div>`;
}

/* ------------------------------------------------ app */
function Confirm({ dlg, onDone }) {
  useEffect(() => {
    const f = e => { if (e.key === 'Escape') { dlg.res(false); onDone(); } };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);
  const go = v => { dlg.res(v); onDone(); };
  return html`<div class="dlgwrap" onClick=${e => e.target.classList.contains('dlgwrap') && go(false)}>
    <div class="card dlg" role="dialog" aria-modal="true" aria-label=${dlg.title}>
      <h3 style="margin:0 0 8px">${dlg.title}</h3>
      <p class="meta" style="margin:0 0 16px;font-size:16px">${dlg.body}</p>
      <div class="row" style="justify-content:flex-end;gap:8px">
        <button class="btn" onClick=${() => go(false)}>Cancel</button>
        <button class=${'btn ' + (dlg.danger ? 'bad' : 'pri')} autofocus onClick=${() => go(true)}>${dlg.confirmLabel}</button>
      </div></div></div>`;
}

function App() {
  const [session, setSession] = useState(undefined); const [me, setMe] = useState(undefined);
  const [client, setClientS] = useState(() => { try { return localStorage.getItem('fc-client') || ''; } catch { return ''; } });
  const [t, setT] = useState(null); toastSet = setT; const [menu, setMenu] = useState(false);
  const [confirmDlg, setConfirmDlg] = useState(null); askSet = setConfirmDlg;
  const [online, setOnline] = useState(navigator.onLine !== false);
  const [stale, setStale] = useState(null);
  useEffect(() => watchForUpdate(setStale), []);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  const setClient = c => { setClientS(c); try { localStorage.setItem('fc-client', c); } catch {} };
  const route = useRoute();
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('fc-theme') || 'light'; } catch { return 'light'; } });
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('fc-theme', theme); } catch {} }, [theme]);
  const toggleTheme = () => setTheme(x => x === 'dark' ? 'light' : 'dark');
  useEffect(() => { sb.auth.getSession().then(({ data }) => setSession(data.session)); const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s)); return () => data.subscription.unsubscribe(); }, []);
  useEffect(() => { if (!session) { setMe(session === null ? null : undefined); return; } sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle().then(({ data }) => setMe(data || false)); }, [session?.user?.id]);
  useEffect(() => setMenu(false), [route]);
  const [pal, setPal] = useState(false);
  useEffect(() => { const f = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(x => !x); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const [badges] = useData(async () => { if (!session) return {}; const [v, p, j] = await Promise.all([sb.from('videos').select('id', { count: 'exact', head: true }).in('status', ['in_review', 'changes_requested']), sb.from('posters').select('id', { count: 'exact', head: true }).eq('status', 'in_review'), sb.from('asset_jobs').select('id', { count: 'exact', head: true }).eq('status', 'done')]); return { queue: v.count || 0, posters: p.count || 0, ai: j.count || 0 }; }, [session?.user?.id]);
  useEffect(() => { if (session) startLive(); }, [session?.user?.id]);
  if (route === '/reset' && session) return html`<${ResetPassword}/>`;
  if (session === undefined || (session && me === undefined)) return html`<div class="center meta">Loading…</div>`;
  if (!session) return html`<${Login}/>`;
  if (me === false) return html`<div class="center"><div class="card"><h2>Not invited yet</h2><p>You're signed in as <b>${session.user.email}</b>, but this email hasn't been added to the team. Ask an admin to invite you in Team, then sign in again.</p><button class="btn" onClick=${() => sb.auth.signOut()}>Sign out</button></div></div>`;
  const parts = route.split('/').filter(Boolean); const page = parts[0] || '';
  const nav = [['', 'Today', 'today'], ['queue', 'Review queue', 'queue'], ['videos', 'Videos', 'videos'], ['posters', 'Daily posters', 'posters'], ['publish', 'Publish', 'publish'], ['ai', 'AI studio', 'ai'], ['calendar', 'Calendar', 'calendar'], ['requests', 'Change requests', 'requests'], ['activity', 'Activity', 'activity'], ['analytics', 'Analytics', 'analytics'], ...(me.role === 'admin' ? [['team', 'Team', 'team'], ['settings', 'Settings', 'settings']] : [])];
  let body;
  if (page === 'videos' && parts[1]) body = html`<${VideoDetail} id=${parts[1]} me=${me} key=${parts[1]}/>`;
  else body = { '': html`<${Dashboard} client=${client} me=${me}/>`, queue: html`<${Queue} client=${client}/>`, videos: html`<${Library} client=${client} me=${me}/>`, posters: html`<${Posters} client=${client} me=${me}/>`, calendar: html`<${Calendar} client=${client} me=${me}/>`, requests: html`<${Requests} client=${client} me=${me}/>`, team: html`<${Team} me=${me}/>`, ai: html`<${Jobs} client=${client} me=${me}/>`, publish: html`<${Publish} client=${client} me=${me}/>`, activity: html`<${Activity} client=${client}/>`, analytics: html`<${Analytics} client=${client}/>`, settings: html`<${SettingsPage} me=${me}/>` }[page] || html`<p class="empty">Page not found.</p>`;
  const showChips = !(page === 'videos' && parts[1]) && !['team', 'settings'].includes(page);
  return html`<div class="shell">
    <a class="skip" href="#main">Skip to content</a>
    <nav class=${'side' + (menu ? ' open' : '')}>
     <div class="brand"><${Logo}/><div><b>FilmCraft</b><small>Studio</small></div></div>
     ${nav.map(([k, n, ic]) => html`<a class=${page === k ? 'on' : ''} href=${'#/' + k}><${Icon} n=${ic}/>${n}${badges && badges[k] > 0 && html`<span class="nav-badge">${badges[k]}</span>`}</a>`)}
     <div class="who"><b>${me.display_name || me.email.split('@')[0]}</b>${me.role === 'admin' ? 'Admin' : 'Viewer'}${me.client_ids && me.client_ids.length ? ' · ' + me.client_ids.length + ' clinic' + (me.client_ids.length > 1 ? 's' : '') : ''}
      <span> · <a href="#/reset">Password</a> · <a href="#" onClick=${e => { e.preventDefault(); sb.auth.signOut(); }}>Sign out</a></span></div></nav>
    <main id="main">
     <button class="theme" onClick=${toggleTheme} aria-label=${theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}><${Icon} n=${theme === 'dark' ? 'sun' : 'moon'}/></button>
     <div class="row" style="margin-bottom:8px"><button class="btn sm menu" onClick=${() => setMenu(!menu)} aria-label="Menu">☰ Menu</button><button class="btn sm" onClick=${() => setPal(true)} title="Ctrl+K">Search <span class="kbd">⌘K</span></button></div>
     ${showChips && html`<${Chips} value=${client} onChange=${setClient}/>`}${body}</main>
    ${pal && html`<${Palette} pages=${nav} onClose=${() => setPal(false)}/>`}
    ${!online && html`<div class="offline" role="status">You are offline. Changes will fail until the connection is back.</div>`}
    ${stale && html`<div class="offline" role="status" style="background:#1f5f3a;top:${!online ? '42px' : '0'}">
      A newer version of the studio is ready.
      <button class="btn sm" style="margin-left:10px" onClick=${() => location.reload()}>Reload</button></div>`}
    ${t && html`<div class=${'toast' + (t.err ? ' err' : '')} role="status">${t.msg}
      ${t.action && html`<button class="btn sm" onClick=${() => { const a = t.action; setT(null); a(); }}>Undo</button>`}</div>`}
    ${confirmDlg && html`<${Confirm} dlg=${confirmDlg} onDone=${() => setConfirmDlg(null)}/>`}
  </div>`;
}
class Boundary extends Component {
  constructor() { super(); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error(err); }
  render() { return this.state.err ? html`<div class="center"><div class="card"><h2>Something went wrong on this page</h2><p class="meta">${String(this.state.err?.message || this.state.err)}</p><div class="row"><button class="btn pri" onClick=${() => { this.setState({ err: null }); location.hash = '/'; }}>Back to Today</button><button class="btn" onClick=${() => location.reload()}>Reload</button></div></div></div>` : this.props.children; }
}
render(html`<${Boundary}><${App}/><//>`, document.getElementById('app'));
