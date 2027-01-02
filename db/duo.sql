create table if not exists public.la_piece_duo_invites (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.la_piece_players(id) on delete cascade,
  to_id uuid not null references public.la_piece_players(id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.la_piece_duo_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.la_piece_players(id) on delete cascade,
  guest_id uuid not null references public.la_piece_players(id) on delete cascade,
  status text not null default 'playing',
  level int not null default 1,
  levels jsonb not null,
  host_state jsonb not null,
  guest_state jsonb not null,
  host_left boolean not null default false,
  guest_left boolean not null default false,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.la_piece_duo_invites enable row level security;
alter table public.la_piece_duo_sessions enable row level security;
revoke all on public.la_piece_duo_invites from anon, authenticated;
revoke all on public.la_piece_duo_sessions from anon, authenticated;

create or replace function public.la_piece_duo_code()
returns text
language sql
as $$
  select lpad((1000 + floor(random() * 9000))::int::text, 4, '0');
$$;

create or replace function public.la_piece_duo_letters()
returns text
language plpgsql
as $$
declare
  letters text := '';
  i int;
begin
  for i in 1..4 loop
    letters := letters || chr(65 + floor(random() * 9)::int);
  end loop;
  return letters;
end;
$$;

create or replace function public.la_piece_duo_letter_code(p_letters text)
returns text
language sql
as $$
  select string_agg((ascii(substr(p_letters, i, 1)) - 64)::text, '' order by i)
  from generate_series(1, 4) as i;
$$;

create or replace function public.la_piece_duo_levels()
returns jsonb
language plpgsql
as $$
declare
  result jsonb := '[]'::jsonb;
  code_a text;
  code_b text;
  shown_a text;
  shown_b text;
  left_a int;
  right_a int;
  left_b int;
  right_b int;
begin
  code_a := public.la_piece_duo_code();
  code_b := public.la_piece_duo_code();
  result := result || jsonb_build_array(jsonb_build_object(
    'a', jsonb_build_object(
      'board', 'Ton livre a le code de ton ami. Le tien est dans son livre. Dites-vous les codes dans le chat.',
      'bookLetters', '',
      'bookText', code_b,
      'code', code_a
    ),
    'b', jsonb_build_object(
      'board', 'Ton livre a le code de ton ami. Le tien est dans son livre. Dites-vous les codes dans le chat.',
      'bookLetters', '',
      'bookText', code_a,
      'code', code_b
    )
  ));

  shown_a := public.la_piece_duo_letters();
  shown_b := public.la_piece_duo_letters();
  code_a := public.la_piece_duo_letter_code(shown_b);
  code_b := public.la_piece_duo_letter_code(shown_a);
  result := result || jsonb_build_array(jsonb_build_object(
    'a', jsonb_build_object(
      'board', 'Les lettres de ton livre sont pour ton ami. A=1, B=2, C=3. Dis-lui le code dans le chat.',
      'bookLetters', regexp_replace(shown_a, '(.)', '\1 ', 'g'),
      'bookText', '',
      'code', code_a
    ),
    'b', jsonb_build_object(
      'board', 'Les lettres de ton livre sont pour ton ami. A=1, B=2, C=3. Dis-lui le code dans le chat.',
      'bookLetters', regexp_replace(shown_b, '(.)', '\1 ', 'g'),
      'bookText', '',
      'code', code_b
    )
  ));

  shown_a := public.la_piece_duo_code();
  shown_b := public.la_piece_duo_code();
  code_a := reverse(shown_b);
  code_b := reverse(shown_a);
  result := result || jsonb_build_array(jsonb_build_object(
    'a', jsonb_build_object(
      'board', 'Le nombre de ton livre est pour ton ami. Il faut le lire à l’envers.',
      'bookLetters', '',
      'bookText', shown_a,
      'code', code_a
    ),
    'b', jsonb_build_object(
      'board', 'Le nombre de ton livre est pour ton ami. Il faut le lire à l’envers.',
      'bookLetters', '',
      'bookText', shown_b,
      'code', code_b
    )
  ));

  left_a := 12 + floor(random() * 30)::int;
  right_a := 11 + floor(random() * 28)::int;
  left_b := 12 + floor(random() * 30)::int;
  right_b := 11 + floor(random() * 28)::int;
  code_a := lpad((left_b + right_b)::text, 4, '0');
  code_b := lpad((left_a + right_a)::text, 4, '0');
  result := result || jsonb_build_array(jsonb_build_object(
    'a', jsonb_build_object(
      'board', 'L’addition de ton livre est pour ton ami. Ajoute des zéros si le résultat a moins de 4 chiffres.',
      'bookLetters', '',
      'bookText', left_a::text || ' + ' || right_a::text,
      'code', code_a
    ),
    'b', jsonb_build_object(
      'board', 'L’addition de ton livre est pour ton ami. Ajoute des zéros si le résultat a moins de 4 chiffres.',
      'bookLetters', '',
      'bookText', left_b::text || ' + ' || right_b::text,
      'code', code_b
    )
  ));

  return result;
end;
$$;

create or replace function public.la_piece_duo_fresh_state()
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'x', 240,
    'y', 250,
    'facing', 'up',
    'doorOpen', false,
    'seenAt', (extract(epoch from now()) * 1000)::bigint
  );
$$;

create or replace function public.la_piece_duo_active(p_player uuid)
returns public.la_piece_duo_sessions
language sql
as $$
  select *
  from public.la_piece_duo_sessions
  where (host_id = p_player and host_left = false)
     or (guest_id = p_player and guest_left = false)
  order by created_at desc
  limit 1;
$$;

create or replace function public.la_piece_duo_view(p_session public.la_piece_duo_sessions, p_me uuid)
returns json
language plpgsql
as $$
declare
  mine jsonb;
  friend jsonb;
  friend_id uuid;
  friend_name text;
  side text;
  puzzle jsonb;
  online boolean;
begin
  if p_session.host_id = p_me then
    side := 'a';
    mine := p_session.host_state;
    friend := p_session.guest_state;
    friend_id := p_session.guest_id;
  else
    side := 'b';
    mine := p_session.guest_state;
    friend := p_session.host_state;
    friend_id := p_session.host_id;
  end if;

  select pseudo into friend_name from public.la_piece_players where id = friend_id;
  puzzle := p_session.levels -> (p_session.level - 1) -> side;
  online := coalesce((friend ->> 'seenAt')::bigint, 0) > ((extract(epoch from now()) * 1000)::bigint - 12000);

  return json_build_object(
    'id', p_session.id,
    'status', p_session.status,
    'level', p_session.level,
    'friendPseudo', coalesce(friend_name, 'ami'),
    'friend', json_build_object(
      'x', coalesce((friend ->> 'x')::float, 240),
      'y', coalesce((friend ->> 'y')::float, 250),
      'facing', coalesce(friend ->> 'facing', 'up'),
      'doorOpen', coalesce((friend ->> 'doorOpen')::boolean, false),
      'online', online
    ),
    'doorOpen', coalesce((mine ->> 'doorOpen')::boolean, false),
    'puzzle', json_build_object(
      'board', puzzle ->> 'board',
      'bookLetters', coalesce(puzzle ->> 'bookLetters', ''),
      'bookText', coalesce(puzzle ->> 'bookText', '')
    ),
    'messages', coalesce((
      select json_agg(json_build_object(
        'id', msg ->> 'id',
        'pseudo', msg ->> 'pseudo',
        'text', msg ->> 'text',
        'mine', (msg ->> 'fromId') = p_me::text
      ) order by msg ->> 'at')
      from jsonb_array_elements(p_session.messages) msg
    ), '[]'::json),
    'waiting', coalesce((mine ->> 'doorOpen')::boolean, false)
      and not coalesce((friend ->> 'doorOpen')::boolean, false),
    'finished', p_session.status = 'done'
  );
end;
$$;

create or replace function public.la_piece_duo_status(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  session public.la_piece_duo_sessions;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;

  session := public.la_piece_duo_active(me.id);
  if session.id is not null then
    if session.host_id = me.id then
      update public.la_piece_duo_sessions
      set host_state = jsonb_set(host_state, '{seenAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint))
      where id = session.id
      returning * into session;
    else
      update public.la_piece_duo_sessions
      set guest_state = jsonb_set(guest_state, '{seenAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint))
      where id = session.id
      returning * into session;
    end if;
  end if;

  return json_build_object(
    'incoming', coalesce((
      select json_agg(json_build_object('id', i.id, 'pseudo', p.pseudo))
      from public.la_piece_duo_invites i
      join public.la_piece_players p on p.id = i.from_id
      where i.to_id = me.id and i.status = 'pending'
    ), '[]'::json),
    'outgoing', coalesce((
      select json_agg(json_build_object('id', i.id, 'pseudo', p.pseudo))
      from public.la_piece_duo_invites i
      join public.la_piece_players p on p.id = i.to_id
      where i.from_id = me.id and i.status = 'pending'
    ), '[]'::json),
    'session', case when session.id is null then null else public.la_piece_duo_view(session, me.id) end
  );
end;
$$;

create or replace function public.la_piece_duo_invite(p_token text, p_pseudo text)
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
    return json_build_object('error', 'Tu ne peux pas jouer avec toi-même.', 'status', 400);
  end if;
  pair := least(me.id::text, target.id::text) || ':' || greatest(me.id::text, target.id::text);
  if not exists (select 1 from public.la_piece_friends where la_piece_friends.pair = pair) then
    return json_build_object('error', 'Vous devez d’abord être amis.', 'status', 403);
  end if;
  if exists (
    select 1 from public.la_piece_duo_sessions
    where status = 'playing'
      and ((host_id = me.id and host_left = false) or (guest_id = me.id and guest_left = false)
        or (host_id = target.id and host_left = false) or (guest_id = target.id and guest_left = false))
  ) then
    return json_build_object('error', 'Une partie duo est déjà en cours.', 'status', 409);
  end if;
  if exists (
    select 1 from public.la_piece_duo_invites
    where status = 'pending'
      and ((from_id = me.id and to_id = target.id) or (from_id = target.id and to_id = me.id))
  ) then
    return json_build_object('error', 'Une invitation duo est déjà en cours.', 'status', 409);
  end if;
  insert into public.la_piece_duo_invites (from_id, to_id, status) values (me.id, target.id, 'pending');
  return public.la_piece_duo_status(p_token);
end;
$$;

create or replace function public.la_piece_duo_answer(p_token text, p_id uuid, p_action text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  invite public.la_piece_duo_invites;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  select * into invite from public.la_piece_duo_invites where id = p_id;
  if invite.id is null or invite.to_id <> me.id or invite.status <> 'pending' then
    return json_build_object('error', 'Invitation introuvable.', 'status', 404);
  end if;
  if p_action = 'decline' then
    update public.la_piece_duo_invites set status = 'declined' where id = invite.id;
    return public.la_piece_duo_status(p_token);
  end if;
  if p_action <> 'accept' then
    return json_build_object('error', 'Demande impossible.', 'status', 400);
  end if;
  if exists (
    select 1 from public.la_piece_duo_sessions
    where status = 'playing'
      and ((host_id = me.id and host_left = false) or (guest_id = me.id and guest_left = false)
        or (host_id = invite.from_id and host_left = false) or (guest_id = invite.from_id and guest_left = false))
  ) then
    return json_build_object('error', 'Une partie duo est déjà en cours.', 'status', 409);
  end if;
  update public.la_piece_duo_invites set status = 'accepted' where id = invite.id;
  insert into public.la_piece_duo_sessions (
    host_id, guest_id, status, level, levels, host_state, guest_state, messages
  ) values (
    invite.from_id,
    invite.to_id,
    'playing',
    1,
    public.la_piece_duo_levels(),
    public.la_piece_duo_fresh_state(),
    public.la_piece_duo_fresh_state(),
    '[]'::jsonb
  );
  return public.la_piece_duo_status(p_token);
end;
$$;

create or replace function public.la_piece_duo_sync(
  p_token text,
  p_x float,
  p_y float,
  p_facing text
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  session public.la_piece_duo_sessions;
  next_state jsonb;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  session := public.la_piece_duo_active(me.id);
  if session.id is null then
    return public.la_piece_duo_status(p_token);
  end if;

  next_state := jsonb_build_object(
    'x', greatest(40, least(440, coalesce(p_x, 240))),
    'y', greatest(40, least(380, coalesce(p_y, 250))),
    'facing', case when p_facing in ('up', 'down', 'left', 'right') then p_facing else 'up' end,
    'doorOpen', case
      when session.host_id = me.id then coalesce((session.host_state ->> 'doorOpen')::boolean, false)
      else coalesce((session.guest_state ->> 'doorOpen')::boolean, false)
    end,
    'seenAt', (extract(epoch from now()) * 1000)::bigint
  );

  if session.host_id = me.id then
    update public.la_piece_duo_sessions set host_state = next_state where id = session.id;
  else
    update public.la_piece_duo_sessions set guest_state = next_state where id = session.id;
  end if;
  return public.la_piece_duo_status(p_token);
end;
$$;

create or replace function public.la_piece_duo_chat(p_token text, p_text text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  session public.la_piece_duo_sessions;
  clean text;
  next_messages jsonb;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  session := public.la_piece_duo_active(me.id);
  if session.id is null then
    return json_build_object('error', 'Pas de partie duo.', 'status', 404);
  end if;
  clean := left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 80);
  if clean = '' then
    return json_build_object('error', 'Écris un message.', 'status', 400);
  end if;
  next_messages := p_session_messages(session.messages, me.id, me.pseudo, clean);
  update public.la_piece_duo_sessions set messages = next_messages where id = session.id;
  return public.la_piece_duo_status(p_token);
end;
$$;

create or replace function public.p_session_messages(p_messages jsonb, p_from uuid, p_pseudo text, p_text text)
returns jsonb
language plpgsql
as $$
declare
  next_messages jsonb;
begin
  next_messages := coalesce(p_messages, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'fromId', p_from::text,
    'pseudo', p_pseudo,
    'text', p_text,
    'at', (extract(epoch from now()) * 1000)::bigint
  ));
  if jsonb_array_length(next_messages) > 40 then
    next_messages := (
      select jsonb_agg(value)
      from (
        select value, ordinality
        from jsonb_array_elements(next_messages) with ordinality
        order by ordinality desc
        limit 40
      ) recent
      order by ordinality
    );
  end if;
  return next_messages;
end;
$$;

create or replace function public.la_piece_duo_submit(p_token text, p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  session public.la_piece_duo_sessions;
  side text;
  expected text;
  host_open boolean;
  guest_open boolean;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  session := public.la_piece_duo_active(me.id);
  if session.id is null then
    return json_build_object('error', 'Pas de partie duo.', 'status', 404);
  end if;
  side := case when session.host_id = me.id then 'a' else 'b' end;
  expected := session.levels -> (session.level - 1) -> side ->> 'code';
  if coalesce(p_code, '') <> expected then
    return json_build_object('correct', false, 'statusInfo', public.la_piece_duo_status(p_token));
  end if;

  if session.host_id = me.id then
    update public.la_piece_duo_sessions
    set host_state = jsonb_set(host_state, '{doorOpen}', 'true'::jsonb)
    where id = session.id
    returning * into session;
  else
    update public.la_piece_duo_sessions
    set guest_state = jsonb_set(guest_state, '{doorOpen}', 'true'::jsonb)
    where id = session.id
    returning * into session;
  end if;

  host_open := coalesce((session.host_state ->> 'doorOpen')::boolean, false);
  guest_open := coalesce((session.guest_state ->> 'doorOpen')::boolean, false);
  if host_open and guest_open then
    if session.level >= 4 then
      update public.la_piece_duo_sessions set status = 'done' where id = session.id;
    else
      update public.la_piece_duo_sessions
      set level = level + 1,
          host_state = public.la_piece_duo_fresh_state(),
          guest_state = public.la_piece_duo_fresh_state()
      where id = session.id;
    end if;
  end if;

  return json_build_object('correct', true, 'statusInfo', public.la_piece_duo_status(p_token));
end;
$$;

create or replace function public.la_piece_duo_leave(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.la_piece_players;
  session public.la_piece_duo_sessions;
begin
  me := public.la_piece_player(p_token);
  if me.id is null then
    return json_build_object('error', 'Connecte-toi avec ton pseudo.', 'status', 401);
  end if;
  session := public.la_piece_duo_active(me.id);
  if session.id is not null then
    if session.host_id = me.id then
      update public.la_piece_duo_sessions
      set host_left = true,
          status = case when status = 'playing' then 'left' else status end
      where id = session.id;
    else
      update public.la_piece_duo_sessions
      set guest_left = true,
          status = case when status = 'playing' then 'left' else status end
      where id = session.id;
    end if;
  end if;
  update public.la_piece_duo_invites
  set status = 'declined'
  where status = 'pending' and (from_id = me.id or to_id = me.id);
  return json_build_object('ok', true);
end;
$$;

revoke all on function public.la_piece_duo_code() from public, anon, authenticated;
revoke all on function public.la_piece_duo_letters() from public, anon, authenticated;
revoke all on function public.la_piece_duo_letter_code(text) from public, anon, authenticated;
revoke all on function public.la_piece_duo_levels() from public, anon, authenticated;
revoke all on function public.la_piece_duo_fresh_state() from public, anon, authenticated;
revoke all on function public.la_piece_duo_active(uuid) from public, anon, authenticated;
revoke all on function public.la_piece_duo_view(public.la_piece_duo_sessions, uuid) from public, anon, authenticated;
revoke all on function public.p_session_messages(jsonb, uuid, text, text) from public, anon, authenticated;
revoke all on function public.la_piece_duo_status(text) from public;
revoke all on function public.la_piece_duo_invite(text, text) from public;
revoke all on function public.la_piece_duo_answer(text, uuid, text) from public;
revoke all on function public.la_piece_duo_sync(text, float, float, text) from public;
revoke all on function public.la_piece_duo_chat(text, text) from public;
revoke all on function public.la_piece_duo_submit(text, text) from public;
revoke all on function public.la_piece_duo_leave(text) from public;

grant execute on function public.la_piece_duo_status(text) to anon, authenticated;
grant execute on function public.la_piece_duo_invite(text, text) to anon, authenticated;
grant execute on function public.la_piece_duo_answer(text, uuid, text) to anon, authenticated;
grant execute on function public.la_piece_duo_sync(text, float, float, text) to anon, authenticated;
grant execute on function public.la_piece_duo_chat(text, text) to anon, authenticated;
grant execute on function public.la_piece_duo_submit(text, text) to anon, authenticated;
grant execute on function public.la_piece_duo_leave(text) to anon, authenticated;

notify pgrst, 'reload schema';
