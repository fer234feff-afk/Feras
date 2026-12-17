-- 013_profile_ids_vip_visits.sql
-- رقم ID قصير لكل مستخدم + نقاط VIP + من زار حسابي
-- شغّله بعد 012

create sequence if not exists public.profiles_public_id_seq start 100000;

alter table public.profiles
  add column if not exists public_id bigint unique default nextval('public.profiles_public_id_seq');

alter table public.profiles
  add column if not exists vip_points bigint not null default 0 check (vip_points >= 0);

-- المستخدم ما يقدر يغيّر رقمه أو نقاط VIP بنفسه
create or replace function public.protect_profile_system_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' then
    if new.public_id is distinct from old.public_id
       or new.vip_points is distinct from old.vip_points then
      raise exception 'Not allowed to change system fields';
    end if;
  end if;
  return new;
end; $$;

drop trigger if exists protect_profile_system_fields on public.profiles;
create trigger protect_profile_system_fields
before update on public.profiles
for each row execute procedure public.protect_profile_system_fields();

-- الزيارات
create table if not exists public.profile_visits (
  visitor_id uuid not null references public.profiles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  visit_count integer not null default 1,
  last_visited_at timestamptz not null default now(),
  primary key (visitor_id, profile_id),
  constraint profile_visits_not_self check (visitor_id <> profile_id)
);

create index if not exists profile_visits_profile_idx
  on public.profile_visits(profile_id, last_visited_at desc);

alter table public.profile_visits enable row level security;

drop policy if exists "visits read own" on public.profile_visits;
create policy "visits read own" on public.profile_visits
  for select using (auth.uid() = profile_id);

create or replace function public.record_profile_visit(p_profile_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or auth.uid() = p_profile_id then return; end if;
  insert into public.profile_visits(visitor_id, profile_id)
  values (auth.uid(), p_profile_id)
  on conflict (visitor_id, profile_id) do update
  set visit_count = public.profile_visits.visit_count + 1,
      last_visited_at = now()
  where public.profile_visits.last_visited_at < now() - interval '10 minutes';
end; $$;

create or replace function public.my_profile_visitors()
returns table (
  visitor_id uuid,
  display_name text,
  avatar_url text,
  public_id bigint,
  vip_points bigint,
  visit_count integer,
  last_visited_at timestamptz
)
language sql security definer set search_path = public stable as $$
  select v.visitor_id,
         to_jsonb(p) ->> 'display_name',
         to_jsonb(p) ->> 'avatar_url',
         p.public_id,
         p.vip_points,
         v.visit_count,
         v.last_visited_at
  from public.profile_visits v
  join public.profiles p on p.id = v.visitor_id
  where v.profile_id = auth.uid()
    and not exists (
      select 1 from public.user_blocks b
      where b.blocker_id = auth.uid() and b.blocked_id = v.visitor_id
    )
  order by v.last_visited_at desc
  limit 200;
$$;

revoke all on function public.record_profile_visit(uuid) from public;
revoke all on function public.my_profile_visitors() from public;
grant execute on function public.record_profile_visit(uuid) to authenticated;
grant execute on function public.my_profile_visitors() to authenticated;
