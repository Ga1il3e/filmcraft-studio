-- FilmCraft studio database: the whole schema, in order, in one file.
--
-- This is every migration ever applied to the project, concatenated. Run it once
-- against an empty Supabase project and you get an exact structural copy: tables,
-- types, row-level security, the private helper functions, the triggers and the
-- storage bucket. It carries no rows; data moves separately.
--
-- Run it in the SQL editor of the target project, top to bottom, in one go.
-- It is NOT idempotent: run it against an empty project only.

-- ============ 20261129123228  core_schema ============

create type video_status as enum ('concept','in_production','in_review','changes_requested','approved','scheduled','posted','on_hold','archived');
create type deliverable_kind as enum ('master','cutdown','cover','post_copy','poster','thumbnail','other');
create type platform as enum ('facebook','tiktok','instagram');
create type request_status as enum ('open','in_progress','done','rejected');
create type member_role as enum ('admin','viewer');
create type poster_status as enum ('draft','in_review','changes_requested','approved','scheduled','posted','rejected');

create table members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text,
  role member_role not null default 'viewer',
  created_at timestamptz not null default now()
);

create table clients (
  id text primary key,
  name text not null,
  name_ne text,
  template text,
  skill text,
  brand jsonb not null default '{}'::jsonb,
  drive_folder_id text,
  drive_videos_folder_id text,
  drive_posters_folder_id text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table videos (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references clients(id),
  folder text not null unique,
  title text not null,
  format text,
  status video_status not null default 'concept',
  current_version text,
  length_s numeric,
  summary text,
  concept_doc_url text,
  suggested_post_date date,
  drive_folder_id text,
  archive_path text,
  concept_date date,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on videos(client_id);
create index on videos(status);

create table versions (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references videos(id) on delete cascade,
  label text not null,
  delivered_on date,
  length_s numeric,
  summary text,
  result text,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique (video_id, label)
);

create table deliverables (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id) on delete cascade,
  version_id uuid references versions(id) on delete set null,
  kind deliverable_kind not null,
  label text,
  file_name text not null,
  drive_path text,
  drive_file_id text,
  size_bytes bigint,
  sha256 text,
  duration_s numeric,
  will_post boolean not null default true,
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  unique (video_id, file_name)
);

create table captions (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references videos(id) on delete cascade,
  platform platform not null,
  body text not null default '',
  hashtags text not null default '',
  first_comment text,
  cover_text text,
  notes text,
  source text not null default 'post-copy.md',
  edited_by uuid references members(user_id),
  updated_at timestamptz not null default now(),
  unique (video_id, platform)
);

create table holds (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references videos(id) on delete cascade,
  text text not null,
  cleared boolean not null default false,
  cleared_by uuid references members(user_id),
  cleared_at timestamptz,
  created_at timestamptz not null default now()
);

create table events (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id) on delete cascade,
  client_id text references clients(id),
  event_date date not null,
  checkpoint text not null,
  version text,
  title text,
  summary text,
  result text,
  lessons text[] not null default '{}',
  source text not null default 'progress.json',
  source_key text unique,
  created_at timestamptz not null default now()
);
create index on events(video_id);

create table change_requests (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id) on delete cascade,
  poster_id uuid,
  requested_by uuid references members(user_id),
  body text not null,
  timecode_s numeric,
  status request_status not null default 'open',
  resolution text,
  resolved_version text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id) on delete cascade,
  poster_id uuid,
  author uuid references members(user_id),
  body text not null,
  timecode_s numeric,
  created_at timestamptz not null default now()
);

create table posters (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references clients(id),
  post_date date not null,
  occasion text,
  topic text not null,
  headline text,
  status poster_status not null default 'draft',
  feed_drive_file_id text,
  story_drive_file_id text,
  feed_file_name text,
  story_file_name text,
  caption_facebook text,
  caption_instagram text,
  hashtags text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on posters(post_date);
alter table change_requests add constraint cr_poster_fk foreign key (poster_id) references posters(id) on delete cascade;
alter table comments add constraint cm_poster_fk foreign key (poster_id) references posters(id) on delete cascade;

create table schedule (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id) on delete cascade,
  poster_id uuid references posters(id) on delete cascade,
  platform platform not null,
  deliverable_id uuid references deliverables(id) on delete set null,
  scheduled_for timestamptz,
  posted_at timestamptz,
  post_url text,
  notes text,
  created_at timestamptz not null default now(),
  check (video_id is not null or poster_id is not null)
);

