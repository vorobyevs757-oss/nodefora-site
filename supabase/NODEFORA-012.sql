-- NODEFORA-012: retain three published VENUEOS releases; physical cleanup via Storage API only.
alter table nodefora_private.venueos_releases add column retired_at timestamptz;
alter table nodefora_private.venueos_releases drop constraint venueos_releases_state_check;
alter table nodefora_private.venueos_releases add constraint venueos_releases_state_check check(state in ('draft','published','withdrawn','retired'));
create table nodefora_private.venueos_release_cleanup(
 path text primary key, version text not null references nodefora_private.venueos_releases(version),
 queued_at timestamptz not null default now(), attempts int not null default 0 check(attempts>=0),
 last_attempt_at timestamptz, claim_until timestamptz, cleaned_at timestamptz,last_error text);
create table nodefora_private.venueos_release_retention_audit(
 id bigint generated always as identity primary key, version text not null references nodefora_private.venueos_releases(version),
 actor_id uuid not null, action text not null check(action in ('published','retired','cleanup_attempt','cleanup_done','cleanup_failed')),
 path text, created_at timestamptz not null default now());
alter table nodefora_private.venueos_release_cleanup enable row level security;
alter table nodefora_private.venueos_release_retention_audit enable row level security;
revoke all on nodefora_private.venueos_release_cleanup,nodefora_private.venueos_release_retention_audit from public,anon,authenticated;
create function nodefora_private.venueos_retention_path(p_version text,p_component jsonb)
returns boolean language sql immutable set search_path='' as $$
 select coalesce((p_component->>'component' in ('Server','Office','POS')) and (p_component->>'sha256' ~ '^[a-f0-9]{64}$')
  and p_component->>'path'='venueos/'||p_version||'/'||(p_component->>'component')||'-'||(p_component->>'sha256')||'.zip',false)
