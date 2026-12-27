-- All data stays behind a narrow, capability-authenticated RPC surface.
create schema sixpack_private;
revoke all on schema sixpack_private from public, anon, authenticated;

create table sixpack_private.rooms (
  code text primary key,
  tv_key bytea not null,
  topic uuid not null default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '12 hours',
  snapshot jsonb,
  version bigint not null default 0
);
create index sixpack_room_expiry on sixpack_private.rooms(expires_at);

create table sixpack_private.members (
  code text not null references sixpack_private.rooms on delete cascade,
  id text not null,
  player_key bytea not null,
  identity uuid not null default gen_random_uuid(),
  next_write timestamptz not null default '-infinity',
  private_packet jsonb,
  private_version bigint not null default 0,
  primary key (code, id),
  unique (code, player_key)
);

create table sixpack_private.inbox (
  sequence bigint generated always as identity primary key,
  code text not null references sixpack_private.rooms on delete cascade,
  nonce uuid not null,
  packet jsonb not null,
  unique (code, nonce)
);
create index sixpack_inbox_cursor on sixpack_private.inbox(code, sequence);

create table sixpack_private.organizers (
  key_hash bytea primary key check (octet_length(key_hash) = 32)
);

create table sixpack_private.catalog (
  id text primary key,
  card jsonb not null
);

alter table sixpack_private.rooms enable row level security;
alter table sixpack_private.members enable row level security;
alter table sixpack_private.inbox enable row level security;
alter table sixpack_private.organizers enable row level security;
alter table sixpack_private.catalog enable row level security;
revoke all on all tables in schema sixpack_private from public, anon, authenticated;

