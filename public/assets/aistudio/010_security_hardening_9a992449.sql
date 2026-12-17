-- =========================================================
-- 010_security_hardening.sql
-- إصلاح ثغرات الغرف الصوتية والملف الشخصي (FFF KSA)
-- يكمّل على 001-009 ولا يحذف أي بيانات
-- =========================================================

-- ---------------------------------------------------------
-- 1) حماية role و is_banned في profiles
--    المستخدم العادي لا يقدر يغيّرهم، فقط الأدمن عبر SQL Editor
--    أو عبر دوال security definer / service_role
-- ---------------------------------------------------------
create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and (new.role <> 'member' or new.is_banned) then
      raise exception 'Not allowed to set role or ban status';
    end if;
    if tg_op = 'UPDATE' and (new.role is distinct from old.role
                             or new.is_banned is distinct from old.is_banned) then
      raise exception 'Not allowed to change role or ban status';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_privileged_fields on public.profiles;
create trigger protect_profile_privileged_fields
before insert or update on public.profiles
for each row execute function public.protect_profile_privileged_fields();

-- ---------------------------------------------------------
-- 2) تعديلات جدول room_members
-- ---------------------------------------------------------
-- المستمع يدخل بدون مقعد (unique يسمح بأكثر من null)
alter table public.room_members alter column seat_number drop not null;

-- نعرف إذا الكتم من المشرف (المستخدم لا يقدر يفكه بنفسه)
alter table public.room_members
  add column if not exists muted_by_moderator boolean not null default false;

-- حظر من غرفة معينة (بعد الطرد)
create table if not exists public.room_bans (
  room_id    uuid not null references public.voice_rooms(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  banned_by  uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.room_bans enable row level security;

-- ---------------------------------------------------------
-- 3) إغلاق التعديل المباشر - كل شيء عبر الدوال بالأسفل
-- ---------------------------------------------------------
drop policy if exists "members join rooms"             on public.room_members;
drop policy if exists "members join unlocked rooms"    on public.room_members;
drop policy if exists "members update self"            on public.room_members;
drop policy if exists "moderators update room members" on public.room_members;
-- تبقى: "room members readable" (قراءة) و "members leave rooms" (خروج)

-- ---------------------------------------------------------
-- 4) دوال مساعدة
-- ---------------------------------------------------------
create or replace function public.current_user_banned()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select is_banned from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_room_owner(p_room_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.voice_rooms r
    where r.id = p_room_id
      and (r.host_id = p_user_id or r.owner_id = p_user_id)
  )
$$;