$$;
revoke all on function nodefora_private.venueos_retention_path(text,jsonb) from public,anon,authenticated;
create or replace function public.nodefora_venueos_release_admin(p_actor uuid,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_key jsonb; v_rows jsonb; v_version text; v_row nodefora_private.venueos_releases%rowtype; v_old nodefora_private.venueos_releases%rowtype; v_c jsonb; v_path text; v_pending jsonb; v_audit jsonb; v_job nodefora_private.venueos_release_cleanup%rowtype;
begin
 perform 1 from public.nodefora_projects where slug='venueos' for share;
 if p_actor is null or not exists(select 1 from public.nodefora_projects p join public.nodefora_members m on m.user_id=p_actor
 where p.slug='venueos' and p.archived_at is null and m.active and (p.lead_id=p_actor or p_actor=any(p.co_lead_ids))) then
 raise exception 'Only active VENUEOS project leads may manage updates' using errcode='42501'; end if;
 -- All catalog mutations share a transaction-level advisory lock, including parallel publishers.
 if p_action<>'list' then perform pg_catalog.pg_advisory_xact_lock(716330120); end if;
 if p_action='enroll' then
 insert into nodefora_private.venueos_release_key(fingerprint,pem,enrolled_by) values(p_data->>'fingerprint',p_data->>'pem',p_actor)
 on conflict(id) do nothing;
 if not exists(select 1 from nodefora_private.venueos_release_key where fingerprint=p_data->>'fingerprint' and pem=p_data->>'pem') then
 raise exception 'Release key already enrolled; replacement forbidden' using errcode='22023'; end if;
 elsif p_action='stage' then
 if not exists(select 1 from nodefora_private.venueos_release_key) then raise exception 'Release key is not enrolled'; end if;
 insert into nodefora_private.venueos_releases(version,manifest,signature,parsed,created_by)
 values(p_data->'parsed'->>'version',p_data->>'manifest',p_data->>'signature',p_data->'parsed',p_actor);
 elsif p_action in ('publish','withdraw') then
 v_version:=p_data->>'version';
 select * into v_row from nodefora_private.venueos_releases where version=v_version for update;
 if not found then raise exception 'Unknown release'; end if;
 if p_action='publish' then
 if v_row.state<>'draft' or v_row.manifest is distinct from p_data->>'manifest' or v_row.signature is distinct from p_data->>'signature' then raise exception 'Release changed or not draft'; end if;
 if exists(select 1 from jsonb_array_elements(v_row.parsed->'components') c where not exists(
 select 1 from storage.objects o where o.bucket_id='venueos-updates' and o.name=c->>'path' and (o.metadata->>'size')::bigint=(c->>'size')::bigint)) then raise exception 'Missing upload or size mismatch'; end if;
 if exists(select 1 from nodefora_private.venueos_releases r where r.published_at is not null and string_to_array(r.version,'.')::int[]>=string_to_array(v_version,'.')::int[]) then
 raise exception 'Publish a new higher version; older published versions cannot be reused' using errcode='22023'; end if;
 update nodefora_private.venueos_releases set state='published',published_at=now() where version=v_version;
 insert into nodefora_private.venueos_release_retention_audit(version,actor_id,action) values(v_version,p_actor,'published');
 -- Publish and retire atomically. Never remove an old release until new package verification is completed.
 for v_old in select * from nodefora_private.venueos_releases where state='published' order by string_to_array(version,'.')::int[] desc offset 3 for update loop
   for v_c in select * from jsonb_array_elements(v_old.parsed->'components') loop
     v_path:=v_c->>'path';
     if not nodefora_private.venueos_retention_path(v_old.version,v_c) then raise exception 'Unsafe retired package path'; end if;
     if exists(select 1 from nodefora_private.venueos_releases r cross join lateral jsonb_array_elements(r.parsed->'components') x
       where r.version<>v_old.version and r.state in ('published','draft') and x->>'path'=v_path) then
       raise exception 'Retired package is referenced by an active release or draft'; end if;
     insert into nodefora_private.venueos_release_cleanup(path,version) values(v_path,v_old.version) on conflict(path) do nothing;
   end loop;
   update nodefora_private.venueos_releases set state='retired',retired_at=now() where version=v_old.version;
   insert into nodefora_private.venueos_release_retention_audit(version,actor_id,action) values(v_old.version,p_actor,'retired');
 end loop;
 else
 if v_row.state not in ('draft','published') then raise exception 'Already withdrawn'; end if;
 update nodefora_private.venueos_releases set state='withdrawn',withdrawn_at=now(),withdrawn_by=p_actor where version=v_version;
 end if;
 elsif p_action in ('cleanup_claim','cleanup_result') then
   v_path:=p_data->>'path';
   select * into v_job from nodefora_private.venueos_release_cleanup where path=v_path for update;
   if not found then raise exception 'Unknown cleanup object'; end if;
   if v_job.cleaned_at is not null then return jsonb_build_object('path',null,'cleaned',true); end if;
   if not exists(select 1 from nodefora_private.venueos_releases r cross join lateral jsonb_array_elements(r.parsed->'components') c
      where r.version=v_job.version and r.state='retired' and c->>'path'=v_path and nodefora_private.venueos_retention_path(r.version,c))
      or exists(select 1 from nodefora_private.venueos_releases r cross join lateral jsonb_array_elements(r.parsed->'components') c
      where r.state in ('draft','published') and c->>'path'=v_path) then
      raise exception 'Refusing to delete an active, draft or unknown object' using errcode='22023'; end if;
   if p_action='cleanup_claim' then
      -- A short claim lease serializes retries; after a crash it expires automatically.
      if v_job.claim_until>now() then return jsonb_build_object('path',null,'cleaned',false); end if;
      update nodefora_private.venueos_release_cleanup set attempts=attempts+1,last_attempt_at=now(),claim_until=now()+interval '2 minutes' where path=v_path;
      insert into nodefora_private.venueos_release_retention_audit(version,actor_id,action,path) values(v_job.version,p_actor,'cleanup_attempt',v_path);
      return jsonb_build_object('path',v_path,'cleaned',false);
   end if;
   if not exists(select 1 from storage.objects where bucket_id='venueos-updates' and name=v_path) then
      update nodefora_private.venueos_release_cleanup set cleaned_at=now(),last_error=null,claim_until=null where path=v_path;
      insert into nodefora_private.venueos_release_retention_audit(version,actor_id,action,path) values(v_job.version,p_actor,'cleanup_done',v_path);
   else
      update nodefora_private.venueos_release_cleanup set last_error='Storage deletion not confirmed; retry required',claim_until=null where path=v_path;
      insert into nodefora_private.venueos_release_retention_audit(version,actor_id,action,path) values(v_job.version,p_actor,'cleanup_failed',v_path);
   end if;
   return jsonb_build_object('path',v_path,'cleaned',not exists(select 1 from storage.objects where bucket_id='venueos-updates' and name=v_path));
 elsif p_action<>'list' then raise exception 'Unknown action'; end if;
 select to_jsonb(k) into v_key from nodefora_private.venueos_release_key k;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) into v_rows from nodefora_private.venueos_releases r;
 select coalesce(jsonb_agg(to_jsonb(j) order by j.queued_at),'[]'::jsonb) into v_pending from nodefora_private.venueos_release_cleanup j;
 select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) into v_audit from (select * from nodefora_private.venueos_release_retention_audit order by created_at desc limit 100) a;
 return jsonb_build_object('key',v_key,'releases',v_rows,'cleanup',v_pending,'retention_audit',v_audit);
end $$;
create or replace function public.nodefora_venueos_release_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('schema',1,'product','VENUEOS','releases',coalesce(jsonb_agg(jsonb_build_object('manifest',r.manifest,'signature',r.signature) order by r.version_order desc),'[]'::jsonb))
 from (select manifest,signature, string_to_array(version,'.')::int[] version_order from nodefora_private.venueos_releases where state='published' order by version_order desc limit 3) r
$$;
revoke all on function public.nodefora_venueos_release_admin(uuid,text,jsonb),public.nodefora_venueos_release_feed() from public,anon,authenticated;
grant execute on function public.nodefora_venueos_release_admin(uuid,text,jsonb),public.nodefora_venueos_release_feed() to service_role;
