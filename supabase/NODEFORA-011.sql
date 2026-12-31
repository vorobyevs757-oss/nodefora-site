-- NODEFORA-011: VENUEOS independently signed update catalog.
create table if not exists nodefora_private.venueos_release_key(
 id boolean primary key default true check(id), fingerprint text not null check(fingerprint='54b74bf2946305d0655966227904ad216a5b7d90376a547a30cf0bd1f1a4d9ac'),
 pem text not null check(length(pem) between 100 and 3000), enrolled_by uuid not null, enrolled_at timestamptz not null default now());
create table if not exists nodefora_private.venueos_releases(
 version text primary key check(version ~ '^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$'),
 manifest text not null check(length(manifest) between 1 and 65536), signature text not null check(length(signature) between 1 and 2000),
 parsed jsonb not null, state text not null default 'draft' check(state in ('draft','published','withdrawn')),
 created_by uuid not null, created_at timestamptz not null default now(), published_at timestamptz, withdrawn_at timestamptz, withdrawn_by uuid);
alter table nodefora_private.venueos_release_key enable row level security;
alter table nodefora_private.venueos_releases enable row level security;
revoke all on nodefora_private.venueos_release_key,nodefora_private.venueos_releases from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('venueos-updates','venueos-updates',true,52428800,array['application/zip','application/x-zip-compressed','application/octet-stream'])
 on conflict(id) do nothing;
-- Recheck current lead and staged signed path for every upload. No UPDATE/DELETE policy.
create or replace function public.nodefora_venueos_upload_path(p_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(nodefora_private.license_is_lead('venueos'),false)
 and exists(select 1 from nodefora_private.venueos_releases r
 cross join lateral jsonb_array_elements(r.parsed->'components') c
 where r.state='draft' and c->>'path'=p_name)
$$;
revoke all on function public.nodefora_venueos_upload_path(text) from public,anon;
grant execute on function public.nodefora_venueos_upload_path(text) to authenticated;
create policy "VENUEOS signed draft upload" on storage.objects for insert to authenticated
 with check(bucket_id='venueos-updates' and public.nodefora_venueos_upload_path(name));
-- Public feed API is read-only via Edge. All catalog writes exclusively service-role RPC,
-- with real user identity verified at Auth and active VENUEOS lead checked under a lock.
create or replace function public.nodefora_venueos_release_admin(p_actor uuid,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_key jsonb; v_rows jsonb; v_version text; v_row nodefora_private.venueos_releases%rowtype;
begin
 perform 1 from public.nodefora_projects where slug='venueos' for share;
 if p_actor is null or not exists(select 1 from public.nodefora_projects p join public.nodefora_members m on m.user_id=p_actor
 where p.slug='venueos' and p.archived_at is null and m.active and (p.lead_id=p_actor or p_actor=any(p.co_lead_ids))) then
 raise exception 'Only active VENUEOS project leads may manage updates' using errcode='42501'; end if;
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
 update nodefora_private.venueos_releases set state='published',published_at=now() where version=v_version;
 else
 if v_row.state not in ('draft','published') then raise exception 'Already withdrawn'; end if;
 update nodefora_private.venueos_releases set state='withdrawn',withdrawn_at=now(),withdrawn_by=p_actor where version=v_version;
 end if;
 elsif p_action<>'list' then raise exception 'Unknown action'; end if;
 select to_jsonb(k) into v_key from nodefora_private.venueos_release_key k;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) into v_rows from nodefora_private.venueos_releases r;
 return jsonb_build_object('key',v_key,'releases',v_rows);
end $$;
create or replace function public.nodefora_venueos_release_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('schema',1,'product','VENUEOS','releases',coalesce(jsonb_agg(jsonb_build_object('manifest',r.manifest,'signature',r.signature) order by r.version_order desc),'[]'::jsonb))
 from (select manifest,signature, string_to_array(version,'.')::int[] version_order from nodefora_private.venueos_releases where state='published' order by version_order desc limit 20) r
$$;
revoke all on function public.nodefora_venueos_release_admin(uuid,text,jsonb),public.nodefora_venueos_release_feed() from public,anon,authenticated;
grant execute on function public.nodefora_venueos_release_admin(uuid,text,jsonb),public.nodefora_venueos_release_feed() to service_role;
