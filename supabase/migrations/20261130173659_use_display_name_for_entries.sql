create or replace function public.write_entry(p_household uuid,p_kind text,p_id text,p_payload jsonb,p_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result public.entries;
  stamp timestamptz;
  writer uuid := auth.uid();
  display_name text;
begin
  if not exists(select 1 from public.members where household_id=p_household and user_id=writer) then
    raise exception 'Kein Zugriff';
  end if;
  select case when jsonb_typeof(u.raw_user_meta_data->'display_name')='string'
    then nullif(left(btrim(regexp_replace(u.raw_user_meta_data->>'display_name','[[:space:]]+',' ','g')),60),'')
  end into display_name
  from auth.users u where u.id=writer;
  stamp := least(coalesce(p_at,now()),now());
  insert into public.entries as e(household_id,kind,id,payload,actor,updated_at)
  values(p_household,p_kind,p_id,p_payload,coalesce(display_name,auth.jwt()->>'email',writer::text),stamp)
  on conflict(household_id,kind,id) do update
    set payload=excluded.payload, actor=excluded.actor, updated_at=excluded.updated_at
    where e.updated_at < excluded.updated_at
  returning * into result;
  if result.id is null then
    select * into result from public.entries where household_id=p_household and kind=p_kind and id=p_id;
  end if;
  return to_jsonb(result);
end $$;
