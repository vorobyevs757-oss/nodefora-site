-- NODEFORA 010: VENUEOS monthly confirmations and signed lease.
begin;
alter table public.nodefora_license_plans add column terminal_limit integer not null default 4 check(terminal_limit between 1 and 100);
alter table public.nodefora_licenses add column terminal_limit integer not null default 4 check(terminal_limit between 1 and 100), add column confirmed_until timestamptz;
alter table public.nodefora_license_devices add column last_lease_at timestamptz, add column lease_valid_until timestamptz;
-- For existing VENUEOS contracts, explicit lead confirmation is required. No other project policy is modified.
create function nodefora_private.venueos_confirmation_guard() returns trigger language plpgsql security definer set search_path='' as $f$
begin
 if new.project_slug='venueos' then
  if tg_op='INSERT' then
   select terminal_limit into new.terminal_limit from public.nodefora_license_plans where project_slug=new.project_slug and id=new.plan_id;
   new.confirmed_until:=least(greatest(now(),new.starts_on::timestamp at time zone 'Asia/Almaty')+ interval '30 days',(new.ends_on+1)::timestamp at time zone 'Asia/Almaty');
  elsif new.ends_on is distinct from old.ends_on then
   new.confirmed_until:=least(greatest(coalesce(old.confirmed_until,now()),greatest(now(),new.starts_on::timestamp at time zone 'Asia/Almaty')+interval '30 days'),(new.ends_on+1)::timestamp at time zone 'Asia/Almaty');
  end if;
 end if;
 return new;
end $f$;
revoke all on function nodefora_private.venueos_confirmation_guard() from public,anon,authenticated,service_role;
create trigger venueos_confirmation_guard before insert or update of ends_on on public.nodefora_licenses for each row execute function nodefora_private.venueos_confirmation_guard();

create function public.nodefora_license_save_venueos_plan(p_project text,p_name text,p_deployment text,p_price numeric,p_device_limit integer,p_grace_days integer,p_features jsonb,p_enabled boolean,p_terminal_limit integer,p_id uuid default null) returns uuid language plpgsql security definer set search_path='' as $f$
declare v uuid; begin
 if p_project is distinct from 'venueos' then raise exception 'Доступно только для VENUEOS' using errcode='22023'; end if;
 perform nodefora_private.license_require_lead(p_project);
 if p_terminal_limit is null or p_terminal_limit not between 1 and 100 then raise exception 'Число касс: 1–100' using errcode='22023'; end if;
 v:=public.nodefora_license_save_plan(p_project,p_name,p_deployment,p_price,p_device_limit,0,p_features,p_enabled,p_id);
 update public.nodefora_license_plans set terminal_limit=p_terminal_limit where id=v and project_slug=p_project;
 return v;
