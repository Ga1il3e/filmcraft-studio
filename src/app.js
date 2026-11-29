
import { render } from 'preact';
import { useState, useEffect, useMemo, useCallback } from 'preact/hooks';
import { html } from 'htm/preact';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://jwxrohqrbskfvfswzqpw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_KZlHCcafqwPVumgwWu_6KA_nuJJ3yBs';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });

let NepaliDate = null;
import('nepali-date-converter').then(m => { NepaliDate = m.default || m.NepaliDate; window.dispatchEvent(new Event('bs-ready')); }).catch(() => {});
const BS_MONTHS = ['बैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुस','माघ','फागुन','चैत'];
const NE_DIGITS = s => String(s).replace(/\d/g, d => '०१२३४५६७८९'[d]);
function bs(dateStr) { try { if (!NepaliDate) return ''; const d = new NepaliDate(new Date(dateStr + 'T12:00:00')); return NE_DIGITS(d.getDate()) + ' ' + BS_MONTHS[d.getMonth()]; } catch { return ''; } }

const CLIENTS = [['', 'All'], ['APL', 'APL'], ['Gandaki-Health-Care', 'Gandaki'], ['Kesar-Medispa', 'Kesar'], ['Pokhara-Gastro', 'Pokhara Gastro']];
const CLIENT_NAME = Object.fromEntries(CLIENTS.slice(1));
const STATUS = { concept: 'Concept', in_production: 'In production', in_review: 'In review', changes_requested: 'Changes requested', approved: 'Approved', scheduled: 'Scheduled', posted: 'Posted', on_hold: 'On hold', archived: 'Archived', draft: 'Draft', rejected: 'Rejected' };
const PLATFORMS = [['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['instagram', 'Instagram']];
const fmtDate = s => s ? new Date(s.length > 10 ? s : s + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtLen = s => { if (s == null) return '—'; s = Math.round(+s); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`; };
const iso = d => d.toISOString().slice(0, 10);
const parseTc = t => { if (!t) return null; const m = String(t).trim().match(/^(\d+):(\d{1,2})$/); return m ? +m[1] * 60 + +m[2] : (isNaN(+t) ? null : +t); };

let toastSet = null;
function toast(msg, err) { toastSet && toastSet({ msg, err }); setTimeout(() => toastSet && toastSet(null), err ? 6000 : 2500); }
async function q(p) { const { data, error } = await p; if (error) { toast(error.message, true); throw error; } return data; }
const CLIENT_TINT = { 'APL': ['#3d3a8c', '#e9282a'], 'Gandaki-Health-Care': ['#0f6e6e', '#5fd0b8'], 'Kesar-Medispa': ['#5b2a86', '#d9a441'], 'Pokhara-Gastro': ['#16407a', '#4aa3df'] };
const CLIENT_SHORT = { 'APL': 'APL', 'Gandaki-Health-Care': 'GHC', 'Kesar-Medispa': 'KM', 'Pokhara-Gastro': 'PG' };
/* video id -> Drive file id of its cover (or master frame when there is no cover) */
async function thumbMap(videoIds) {
  if (!videoIds.length) return {};
  const rows = await q(sb.from('deliverables').select('video_id,kind,drive_file_id').in('video_id', videoIds).eq('is_current', true).in('kind', ['cover', 'master', 'poster']).not('drive_file_id', 'is', null));
  const rank = { cover: 0, poster: 1, master: 2 }, m = {};
  rows.forEach(r => { if (!m[r.video_id] || rank[r.kind] < rank[m[r.video_id].kind]) m[r.video_id] = r; });
  return Object.fromEntries(Object.entries(m).map(([k, r]) => [k, r.drive_file_id]));
}
function Thumb({ id, client, size }) {
  const [bad, setBad] = useState(false);
  const [a, b] = CLIENT_TINT[client] || ['#2f7d32', '#8fd06a'];
  const cls = 'thumb thumb-' + (size || 'm');
  if (id && !bad) return html`<img class=${cls} loading="lazy" src=${'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w400'} alt="" onError=${() => setBad(true)}/>`;
  return html`<span class=${cls + ' ph'} style=${`background:linear-gradient(160deg,${a},${b})`} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 7.5v9l7.5-4.5z" fill="currentColor"/></svg><small>${CLIENT_SHORT[client] || ''}</small></span>`;
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy failed: select the text and copy it by hand', true); } }

function useRoute() {
  const [r, setR] = useState(location.hash.slice(1) || '/');
  useEffect(() => { const f = () => setR(location.hash.slice(1) || '/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
function useData(fn, deps) {
  const [d, setD] = useState(null); const [n, setN] = useState(0);
  useEffect(() => { let live = true; fn().then(x => live && setD(x)).catch(() => live && setD(undefined)); return () => { live = false; }; }, [...deps, n]);
  return [d, () => setN(x => x + 1)];
}
const St = ({ s }) => html`<span class=${'st st-' + s}>${STATUS[s] || s}</span>`;
const Chips = ({ value, onChange }) => html`<div class="chips">${CLIENTS.map(([id, n]) => html`<button class=${'chip' + (value === id ? ' on' : '')} onClick=${() => onChange(id)}>${n}</button>`)}</div>`;

/* ------------------------------------------------ login */
function Login() {
  const [mode, setMode] = useState('in'); const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [note, setNote] = useState('');
  async function go(e) {
    e.preventDefault(); setErr(''); setNote('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address');
    if (pw.length < 8) return setErr('Password needs at least 8 characters');
    setBusy(true);
    const { data, error } = mode === 'in'
      ? await sb.auth.signInWithPassword({ email: email.trim(), password: pw })
      : await sb.auth.signUp({ email: email.trim(), password: pw });
    setBusy(false);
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
  if (!d) return html`${hello}<p class="empty">Loading…</p>`;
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
  </div>`;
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
  if (!d) return html`<p class="empty">Loading…</p>`;
  return html`<h2>Review queue</h2><p class="sub">${d.videos.length} videos waiting for a decision.</p>
   ${d.videos.length ? html`<div class="grid">${d.videos.map(v => html`<${VideoCard} v=${v} holds=${d.hc[v.id] || 0} thumb=${d.th[v.id]}/>`)}</div>` : html`<p class="empty">Nothing to review.</p>`}`;
}
function Library({ client }) {
  const [term, setTerm] = useState(''); const [st, setSt] = useState(''); const [arch, setArch] = useState(false);
  const [d0] = useData(async () => { let v = sb.from('videos').select('*').order('concept_date', { ascending: false }); if (client) v = v.eq('client_id', client); const rows = await q(v); return { rows, th: await thumbMap(rows.map(x => x.id)) }; }, [client]);
  const d = d0 && d0.rows;
  if (!d) return html`<p class="empty">Loading…</p>`;
  const rows = d.filter(v => (arch || v.status !== 'archived') && (!st || v.status === st) && (!term || (v.title + ' ' + v.folder).toLowerCase().includes(term.toLowerCase())));
  return html`<h2>Videos</h2><p class="sub">${rows.length} of ${d.length} videos.</p>
   <div class="row" style="margin-bottom:12px"><input style="max-width:280px" placeholder="Search title or folder" value=${term} onInput=${e => setTerm(e.target.value)}/>
    <select style="max-width:200px" value=${st} onChange=${e => setSt(e.target.value)}><option value="">All statuses</option>${Object.entries(STATUS).slice(0, 9).map(([k, n]) => html`<option value=${k}>${n}</option>`)}</select>
    <label style="margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" style="width:18px" checked=${arch} onChange=${e => setArch(e.target.checked)}/> show archived</label></div>
   <div class="card" style="padding:0 8px"><table class="stack"><thead><tr><th>Video</th><th>Client</th><th>Status</th><th>Version</th><th>Length</th><th>Post</th></tr></thead><tbody>
   ${rows.map(v => html`<tr class="click" onClick=${() => location.hash = '/videos/' + v.id}><td><div class="tcell"><${Thumb} id=${d0.th[v.id]} client=${v.client_id} size="m"/><div><b>${v.title}</b><div class="meta">${v.folder}</div></div></div></td><td>${CLIENT_NAME[v.client_id]}</td><td><${St} s=${v.status}/></td><td>${v.current_version || '—'}</td><td>${fmtLen(v.length_s)}</td><td>${fmtDate(v.suggested_post_date)}</td></tr>`)}
   </tbody></table></div>`;
}

/* ------------------------------------------------ media */
function Media({ d, cover }) {
  if (!d) return html`<div class="player">No file</div>`;
  const wide = /16x9|1920x1080/i.test(d.file_name);
  if (!d.drive_file_id) return html`<div class=${'player' + (wide ? ' wide' : '')}><div style="padding:20px">Not in Drive yet<div class="mono" style="margin-top:8px;color:#888">${d.drive_path}</div></div></div>`;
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
  async function save() {
    const row = { body: c.body, hashtags: c.hashtags, first_comment: c.first_comment || null, cover_text: c.cover_text || null };
    if (cap?.id) await q(sb.from('captions').update(row).eq('id', cap.id));
    else await q(sb.from('captions').insert({ ...row, video_id: c.video_id, platform }));
    toast('Caption saved'); onSaved();
  }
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
    ${admin && html`<p><button class="btn pri" disabled=${!dirty} onClick=${save}>Save caption</button></p>`}
  </div>`;
}

/* ------------------------------------------------ modal */
function Modal({ title, children, onClose }) {
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return html`<div class="modal" onClick=${e => e.target === e.currentTarget && onClose()}><div class="card" role="dialog" aria-label=${title}><h3 style="margin-top:0">${title}</h3>${children}</div></div>`;
}
function RequestChanges({ target, me, onDone, onClose }) {
  const [body, setBody] = useState(''); const [tc, setTc] = useState(''); const [err, setErr] = useState('');
  async function go() {
    if (!body.trim()) return setErr('Describe what should change');
    if (tc && parseTc(tc) == null) return setErr('Timecode looks like 0:42');
    await q(sb.from('change_requests').insert({ ...target, body: body.trim(), timecode_s: parseTc(tc), requested_by: me.user_id }));
    toast('Change request sent'); onDone();
  }
  return html`<${Modal} title="Request changes" onClose=${onClose}>
    <label>What should change?</label><textarea style="min-height:120px" value=${body} onInput=${e => { setBody(e.target.value); setErr(''); }}></textarea>
    <label>At (optional, m:ss)</label><input value=${tc} placeholder="0:42" onInput=${e => { setTc(e.target.value); setErr(''); }}/>
    ${err && html`<p style="color:var(--bad);font-size:14px">${err}</p>`}
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" onClick=${onClose}>Cancel</button><button class="btn pri" onClick=${go}>Send request</button></div>
  <//>`;
}
function ScheduleDlg({ target, deliverables, posted, onDone, onClose, existing }) {
  const [pf, setPf] = useState('facebook'); const [when, setWhen] = useState(''); const [url, setUrl] = useState(''); const [del, setDel] = useState(''); const [err, setErr] = useState('');
  async function go() {
    if (!posted && !when) return setErr('Pick a date and time');
    if (posted) {
      const ex = (existing || []).find(s => s.platform === pf && !s.posted_at);
      const row = { posted_at: new Date().toISOString(), post_url: url || null };
      if (ex) await q(sb.from('schedule').update(row).eq('id', ex.id)); else await q(sb.from('schedule').insert({ ...target, platform: pf, ...row }));
    } else {
      await q(sb.from('schedule').insert({ ...target, platform: pf, scheduled_for: new Date(when).toISOString(), deliverable_id: del || null }));
    }
    onDone(posted ? 'posted' : 'scheduled');
  }
  return html`<${Modal} title=${posted ? 'Mark as posted' : 'Schedule a post'} onClose=${onClose}>
    <label>Platform</label><select value=${pf} onChange=${e => setPf(e.target.value)}>${PLATFORMS.map(([k, n]) => html`<option value=${k}>${n}</option>`)}</select>
    ${posted ? html`<label>Post link (optional)</label><input value=${url} onInput=${e => setUrl(e.target.value)} placeholder="https://facebook.com/…"/>`
      : html`<label>Date and time</label><input type="datetime-local" value=${when} onInput=${e => { setWhen(e.target.value); setErr(''); }}/>
      ${deliverables && html`<label>File</label><select value=${del} onChange=${e => setDel(e.target.value)}><option value="">Master</option>${deliverables.filter(d => d.kind === 'cutdown').map(d => html`<option value=${d.id}>${d.label || d.file_name}</option>`)}</select>`}`}
    ${err && html`<p style="color:var(--bad);font-size:14px">${err}</p>`}
    <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" onClick=${onClose}>Cancel</button><button class="btn pri" onClick=${go}>${posted ? 'Mark posted' : 'Schedule'}</button></div>
  <//>`;
}

/* ------------------------------------------------ video detail */
function VideoDetail({ id, me }) {
  const admin = me.role === 'admin';
  const [d, reload] = useData(async () => {
    const [v, dl, caps, holds, ev, vers, cm, cr, sc] = await Promise.all([
      q(sb.from('videos').select('*').eq('id', id).single()),
      q(sb.from('deliverables').select('*').eq('video_id', id).eq('is_current', true)),
      q(sb.from('captions').select('*').eq('video_id', id)),
      q(sb.from('holds').select('*').eq('video_id', id).order('created_at')),
      q(sb.from('events').select('*').eq('video_id', id).order('event_date', { ascending: false })),
      q(sb.from('versions').select('*').eq('video_id', id).order('delivered_on', { ascending: false })),
      q(sb.from('comments').select('*,members(email,display_name)').eq('video_id', id).order('created_at')),
      q(sb.from('change_requests').select('*,members(email,display_name)').eq('video_id', id).order('created_at', { ascending: false })),
      q(sb.from('schedule').select('*').eq('video_id', id).order('created_at', { ascending: false }))]);
    const order = { master: 0, cutdown: 1, cover: 2, poster: 3, thumbnail: 4, post_copy: 5, other: 6 };
    dl.sort((a, b) => order[a.kind] - order[b.kind] || (b.duration_s || 0) - (a.duration_s || 0));
    return { v, dl, caps, holds, ev, vers, cm, cr, sc };
  }, [id]);
  const [sel, setSel] = useState(null); const [pf, setPf] = useState('facebook'); const [tab, setTab] = useState('comments');
  const [dlg, setDlg] = useState(null); const [comment, setComment] = useState(''); const [newHold, setNewHold] = useState('');
  if (d === undefined) return html`<p class="empty">This video could not be loaded.</p>`;
  if (!d) return html`<p class="empty">Loading…</p>`;
  const { v } = d; const cur = sel ? d.dl.find(x => x.id === sel) : d.dl.find(x => x.kind === 'master') || d.dl[0];
  const open = d.holds.filter(h => !h.cleared).length;
  async function setStatus(s) {
    const { error } = await sb.from('videos').update({ status: s }).eq('id', id);
    if (error) return toast(error.message.includes('holds') ? 'Clear all holds first: ' + open + ' still open' : error.message, true);
    toast(STATUS[s]); reload();
  }
  async function toggleHold(h) { await q(sb.from('holds').update({ cleared: !h.cleared }).eq('id', h.id)); reload(); }
  async function addHold() { if (!newHold.trim()) return; await q(sb.from('holds').insert({ video_id: id, text: newHold.trim() })); setNewHold(''); reload(); }
  async function willPost(x) { await q(sb.from('deliverables').update({ will_post: !x.will_post }).eq('id', x.id)); toast(x.will_post ? 'Will not be uploaded' : 'Will be uploaded'); reload(); }
  async function addComment() { if (!comment.trim()) return; await q(sb.from('comments').insert({ video_id: id, body: comment.trim(), author: me.user_id })); setComment(''); reload(); }
  async function setPost(e) { await q(sb.from('videos').update({ suggested_post_date: e.target.value || null }).eq('id', id)); toast('Post date saved'); reload(); }
  async function setReq(r, status) { await q(sb.from('change_requests').update({ status, resolved_at: ['done', 'rejected'].includes(status) ? new Date().toISOString() : null }).eq('id', r.id)); reload(); }
  const who = m => m?.display_name || m?.email || 'someone';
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
    <${Media} d=${cur}/>
    ${cur?.drive_file_id && html`<p class="meta" style="text-align:center"><a href=${'https://drive.google.com/file/d/' + cur.drive_file_id + '/view'} target="_blank" rel="noopener">Open in Drive</a></p>`}
    <div class="files card" style="margin-top:10px;padding:6px 12px">
     ${d.dl.length ? d.dl.map(x => html`<div class="row" style="gap:4px"><button class=${'sp' + (cur && x.id === cur.id ? ' on' : '')} onClick=${() => setSel(x.id)}>
        <span class="sp">${x.kind === 'master' ? 'Master' : x.kind === 'cutdown' ? (x.label || 'Cut-down') : x.kind.replace('_', ' ')}<div class="meta">${x.file_name}${x.duration_s ? ' · ' + fmtLen(x.duration_s) : ''}${x.size_bytes ? ' · ' + (x.size_bytes / 1048576).toFixed(1) + ' MB' : ''}</div></span></button>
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
     <div class="tabs">${[['comments', `Comments (${d.cm.length})`], ['requests', `Change requests (${d.cr.length})`], ['timeline', 'Timeline']].map(([k, n]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => setTab(k)}>${n}</button>`)}</div>
     ${tab === 'comments' && html`<div>${d.cm.map(c => html`<div style="padding:6px 0;border-bottom:1px solid var(--line)"><div class="meta">${who(c.members)} · ${fmtDate(c.created_at)}</div><div style="white-space:pre-wrap">${c.body}</div></div>`)}
        <div class="row" style="margin-top:10px"><input class="sp" placeholder="Write a comment" value=${comment} onInput=${e => setComment(e.target.value)} onKeyDown=${e => e.key === 'Enter' && addComment()}/><button class="btn" onClick=${addComment}>Post</button></div></div>`}
     ${tab === 'requests' && html`<div>${d.cr.length ? d.cr.map(r => html`<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row"><span class="meta">${who(r.members)} · ${fmtDate(r.created_at)}${r.timecode_s != null ? ' · at ' + fmtLen(r.timecode_s) : ''}</span><span class="sp"></span>
        ${admin ? html`<select style="width:auto;padding:2px 8px" value=${r.status} onChange=${e => setReq(r, e.target.value)}>${['open', 'in_progress', 'done', 'rejected'].map(s => html`<option value=${s}>${s.replace('_', ' ')}</option>`)}</select>` : html`<span class="meta">${r.status}</span>`}</div>
        <div style="white-space:pre-wrap">${r.body}</div>${r.resolved_version && html`<div class="meta">Fixed in ${r.resolved_version}</div>`}</div>`) : html`<p class="empty">No change requests.</p>`}</div>`}
     ${tab === 'timeline' && html`<div class="tl">${d.ev.map(e => html`<div><b>${fmtDate(e.event_date)} · ${e.checkpoint}${e.version ? ' · ' + e.version : ''}</b><p>${e.summary}</p>${e.result && html`<p class="meta">${e.result}</p>`}${e.lessons?.length > 0 && html`<ul>${e.lessons.map(l => html`<li>${l}</li>`)}</ul>`}</div>`)}${!d.ev.length && html`<p class="empty">No history yet.</p>`}</div>`}
    </div>
    <p class="meta">Archive: <span class="mono">E:\\FilmCraft\\Projects\\${(v.archive_path || '').replace(/\//g, '\\')}</span></p>
   </div>
  </div>
  ${dlg === 'req' && html`<${RequestChanges} target=${{ video_id: id }} me=${me} onClose=${() => setDlg(null)} onDone=${() => { setDlg(null); reload(); }}/>`}
  ${(dlg === 'sched' || dlg === 'posted') && html`<${ScheduleDlg} target=${{ video_id: id }} deliverables=${d.dl} existing=${d.sc} posted=${dlg === 'posted'} onClose=${() => setDlg(null)} onDone=${s => { setDlg(null); setStatus(s); }}/>`}`;
}

/* ------------------------------------------------ posters */
function Posters({ client, me }) {
  const admin = me.role === 'admin';
  const [d, reload] = useData(async () => { let p = sb.from('posters').select('*').order('post_date', { ascending: false }).limit(120); if (client) p = p.eq('client_id', client); return q(p); }, [client]);
  const [open, setOpen] = useState(null); const [dlg, setDlg] = useState(null); const [edit, setEdit] = useState(null);
  if (!d) return html`<p class="empty">Loading…</p>`;
  const p = open && d.find(x => x.id === open);
  async function setStatus(s) { await q(sb.from('posters').update({ status: s }).eq('id', p.id)); toast(STATUS[s]); reload(); }
  async function save() { await q(sb.from('posters').update({ caption_facebook: edit.caption_facebook, caption_instagram: edit.caption_instagram, hashtags: edit.hashtags, headline: edit.headline }).eq('id', p.id)); toast('Saved'); setEdit(null); reload(); }
  const today = iso(new Date());
  const thumb = id => id ? html`<img style="width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:8px;background:#0001" src=${'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w600'} alt=""/>` : html`<div class="player" style="aspect-ratio:4/5">Not in Drive yet</div>`;
  return html`<h2>Daily posters</h2><p class="sub">${d.length ? d.length + ' posters, newest first.' : 'Posters appear here each morning once the daily poster job runs.'}</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">${d.map(x => html`<button class="card vc" style="text-align:left;${x.post_date === today ? 'border-color:var(--acc)' : ''}" onClick=${() => { setOpen(x.id); setEdit(null); }}>
    ${thumb(x.feed_drive_file_id)}<div class="row"><span class="meta">${fmtDate(x.post_date)}</span><span class="sp"></span><${St} s=${x.status}/></div><div class="t">${x.headline || x.topic}</div><div class="meta">${CLIENT_NAME[x.client_id]}${x.occasion ? ' · ' + x.occasion : ''}</div></button>`)}</div>
  ${p && html`<${Modal} title=${p.headline || p.topic} onClose=${() => setOpen(null)}>
    <div class="row meta"><span>${CLIENT_NAME[p.client_id]} · ${fmtDate(p.post_date)} ${bs(p.post_date)}</span><span class="sp"></span><${St} s=${p.status}/></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;margin:10px 0">${thumb(p.feed_drive_file_id)}${p.story_drive_file_id ? thumb(p.story_drive_file_id) : ''}</div>
    ${edit ? html`<label>Headline</label><input value=${edit.headline || ''} onInput=${e => setEdit({ ...edit, headline: e.target.value })}/>
      <label>Facebook caption</label><textarea style="min-height:120px" value=${edit.caption_facebook || ''} onInput=${e => setEdit({ ...edit, caption_facebook: e.target.value })}></textarea>
      <label>Instagram caption</label><textarea style="min-height:100px" value=${edit.caption_instagram || ''} onInput=${e => setEdit({ ...edit, caption_instagram: e.target.value })}></textarea>
      <label>Hashtags</label><input value=${edit.hashtags || ''} onInput=${e => setEdit({ ...edit, hashtags: e.target.value })}/>
      <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn" onClick=${() => setEdit(null)}>Cancel</button><button class="btn pri" onClick=${save}>Save</button></div>`
    : html`${p.poster_type && html`<p class="meta">${({ event: 'Event day', myth_fact: 'Myth vs fact', did_you_know: 'Did you know?', tips: 'Tips', research: 'New research', spotlight: 'Service spotlight', greeting: 'Greeting', info: 'Information' })[p.poster_type] || p.poster_type}</p>`}
      ${p.checks && html`<div class="card" style="padding:12px 16px;margin:8px 0;background:rgba(255,214,120,.35)"><b style="font-size:14px">Check before posting</b>${p.checks.split('\n').filter(Boolean).map(c => html`<div style="font-size:14px">• ${c}</div>`)}</div>`}
      <label>Facebook</label><p style="white-space:pre-wrap;margin:0">${p.caption_facebook || '—'}</p><label>Instagram</label><p style="white-space:pre-wrap;margin:0">${p.caption_instagram || p.caption_facebook || '—'}</p>
      ${p.caption_tiktok && html`<label>TikTok</label><p style="white-space:pre-wrap;margin:0">${p.caption_tiktok}</p>`}<p class="meta">${p.hashtags}</p>${p.sources && html`<p class="meta">Source: ${p.sources}</p>`}
      ${p.notes && html`<p class="meta">Idea: ${p.notes}</p>`}
      <div class="row"><button class="btn sm" onClick=${() => copy((p.caption_facebook || '') + '\n\n' + (p.hashtags || ''))}>Copy Facebook</button><button class="btn sm" onClick=${() => copy((p.caption_instagram || p.caption_facebook || '') + '\n\n' + (p.hashtags || ''))}>Copy Instagram</button>${p.caption_tiktok && html`<button class="btn sm" onClick=${() => copy(p.caption_tiktok + ' ' + (p.hashtags || ''))}>Copy TikTok</button>`}${admin && html`<button class="btn sm" onClick=${() => setEdit({ ...p })}>Edit</button>`}</div>
      <div class="row" style="margin-top:14px">${admin && html`<button class="btn pri" onClick=${() => setStatus('approved')}>Approve</button>`}<button class="btn" onClick=${() => setDlg('req')}>Request changes</button>${admin && html`<button class="btn" onClick=${() => setDlg('sched')}>Schedule</button><button class="btn" onClick=${() => setDlg('posted')}>Mark posted</button><button class="btn sm bad" onClick=${() => setStatus('rejected')}>Reject</button>`}</div>`}
  <//>`}
  ${p && dlg === 'req' && html`<${RequestChanges} target=${{ poster_id: p.id }} me=${me} onClose=${() => setDlg(null)} onDone=${() => { setDlg(null); reload(); }}/>`}
  ${p && (dlg === 'sched' || dlg === 'posted') && html`<${ScheduleDlg} target=${{ poster_id: p.id }} posted=${dlg === 'posted'} onClose=${() => setDlg(null)} onDone=${s => { setDlg(null); setStatus(s); }}/>`}`;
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
  const [d, reload] = useData(async () => { const [m, i] = await Promise.all([q(sb.from('members').select('*').order('created_at')), q(sb.from('invites').select('*').order('created_at'))]); return { m, i }; }, []);
  const [email, setEmail] = useState(''); const [role, setRole] = useState('viewer'); const [err, setErr] = useState('');
  if (me.role !== 'admin') return html`<p class="empty">Only admins can manage the team.</p>`;
  if (!d) return html`<p class="empty">Loading…</p>`;
  const memberEmails = new Set(d.m.map(x => x.email.toLowerCase()));
  async function invite(e) { e.preventDefault(); if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email'); await q(sb.from('invites').upsert({ email: email.trim().toLowerCase(), role })); setEmail(''); setErr(''); toast('Invited: they can sign in now'); reload(); }
  async function setRoleM(x, r) { await q(sb.from('members').update({ role: r }).eq('user_id', x.user_id)); reload(); }
  async function setName(x, n) { await q(sb.from('members').update({ display_name: n || null }).eq('user_id', x.user_id)); reload(); }
  return html`<h2>Team</h2><p class="sub">Admins edit and approve. Viewers can read, comment and request changes.</p>
   <form class="card row" onSubmit=${invite} style="margin-bottom:16px"><input class="sp" style="min-width:220px" placeholder="email@example.com" value=${email} onInput=${e => { setEmail(e.target.value); setErr(''); }}/>
    <select style="width:auto" value=${role} onChange=${e => setRole(e.target.value)}><option value="viewer">Viewer</option><option value="admin">Admin</option></select><button class="btn pri">Invite</button>${err && html`<span style="color:var(--bad);font-size:14px;width:100%">${err}</span>`}</form>
   <div class="card" style="padding:0 8px"><table class="stack"><thead><tr><th>Email</th><th>Name</th><th>Role</th></tr></thead><tbody>
    ${d.m.map(x => html`<tr><td>${x.email}</td><td><input value=${x.display_name || ''} onChange=${e => setName(x, e.target.value)} placeholder="Display name"/></td><td><select disabled=${x.user_id === me.user_id} value=${x.role} onChange=${e => setRoleM(x, e.target.value)}><option value="viewer">Viewer</option><option value="admin">Admin</option></select></td></tr>`)}
    ${d.i.filter(x => !memberEmails.has(x.email.toLowerCase())).map(x => html`<tr><td>${x.email}</td><td class="meta">invited, not signed in yet</td><td>${x.role}</td></tr>`)}
   </tbody></table></div>`;
}

/* ------------------------------------------------ app */
function App() {
  const [session, setSession] = useState(undefined); const [me, setMe] = useState(undefined);
  const [client, setClientS] = useState(() => { try { return localStorage.getItem('fc-client') || ''; } catch { return ''; } });
  const [t, setT] = useState(null); toastSet = setT; const [menu, setMenu] = useState(false);
  const setClient = c => { setClientS(c); try { localStorage.setItem('fc-client', c); } catch {} };
  const route = useRoute();
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('fc-theme') || 'light'; } catch { return 'light'; } });
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('fc-theme', theme); } catch {} }, [theme]);
  const toggleTheme = () => setTheme(x => x === 'dark' ? 'light' : 'dark');
  useEffect(() => { sb.auth.getSession().then(({ data }) => setSession(data.session)); const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s)); return () => data.subscription.unsubscribe(); }, []);
  useEffect(() => { if (!session) { setMe(session === null ? null : undefined); return; } sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle().then(({ data }) => setMe(data || false)); }, [session?.user?.id]);
  useEffect(() => setMenu(false), [route]);
  if (session === undefined || (session && me === undefined)) return html`<div class="center meta">Loading…</div>`;
  if (!session) return html`<${Login}/>`;
  if (me === false) return html`<div class="center"><div class="card"><h2>Not invited yet</h2><p>You're signed in as <b>${session.user.email}</b>, but this email hasn't been added to the team. Ask an admin to invite you in Team, then sign in again.</p><button class="btn" onClick=${() => sb.auth.signOut()}>Sign out</button></div></div>`;
  const parts = route.split('/').filter(Boolean); const page = parts[0] || '';
  const nav = [['', 'Today', 'today'], ['queue', 'Review queue', 'queue'], ['videos', 'Videos', 'videos'], ['posters', 'Daily posters', 'posters'], ['calendar', 'Calendar', 'calendar'], ['requests', 'Change requests', 'requests'], ...(me.role === 'admin' ? [['team', 'Team', 'team']] : [])];
  let body;
  if (page === 'videos' && parts[1]) body = html`<${VideoDetail} id=${parts[1]} me=${me} key=${parts[1]}/>`;
  else body = { '': html`<${Dashboard} client=${client} me=${me}/>`, queue: html`<${Queue} client=${client}/>`, videos: html`<${Library} client=${client}/>`, posters: html`<${Posters} client=${client} me=${me}/>`, calendar: html`<${Calendar} client=${client} me=${me}/>`, requests: html`<${Requests} client=${client} me=${me}/>`, team: html`<${Team} me=${me}/>` }[page] || html`<p class="empty">Page not found.</p>`;
  const showChips = !(page === 'videos' && parts[1]) && page !== 'team';
  return html`<div class="shell">
    <nav class=${'side' + (menu ? ' open' : '')}>
     <div class="brand"><${Logo}/><div><b>FilmCraft</b><small>Studio</small></div></div>
     ${nav.map(([k, n, ic]) => html`<a class=${page === k ? 'on' : ''} href=${'#/' + k}><${Icon} n=${ic}/>${n}</a>`)}
     <div class="who"><b>${me.display_name || me.email.split('@')[0]}</b>${me.role === 'admin' ? 'Admin' : 'Viewer'} · <a href="#" onClick=${e => { e.preventDefault(); sb.auth.signOut(); }}>Sign out</a></div></nav>
    <main>
     <button class="theme" onClick=${toggleTheme} aria-label=${theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}><${Icon} n=${theme === 'dark' ? 'sun' : 'moon'}/></button>
     <div class="row" style="margin-bottom:8px"><button class="btn sm menu" onClick=${() => setMenu(!menu)} aria-label="Menu">☰ Menu</button></div>
     ${showChips && html`<${Chips} value=${client} onChange=${setClient}/>`}${body}</main>
    ${t && html`<div class=${'toast' + (t.err ? ' err' : '')} role="status">${t.msg}</div>`}
  </div>`;
}
render(html`<${App}/>`, document.getElementById('app'));
