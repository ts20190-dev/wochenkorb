-- Run with psql -v ON_ERROR_STOP=1 -f supabase/tests/permissions.sql
-- The transaction rolls test data back even on success.
begin;
insert into sixpack_private.catalog(id, card)
values ('permission-test', '{"id":"permission-test","answer":"hidden"}');
insert into sixpack_private.organizers(key_hash)
values (sha256(convert_to(repeat('e', 64), 'UTF8'))) on conflict do nothing;
set local role anon;

do $$
declare
  room text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  tv text := gen_random_uuid()::text;
  player text := gen_random_uuid()::text;
  outsider text := gen_random_uuid()::text;
  nonce uuid := gen_random_uuid();
  result jsonb;
  initial_message jsonb := '{"type":"hello","id":"player"}';
begin
  begin
    perform public.sixpack_sync(room, tv, true, 0, -1, -1, null, null, repeat('a', 64));
    raise exception 'TV-Raum konnte mit ungültigem Schlüssel erstellt werden';
  exception when insufficient_privilege then
    null;
  end;
  perform public.sixpack_sync(room, tv, true, 0, -1, -1, gen_random_uuid(),
    '{"type":"state","state":{"phase":"play","prompt":"Wie lautet die Antwort?"}}', repeat('e', 64));
  perform public.sixpack_sync(room, player, false, 0, -1, -1, nonce, initial_message, null);
  perform public.sixpack_sync(room, player, false, 0, -1, -1, nonce, initial_message, null);
  perform public.sixpack_sync(room, tv, true, 0, -1, -1, gen_random_uuid(),
    '{"type":"private","id":"player","word":"Geheimwort"}', null);

  result := public.sixpack_sync(room, tv, true, 0, -1, -1, null, null, null);
  if jsonb_array_length(result -> 'events') <> 1 then
    raise exception 'Ein Spielzug wurde mehrfach zugestellt';
  end if;
  if result #>> '{events,0,packet,token}' = player then
    raise exception 'Spieler-Zugangstoken offengelegt';
  end if;

  result := public.sixpack_sync(room, player, false, 0, -1, -1, null, null, null);
  if result #>> '{privatePacket,word}' is distinct from 'Geheimwort' then
    raise exception 'Empfänger hat seine private Nachricht nicht erhalten';
  end if;
  result := public.sixpack_sync(room, outsider, false, 0, -1, -1, null, null, null);
  if result #>> '{snapshot,state,phase}' is distinct from 'play' then
    raise exception 'Der öffentliche Raumzustand fehlt';
  end if;
  if result ? 'events' or result ->> 'privatePacket' is not null then
    raise exception 'Eine fremde Nachricht wurde offengelegt';
  end if;
  if public.sixpack_catalog(room, tv) @> '[{"id":"permission-test","answer":"hidden"}]' is not true then
    raise exception 'Der TV kann die privaten Karten nicht laden';
  end if;

  begin
    perform * from sixpack_private.catalog;
    raise exception 'Privater Katalog direkt lesbar';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.sixpack_catalog(room, outsider);
    raise exception 'Privater Katalog mit fremdem Token lesbar';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.sixpack_sync(room, outsider, true, 0, -1, -1, null, null, null);
    raise exception 'Fremder Controller hat TV-Zugriff erlangt';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.sixpack_sync(room, outsider, false, 0, -1, -1, gen_random_uuid(), initial_message, null);
    raise exception 'Spielerkennung konnte übernommen werden';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
rollback;
