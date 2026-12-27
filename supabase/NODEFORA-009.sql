-- NODEFORA 009: project-scoped license center. Apply after 001–008.
begin;
-- Additional leads have exactly the same project rights; lead_id is
-- retained as the compatibility primary for older clients.
alter table public.nodefora_projects add column co_lead_ids uuid[] not null default '{}'::uuid[];
revoke update (lead_id) on public.nodefora_projects from authenticated;
drop policy if exists projects_lead on public.nodefora_projects;
create table public.nodefora_license_clients (
 id uuid primary key default gen_random_uuid(),
 project_slug text not null references public.nodefora_projects(slug),
 name text not null check(char_length(btrim(name)) between 1 and 180),
 contact text not null default '' check(char_length(contact)<=300),
 created_at timestamptz not null default now(),
 unique(project_slug,id)
);
create table public.nodefora_license_plans (
 id uuid primary key default gen_random_uuid(),
 project_slug text not null references public.nodefora_projects(slug),
 name text not null check(char_length(btrim(name)) between 1 and 100),
 deployment text not null check(deployment in ('cloud','local')),
 price_kzt numeric(12,2) not null check(price_kzt>=0),
 device_limit integer not null check(device_limit between 1 and 10000),
 grace_days integer not null check(grace_days between 0 and 90),
 features jsonb not null default '[]'::jsonb check(jsonb_typeof(features)='array'),
 enabled boolean not null default true,
 created_at timestamptz not null default now(),
 unique(project_slug,id)
);
create table public.nodefora_licenses (
 id uuid primary key default gen_random_uuid(),
 project_slug text not null references public.nodefora_projects(slug),
 client_id uuid not null,
 plan_id uuid not null,
 plan_name text not null,
 deployment text not null check(deployment in ('cloud','local')),
 price_kzt numeric(12,2) not null check(price_kzt>=0),
 device_limit integer not null check(device_limit between 1 and 10000),
 grace_days integer not null check(grace_days between 0 and 90),
 features jsonb not null,
 starts_on date not null,
 ends_on date not null check(ends_on>=starts_on),
 state text not null default 'enabled' check(state in ('enabled','suspended','revoked')),
 key_suffix text not null,
 created_at timestamptz not null default now(),
 unique(project_slug,id),
 foreign key(project_slug,client_id) references public.nodefora_license_clients(project_slug,id),
 foreign key(project_slug,plan_id) references public.nodefora_license_plans(project_slug,id)
);
create table nodefora_private.license_keys (
 license_id uuid primary key references public.nodefora_licenses(id),
 key_hash bytea not null unique
);
create table public.nodefora_license_devices (
 license_id uuid not null,
 project_slug text not null,
 installation_id uuid not null,
 activated_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 revoked_at timestamptz,
 primary key(license_id,installation_id),
 foreign key(project_slug,license_id) references public.nodefora_licenses(project_slug,id)
);
create table public.nodefora_license_audit (
 id bigint generated always as identity primary key,
 project_slug text not null references public.nodefora_projects(slug),
 license_id uuid references public.nodefora_licenses(id),
 actor_id uuid,
 action text not null,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index on public.nodefora_licenses(project_slug, ends_on);
create index on public.nodefora_license_audit(project_slug, created_at desc);
create index on public.nodefora_license_devices(project_slug,license_id);

create function nodefora_private.license_is_lead(p_project text)
returns boolean language sql stable security definer set search_path=''
as $f$ select auth.uid() is not null and exists(
 select 1 from public.nodefora_projects p
 join public.nodefora_members m on m.user_id=auth.uid()
 where p.slug=p_project and (p.lead_id=auth.uid() or auth.uid()=any(p.co_lead_ids)) and m.active and p.archived_at is null
) $f$;
revoke all on function nodefora_private.license_is_lead(text) from public,anon,authenticated;
grant execute on function nodefora_private.license_is_lead(text) to authenticated;
create function nodefora_private.license_require_lead(p_project text)
returns void language plpgsql security definer set search_path=''
as $f$ begin
 -- Serialize changes against project ownership transfers.
 perform 1 from public.nodefora_projects where slug=p_project for share;
 if not nodefora_private.license_is_lead(p_project) then
  raise exception 'Управление лицензиями доступно только ведущему проекта' using errcode='42501';
 end if;
end $f$;
revoke all on function nodefora_private.license_require_lead(text) from public,anon,authenticated;

-- No browser writes, including from the owner, except through scoped RPCs.
do $f$ declare t text; begin
 foreach t in array array['nodefora_license_clients','nodefora_license_plans','nodefora_licenses','nodefora_license_devices','nodefora_license_audit'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy license_lead_read on public.%I for select to authenticated using (nodefora_private.license_is_lead(project_slug))',t);
 end loop;
end $f$;
revoke all on nodefora_private.license_keys from public,anon,authenticated;

-- Return keys only at creation/rotation. They are random bearer secrets, not
-- the visible license UUID. No raw key is stored in the database.
create function nodefora_private.license_new_key()
returns text language sql volatile set search_path=''
as $f$ select 'nf_' || replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','') $f$;
revoke all on function nodefora_private.license_new_key() from public,anon,authenticated;

create function public.nodefora_license_save_client(p_project text,p_name text,p_contact text,p_id uuid default null)
returns uuid language plpgsql security definer set search_path=''
as $f$ declare v_id uuid; begin
 perform nodefora_private.license_require_lead(p_project);
 if p_id is null then
  insert into public.nodefora_license_clients(project_slug,name,contact) values(p_project,btrim(p_name),coalesce(btrim(p_contact),'')) returning id into v_id;
 else
  update public.nodefora_license_clients set name=btrim(p_name),contact=coalesce(btrim(p_contact),'') where project_slug=p_project and id=p_id returning id into v_id;
  if not found then raise exception 'Клиент не найден' using errcode='22023'; end if;
 end if;
 insert into public.nodefora_license_audit(project_slug,actor_id,action,details) values(p_project,auth.uid(),'client_saved',jsonb_build_object('client_id',v_id));
 return v_id;
end $f$;

create function public.nodefora_license_save_plan(p_project text,p_name text,p_deployment text,p_price numeric,p_device_limit integer,p_grace_days integer,p_features jsonb,p_enabled boolean,p_id uuid default null)
returns uuid language plpgsql security definer set search_path=''
as $f$ declare v_id uuid; begin
 perform nodefora_private.license_require_lead(p_project);
 if p_features is null or jsonb_typeof(p_features)<>'array' or jsonb_array_length(p_features)>100
 or exists(select 1 from jsonb_array_elements(p_features) f where jsonb_typeof(f)<>'string' or length(f#>>'{}')>100) then raise exception 'Некорректный список возможностей' using errcode='22023'; end if;
 if p_id is null then
  insert into public.nodefora_license_plans(project_slug,name,deployment,price_kzt,device_limit,grace_days,features,enabled)
   values(p_project,btrim(p_name),p_deployment,p_price,p_device_limit,p_grace_days,p_features,p_enabled) returning id into v_id;
 else
  update public.nodefora_license_plans set name=btrim(p_name),deployment=p_deployment,price_kzt=p_price,device_limit=p_device_limit,grace_days=p_grace_days,features=p_features,enabled=p_enabled where project_slug=p_project and id=p_id returning id into v_id;
  if not found then raise exception 'Тариф не найден' using errcode='22023'; end if;
 end if;
 insert into public.nodefora_license_audit(project_slug,actor_id,action,details) values(p_project,auth.uid(),'plan_saved',jsonb_build_object('plan_id',v_id));
 return v_id;
end $f$;

create function public.nodefora_license_issue(p_project text,p_client uuid,p_plan uuid,p_start date,p_end date)
returns jsonb language plpgsql security definer set search_path=''
as $f$ declare v_plan public.nodefora_license_plans%rowtype; v_id uuid; v_key text; begin
 perform nodefora_private.license_require_lead(p_project);
 if p_start is null or p_end is null or p_end<p_start or p_end>date '9999-12-31' or p_start<date '2000-01-01' then raise exception 'Некорректный период' using errcode='22023'; end if;
 select * into v_plan from public.nodefora_license_plans where id=p_plan and project_slug=p_project and enabled;
 if not found then raise exception 'Тариф недоступен' using errcode='22023'; end if;
 if not exists(select 1 from public.nodefora_license_clients where id=p_client and project_slug=p_project) then raise exception 'Клиент не найден' using errcode='22023'; end if;
 v_key:=nodefora_private.license_new_key();
 insert into public.nodefora_licenses(project_slug,client_id,plan_id,plan_name,deployment,price_kzt,device_limit,grace_days,features,starts_on,ends_on,key_suffix)
 values(p_project,p_client,p_plan,v_plan.name,v_plan.deployment,v_plan.price_kzt,v_plan.device_limit,v_plan.grace_days,v_plan.features,p_start,p_end,right(v_key,8)) returning id into v_id;
 insert into nodefora_private.license_keys values(v_id,sha256(convert_to(v_key,'UTF8')));
 insert into public.nodefora_license_audit(project_slug,license_id,actor_id,action,details) values(p_project,v_id,auth.uid(),'issued',jsonb_build_object('starts_on',p_start,'ends_on',p_end,'plan_id',p_plan));
 return jsonb_build_object('license_id',v_id,'key',v_key);
end $f$;

create function public.nodefora_license_update(p_project text,p_id uuid,p_action text,p_end date default null)
returns jsonb language plpgsql security definer set search_path=''
as $f$ declare v public.nodefora_licenses%rowtype; v_key text; begin
 perform nodefora_private.license_require_lead(p_project);
 select * into v from public.nodefora_licenses where project_slug=p_project and id=p_id for update;
 if not found then raise exception 'Лицензия не найдена' using errcode='22023'; end if;
 if v.state='revoked' then raise exception 'Отозванную лицензию нельзя изменить' using errcode='22023'; end if;
 case p_action
 when 'renew' then
  if p_end is null or p_end<=v.ends_on or p_end>date '9999-12-31' then raise exception 'Новая дата должна быть позже текущей' using errcode='22023'; end if;
  update public.nodefora_licenses set ends_on=p_end where id=p_id;
 when 'suspend' then update public.nodefora_licenses set state='suspended' where id=p_id;
 when 'resume' then update public.nodefora_licenses set state='enabled' where id=p_id;
 when 'revoke' then update public.nodefora_licenses set state='revoked' where id=p_id;
 when 'rotate' then
  v_key:=nodefora_private.license_new_key();
  update nodefora_private.license_keys set key_hash=sha256(convert_to(v_key,'UTF8')) where license_id=p_id;
  update public.nodefora_licenses set key_suffix=right(v_key,8) where id=p_id;
 else raise exception 'Неизвестное действие' using errcode='22023';
 end case;
 insert into public.nodefora_license_audit(project_slug,license_id,actor_id,action,details) values(p_project,p_id,auth.uid(),p_action,case when p_action='renew' then jsonb_build_object('previous_end',v.ends_on,'new_end',p_end) else '{}'::jsonb end);
 return jsonb_build_object('license_id',p_id,'key',v_key);
end $f$;

create function public.nodefora_license_revoke_device(p_project text,p_id uuid,p_installation uuid)
returns void language plpgsql security definer set search_path=''
as $f$ begin
 perform nodefora_private.license_require_lead(p_project);
 perform 1 from public.nodefora_licenses where id=p_id and project_slug=p_project for update;
 if not found then raise exception 'Лицензия не найдена' using errcode='22023'; end if;
 update public.nodefora_license_devices set revoked_at=now() where project_slug=p_project and license_id=p_id and installation_id=p_installation and revoked_at is null;
 if not found then raise exception 'Установка не найдена или уже отключена' using errcode='22023'; end if;
 insert into public.nodefora_license_audit(project_slug,license_id,actor_id,action,details) values(p_project,p_id,auth.uid(),'device_revoked',jsonb_build_object('installation_id',p_installation));
end $f$;

-- Online verification for installed products. No PII or raw hash is returned.
-- Persistent random installation IDs identify installations, not hardware
-- identities. Local/offline signed leases are a separate integration stage.
create function public.nodefora_license_check(p_project text,p_key text,p_installation uuid)
returns jsonb language plpgsql security definer set search_path=''
as $f$ declare v public.nodefora_licenses%rowtype; v_day date:=(now() at time zone 'Asia/Almaty')::date; v_status text; v_existing boolean; v_revoked timestamptz; begin
 if p_key is null or p_key !~ '^nf_[0-9a-f]{64}$' or p_installation is null then return jsonb_build_object('status','invalid','access','none'); end if;
 select l.* into v from public.nodefora_licenses l join nodefora_private.license_keys k on k.license_id=l.id
 join public.nodefora_projects p on p.slug=l.project_slug and p.archived_at is null
 where l.project_slug=p_project and k.key_hash=sha256(convert_to(p_key,'UTF8')) for update of l;
 if not found then return jsonb_build_object('status','invalid','access','none'); end if;
 -- Revalidate the key after the row lock; rotation may have won the race.
 if not exists(select 1 from nodefora_private.license_keys where license_id=v.id and key_hash=sha256(convert_to(p_key,'UTF8'))) then return jsonb_build_object('status','invalid','access','none'); end if;
 if v.state<>'enabled' then return jsonb_build_object('status',v.state,'access','none'); end if;
 if v_day<v.starts_on then return jsonb_build_object('status','scheduled','access','none'); end if;
 v_status:=case when v_day<=v.ends_on then 'active' when v_day<=v.ends_on+v.grace_days then 'grace' else 'expired' end;
 select revoked_at into v_revoked from public.nodefora_license_devices where license_id=v.id and installation_id=p_installation;
 v_existing:=found;
 if v_existing and v_revoked is not null then return jsonb_build_object('status','device_revoked','access','none'); end if;
 if not v_existing then
  if v_status<>'active' then return jsonb_build_object('status',v_status,'access','none'); end if;
  if (select count(*) from public.nodefora_license_devices where license_id=v.id and revoked_at is null)>=v.device_limit then return jsonb_build_object('status','device_limit','access','none'); end if;
  insert into public.nodefora_license_devices(license_id,project_slug,installation_id) values(v.id,p_project,p_installation);
  insert into public.nodefora_license_audit(project_slug,license_id,action,details) values(p_project,v.id,'device_activated',jsonb_build_object('installation_id',p_installation));
 else
  update public.nodefora_license_devices set last_seen_at=now() where license_id=v.id and installation_id=p_installation and last_seen_at<now()-interval '5 minutes';
 end if;
 return jsonb_build_object('status',v_status,'access',case when v_status in ('active','grace') then 'full' else 'read_only' end,'license_id',v.id,'project',v.project_slug,'plan',v.plan_name,'features',v.features,'ends_on',v.ends_on,'grace_until',v.ends_on+v.grace_days,'server_time',now());
end $f$;

-- Only the owner can transfer existing leadership. Direct changes from
-- legacy browser builds have been revoked; SQL administrator may migrate.
create function nodefora_private.license_guard_lead_transfer()
returns trigger language plpgsql security definer set search_path=''
as $f$ begin
 if (new.lead_id is distinct from old.lead_id or new.co_lead_ids is distinct from old.co_lead_ids)
 and auth.uid() is not null and not exists(select 1 from public.nodefora_members where user_id=auth.uid() and active and role='owner') then
  raise exception 'Передать ведущего проекта может только владелец NODEFORA' using errcode='42501';
 end if;
 return new;
end $f$;
revoke all on function nodefora_private.license_guard_lead_transfer() from public,anon,authenticated;
create trigger nodefora_license_lead_guard before update of lead_id,co_lead_ids on public.nodefora_projects for each row execute function nodefora_private.license_guard_lead_transfer();

revoke all on function public.nodefora_license_save_client(text,text,text,uuid),public.nodefora_license_save_plan(text,text,text,numeric,integer,integer,jsonb,boolean,uuid),public.nodefora_license_issue(text,uuid,uuid,date,date),public.nodefora_license_update(text,uuid,text,date),public.nodefora_license_revoke_device(text,uuid,uuid),public.nodefora_license_check(text,text,uuid) from public,anon,authenticated;
grant execute on function public.nodefora_license_save_client(text,text,text,uuid),public.nodefora_license_save_plan(text,text,text,numeric,integer,integer,jsonb,boolean,uuid),public.nodefora_license_issue(text,uuid,uuid,date,date),public.nodefora_license_update(text,uuid,text,date),public.nodefora_license_revoke_device(text,uuid,uuid) to authenticated;
grant execute on function public.nodefora_license_check(text,text,uuid) to anon,authenticated;
-- Owner assignment is a team administration action, not license management.
create function public.nodefora_set_project_leads(p_project text,p_leads uuid[])
returns void language plpgsql security definer set search_path=''
as $f$ begin
 if not exists(select 1 from public.nodefora_members where user_id=auth.uid() and active and role='owner') then
  raise exception 'Назначать ведущих может только владелец NODEFORA' using errcode='42501';
 end if;
 if p_leads is null or cardinality(p_leads)>10 or exists(select 1 from unnest(p_leads) u where u is null or not exists(select 1 from public.nodefora_members where user_id=u and active))
 or cardinality(p_leads)<>(select count(distinct u) from unnest(p_leads) u) then
  raise exception 'Укажите уникальных активных разработчиков' using errcode='22023';
 end if;
 update public.nodefora_projects set lead_id=p_leads[1],co_lead_ids=coalesce(p_leads[2:cardinality(p_leads)],'{}'::uuid[]) where slug=p_project and archived_at is null;
 if not found then raise exception 'Проект не найден' using errcode='22023'; end if;
end $f$;
revoke all on function public.nodefora_set_project_leads(text,uuid[]) from public,anon,authenticated;
grant execute on function public.nodefora_set_project_leads(text,uuid[]) to authenticated;

-- Preserve old functionality, extending existing lead-only operations to
-- co-leads. The previous migration's date/order logic is unchanged.
create or replace function public.nodefora_save_project(p_slug text,p_name text,p_description text,p_show boolean,p_create boolean)
returns void language plpgsql security definer set search_path=''
as $fn$
begin
  if nodefora_private.member_role() is null then
    raise exception 'Доступ только для команды' using errcode='42501';
  end if;
  if coalesce(length(btrim(p_name)),0) not between 1 and 100 then
    raise exception 'Укажите название проекта';
  end if;
  if p_create then
    insert into public.nodefora_projects(slug,name,description,show_on_home,lead_id)
    values(p_slug,btrim(p_name),btrim(p_description),p_show,auth.uid());
  else
    update public.nodefora_projects set name=btrim(p_name),description=btrim(p_description),show_on_home=p_show
    where slug=p_slug and nodefora_private.license_is_lead(slug) and archived_at is null;
    if not found then raise exception 'Менять проект может только ведущий' using errcode='42501'; end if;
  end if;
end;
$fn$;

create or replace function public.nodefora_archive_project(p_slug text)
returns void language plpgsql security definer set search_path=''
as $fn$
begin
  perform nodefora_private.license_require_lead(p_slug);
  if exists(select 1 from public.nodefora_licenses where project_slug=p_slug and state<>'revoked') then
    raise exception 'Перед архивированием отзовите лицензии проекта' using errcode='22023';
  end if;
  update public.nodefora_projects set archived_at=now(),show_on_home=false
  where slug=p_slug and nodefora_private.license_is_lead(slug) and archived_at is null
    and nodefora_private.member_role() is not null;
  if not found then raise exception 'Удалять проект может только ведущий' using errcode='42501'; end if;
end;
$fn$;

create or replace function public.nodefora_set_project_status(p_project text,p_version text,p_stage text)
returns void language plpgsql security definer set search_path=''
as $fn$
begin
  perform 1 from public.nodefora_projects where slug=p_project and nodefora_private.license_is_lead(slug)
    and archived_at is null and nodefora_private.member_role() is not null for share;
  if not found then raise exception 'Менять версию и статус может только ведущий' using errcode='42501'; end if;
  insert into public.nodefora_project_status(project_slug,version,stage)
  values(p_project,btrim(p_version),btrim(p_stage))
  on conflict(project_slug) do update set version=excluded.version,stage=excluded.stage,updated_at=now();
end;
$fn$;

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
      where p.slug = n.project_slug and nodefora_private.license_is_lead(p.slug) and p.archived_at is null);
  if not found then
    raise exception 'Изменить дату патчнота может только ведущий проекта' using errcode = '42501';
  end if;
end;
$fn$;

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
      where p.slug = n.project_slug and nodefora_private.license_is_lead(p.slug) and p.archived_at is null);
  if not found then
    raise exception 'Редактировать патчнот может только ведущий проекта' using errcode = '42501';
  end if;
end;
$fn$;

create or replace function public.nodefora_delete_patch_note(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  delete from public.nodefora_patch_notes n
  where n.id = p_id
    and nodefora_private.member_role() is not null
    and exists (
      select 1 from public.nodefora_projects p
      where p.slug = n.project_slug
        and nodefora_private.license_is_lead(p.slug)
        and p.archived_at is null
    );
  if not found then
    raise exception 'Удалить патчнот может только ведущий проекта' using errcode = '42501';
  end if;
end;
$fn$;

create or replace function public.nodefora_public_project_team()
returns table (project_slug text, display_name text, leads_project boolean)
language sql stable security definer set search_path=''
as $fn$
 select p.slug,m.display_name,true
 from public.nodefora_projects p join public.nodefora_members m
 on (m.user_id=p.lead_id or m.user_id=any(p.co_lead_ids)) and m.active
 where p.show_on_home and p.archived_at is null
 union all
 select p.slug,m.display_name,false
 from public.nodefora_projects p join public.nodefora_participants pp on pp.project_slug=p.slug
 join public.nodefora_members m on m.user_id=pp.user_id and m.active
 where p.show_on_home and p.archived_at is null and pp.user_id is distinct from p.lead_id and not(pp.user_id=any(p.co_lead_ids));
$fn$;

notify pgrst,'reload schema';
commit;