create function sixpack_private.sync_room(
  p_code text, p_token text, p_tv boolean, p_after bigint,
  p_version bigint, p_private_version bigint, p_nonce uuid, p_message jsonb, p_organizer text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  room sixpack_private.rooms%rowtype;
  member sixpack_private.members%rowtype;
  key_hash bytea;
  message_type text := p_message ->> 'type';
  player_id text := p_message ->> 'id';
  packets jsonb;
  changed boolean := false;
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{4,12}$'
    or p_token is null or p_token !~ '^[A-Za-z0-9_-]{22,128}$'
    or p_tv is null or p_after is null or p_after < 0
    or p_version is null or p_private_version is null then
    raise exception 'Ungültige Raumdaten' using errcode = '22023';
  end if;
  if p_message is not null and (jsonb_typeof(p_message) is distinct from 'object'
    or octet_length(p_message::text) > 131072 or p_nonce is null) then
    raise exception 'Ungültige Nachricht' using errcode = '22023';
  end if;
  key_hash := sha256(convert_to(p_token, 'UTF8'));

  select * into room from sixpack_private.rooms where code = p_code;
  if not found or room.expires_at <= now() then
    if not p_tv then
      raise exception 'Raum nicht gefunden oder abgelaufen' using errcode = 'P0002';
    end if;
    if p_organizer is null or p_organizer !~ '^[A-Fa-f0-9]{64}$' or
      not exists (
        select 1 from sixpack_private.organizers organizer
          where organizer.key_hash = sha256(convert_to(p_organizer, 'UTF8'))
      ) then
      raise exception 'Zum Erstellen des Raums ist der Veranstalterschlüssel nötig' using errcode = '42501';
    end if;
    delete from sixpack_private.rooms where expires_at <= now();
    insert into sixpack_private.rooms(code, tv_key) values(p_code, key_hash)
      on conflict (code) do nothing;
    select * into room from sixpack_private.rooms where code = p_code;
  end if;
  if p_tv and room.tv_key <> key_hash then
    raise exception 'Raumcode bereits vergeben' using errcode = '42501';
  end if;

  if p_message is not null then
    -- Serializing room writes keeps per-room inbox cursors in commit order.
    select * into room from sixpack_private.rooms where code = p_code for update;
    if p_tv then
      if message_type = 'state' and jsonb_typeof(p_message -> 'state') = 'object' then
        update sixpack_private.rooms
          set snapshot = p_message - 'token', version = version + 1
          where code = p_code returning * into room;
        changed := true;
      elsif message_type = 'private' then
        update sixpack_private.members
          set private_packet = p_message - 'token', private_version = private_version + 1
          where code = p_code and id = player_id;
        changed := found;
      else
        raise exception 'Ungültige TV-Nachricht' using errcode = '22023';
      end if;
    else
      if message_type is null or message_type not in ('hello', 'action')
        or player_id is null or player_id !~ '^[A-Za-z0-9_-]{1,128}$' then
        raise exception 'Ungültige Spieler-Nachricht' using errcode = '22023';
      end if;
      select * into member from sixpack_private.members
        where code = p_code and player_key = key_hash;
      if not found then
        if message_type <> 'hello' then
          raise exception 'Spieler muss zuerst beitreten' using errcode = '42501';
        end if;
        if exists (select 1 from sixpack_private.members where code = p_code and id = player_id) then
          raise exception 'Diese Spielerkennung ist bereits vergeben' using errcode = '42501';
        end if;
        if (select count(*) from sixpack_private.members where code = p_code) >= 12 then
          raise exception 'Der Raum ist voll' using errcode = '22023';
        end if;
        insert into sixpack_private.members(code, id, player_key) values(p_code, player_id, key_hash)
          returning * into member;
      elsif member.id <> player_id then
        raise exception 'Spielerkennung passt nicht zum Gerät' using errcode = '42501';
      end if;

      -- Networking retries are idempotent and only the TV sees the action payload.
      if not exists (select 1 from sixpack_private.inbox where code = p_code and nonce = p_nonce) then
        if member.next_write > clock_timestamp() then
          raise exception 'Bitte einen Moment warten' using errcode = 'P0001';
        end if;
        update sixpack_private.members set next_write = clock_timestamp() + interval '100 milliseconds'
          where code = p_code and id = member.id;
        insert into sixpack_private.inbox(code, nonce, packet)
          values(p_code, p_nonce, (p_message - 'token') || jsonb_build_object('token', member.identity));
        changed := true;
      end if;
    end if;
  end if;

  if changed and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send('{}'::jsonb, 'dirty', 'sx-' || room.topic, false);
  end if;

  if p_tv then
    select coalesce(jsonb_agg(jsonb_build_object('sequence', sequence, 'packet', packet) order by sequence), '[]'::jsonb)
      into packets
      from (
        select sequence, packet from sixpack_private.inbox
        where code = p_code and sequence > p_after order by sequence limit 80
      ) pending;
    return jsonb_build_object('topic', 'sx-' || room.topic, 'events', packets);
  end if;

  select * into member from sixpack_private.members where code = p_code and player_key = key_hash;
  return jsonb_build_object(
    'topic', 'sx-' || room.topic,
    'version', room.version,
    'snapshot', case when room.version <> p_version then room.snapshot end,
    'privateVersion', coalesce(member.private_version, 0),
    'privatePacket', case when member.private_version <> p_private_version then member.private_packet end
  );
end;
$$;

create function sixpack_private.tv_catalog(p_code text, p_token text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  result jsonb;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22,128}$' or
    not exists (
      select 1 from sixpack_private.rooms where code = p_code
        and tv_key = sha256(convert_to(p_token, 'UTF8')) and expires_at > now()
    ) then
    raise exception 'TV-Zugang fehlt' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(card order by id), '[]'::jsonb) into result from sixpack_private.catalog;
  return result;
end;
$$;

create function public.sixpack_sync(
  p_code text, p_token text, p_tv boolean, p_after bigint,
  p_version bigint, p_private_version bigint, p_nonce uuid, p_message jsonb, p_organizer text
) returns jsonb language sql security invoker set search_path = ''
as $$
  select sixpack_private.sync_room(p_code, p_token, p_tv, p_after, p_version, p_private_version, p_nonce, p_message, p_organizer)
$$;

create function public.sixpack_catalog(p_code text, p_token text)
returns jsonb language sql security invoker set search_path = ''
as $$
  select sixpack_private.tv_catalog(p_code, p_token)
$$;

revoke all on function sixpack_private.sync_room(text,text,boolean,bigint,bigint,bigint,uuid,jsonb,text) from public;
revoke all on function sixpack_private.tv_catalog(text,text) from public;
revoke all on function public.sixpack_sync(text,text,boolean,bigint,bigint,bigint,uuid,jsonb,text) from public;
revoke all on function public.sixpack_catalog(text,text) from public;
grant usage on schema sixpack_private to anon, authenticated;
grant execute on function sixpack_private.sync_room(text,text,boolean,bigint,bigint,bigint,uuid,jsonb,text) to anon, authenticated;
grant execute on function sixpack_private.tv_catalog(text,text) to anon, authenticated;
grant execute on function public.sixpack_sync(text,text,boolean,bigint,bigint,bigint,uuid,jsonb,text) to anon, authenticated;
grant execute on function public.sixpack_catalog(text,text) to anon, authenticated;
