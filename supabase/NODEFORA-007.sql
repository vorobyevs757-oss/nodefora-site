-- NODEFORA-007: дата выпуска и удаление патчнотов.
-- Требуются миграции 001–006. Существующие записи не меняются.
begin;

grant insert (published_at) on public.nodefora_patch_notes to authenticated;

-- Только активный ведущий соответствующего незакрытого проекта.
-- Без прямых прав UPDATE/DELETE на таблицу: сервер проверяет
-- права при каждом вызове, в том числе вне интерфейса.
create or replace function public.nodefora_set_patch_date(p_id uuid, p_date date)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if p_date is null or p_date < date '0001-01-01' or p_date > date '9999-12-31' then
    raise exception 'Укажите корректную дату выпуска' using errcode = '22007';
  end if;
  update public.nodefora_patch_notes n
  set published_at = p_date::timestamp at time zone 'UTC'
  where n.id = p_id
    and nodefora_private.member_role() is not null
    and exists (
      select 1 from public.nodefora_projects p
      where p.slug = n.project_slug
        and p.lead_id = auth.uid()
        and p.archived_at is null
    );
  if not found then
    raise exception 'Изменить дату патчнота может только ведущий проекта' using errcode = '42501';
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
        and p.lead_id = auth.uid()
        and p.archived_at is null
    );
  if not found then
    raise exception 'Удалить патчнот может только ведущий проекта' using errcode = '42501';
  end if;
end;
$fn$;

revoke all on function public.nodefora_set_patch_date(uuid,date) from public,anon,authenticated;
revoke all on function public.nodefora_delete_patch_note(uuid) from public,anon,authenticated;
grant execute on function public.nodefora_set_patch_date(uuid,date) to authenticated;
grant execute on function public.nodefora_delete_patch_note(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