create table content_calendar (
  id uuid primary key default gen_random_uuid(),
  client_id text references clients(id),
  day date not null,
  occasion text not null,
  idea text,
  kind text not null default 'poster',
  created_at timestamptz not null default now()
);
create index on content_calendar(day);

-- ============ 20261129123248  security_and_rules ============

create schema if not exists private;

create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.user_id = (select auth.uid()));
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.user_id = (select auth.uid()) and m.role = 'admin');
$$;

revoke all on function private.is_member() from public;
revoke all on function private.is_admin() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member() to authenticated;
grant execute on function private.is_admin() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['clients','videos','versions','deliverables','captions','holds','events','change_requests','comments','posters','schedule','content_calendar'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "members read %1$s" on public.%1$I for select to authenticated using ((select private.is_member()))', t);
    execute format('create policy "admins insert %1$s" on public.%1$I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format('create policy "admins update %1$s" on public.%1$I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('create policy "admins delete %1$s" on public.%1$I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

alter table public.members enable row level security;
create policy "members read members" on public.members for select to authenticated using ((select private.is_member()));
create policy "admins manage members" on public.members for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- viewers may comment and request changes
create policy "members add comments" on public.comments for insert to authenticated with check ((select private.is_member()) and author = (select auth.uid()));
create policy "members add change requests" on public.change_requests for insert to authenticated with check ((select private.is_member()) and requested_by = (select auth.uid()));

-- updated_at
create or replace function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger videos_touch before update on public.videos for each row execute function private.touch();
create trigger captions_touch before update on public.captions for each row execute function private.touch();
create trigger posters_touch before update on public.posters for each row execute function private.touch();

-- a video cannot be approved, scheduled or posted while a hold is open
create or replace function private.block_on_holds() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status in ('approved','scheduled','posted') and old.status is distinct from new.status
     and exists (select 1 from public.holds h where h.video_id = new.id and not h.cleared) then
    raise exception 'Clear all holds before approving this video';
  end if;
  return new;
end $$;
create trigger videos_holds_gate before update of status on public.videos for each row execute function private.block_on_holds();

-- a new change request moves the video back to changes_requested
create or replace function private.on_change_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.video_id is not null then
    update public.videos set status = 'changes_requested' where id = new.video_id and status in ('in_review','approved','scheduled');
  end if;
  if new.poster_id is not null then
    update public.posters set status = 'changes_requested' where id = new.poster_id and status in ('in_review','approved','scheduled');
  end if;
  return new;
end $$;
create trigger change_request_status after insert on public.change_requests for each row execute function private.on_change_request();

-- clearing a hold records who and when
create or replace function private.hold_cleared() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.cleared and not old.cleared then new.cleared_at = now(); new.cleared_by = (select auth.uid()); end if;
  return new;
end $$;
create trigger holds_cleared before update on public.holds for each row execute function private.hold_cleared();

-- first person to sign in with an invited email gets their member row
create table public.invites (email text primary key, role member_role not null default 'viewer', created_at timestamptz not null default now());
alter table public.invites enable row level security;
create policy "admins manage invites" on public.invites for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create or replace function private.claim_invite() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.member_role;
begin
  select role into r from public.invites where lower(email) = lower(new.email);
  if r is not null then
    insert into public.members(user_id, email, role) values (new.id, new.email, r) on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.claim_invite();

-- Who can get in. The first person to sign up with one of these addresses gets
-- their member row and this role automatically (claim_invite, above). Check
-- this list before running the file: it decides who has access to a rebuild.
insert into public.invites(email, role) values
  ('susabhq@gmail.com','admin'),
  ('aagatbhattarai4@gmail.com','admin'),
  ('freelance.orcristnepal@gmail.com','admin'),
  ('chhetribigyan100@gmail.com','admin')
on conflict (email) do nothing;

-- ============ 20261129123504  ingest_manifest ============

alter table public.holds add constraint holds_video_text_key unique (video_id, text);

create or replace function public.ingest_manifest(manifest jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb; x jsonb; vid uuid; n_videos int := 0; n_new int := 0; was_new boolean;
  old_ver text;
begin
  for v in select * from jsonb_array_elements(manifest->'videos') loop
    select id, current_version into vid, old_ver from public.videos where folder = v->>'folder';
    was_new := vid is null;
    if was_new then
      insert into public.videos(client_id, folder, title, format, status, current_version, length_s, summary,
                                concept_doc_url, suggested_post_date, archive_path, concept_date)
      values (v->>'client', v->>'folder', v->>'title', v->>'format',
              coalesce(nullif(v->>'status_hint',''),'concept')::public.video_status,
              nullif(v->>'current_version',''), nullif(v->>'length_s','')::numeric, v->>'summary',
              nullif(v->>'concept_doc_url',''), nullif(v->>'suggested_post_date','')::date,
              v->>'archive_path', nullif(v->>'concept_date','')::date)
      returning id into vid;
      n_new := n_new + 1;
    else
      update public.videos set
        title = coalesce(nullif(v->>'title',''), title),
        format = coalesce(nullif(v->>'format',''), format),
        summary = coalesce(nullif(v->>'summary',''), summary),
        length_s = coalesce(nullif(v->>'length_s','')::numeric, length_s),
        concept_doc_url = coalesce(nullif(v->>'concept_doc_url',''), concept_doc_url),
        suggested_post_date = coalesce(nullif(v->>'suggested_post_date','')::date, suggested_post_date),
        archive_path = coalesce(v->>'archive_path', archive_path),
        current_version = coalesce(nullif(v->>'current_version',''), current_version),
        status = case
          when nullif(v->>'current_version','') is not null and v->>'current_version' is distinct from old_ver
               and status not in ('archived') then 'in_review'::public.video_status
          when status = 'concept' and v->>'status_hint' in ('in_review','in_production') then (v->>'status_hint')::public.video_status
          else status end
      where id = vid;
    end if;

    for x in select * from jsonb_array_elements(coalesce(v->'versions','[]')) loop
      insert into public.versions(video_id, label, delivered_on, length_s, summary, result)
      values (vid, x->>'label', nullif(x->>'delivered_on','')::date, nullif(x->>'length_s','')::numeric, x->>'summary', x->>'result')
      on conflict (video_id, label) do update set delivered_on = excluded.delivered_on, length_s = excluded.length_s,
        summary = excluded.summary, result = excluded.result;
    end loop;
    update public.versions set is_current = (label = v->>'current_version') where video_id = vid;

    if v ? 'deliverables' then
      update public.deliverables set is_current = false where video_id = vid;
      for x in select * from jsonb_array_elements(v->'deliverables') loop
        insert into public.deliverables(video_id, version_id, kind, label, file_name, drive_path, size_bytes, duration_s, sha256, is_current, will_post)
        values (vid, (select id from public.versions where video_id = vid and is_current limit 1),
                (x->>'kind')::public.deliverable_kind, x->>'label', x->>'file_name', x->>'drive_path',
                nullif(x->>'size_bytes','')::bigint, nullif(x->>'duration_s','')::numeric, nullif(x->>'sha256',''), true,
                coalesce((x->>'will_post')::boolean, true))
        on conflict (video_id, file_name) do update set kind = excluded.kind, label = excluded.label,
          drive_path = excluded.drive_path, duration_s = excluded.duration_s, is_current = true, version_id = excluded.version_id,
          drive_file_id = case when public.deliverables.size_bytes is distinct from excluded.size_bytes then null else public.deliverables.drive_file_id end,
          size_bytes = excluded.size_bytes, sha256 = coalesce(excluded.sha256, public.deliverables.sha256);
      end loop;
    end if;

    for x in select * from jsonb_array_elements(coalesce(v->'captions','[]')) loop
      insert into public.captions(video_id, platform, body, hashtags, first_comment, cover_text, notes, source)
      values (vid, (x->>'platform')::public.platform, coalesce(x->>'body',''), coalesce(x->>'hashtags',''),
              nullif(x->>'first_comment',''), nullif(x->>'cover_text',''), nullif(x->>'notes',''), coalesce(x->>'source','post-copy.md'))
      on conflict (video_id, platform) do update set body = excluded.body, hashtags = excluded.hashtags,
        first_comment = excluded.first_comment, cover_text = excluded.cover_text, notes = excluded.notes, source = excluded.source
      where public.captions.edited_by is null;
    end loop;

    for x in select * from jsonb_array_elements(coalesce(v->'holds','[]')) loop
      insert into public.holds(video_id, text) values (vid, x #>> '{}') on conflict do nothing;
    end loop;

    for x in select * from jsonb_array_elements(coalesce(v->'events','[]')) loop
      insert into public.events(video_id, client_id, event_date, checkpoint, version, title, summary, result, lessons, source_key)
      values (vid, v->>'client', (x->>'date')::date, x->>'checkpoint', nullif(x->>'version',''), x->>'title', x->>'summary', x->>'result',
              coalesce(array(select jsonb_array_elements_text(x->'lessons')), '{}'),
              concat_ws('|', x->>'date', v->>'folder', x->>'checkpoint', x->>'version'))
      on conflict (source_key) do nothing;
    end loop;
    n_videos := n_videos + 1;
  end loop;
  return jsonb_build_object('videos', n_videos, 'new', n_new);
end $$;

revoke all on function public.ingest_manifest(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_manifest(jsonb) to service_role;

-- ============ 20261129123940  protect_app_caption_edits ============

create or replace function private.caption_edited() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    new.source := 'app';
    new.edited_by := (select auth.uid());
  end if;
  return new;
end $$;
create trigger captions_edited before insert or update on public.captions for each row execute function private.caption_edited();

do $$
declare def text;
begin
  def := pg_get_functiondef('public.ingest_manifest(jsonb)'::regprocedure);
  def := replace(def, 'where public.captions.edited_by is null;', 'where public.captions.edited_by is null and public.captions.source <> ''app'';');
  execute def;
end $$;
revoke all on function public.ingest_manifest(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_manifest(jsonb) to service_role;

-- ============ 20261129131808  content_calendar_per_clinic ============

alter table public.content_calendar
  add column if not exists priority smallint not null default 2,
  add column if not exists date_note text,
  add column if not exists poster_id uuid references public.posters(id) on delete set null;
alter table public.content_calendar add constraint content_calendar_unique unique (client_id, day, occasion);
comment on column public.content_calendar.priority is '1 = key date for this clinic, 2 = good to post';
comment on column public.content_calendar.date_note is 'e.g. lunar date not yet published: confirm with Hamro Patro';

-- ============ 20261129132425  posters_engine_fields ============

alter table public.posters
  add column if not exists poster_type text,
  add column if not exists brief jsonb,
  add column if not exists sources text,
  add column if not exists calendar_id uuid references public.content_calendar(id) on delete set null,
  add column if not exists caption_tiktok text,
  add column if not exists checks text;
create unique index if not exists posters_client_date_type on public.posters(client_id, post_date, poster_type);
comment on column public.posters.poster_type is 'event | myth_fact | did_you_know | tips | research | spotlight | greeting | info';
comment on column public.posters.checks is 'Things an admin must confirm before posting (one per line).';

-- ============ 20261129133625  asset_jobs_and_activity ============

create type asset_kind as enum ('image','video','voice','music');
create type job_status as enum ('queued','running','done','failed','approved','rejected','cancelled');

create table public.asset_jobs (
  id uuid primary key default gen_random_uuid(),
  client_id text references public.clients(id),
  kind asset_kind not null default 'image',
  purpose text not null default 'poster_hero',           -- poster_hero | video_still | video_clip | voice_over | thumbnail | other
  prompt text not null,
  negative_prompt text,
  style text,                                            -- art direction (from themes.art_style + brief)
  aspect text not null default '16:9',                    -- 16:9 | 9:16 | 1:1 | 4:5
  model text not null default 'gemini-2.5-flash-image',   -- Nano Banana family; video: veo-3.x; voice: gemini-2.5-flash-preview-tts
  provider text not null default 'google-ai-studio',
  reference_job_ids uuid[] not null default '{}',
  params jsonb not null default '{}'::jsonb,
  status job_status not null default 'queued',
  attempts int not null default 0,
  error text,
  result_drive_path text,                                 -- <Client>/Assets/<id>.png under FilmCraft-Library
  result_drive_file_id text,
  result_meta jsonb,
  poster_id uuid references public.posters(id) on delete set null,
  video_id uuid references public.videos(id) on delete set null,
  requested_by text not null default 'claude',
  reviewed_by uuid references public.members(user_id),
  created_at timestamptz not null default now(),
  started_at timestamptz, finished_at timestamptz
);
create index on public.asset_jobs(status, created_at);
create index on public.asset_jobs(poster_id);
alter table public.asset_jobs enable row level security;
create policy "members read asset_jobs" on public.asset_jobs for select to authenticated using ((select private.is_member()));
create policy "admins write asset_jobs" on public.asset_jobs for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

alter table public.posters add column if not exists hero_job_id uuid references public.asset_jobs(id) on delete set null;
alter table public.posters add column if not exists art_prompt text;
alter table public.posters add column if not exists render_version int not null default 1;

-- activity feed: every status change on videos, posters and jobs
create table public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references public.members(user_id),
  actor_label text,
  kind text not null,              -- video.status | poster.status | job.status | caption.edit | hold.cleared | request.new | ...
  client_id text,
  video_id uuid, poster_id uuid, job_id uuid,
  summary text not null,
  data jsonb
);
create index on public.activity(at desc);
alter table public.activity enable row level security;
create policy "members read activity" on public.activity for select to authenticated using ((select private.is_member()));

-- app settings (per clinic knobs: posting cadence, enabled poster types, AI models)
create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
create policy "members read settings" on public.settings for select to authenticated using ((select private.is_member()));
create policy "admins write settings" on public.settings for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
insert into public.settings(key, value) values
('posters', '{"per_day": 1, "lead_days": 2, "clinics": ["APL","Kesar-Medispa","Pokhara-Gastro","Gandaki-Health-Care"], "use_ai_art": true, "image_model": "gemini-2.5-flash-image", "video_model": "veo-3.1-fast-generate-preview"}'),
('rotation', '{"0":"myth_fact","1":"tips","2":"did_you_know","3":"research","4":"spotlight","5":"info","6":"tips"}');

-- realtime for the app
alter publication supabase_realtime add table public.posters, public.videos, public.asset_jobs, public.activity, public.change_requests;

-- ============ 20261130080246  media_bucket_and_urls ============
-- Thumbnails and poster images served from Supabase Storage, so the app shows them
-- without Google Drive and without the viewer being signed into the Drive account.
alter table public.asset_jobs  add column if not exists result_url text;
alter table public.posters     add column if not exists feed_url text;
alter table public.posters     add column if not exists story_url text;
alter table public.videos      add column if not exists thumb_url text;
alter table public.deliverables add column if not exists thumb_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800,
        array['image/png','image/jpeg','image/webp','video/mp4','audio/wav','audio/mpeg','audio/mp4'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ============ 20261130084923  video_preview_and_media_inbox ============
-- A light review copy of each video, so the app can play it without Google Drive.
alter table public.videos       add column if not exists preview_url text;
alter table public.deliverables add column if not exists preview_url text;

-- Cloud sessions that render posters cannot reach Supabase Storage, and the PC that
-- can does not have the rendered files. This is the hop between them: the renderer
-- writes the PNG here in base64 chunks, the PC's media_sync.py drains it into the
-- media bucket, patches the row it belongs to, and deletes the chunks.
create table if not exists public.media_inbox (
  id          uuid not null,
  chunk       int  not null,
  chunks      int  not null,
  target      text not null,
  target_id   uuid not null,
  field       text not null,
  file_name   text not null,
  mime        text not null default 'image/png',
  data        text not null,
  created_at  timestamptz not null default now(),
  primary key (id, chunk)
);
create index if not exists media_inbox_id_idx on public.media_inbox (id, chunk);
alter table public.media_inbox enable row level security;
create policy "inbox admin" on public.media_inbox
  for all using (private.is_admin()) with check (private.is_admin());

-- ============ 20261130085628  fix_log_activity_field_resolution ============
-- private.log_activity ran one flat if/elsif chain over five tables. SQL does not
-- promise to short-circuit AND, so Postgres could evaluate `new.cleared` while the
-- trigger was firing on captions, which has no such column, and the whole statement
-- failed with 42703. Every caption update from the sync died on it.
-- Each table's fields are now only ever referenced inside that table's own branch.
-- (The original version from 20261129133625 is skipped here: this file carries the
--  corrected one, and its triggers are created straight after it.)
create or replace function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  who uuid := (select auth.uid());
  lbl text;
begin
  select coalesce(display_name, email) into lbl from public.members where user_id = who;

  if tg_table_name = 'videos' then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      insert into public.activity(actor, actor_label, kind, client_id, video_id, summary, data)
      values (who, coalesce(lbl, 'sync'), 'video.status', new.client_id, new.id,
              new.title || ' → ' || new.status,
              jsonb_build_object('from', case when tg_op = 'UPDATE' then old.status::text end,
                                 'to', new.status));
    end if;

  elsif tg_table_name = 'posters' then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      insert into public.activity(actor, actor_label, kind, client_id, poster_id, summary, data)
      values (who, coalesce(lbl, 'poster engine'), 'poster.status', new.client_id, new.id,
              coalesce(new.headline, new.topic) || ' → ' || new.status,
              jsonb_build_object('from', case when tg_op = 'UPDATE' then old.status::text end,
                                 'to', new.status));
    end if;

  elsif tg_table_name = 'asset_jobs' then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      insert into public.activity(actor, actor_label, kind, client_id, job_id, poster_id, summary, data)
      values (who, coalesce(lbl, 'ai worker'), 'job.status', new.client_id, new.id, new.poster_id,
              new.kind || ' job (' || new.purpose || ') → ' || new.status,
              jsonb_build_object('model', new.model, 'to', new.status));
    end if;

  elsif tg_table_name = 'change_requests' then
    if tg_op = 'INSERT' then
      insert into public.activity(actor, actor_label, kind, video_id, poster_id, summary)
      values (who, lbl, 'request.new', new.video_id, new.poster_id,
              'Change requested: ' || left(new.body, 120));
    end if;

  elsif tg_table_name = 'holds' then
    if tg_op = 'UPDATE' and new.cleared and not old.cleared then
      insert into public.activity(actor, actor_label, kind, video_id, summary)
      values (who, lbl, 'hold.cleared', new.video_id, 'Check cleared: ' || left(new.text, 120));
    end if;

  elsif tg_table_name = 'captions' then
    if tg_op = 'UPDATE' and who is not null then
      insert into public.activity(actor, actor_label, kind, video_id, summary)
      values (who, lbl, 'caption.edit', new.video_id, new.platform || ' caption edited');
    end if;
  end if;

  return new;
end $function$;

create trigger act_videos   after insert or update of status on public.videos          for each row execute function private.log_activity();
create trigger act_posters  after insert or update of status on public.posters         for each row execute function private.log_activity();
create trigger act_jobs     after insert or update of status on public.asset_jobs      for each row execute function private.log_activity();
create trigger act_requests after insert                     on public.change_requests for each row execute function private.log_activity();
create trigger act_holds    after update                     on public.holds           for each row execute function private.log_activity();
create trigger act_captions after update                     on public.captions        for each row execute function private.log_activity();

-- ============ 20261130115232  indexes_and_clinic_scoped_viewers ============
-- 1. Every foreign key gets a covering index. The linter found twenty without one;
--    they are what a join or a cascading delete scans.
create index if not exists activity_actor_idx            on public.activity(actor);
create index if not exists asset_jobs_client_idx          on public.asset_jobs(client_id);
create index if not exists asset_jobs_reviewed_by_idx     on public.asset_jobs(reviewed_by);
create index if not exists asset_jobs_video_idx           on public.asset_jobs(video_id);
create index if not exists captions_edited_by_idx         on public.captions(edited_by);
create index if not exists change_requests_requested_by_idx on public.change_requests(requested_by);
create index if not exists change_requests_video_idx      on public.change_requests(video_id);
create index if not exists change_requests_poster_idx     on public.change_requests(poster_id);
create index if not exists comments_poster_idx            on public.comments(poster_id);
create index if not exists comments_author_idx            on public.comments(author);
create index if not exists comments_video_idx             on public.comments(video_id);
create index if not exists content_calendar_poster_idx    on public.content_calendar(poster_id);
create index if not exists deliverables_version_idx       on public.deliverables(version_id);
create index if not exists events_client_idx              on public.events(client_id);
create index if not exists holds_cleared_by_idx           on public.holds(cleared_by);
create index if not exists posters_calendar_idx           on public.posters(calendar_id);
create index if not exists posters_hero_job_idx           on public.posters(hero_job_id);
create index if not exists schedule_deliverable_idx       on public.schedule(deliverable_id);
create index if not exists schedule_poster_idx            on public.schedule(poster_id);
create index if not exists schedule_video_idx             on public.schedule(video_id);

-- the queries the app actually runs most
create index if not exists posters_date_client_idx on public.posters(post_date desc, client_id);
create index if not exists videos_client_date_idx  on public.videos(client_id, concept_date desc);
create index if not exists activity_at_idx         on public.activity(at desc);

-- 2. Clinic-scoped viewers. A clinic should see its own work and nothing else.
--    Empty or null means every clinic, so existing admins and staff are unaffected.
alter table public.members add column if not exists client_ids text[];

create or replace function private.can_see(c text)
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select m.role = 'admin'
         or m.client_ids is null
         or cardinality(m.client_ids) = 0
         or c is null
         or c = any(m.client_ids)
     from public.members m where m.user_id = (select auth.uid())),
    false);
$$;
grant execute on function private.can_see(text) to authenticated;

-- 3. Apply the scope in place, so no policy is ever dropped and nothing is briefly open.
alter policy "members read videos"    on public.videos           using (private.can_see(client_id));
alter policy "members read posters"   on public.posters          using (private.can_see(client_id));
alter policy "members read asset_jobs" on public.asset_jobs      using (private.can_see(client_id));
alter policy "members read events"    on public.events           using (private.can_see(client_id));
alter policy "members read content_calendar" on public.content_calendar using (private.can_see(client_id));
alter policy "members read clients"   on public.clients          using (private.can_see(id));
alter policy "members read activity"  on public.activity         using (private.can_see(client_id));

-- rows that hang off a video inherit its clinic
alter policy "members read deliverables" on public.deliverables using (
  exists (select 1 from public.videos v where v.id = deliverables.video_id and private.can_see(v.client_id)));
alter policy "members read captions" on public.captions using (
  exists (select 1 from public.videos v where v.id = captions.video_id and private.can_see(v.client_id)));
alter policy "members read holds" on public.holds using (
  exists (select 1 from public.videos v where v.id = holds.video_id and private.can_see(v.client_id)));
alter policy "members read versions" on public.versions using (
  exists (select 1 from public.videos v where v.id = versions.video_id and private.can_see(v.client_id)));

-- ============ 20261130120407  route_image_jobs_to_flow ============
-- One place decides where an asset job runs, so the app, the daily poster task
-- and anything else that inserts a job all agree. Images go to Google Flow
-- (Nano Banana Pro, no credits); clips and voices go to the PC worker.
create or replace function private.route_asset_job()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.kind = 'image' then
    if new.provider is null or new.provider = 'google-ai-studio' then
      new.provider := 'google-flow';
    end if;
    if new.provider = 'google-flow'
       and (new.model is null or new.model like 'gemini%') then
      new.model := 'Nano Banana Pro';
    end if;
  elsif new.provider is null then
    new.provider := 'google-ai-studio';
  end if;
  return new;
end $$;

drop trigger if exists route_asset_job on public.asset_jobs;
create trigger route_asset_job before insert on public.asset_jobs
  for each row execute function private.route_asset_job();

-- ============ 20261130125232  workers_table_and_inbox_claim ============
-- Two machines now run the toolchain: the Windows studio PC and a MacBook.
-- One row per machine, so the app can show each one's state instead of them
-- overwriting a single status record.
create table if not exists public.workers (
  host           text primary key,
  os             text,
  at             timestamptz not null default now(),
  uploaded       integer     not null default 0,
  waiting        integer     not null default 0,
  drive_mounted  boolean     not null default false,
  note           text
);
alter table public.workers enable row level security;
create policy "members read workers" on public.workers
  for select to authenticated using ((select private.is_member()));
create policy "admins write workers" on public.workers
  for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- A claim, so two workers draining the relay table at once cannot both spend
-- the bandwidth on the same file. Stale claims expire: a worker that dies
-- mid-file must not strand it.
alter table public.media_inbox add column if not exists claimed_by text;
alter table public.media_inbox add column if not exists claimed_at timestamptz;
create index if not exists media_inbox_claim_idx on public.media_inbox (claimed_at);

-- ============ 20261130132215  videos_scaffold_pending ============
-- A video can now be started from the app, before its folder exists on any
-- machine. The row carries a provisional `folder` (prefixed "pending/") until
-- a machine scaffolds the real one and patches it; `folder` is UNIQUE, so the
-- placeholder has to be unique too.
alter table public.videos add column if not exists scaffold_pending boolean not null default false;
-- Doctor-talk films need 03-build/script.txt and terms.txt from the start, so
-- the choice has to travel with the row rather than be remembered later.
alter table public.videos add column if not exists real_voice boolean not null default false;

create index if not exists videos_scaffold_pending_idx on public.videos (scaffold_pending) where scaffold_pending;

-- ============ 20261130133607  asset_jobs_brief ============
-- Nobody in the agency should have to write an image prompt by hand: the
-- recipe lives in POSTER-ENGINE-V3.md and the art style lives in themes.json,
-- and a prompt typed from memory will be worse than one written from those.
-- So a job can now carry a plain-words brief instead, and the daily Flow art
-- run turns it into the prompt before generating, saving what it wrote back
-- to `prompt` so the request stays auditable.
alter table public.asset_jobs add column if not exists brief text;
alter table public.asset_jobs alter column prompt drop not null;

-- ============ 20261130134316  art_needs_no_words_and_video_ideas ============
-- Asking for different art on a poster should need no typing at all: the
-- poster already carries its headline, topic and brief, so the art run has
-- everything it needs to write a fresh prompt. A job attached to a poster may
-- therefore arrive with neither a prompt nor a brief.
alter table public.asset_jobs drop constraint if exists asset_jobs_has_instruction;
alter table public.asset_jobs add constraint asset_jobs_has_instruction
  check (coalesce(nullif(btrim(prompt), ''), nullif(btrim(brief), '')) is not null
         or poster_id is not null);

create index if not exists asset_jobs_awaiting_prompt_idx on public.asset_jobs (created_at)
  where prompt is null and status = 'queued';

-- A video idea proposed by the weekly planner, not yet taken up. It is a
-- concept row that nobody has started: no folder is built until someone does,
-- so unwanted ideas cost nothing but a line on the page.
comment on column public.videos.scaffold_pending is
  'true once someone starts the video: the next sync builds its folder. A concept row with a pending/ folder and this false is an idea waiting to be taken up or dismissed.';
