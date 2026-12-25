-- NODEFORA-008. Separate release day from immutable publication order.
-- Run after 001–007. No patch notes are deleted.
begin;
lock table public.nodefora_patch_notes in share row exclusive mode;

alter table public.nodefora_patch_notes
  add column if not exists release_date date,
  add column if not exists publication_order bigint;

create sequence if not exists public.nodefora_patch_publication_seq as bigint;
revoke all on sequence public.nodefora_patch_publication_seq from public, anon, authenticated;

-- Preserve the original displayed day. Never invent a historical timestamp.
update public.nodefora_patch_notes
set release_date = (published_at at time zone 'UTC')::date
where release_date is null;

-- Assign stable ordinals once, preserving known chronology.
-- Repair the observed Telecom Simulator 0.37–0.52 inversion on 25 Dec:
-- swap only their ordinal slots, using the numeric version within that day.
-- The timestamps, release dates, authors and contents remain unchanged.
do $fn$
declare
  last_order bigint;
begin
  if exists(select 1 from public.nodefora_patch_notes where publication_order is null) then
    if exists(select 1 from public.nodefora_patch_notes where publication_order is not null) then
      raise exception 'Partial publication order backfill; investigate before continuing';
    end if;
    with numbered as (
      select id, project_slug, version, release_date,
        row_number() over(order by published_at, id) as ord
      from public.nodefora_patch_notes
    ), affected as (
      select id, ord,
        row_number() over(order by substring(version from 'v0[.]([0-9]+)$')::numeric, id) as version_rank,
        row_number() over(order by ord) as slot_rank
      from numbered
      where project_slug = 'telekompolia'
        and release_date = date '2026-12-25'
        and version ~ '^Telecom Simulator v0[.][0-9]+$'
        and substring(version from 'v0[.]([0-9]+)$')::numeric between 37 and 52
    ), repaired as (
      select v.id, s.ord from affected v join affected s on s.slot_rank = v.version_rank
    )
    update public.nodefora_patch_notes n
    set publication_order = coalesce(r.ord, b.ord)
    from numbered b left join repaired r on r.id = b.id
    where n.id = b.id;
    -- Abort the transaction if the known repair did not produce ascending
    -- numeric versions in their original ordinal slots.
    if exists (
      select 1 from (
        select substring(version from 'v0[.]([0-9]+)$')::numeric as version_number,
          lag(substring(version from 'v0[.]([0-9]+)$')::numeric)
            over(order by publication_order) as previous_version
        from public.nodefora_patch_notes
        where project_slug = 'telekompolia' and release_date = date '2026-12-25'
          and version ~ '^Telecom Simulator v0[.][0-9]+$'
          and substring(version from 'v0[.]([0-9]+)$')::numeric between 37 and 52
      ) verified where previous_version > version_number
    ) then
      raise exception 'Telecom Simulator publication order verification failed';
    end if;
    select max(publication_order) into last_order from public.nodefora_patch_notes;
    perform pg_catalog.setval('public.nodefora_patch_publication_seq'::regclass,
      coalesce(last_order, 1), last_order is not null);
  end if;
end;
$fn$;

alter table public.nodefora_patch_notes
  alter column release_date set not null,
  alter column publication_order set not null;

create unique index if not exists nodefora_patch_publication_order_uidx
on public.nodefora_patch_notes (publication_order);

create index if not exists nodefora_patch_release_order_idx
on public.nodefora_patch_notes (release_date desc, publication_order desc);

-- A new publication always receives a real server timestamp and a unique
-- sequence number; the chosen release date does not overwrite either.
-- Compatibility: 007 client still sends published_at at midnight.
create or replace function nodefora_private.set_patch_publication()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  new.release_date := coalesce(new.release_date,
    (new.published_at at time zone 'UTC')::date,
    (pg_catalog.now() at time zone 'Asia/Almaty')::date);
  if new.release_date < date '0001-01-01' or new.release_date > date '9999-12-31' then
    raise exception 'Укажите корректную дату выпуска' using errcode = '22007';
  end if;
  new.published_at := pg_catalog.clock_timestamp();
  new.publication_order := pg_catalog.nextval('public.nodefora_patch_publication_seq'::regclass);
  return new;
end;
$fn$;
revoke all on function nodefora_private.set_patch_publication() from public, anon, authenticated;
drop trigger if exists nodefora_patch_publication on public.nodefora_patch_notes;
create trigger nodefora_patch_publication before insert on public.nodefora_patch_notes
for each row execute function nodefora_private.set_patch_publication();

grant select (release_date, publication_order) on public.nodefora_patch_notes to anon, authenticated;
grant insert (release_date) on public.nodefora_patch_notes to authenticated;

-- Keep legacy date RPC safe until all existing browser tabs are updated.
create or replace function public.nodefora_set_patch_date(p_id uuid, p_date date)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if p_date is null or p_date < date '0001-01-01' or p_date > date '9999-12-31' then
    raise exception 'Укажите корректную дату выпуска' using errcode = '22007';
  end if;
  update public.nodefora_patch_notes n set release_date = p_date
  where n.id = p_id and nodefora_private.member_role() is not null
    and exists (select 1 from public.nodefora_projects p
      where p.slug = n.project_slug and p.lead_id = auth.uid() and p.archived_at is null);
  if not found then
    raise exception 'Изменить дату патчнота может только ведущий проекта' using errcode = '42501';
  end if;
end;
$fn$;

-- Full editing, without changing the original author or order.
create or replace function public.nodefora_edit_patch_note(
  p_id uuid, p_version text, p_title text, p_body text, p_date date
)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if p_date is null or p_date < date '0001-01-01' or p_date > date '9999-12-31' then
    raise exception 'Укажите корректную дату выпуска' using errcode = '22007';
  end if;
  if coalesce(pg_catalog.char_length(pg_catalog.btrim(p_version)),0) not between 1 and 40
    or coalesce(pg_catalog.char_length(pg_catalog.btrim(p_title)),0) not between 1 and 160
    or coalesce(pg_catalog.char_length(pg_catalog.btrim(p_body)),0) not between 1 and 12000 then
    raise exception 'Укажите версию, заголовок и текст патчнота в допустимых пределах' using errcode = '22023';
  end if;
  update public.nodefora_patch_notes n
  set version = pg_catalog.btrim(p_version), title = pg_catalog.btrim(p_title),
      body = pg_catalog.btrim(p_body), release_date = p_date
  where n.id = p_id and nodefora_private.member_role() is not null
    and exists (select 1 from public.nodefora_projects p
      where p.slug = n.project_slug and p.lead_id = auth.uid() and p.archived_at is null);
  if not found then
    raise exception 'Редактировать патчнот может только ведущий проекта' using errcode = '42501';
  end if;
end;
$fn$;

revoke all on function public.nodefora_set_patch_date(uuid,date) from public,anon,authenticated;
grant execute on function public.nodefora_set_patch_date(uuid,date) to authenticated;
revoke all on function public.nodefora_edit_patch_note(uuid,text,text,text,date) from public,anon,authenticated;
grant execute on function public.nodefora_edit_patch_note(uuid,text,text,text,date) to authenticated;

notify pgrst, 'reload schema';
commit;
