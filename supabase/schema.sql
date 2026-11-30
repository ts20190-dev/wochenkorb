begin;
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100)
);
create table public.members (
  household_id uuid not null references public.households on delete cascade,
  user_id uuid primary key references auth.users on delete cascade
);
create table public.invites (
  code uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  expires_at timestamptz not null default now() + interval '2 days'
);
create table public.entries (
  household_id uuid not null references public.households on delete cascade,
  kind text not null check (kind in ('list','pantry','purchase','plan','daycare','rating','settings','question')),
  id text not null check (length(id) between 1 and 200),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 16000),
  actor text not null,
  updated_at timestamptz not null,
  primary key (household_id,kind,id)
);
create table public.offers (
  id text primary key,
  store text not null check (store in ('Aldi','Lidl','Edeka')),
  name text not null,
  unit text not null check (unit in ('g','ml','Stk')),
  size numeric not null check (size > 0),
  price numeric not null check (price >= 0),
  start date not null,
  "end" date not null check ("end" >= start),
  region text not null,
  "shelfDays" integer check ("shelfDays" > 0),
  source text not null
);
alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.entries enable row level security;
alter table public.offers enable row level security;
revoke all on public.households, public.members, public.invites, public.entries, public.offers from anon, authenticated;
grant select on public.members,public.entries to authenticated;
grant select on public.offers to anon,authenticated;
grant select, insert, update on public.offers to service_role;
create policy self_member on public.members for select to authenticated using (user_id=auth.uid());
create policy family_read on public.entries for select to authenticated using (
  exists(select 1 from public.members m where m.household_id=entries.household_id and m.user_id=auth.uid())
);
create policy offers_read on public.offers for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.entries;

create function public.enter_household(p_name text,p_code uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare member_id uuid := auth.uid(); target uuid;
begin
  if member_id is null then raise exception 'Anmeldung erforderlich'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(member_id::text,0));
  if exists(select 1 from public.members where user_id=member_id) then raise exception 'Du bist bereits in einer Familie'; end if;
  if p_code is null then
    insert into public.households(name) values(trim(p_name)) returning id into target;
  else
    delete from public.invites where code=p_code and expires_at>now() returning household_id into target;
    if target is null then raise exception 'Einladung ist ungültig oder abgelaufen'; end if;
  end if;
  insert into public.members values(target,member_id);
  return target;
end $$;
create function public.invite_member(p_household uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not exists(select 1 from public.members where household_id=p_household and user_id=auth.uid()) then
    raise exception 'Kein Zugriff';
  end if;
  delete from public.invites where household_id=p_household and expires_at<=now();
  insert into public.invites(household_id) values(p_household) returning code into result;
  return result;
end $$;
create function public.write_entry(p_household uuid,p_kind text,p_id text,p_payload jsonb,p_at timestamptz)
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
revoke execute on function public.enter_household(text,uuid), public.invite_member(uuid), public.write_entry(uuid,text,text,jsonb,timestamptz) from public,anon;
grant execute on function public.enter_household(text,uuid), public.invite_member(uuid), public.write_entry(uuid,text,text,jsonb,timestamptz) to authenticated;
commit;
