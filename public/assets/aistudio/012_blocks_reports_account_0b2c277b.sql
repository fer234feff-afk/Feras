-- 012_blocks_reports_account.sql
-- الحظر بين المستخدمين + البلاغات + حذف الحساب (متطلبات Apple)
-- شغّله بعد 011

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

alter table public.user_blocks enable row level security;

drop policy if exists "blocks read own" on public.user_blocks;
create policy "blocks read own" on public.user_blocks
  for select using (auth.uid() = blocker_id);

create or replace function public.block_user(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_user_id = auth.uid() then raise exception 'Cannot block yourself'; end if;
  insert into public.user_blocks(blocker_id, blocked_id)
  values (auth.uid(), p_user_id)
  on conflict do nothing;
end; $$;

create or replace function public.unblock_user(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  delete from public.user_blocks
  where blocker_id = auth.uid() and blocked_id = p_user_id;
end; $$;

revoke all on function public.block_user(uuid) from public;
revoke all on function public.unblock_user(uuid) from public;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_user_id uuid references public.profiles(id) on delete set null,
  room_id uuid references public.voice_rooms(id) on delete set null,
  reason text not null check (reason in ('spam','harassment','hate','sexual','violence','underage','other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  check (target_user_id is not null or room_id is not null)
);

alter table public.user_reports enable row level security;

drop policy if exists "reports insert own" on public.user_reports;
create policy "reports insert own" on public.user_reports
  for insert with check (auth.uid() = reporter_id and status = 'open');

drop policy if exists "reports read own or staff" on public.user_reports;
create policy "reports read own or staff" on public.user_reports
  for select using (
    auth.uid() = reporter_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('moderator','admin','super_admin')
    )
  );

drop policy if exists "reports staff update" on public.user_reports;
create policy "reports staff update" on public.user_reports
  for update using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('moderator','admin','super_admin')
    )
  );

-- حذف الحساب: يحذف المستخدم من auth.users، والباقي ينحذف بالـ cascade
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  delete from auth.users where id = auth.uid();
end; $$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
