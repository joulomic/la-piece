create extension if not exists pgcrypto;

create table if not exists public.la_piece_players (
  id uuid primary key default gen_random_uuid(),
  pseudo text not null,
  pseudo_key text not null unique,
  salt text not null,
  hash text not null,
  token text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.la_piece_invites (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.la_piece_players(id) on delete cascade,
  to_id uuid not null references public.la_piece_players(id) on delete cascade,
  status text not null default 'pending'
);

create table if not exists public.la_piece_friends (
  pair text primary key,
  a uuid not null references public.la_piece_players(id) on delete cascade,
  b uuid not null references public.la_piece_players(id) on delete cascade
);

alter table public.la_piece_players enable row level security;
alter table public.la_piece_invites enable row level security;
alter table public.la_piece_friends enable row level security;

revoke all on public.la_piece_players from anon, authenticated;
revoke all on public.la_piece_invites from anon, authenticated;
revoke all on public.la_piece_friends from anon, authenticated;
create or replace function public.la_piece_player(p_token text)
returns public.la_piece_players
language sql
security definer
set search_path = public
as $$
  select * from public.la_piece_players where token = p_token and p_token is not null and p_token <> '' limit 1;
$$;

create or replace function public.la_piece_ping()
returns json
language sql
security definer
set search_path = public
as $$
  select json_build_object('ok', true);
$$;

create or replace function public.la_piece_register(p_pseudo text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  clean text := btrim(coalesce(p_pseudo, ''));
  new_token text;
  new_id uuid;
begin
  if clean !~ '^[A-Za-z0-9_]{3,16}$' then
    return json_build_object('error', 'Le pseudo doit avoir 3 à 16 lettres, chiffres ou _.', 'status', 400);
  end if;
  if p_password is null or length(p_password) < 4 or length(p_password) > 40 then
    return json_build_object('error', 'Le mot secret doit avoir au moins 4 caractères.', 'status', 400);
  end if;
  if exists (select 1 from public.la_piece_players where pseudo_key = lower(clean)) then
    return json_build_object('error', 'Ce pseudo est déjà pris.', 'status', 409);
  end if;
  new_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.la_piece_players (pseudo, pseudo_key, salt, hash, token)
  values (clean, lower(clean), 'bf', extensions.crypt(p_password, extensions.gen_salt('bf')), new_token)
  returning id into new_id;
  return json_build_object('token', new_token, 'player', json_build_object('id', new_id, 'pseudo', clean));
exception
  when unique_violation then
    return json_build_object('error', 'Ce pseudo est déjà pris.', 'status', 409);
end;
$$;

create or replace function public.la_piece_login(p_pseudo text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  found public.la_piece_players;
  new_token text;
begin
  select * into found from public.la_piece_players where pseudo_key = lower(btrim(coalesce(p_pseudo, '')));
  if found.id is null or found.hash <> extensions.crypt(coalesce(p_password, ''), found.hash) then
    return json_build_object('error', 'Pseudo ou mot secret incorrect.', 'status', 401);
  end if;
  new_token := encode(extensions.gen_random_bytes(24), 'hex');
  update public.la_piece_players set token = new_token where id = found.id;
  return json_build_object('token', new_token, 'player', json_build_object('id', found.id, 'pseudo', found.pseudo));
end;
$$;

create or replace function public.la_piece_me(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  return json_build_object('player', json_build_object('id', me.id, 'pseudo', me.pseudo));
end;
$$;

create or replace function public.la_piece_social(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  return json_build_object(
    'incoming', coalesce((
      select json_agg(json_build_object('id', i.id, 'pseudo', p.pseudo))
      from public.la_piece_invites i
      join public.la_piece_players p on p.id = i.from_id
      where i.to_id = me.id and i.status = 'pending'
    ), '[]'::json),
    'outgoing', coalesce((
      select json_agg(json_build_object('id', i.id, 'pseudo', p.pseudo))
      from public.la_piece_invites i
      join public.la_piece_players p on p.id = i.to_id
      where i.from_id = me.id and i.status = 'pending'
    ), '[]'::json),
    'friends', coalesce((
      select json_agg(json_build_object('id', p.id, 'pseudo', p.pseudo))
      from public.la_piece_friends f
      join public.la_piece_players p on p.id = case when f.a = me.id then f.b else f.a end
      where f.a = me.id or f.b = me.id
    ), '[]'::json)
  );
end;
$$;

create or replace function public.la_piece_invite(p_token text, p_pseudo text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  target public.la_piece_players;
  pair text;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  select * into target from public.la_piece_players where pseudo_key = lower(btrim(coalesce(p_pseudo, '')));
  if target.id is null then
    return json_build_object('error', 'Ce pseudo n’existe pas.', 'status', 404);
  end if;
  if target.id = me.id then
    return json_build_object('error', 'Tu ne peux pas t’inviter toi-même.', 'status', 400);
  end if;
  pair := least(me.id::text, target.id::text) || ':' || greatest(me.id::text, target.id::text);
  if exists (select 1 from public.la_piece_friends where la_piece_friends.pair = pair) then
    return json_build_object('error', 'Vous êtes déjà amis.', 'status', 409);
  end if;
  if exists (
    select 1 from public.la_piece_invites
    where status = 'pending'
      and ((from_id = me.id and to_id = target.id) or (from_id = target.id and to_id = me.id))
  ) then
    return json_build_object('error', 'Une invitation est déjà en cours.', 'status', 409);
  end if;
  insert into public.la_piece_invites (from_id, to_id, status) values (me.id, target.id, 'pending');
  return json_build_object('ok', true);
end;
$$;

create or replace function public.la_piece_answer(p_token text, p_id uuid, p_action text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  invite public.la_piece_invites;
  pair text;
  left_id uuid;
  right_id uuid;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  select * into invite from public.la_piece_invites where id = p_id;
  if invite.id is null or invite.to_id <> me.id or invite.status <> 'pending' then
    return json_build_object('error', 'Invitation introuvable.', 'status', 404);
  end if;
  if p_action = 'accept' then
    update public.la_piece_invites set status = 'accepted' where id = invite.id;
    if invite.from_id::text < invite.to_id::text then
      left_id := invite.from_id;
      right_id := invite.to_id;
    else
      left_id := invite.to_id;
      right_id := invite.from_id;
    end if;
    pair := left_id::text || ':' || right_id::text;
    insert into public.la_piece_friends (pair, a, b) values (pair, left_id, right_id)
    on conflict (pair) do nothing;
  elsif p_action = 'decline' then
    update public.la_piece_invites set status = 'declined' where id = invite.id;
  else
    return json_build_object('error', 'Demande impossible.', 'status', 400);
  end if;
  return json_build_object('ok', true);
end;
$$;

revoke all on function public.la_piece_player(text) from public, anon, authenticated;
revoke all on function public.la_piece_ping() from public;
revoke all on function public.la_piece_register(text, text) from public;
revoke all on function public.la_piece_login(text, text) from public;
revoke all on function public.la_piece_me(text) from public;
revoke all on function public.la_piece_social(text) from public;
revoke all on function public.la_piece_invite(text, text) from public;
revoke all on function public.la_piece_answer(text, uuid, text) from public;

grant execute on function public.la_piece_ping() to anon, authenticated;
grant execute on function public.la_piece_register(text, text) to anon, authenticated;
grant execute on function public.la_piece_login(text, text) to anon, authenticated;
grant execute on function public.la_piece_me(text) to anon, authenticated;
grant execute on function public.la_piece_social(text) to anon, authenticated;
grant execute on function public.la_piece_invite(text, text) to anon, authenticated;
grant execute on function public.la_piece_answer(text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