end $f$;
revoke all on function public.nodefora_license_save_venueos_plan(text,text,text,numeric,integer,integer,jsonb,boolean,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.nodefora_license_save_venueos_plan(text,text,text,numeric,integer,integer,jsonb,boolean,integer,uuid) to authenticated;

create function public.nodefora_license_confirm_monthly(p_project text,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $f$
declare v public.nodefora_licenses%rowtype; v_until timestamptz; begin
 if p_project is distinct from 'venueos' then raise exception 'Доступно только для VENUEOS' using errcode='22023'; end if;
 perform nodefora_private.license_require_lead(p_project);
 select * into v from public.nodefora_licenses where project_slug=p_project and id=p_id for update;
 if not found or v.state<>'enabled' or (now() at time zone 'Asia/Almaty')::date>v.ends_on then raise exception 'Лицензия должна быть действующей; продлите срок или возобновите её' using errcode='22023'; end if;
 v_until:=least(greatest(coalesce(v.confirmed_until,now()),greatest(now(),v.starts_on::timestamp at time zone 'Asia/Almaty')+interval '30 days'),(v.ends_on+1)::timestamp at time zone 'Asia/Almaty');
 update public.nodefora_licenses set confirmed_until=v_until where id=v.id;
 insert into public.nodefora_license_audit(project_slug,license_id,actor_id,action,details) values(p_project,v.id,auth.uid(),'monthly_confirmed',jsonb_build_object('until',v_until));
 return jsonb_build_object('license_id',v.id,'confirmed_until',v_until);
end $f$;
revoke all on function public.nodefora_license_confirm_monthly(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.nodefora_license_confirm_monthly(text,uuid) to authenticated;

create or replace function public.nodefora_license_check(p_project text,p_key text,p_installation uuid)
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
 if p_project='venueos' then
  if v_day>v.ends_on then return jsonb_build_object('status','expired','access','read_only'); end if;
  if v.confirmed_until is null or v.confirmed_until<=now() then return jsonb_build_object('status','confirmation_required','access','read_only'); end if;
 end if;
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
-- Keep the old RPC permissions; VENUEOS checks now enforce the monthly deadline even for older clients.
revoke all on function public.nodefora_license_check(text,text,uuid) from public,anon,authenticated;
grant execute on function public.nodefora_license_check(text,text,uuid) to anon,authenticated;

-- Service-only lease authorization. Do not sign unless paid-through confirmation was granted.
create function public.nodefora_venueos_lease_authorize(p_project text,p_key text,p_installation uuid) returns jsonb language plpgsql security definer set search_path='' as $f$
declare v_check jsonb; v public.nodefora_licenses%rowtype; v_until timestamptz; v_now timestamptz:=now(); v_previous_check timestamptz; v_previous_until timestamptz; begin
 if p_project is distinct from 'venueos' then return jsonb_build_object('status','invalid','access','none'); end if;
 v_check:=public.nodefora_license_check(p_project,p_key,p_installation);
 if v_check->>'access'<>'full' then return jsonb_build_object('status',v_check->>'status','access',v_check->>'access'); end if;
 select * into strict v from public.nodefora_licenses where id=(v_check->>'license_id')::uuid;
 v_until:=least(v_now+interval '30 days',v.confirmed_until,(v.ends_on+1)::timestamp at time zone 'Asia/Almaty');
 if v_until is null or v_until<=v_now then return jsonb_build_object('status','confirmation_required','access','read_only'); end if;
 select last_lease_at,lease_valid_until into v_previous_check,v_previous_until from public.nodefora_license_devices where license_id=v.id and installation_id=p_installation;
 update public.nodefora_license_devices set last_seen_at=v_now,last_lease_at=v_now,lease_valid_until=v_until where license_id=v.id and installation_id=p_installation;
 if v_previous_check is null or v_previous_check<v_now-interval '5 minutes' or v_previous_until is distinct from v_until then
  insert into public.nodefora_license_audit(project_slug,license_id,action,details) values(p_project,v.id,'lease_authorized',jsonb_build_object('installation_id',p_installation,'until',v_until));
 end if;
 return jsonb_build_object('schema',1,'project',p_project,'licenseId',v.id,'installationId',p_installation,'keyHash',encode(sha256(convert_to(p_key,'UTF8')),'hex'),'issuedAt',v_now,'validUntil',v_until,'access','full','terminals',v.terminal_limit,'plan',v.plan_name,'status',v_check->>'status');
end $f$;
revoke all on function public.nodefora_venueos_lease_authorize(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.nodefora_venueos_lease_authorize(text,text,uuid) to service_role;

-- This private signing material is autogenerated by the Edge Function only. Never exposed to a browser role.
create table nodefora_private.venueos_signer (
 singleton boolean primary key default true check(singleton),
 kid text not null unique check(kid ~ '^[0-9a-f]{64}$'),
 private_jwk jsonb not null,
 public_pem text not null,
 created_at timestamptz not null default now()
);
alter table nodefora_private.venueos_signer enable row level security;
revoke all on nodefora_private.venueos_signer from public,anon,authenticated,service_role;
create function public.nodefora_venueos_signer_get_or_init(p_private_jwk jsonb default null,p_public_pem text default null,p_kid text default null) returns jsonb language plpgsql security definer set search_path='' as $f$
declare v nodefora_private.venueos_signer%rowtype; begin
 if p_private_jwk is not null then
  if p_private_jwk->>'kty' is distinct from 'RSA' or p_private_jwk->>'d' is null or p_public_pem is null or length(p_public_pem)>2048 or p_kid is null then raise exception 'Invalid signing material'; end if;
  insert into nodefora_private.venueos_signer(singleton,kid,private_jwk,public_pem) values(true,p_kid,p_private_jwk,p_public_pem) on conflict(singleton) do nothing;
 end if;
 select * into v from nodefora_private.venueos_signer where singleton;
 if not found then return null; end if;
 return jsonb_build_object('kid',v.kid,'privateJwk',v.private_jwk,'publicKeyPem',v.public_pem);
end $f$;
revoke all on function public.nodefora_venueos_signer_get_or_init(jsonb,text,text) from public,anon,authenticated,service_role;
grant execute on function public.nodefora_venueos_signer_get_or_init(jsonb,text,text) to service_role;

notify pgrst,'reload schema';
commit;