create or replace function public.can_moderate_room(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_room_owner(p_room_id, auth.uid())
    or exists (select 1 from public.room_members m
               where m.room_id = p_room_id and m.user_id = auth.uid()
                 and m.role in ('moderator', 'host'))
    or exists (select 1 from public.profiles p
               where p.id = auth.uid()
                 and p.role in ('moderator', 'admin', 'super_admin'))
$$;

create policy "room bans readable by moderators" on public.room_bans
  for select to authenticated using (public.can_moderate_room(room_id));

-- ---------------------------------------------------------
-- 5) دخول الغرفة كمستمع (بدون مقعد)
-- ---------------------------------------------------------
create or replace function public.join_room(p_room_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if public.current_user_banned() then raise exception 'Account banned'; end if;
  if exists (select 1 from public.room_bans where room_id = p_room_id and user_id = auth.uid()) then
    raise exception 'Banned from this room';
  end if;
  if not exists (select 1 from public.voice_rooms where id = p_room_id and is_active) then
    raise exception 'Room unavailable';
  end if;

  insert into public.room_members (room_id, user_id, seat_number, role, is_muted, hand_raised)
  values (
    p_room_id, auth.uid(), null,
    case when public.is_room_owner(p_room_id, auth.uid()) then 'host' else 'listener' end,
    true, false
  )
  on conflict (room_id, user_id) do nothing;
end;
$$;

-- ---------------------------------------------------------
-- 6) الجلوس على مقعد (نفس الاسم القديم حتى لا ينكسر التطبيق)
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

  select locked_seats into v_locked_seats
  from public.voice_rooms
  where id = p_room_id and is_active = true
  for update;
  if not found then raise exception 'Room unavailable'; end if;
  if p_seat_number = any(v_locked_seats) then raise exception 'Seat is locked'; end if;

  if exists (select 1 from public.room_members
             where room_id = p_room_id and seat_number = p_seat_number
               and user_id <> auth.uid()) then
    raise exception 'Seat is taken';
  end if;

  select role into v_current_role
  from public.room_members where room_id = p_room_id and user_id = auth.uid();

  -- لا أحد يرقّي نفسه، ولا أحد يخسر دوره الأعلى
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
-- 7) النزول من المقعد / رفع اليد / كتم النفس
-- ---------------------------------------------------------
create or replace function public.leave_seat(p_room_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.room_members
  set seat_number = null,
      is_muted = true,
      hand_raised = false,
      role = case when role = 'speaker' then 'listener' else role end
  where room_id = p_room_id and user_id = auth.uid();
end;
$$;

create or replace function public.set_hand_raised(p_room_id uuid, p_raised boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.room_members set hand_raised = p_raised
  where room_id = p_room_id and user_id = auth.uid();
end;
$$;

create or replace function public.set_self_mute(p_room_id uuid, p_muted boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_member public.room_members%rowtype;
begin
  select * into v_member from public.room_members
  where room_id = p_room_id and user_id = auth.uid();
  if not found then raise exception 'Not in room'; end if;

  if not p_muted then
    if v_member.seat_number is null then raise exception 'Take a seat first'; end if;
    if v_member.muted_by_moderator then raise exception 'Muted by moderator'; end if;
  end if;

  update public.room_members set is_muted = p_muted
  where room_id = p_room_id and user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------
-- 8) أدوات المشرفين
--    p_action: mute | unmute | remove_from_seat | kick | ban
--              | make_moderator | remove_moderator
-- ---------------------------------------------------------
create or replace function public.moderate_member(
  p_room_id uuid,
  p_user_id uuid,
  p_action text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_is_owner_or_admin boolean;
begin
  if not public.can_moderate_room(p_room_id) then raise exception 'Not allowed'; end if;
  if public.is_room_owner(p_room_id, p_user_id) then raise exception 'Cannot moderate the room owner'; end if;
  if p_user_id = auth.uid() then raise exception 'Cannot moderate yourself'; end if;

  v_is_owner_or_admin := public.is_room_owner(p_room_id, auth.uid())
    or exists (select 1 from public.profiles
               where id = auth.uid() and role in ('admin', 'super_admin'));

  -- مشرف الغرفة لا يقدر يطرد أو يكتم مشرفاً آخر - فقط صاحب الغرفة
  if not v_is_owner_or_admin and exists (
    select 1 from public.room_members
    where room_id = p_room_id and user_id = p_user_id and role = 'moderator'
  ) then
    raise exception 'Only the room owner can moderate moderators';
  end if;

  case p_action
    when 'mute' then
      update public.room_members set is_muted = true, muted_by_moderator = true
      where room_id = p_room_id and user_id = p_user_id;

    when 'unmute' then
      -- يسمح له يفتح المايك بنفسه مرة ثانية
      update public.room_members set muted_by_moderator = false
      where room_id = p_room_id and user_id = p_user_id;

    when 'remove_from_seat' then
      update public.room_members
      set seat_number = null, is_muted = true, hand_raised = false,
          role = case when role = 'speaker' then 'listener' else role end
      where room_id = p_room_id and user_id = p_user_id;

    when 'kick' then
      delete from public.room_members where room_id = p_room_id and user_id = p_user_id;

    when 'ban' then
      delete from public.room_members where room_id = p_room_id and user_id = p_user_id;
      insert into public.room_bans (room_id, user_id, banned_by)
      values (p_room_id, p_user_id, auth.uid())
      on conflict do nothing;

    when 'make_moderator' then
      if not v_is_owner_or_admin then raise exception 'Only the room owner can add moderators'; end if;
      update public.room_members set role = 'moderator'
      where room_id = p_room_id and user_id = p_user_id;

    when 'remove_moderator' then
      if not v_is_owner_or_admin then raise exception 'Only the room owner can remove moderators'; end if;
      update public.room_members
      set role = case when seat_number is null then 'listener' else 'speaker' end
      where room_id = p_room_id and user_id = p_user_id and role = 'moderator';

    else
      raise exception 'Unknown action';
  end case;
end;
$$;

-- فك الحظر من الغرفة
create or replace function public.unban_from_room(p_room_id uuid, p_user_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.can_moderate_room(p_room_id) then raise exception 'Not allowed'; end if;
  delete from public.room_bans where room_id = p_room_id and user_id = p_user_id;
end;
$$;

-- ---------------------------------------------------------
-- 9) الصلاحيات على الدوال
-- ---------------------------------------------------------
revoke all on function public.join_room(uuid)                          from public;
revoke all on function public.join_room_seat(uuid, smallint, text)     from public;
revoke all on function public.leave_seat(uuid)                         from public;
revoke all on function public.set_hand_raised(uuid, boolean)           from public;
revoke all on function public.set_self_mute(uuid, boolean)             from public;
revoke all on function public.moderate_member(uuid, uuid, text)        from public;
revoke all on function public.unban_from_room(uuid, uuid)              from public;

grant execute on function public.join_room(uuid)                       to authenticated;
grant execute on function public.join_room_seat(uuid, smallint, text)  to authenticated;
grant execute on function public.leave_seat(uuid)                      to authenticated;
grant execute on function public.set_hand_raised(uuid, boolean)        to authenticated;
grant execute on function public.set_self_mute(uuid, boolean)          to authenticated;
grant execute on function public.moderate_member(uuid, uuid, text)     to authenticated;
grant execute on function public.unban_from_room(uuid, uuid)           to authenticated;

-- ---------------------------------------------------------
-- 10) شات الغرفة (room_messages)
--     القراءة والكتابة للموجودين في الغرفة فقط، والمحظور لا يكتب،
--     والمشرف يقدر يحذف الرسائل
-- ---------------------------------------------------------
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.room_members
                 where room_id = p_room_id and user_id = auth.uid())
$$;

drop policy if exists "room messages readable" on public.room_messages;
drop policy if exists "room messages insert"   on public.room_messages;

create policy "room messages readable by members" on public.room_messages
  for select to authenticated
  using (public.is_room_member(room_id) or public.can_moderate_room(room_id));

create policy "room messages insert by members" on public.room_messages
  for insert to authenticated
  with check (
    auth.uid() = sender_id
    and public.is_room_member(room_id)
    and not public.current_user_banned()
  );

create policy "room messages delete own or moderator" on public.room_messages
  for delete to authenticated
  using (auth.uid() = sender_id or public.can_moderate_room(room_id));
