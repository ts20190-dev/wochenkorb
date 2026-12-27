-- Authorize a TV from a second device using only a commitment to the TV token.
create function sixpack_private.activate_tv(p_code text, p_tv_hash text, p_organizer text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  target_key bytea;
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{4,12}$'
    or p_tv_hash is null or p_tv_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Der Freischaltlink ist ungültig. Scanne den QR-Code am Fernseher erneut.' using errcode = '22023';
  end if;
  if p_organizer is null or p_organizer !~ '^[a-f0-9]{64}$'
    or not exists (
      select 1 from sixpack_private.organizers
      where key_hash = sha256(convert_to(p_organizer, 'UTF8'))
    ) then
    raise exception 'Der Veranstalterschlüssel ist ungültig.' using errcode = '42501';
  end if;

  target_key := decode(p_tv_hash, 'hex');
  delete from sixpack_private.rooms where expires_at <= now();
  insert into sixpack_private.rooms(code, tv_key) values(p_code, target_key)
    on conflict (code) do nothing;
  if not exists (
    select 1 from sixpack_private.rooms where code = p_code and tv_key = target_key and expires_at > now()
  ) then
    raise exception 'Dieser Raumcode ist bereits vergeben. Öffne am Fernseher einen neuen Raum.' using errcode = '42501';
  end if;
  return true;
end;
$$;

create function public.sixpack_activate_tv(p_code text, p_tv_hash text, p_organizer text)
returns boolean language sql security invoker set search_path = ''
as $$
  select sixpack_private.activate_tv(p_code, p_tv_hash, p_organizer)
$$;

revoke all on function sixpack_private.activate_tv(text,text,text) from public;
revoke all on function public.sixpack_activate_tv(text,text,text) from public;
grant execute on function sixpack_private.activate_tv(text,text,text) to anon, authenticated;
grant execute on function public.sixpack_activate_tv(text,text,text) to anon, authenticated;
