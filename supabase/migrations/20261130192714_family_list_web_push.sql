create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

create schema wk_push;
revoke all on schema wk_push from public, anon, authenticated;
grant usage on schema wk_push to service_role;

create table wk_push.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.members(user_id) on delete cascade,
  endpoint text not null unique check (length(endpoint) between 20 and 2048),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_secret text not null check (auth_secret ~ '^[A-Za-z0-9_-]{22}$'),
  last_test_at timestamptz
);
create index wk_push_devices_user_idx on wk_push.devices(user_id);

create table wk_push.pending (
  device_id uuid primary key references wk_push.devices(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  queued_at timestamptz not null default now(),
  ready_at timestamptz not null default now() + interval '30 seconds',
  leased_until timestamptz not null default '-infinity'
);
create index wk_push_pending_household_idx on wk_push.pending(household_id);

create table wk_push.settings (
  singleton boolean primary key default true check (singleton),
  function_url text not null check (function_url ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/web-push$')
);

alter table wk_push.devices enable row level security;
alter table wk_push.pending enable row level security;
alter table wk_push.settings enable row level security;
revoke all on all tables in schema wk_push from public, anon, authenticated;
grant select, insert, update, delete on wk_push.devices, wk_push.pending to service_role;

create function wk_push.vapid(p_candidate jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pair jsonb;
begin
  select decrypted_secret::jsonb into pair
  from vault.decrypted_secrets where name='wk_web_push_vapid';
  if pair is not null then return pair; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('wk_web_push_vapid',0));
  select decrypted_secret::jsonb into pair
  from vault.decrypted_secrets where name='wk_web_push_vapid';
  if pair is not null then return pair; end if;
  if coalesce(p_candidate->>'publicKey','') !~ '^[A-Za-z0-9_-]{87}$'
    or coalesce(p_candidate->>'privateKey','') !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Invalid VAPID key pair';
  end if;
  perform vault.create_secret(p_candidate::text,'wk_web_push_vapid','Wochenkorb Web Push signing key');
  return p_candidate;
end $$;

create function wk_push.dispatch_allowed(p_token text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name='wk_web_push_dispatch' and decrypted_secret=p_token
  );
$$;

create function public.wk_push_vapid(p_candidate jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select wk_push.vapid(p_candidate);
$$;

create function public.wk_push_device(p_action text, p_user uuid, p_endpoint text, p_keys jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare device wk_push.devices;
begin
  if p_action='enable' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
    if (select count(*) from wk_push.devices where user_id=p_user)>=8
      and not exists(select 1 from wk_push.devices where user_id=p_user and endpoint=p_endpoint) then
      raise exception using message='device_limit', errcode='22023';
    end if;
    insert into wk_push.devices as d(user_id,endpoint,p256dh,auth_secret)
    values(p_user,p_endpoint,p_keys->>'p256dh',p_keys->>'auth')
    on conflict(endpoint) do update set p256dh=excluded.p256dh, auth_secret=excluded.auth_secret
    where d.user_id=excluded.user_id
    returning * into device;
    return jsonb_build_object('enabled',device.id is not null);
  elsif p_action='disable' then
    delete from wk_push.devices where user_id=p_user and endpoint=p_endpoint;
    return jsonb_build_object('enabled',false);
  elsif p_action='test' then
    update wk_push.devices set last_test_at=now()
    where user_id=p_user and endpoint=p_endpoint
      and (last_test_at is null or last_test_at<=now()-interval '30 seconds')
    returning * into device;
    return to_jsonb(device);
  end if;
  raise exception 'Unknown push action';
end $$;

create function public.wk_push_claim(p_token text)
returns setof jsonb language plpgsql security invoker set search_path='' as $$
begin
  if not wk_push.dispatch_allowed(p_token) then
    raise exception using message='Invalid dispatch token', errcode='42501';
  end if;
  return query
    with jobs as (
      select p.device_id
      from wk_push.pending p
      join wk_push.devices d on d.id=p.device_id
      join public.members m on m.user_id=d.user_id and m.household_id=p.household_id
      where p.ready_at<=now() and p.leased_until<=now() and p.queued_at>=now()-interval '10 minutes'
      order by p.ready_at limit 30 for update of p skip locked
    ), claimed as (
      update wk_push.pending p set leased_until=now()+interval '60 seconds'
      from jobs where p.device_id=jobs.device_id
      returning p.device_id,p.queued_at
    )
    select to_jsonb(d)||jsonb_build_object('queued_at',c.queued_at)
    from claimed c join wk_push.devices d on d.id=c.device_id;
end $$;

create function public.wk_push_finish(p_sent jsonb, p_expired uuid[])
returns void language sql security invoker set search_path='' as $$
  delete from wk_push.pending p using jsonb_to_recordset(p_sent) as a(id uuid, queued_at timestamptz)
  where p.device_id=a.id and p.queued_at=a.queued_at;
  delete from wk_push.devices where id=any(p_expired);
$$;

create function wk_push.queue_list_item()
returns trigger language plpgsql security invoker set search_path='' as $$
declare writer uuid := auth.uid();
begin
  if writer is null or new.kind<>'list'
    or coalesce(new.payload->>'groupId','')<>''
    or coalesce(new.payload->>'planKey','')<>''
    or coalesce(new.payload->>'done','false')<>'false'
    or coalesce(new.payload->>'deleted','false')<>'false'
    or nullif(btrim(new.payload->>'name'),'') is null then
    return new;
  end if;
  insert into wk_push.pending(device_id,household_id)
  select d.id,new.household_id
  from public.members m join wk_push.devices d on d.user_id=m.user_id
  where m.household_id=new.household_id and m.user_id<>writer
  on conflict(device_id) do update set queued_at=excluded.queued_at, household_id=excluded.household_id;
  return new;
end $$;

create trigger wk_push_queue_new_list_item after insert on public.entries
for each row when (new.kind='list') execute function wk_push.queue_list_item();

create function wk_push.dispatch()
returns void language plpgsql security invoker set search_path='' as $$
declare target text;
begin
  delete from wk_push.pending where queued_at<now()-interval '10 minutes';
  if not exists(select 1 from wk_push.pending where ready_at<=now() and leased_until<=now()) then return; end if;
  select function_url into target from wk_push.settings where singleton;
  if target is null then return; end if;
  perform net.http_post(
    url:=target,
    headers:=jsonb_build_object('Content-Type','application/json','x-wk-push-token',
      (select decrypted_secret from vault.decrypted_secrets where name='wk_web_push_dispatch')),
    body:='{}'::jsonb,
    timeout_milliseconds:=15000
  );
end $$;

revoke all on all functions in schema wk_push from public, anon, authenticated;
grant execute on function wk_push.vapid(jsonb), wk_push.dispatch_allowed(text) to service_role;
revoke all on function public.wk_push_vapid(jsonb), public.wk_push_device(text,uuid,text,jsonb),
  public.wk_push_claim(text), public.wk_push_finish(jsonb,uuid[]) from public, anon, authenticated;
grant execute on function public.wk_push_vapid(jsonb), public.wk_push_device(text,uuid,text,jsonb),
  public.wk_push_claim(text), public.wk_push_finish(jsonb,uuid[]) to service_role;
grant select on public.members to service_role;

select cron.schedule('wk-web-push','* * * * *','select wk_push.dispatch()');
