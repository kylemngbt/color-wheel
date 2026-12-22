-- Run once in a fresh Supabase project with anonymous sign-ins enabled.
-- After installation run SELECT * FROM private.create_party(); in SQL Editor.
-- Share the token through the app's invite URL. Only its hash is retained.
begin;
create schema if not exists private;

create table private.parties (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea unique not null,
  revision bigint not null default 0
);
create table private.members (
  party_id uuid references private.parties,
  user_id uuid not null,
  primary key (party_id,user_id)
);
create table private.turns (
  party_id uuid not null,
  id uuid default gen_random_uuid(),
  user_id uuid not null,
  started_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  primary key (party_id,id),
  foreign key (party_id,user_id) references private.members
);
create unique index one_active on private.turns(party_id,user_id) where ended_at is null;
create type private.shade as enum ('Red','Orange','Yellow','Green','Blue','Violet','Pink');
create table private.slots (
  party_id uuid references private.parties,
  color private.shade,
  turn_id uuid unique,
  held_until timestamptz,
  display_name text check (length(display_name) between 1 and 24 and display_name !~ '[[:cntrl:]]'),
  claimed_at timestamptz,
  primary key (party_id,color),
  foreign key (party_id,turn_id) references private.turns,
  check (
    (turn_id is null and held_until is null and display_name is null and claimed_at is null)
    or (turn_id is not null and held_until is not null and display_name is null and claimed_at is null)
    or (turn_id is not null and held_until is null and display_name is not null and claimed_at is not null)
  )
);
alter table private.parties enable row level security;
alter table private.members enable row level security;
alter table private.turns enable row level security;
alter table private.slots enable row level security;

create function private.create_party() returns table(party_id uuid,token text)
language plpgsql set search_path = '' as $$
begin
  token := gen_random_uuid()::text || gen_random_uuid()::text;
  insert into private.parties(token_hash) values (sha256(convert_to(token,'UTF8')))
  returning id into party_id;
  insert into private.slots(party_id,color)
    select party_id, unnest(enum_range(null::private.shade));
  return next;
end $$;

create function public.join_party(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  select id into pid from private.parties where token_hash=sha256(convert_to(p_token,'UTF8'));
  if pid is null or auth.uid() is null then raise exception 'Invalid invitation'; end if;
  insert into private.members values(pid,auth.uid()) on conflict do nothing;
  return pid;
end $$;

create function private.can_listen(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select from private.members
    where user_id=auth.uid() and 'party:' || party_id::text=topic)
$$;
create policy wheel_receive on realtime.messages for select to authenticated
  using (extension='broadcast' and private.can_listen((select realtime.topic())));

create function private.changed() returns trigger language plpgsql set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('revision',new.revision),'changed','party:' || new.id::text,true);
  return new;
end $$;
create trigger notify_change after update of revision on private.parties
  for each row execute function private.changed();

-- Serialize the decisions only. A snapshot never needs the write lock.
create function private.board(pid uuid, action text, tid uuid default null, label text default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  actor uuid := auth.uid();
  stamp timestamptz;
  mine uuid;
  picked private.shade;
  dirty boolean := false;
begin
  if not exists(select from private.members where party_id=pid and user_id=actor)
    then raise exception 'Join the party first'; end if;
  if action <> 'read' then
    perform from private.parties where id=pid for update;
  end if;
  stamp := clock_timestamp();
  if action <> 'read' then
    with expired as (
      update private.slots set held_until=null, turn_id=null
      where party_id=pid and held_until<=stamp
      returning color
    ) select exists(select from expired) into dirty;
    if dirty then
      update private.turns t set ended_at=stamp
        where t.party_id=pid and ended_at is null
          and not exists(select from private.slots s where s.party_id=pid and s.turn_id=t.id);
    end if;

    select id into mine from private.turns
      where party_id=pid and user_id=actor and ended_at is null;
    if action='spin' and mine is null then
      select color into picked from private.slots
        where party_id=pid and turn_id is null order by random() limit 1;
      if found then
        insert into private.turns(party_id,user_id) values(pid,actor) returning id into mine;
        update private.slots set turn_id=mine, held_until=stamp + interval '120 seconds'
          where party_id=pid and color=picked;
        dirty := true;
      end if;
    elsif action='claim' and mine=tid then
      update private.slots set held_until=null,claimed_at=stamp,
        display_name=regexp_replace(label,'^[[:space:]]+|[[:space:]]+$','','g')
        where party_id=pid and turn_id=mine and held_until>stamp;
      dirty := found or dirty;
    elsif action='handoff' and mine=tid then
      update private.turns set ended_at=stamp where party_id=pid and id=mine
        and exists(select from private.slots where party_id=pid and turn_id=mine and claimed_at is not null);
      dirty := found or dirty;
    end if;
    if dirty then
      update private.parties set revision=revision+1 where id=pid;
    end if;
  end if;

  return (
    select jsonb_build_object(
      'revision',p.revision,'now',floor(extract(epoch from stamp)*1000),
      'turn',m.turn_id,'color',m.color,
      'slots',(select jsonb_agg(jsonb_build_object(
        'color',s.color,'name',s.display_name,
        'until',case when s.held_until>stamp then floor(extract(epoch from s.held_until)*1000) end
      ) order by s.color) from private.slots s where s.party_id=pid))
    from private.parties p left join lateral (
      select s.turn_id,s.color from private.slots s join private.turns t
      on t.party_id=s.party_id and t.id=s.turn_id
      where s.party_id=pid and t.user_id=actor and t.ended_at is null
        and (s.claimed_at is not null or s.held_until>stamp)
    ) m on true where p.id=pid
  );
end $$;

create function public.snapshot(p_party uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select private.board(p_party,'read')
$$;
create function public.spin(p_party uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select private.board(p_party,'spin')
$$;
create function public.claim(p_party uuid,p_turn uuid,p_name text) returns jsonb
language sql security definer set search_path = '' as $$
  select private.board(p_party,'claim',p_turn,p_name)
$$;
create function public.handoff(p_party uuid,p_turn uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select private.board(p_party,'handoff',p_turn)
$$;

revoke all on function private.create_party(), private.can_listen(text),
  private.changed(), private.board(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function private.can_listen(text) to authenticated;
revoke all on function public.join_party(text), public.snapshot(uuid), public.spin(uuid),
  public.claim(uuid,uuid,text), public.handoff(uuid,uuid) from public,anon;
grant execute on function public.join_party(text), public.snapshot(uuid), public.spin(uuid),
  public.claim(uuid,uuid,text), public.handoff(uuid,uuid) to authenticated;
commit;
