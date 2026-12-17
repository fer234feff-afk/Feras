-- =========================================================
-- 011_private_rooms.sql
-- قفل الغرفة بكلمة سر (FFF KSA) - شغّله بعد 010
-- =========================================================
-- كيف تعمل:
-- * صاحب الغرفة يقفلها بكلمة سر -> تظهر بقفل (is_private = true)
-- * أي شخص يدخل لازم يكتب كلمة السر
-- * صاحب الغرفة والأدمن العام يدخلون بدون كلمة سر
-- * من هو داخل الغرفة أصلاً لا يُطلب منه شيء
-- * بعد 5 محاولات خاطئة: انتظار 10 دقائق
-- * كلمة السر تُحفظ مشفّرة، ولا أحد يقدر يقرأها
-- =========================================================

create extension if not exists pgcrypto with schema extensions;

-- كلمات السر في جدول منفصل بدون أي سياسة قراءة = لا يقرؤه أحد من التطبيق
create table if not exists public.room_secrets (
  room_id       uuid primary key references public.voice_rooms(id) on delete cascade,
  password_hash text not null,
  updated_at    timestamptz not null default now()
);
alter table public.room_secrets enable row level security;

create table if not exists public.room_password_attempts (
  room_id      uuid not null references public.voice_rooms(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  attempts     int not null default 0,
  last_attempt timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.room_password_attempts enable row level security;

-- ---------------------------------------------------------
-- قفل/فتح الغرفة (صاحب الغرفة فقط)
-- p_password = null أو '' -> فتح الغرفة
-- ---------------------------------------------------------
create or replace function public.set_room_password(p_room_id uuid, p_password text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_room_owner(p_room_id, auth.uid()) then
    raise exception 'Only the room owner can lock the room';
  end if;

  if p_password is null or p_password = '' then
    delete from public.room_secrets where room_id = p_room_id;
    update public.voice_rooms set is_private = false where id = p_room_id;
    return;
  end if;

  if char_length(p_password) < 4 or char_length(p_password) > 12 then
    raise exception 'Password must be 4-12 characters';
  end if;

  insert into public.room_secrets (room_id, password_hash, updated_at)
  values (p_room_id, extensions.crypt(p_password, extensions.gen_salt('bf')), now())
  on conflict (room_id) do update
  set password_hash = excluded.password_hash, updated_at = now();

  update public.voice_rooms set is_private = true where id = p_room_id;
end;
$$;

-- ---------------------------------------------------------
-- دخول الغرفة (يحل محل join_room من 010)
-- يرجّع: 'ok' | 'password_required' | 'wrong_password' | 'too_many_attempts'
-- ---------------------------------------------------------
drop function if exists public.join_room(uuid);

create or replace function public.join_room(p_room_id uuid, p_password text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_is_private boolean;
  v_hash text;
  v_attempt public.room_password_attempts%rowtype;
  v_bypass boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if public.current_user_banned() then raise exception 'Account banned'; end if;
  if exists (select 1 from public.room_bans where room_id = p_room_id and user_id = auth.uid()) then
    raise exception 'Banned from this room';
  end if;

  select is_private into v_is_private
  from public.voice_rooms where id = p_room_id and is_active;
  if not found then raise exception 'Room unavailable'; end if;

  -- موجود في الغرفة أصلاً
  if public.is_room_member(p_room_id) then return 'ok'; end if;

  v_bypass := public.is_room_owner(p_room_id, auth.uid())
    or exists (select 1 from public.profiles
               where id = auth.uid() and role in ('admin', 'super_admin'));

  if v_is_private and not v_bypass then
    select password_hash into v_hash from public.room_secrets where room_id = p_room_id;

    if v_hash is not null then
      if p_password is null or p_password = '' then return 'password_required'; end if;

      select * into v_attempt from public.room_password_attempts
      where room_id = p_room_id and user_id = auth.uid();

      if found and v_attempt.attempts >= 5
         and v_attempt.last_attempt > now() - interval '10 minutes' then
        return 'too_many_attempts';
      end if;

      if extensions.crypt(p_password, v_hash) <> v_hash then
        insert into public.room_password_attempts (room_id, user_id, attempts, last_attempt)
        values (p_room_id, auth.uid(), 1, now())
        on conflict (room_id, user_id) do update
        set attempts = case
              when room_password_attempts.last_attempt < now() - interval '10 minutes' then 1
              else room_password_attempts.attempts + 1 end,
            last_attempt = now();
        return 'wrong_password';
      end if;

      delete from public.room_password_attempts
      where room_id = p_room_id and user_id = auth.uid();
    end if;
  end if;

  insert into public.room_members (room_id, user_id, seat_number, role, is_muted, hand_raised)
  values (
    p_room_id, auth.uid(), null,
    case when public.is_room_owner(p_room_id, auth.uid()) then 'host' else 'listener' end,
    true, false
  )
  on conflict (room_id, user_id) do nothing;

  return 'ok';
end;
$$;

-- ---------------------------------------------------------
-- منع تجاوز كلمة السر عبر join_room_seat:
-- في الغرفة المقفلة لازم تدخل بـ join_room أولاً
-- ---------------------------------------------------------
create or replace function public.join_room_seat(
  p_room_id uuid,
  p_seat_number smallint,
  p_role text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_locked_seats smallint[];
  v_is_private boolean;
  v_current_role text;
  v_role text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if public.current_user_banned() then raise exception 'Account banned'; end if;
  if exists (select 1 from public.room_bans where room_id = p_room_id and user_id = auth.uid()) then
    raise exception 'Banned from this room';
  end if;
  if p_seat_number < 0 or p_seat_number > 15 then raise exception 'Invalid seat number'; end if;
  if p_role not in ('listener', 'speaker') then raise exception 'Invalid room role'; end if;

  select locked_seats, is_private into v_locked_seats, v_is_private
  from public.voice_rooms
  where id = p_room_id and is_active = true
  for update;
  if not found then raise exception 'Room unavailable'; end if;

  if v_is_private
     and not public.is_room_member(p_room_id)
     and not public.is_room_owner(p_room_id, auth.uid()) then
    raise exception 'Join the room first';
  end if;

  if p_seat_number = any(v_locked_seats) then raise exception 'Seat is locked'; end if;

  if exists (select 1 from public.room_members
             where room_id = p_room_id and seat_number = p_seat_number
               and user_id <> auth.uid()) then
    raise exception 'Seat is taken';
  end if;

  select role into v_current_role
  from public.room_members where room_id = p_room_id and user_id = auth.uid();

  v_role := case
    when public.is_room_owner(p_room_id, auth.uid()) then 'host'
    when v_current_role = 'moderator' then 'moderator'
    else p_role
  end;

  insert into public.room_members (room_id, user_id, seat_number, role, is_muted, hand_raised)
  values (p_room_id, auth.uid(), p_seat_number, v_role, p_role = 'listener', false)
  on conflict (room_id, user_id) do update
  set seat_number = excluded.seat_number,
      role        = excluded.role,
      is_muted    = room_members.muted_by_moderator or excluded.is_muted,
      hand_raised = false;
end;
$$;

-- ---------------------------------------------------------
-- الصلاحيات
-- ---------------------------------------------------------
revoke all on function public.set_room_password(uuid, text) from public;
revoke all on function public.join_room(uuid, text)         from public;
grant execute on function public.set_room_password(uuid, text) to authenticated;
grant execute on function public.join_room(uuid, text)         to authenticated;
