begin;
insert into sixpack_private.organizers(key_hash)
values (sha256(convert_to(repeat('e', 64), 'UTF8'))) on conflict do nothing;
set local role anon;

do $$
declare
  room text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  tv text := gen_random_uuid()::text;
  fingerprint text := encode(sha256(convert_to(tv, 'UTF8')), 'hex');
begin
  begin
    perform public.sixpack_activate_tv(room, fingerprint, repeat('a',64));
    raise exception 'Falscher Veranstalterschlüssel wurde akzeptiert';
  exception when insufficient_privilege then
    null;
  end;
  perform public.sixpack_activate_tv(room, fingerprint, repeat('e',64));
  perform public.sixpack_activate_tv(room, fingerprint, repeat('e',64));
  begin
    perform public.sixpack_activate_tv(room, repeat('8',64), repeat('e',64));
    raise exception 'Vorhandener TV-Zugang wurde übernommen';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.sixpack_catalog(room, fingerprint);
    raise exception 'Der QR-Code hat Zugriff auf den privaten Katalog gewährt';
  exception when insufficient_privilege then
    null;
  end;
  perform public.sixpack_sync(room,tv,true,0,-1,-1,null,null,null);
  perform public.sixpack_catalog(room,tv);
end;
$$;
rollback;
