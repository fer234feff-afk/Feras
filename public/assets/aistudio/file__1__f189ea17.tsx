import React, { useMemo, useState } from 'react';
import {
  Ban,
  ChevronDown,
  Crown,
  FileText,
  Flag,
  Gem,
  MoreHorizontal,
  Radio,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';

export type AdminMemberStatus = 'online' | 'offline' | 'suspended';

export interface AdminDashboardMember {
  id: string;
  name: string;
  points: number;
  vipLevel: number;
  status: AdminMemberStatus;
  avatarUrl?: string;
}

export interface AdminDashboardStats {
  members: number;
  vip: number;
  reports: number;
  activeRooms: number;
}

export interface AdminDashboardPremiumProps {
  users: AdminDashboardMember[];
  stats: AdminDashboardStats;
  onSelectMember?: (user: AdminDashboardMember) => void;
  onMemberAction?: (user: AdminDashboardMember) => void;
  onTabChange?: (tab: 'members' | 'reports' | 'rooms' | 'log') => void;
}

const numberFormat = new Intl.NumberFormat('ar-SA');

const tabs = [
  { id: 'members', label: 'الأعضاء', icon: Users },
  { id: 'reports', label: 'البلاغات', icon: Flag },
  { id: 'rooms', label: 'الغرف', icon: Radio },
  { id: 'log', label: 'السجل', icon: FileText },
] as const;

const filters = [
  { id: 'all', label: 'الكل' },
  { id: 'online', label: 'متصل' },
  { id: 'offline', label: 'غير متصل' },
  { id: 'vip', label: 'VIP' },
  { id: 'suspended', label: 'موقوف' },
] as const;

type FilterId = (typeof filters)[number]['id'];
type TabId = (typeof tabs)[number]['id'];

const statusLabels: Record<AdminMemberStatus, string> = {
  online: 'متصل',
  offline: 'غير متصل',
  suspended: 'موقوف',
};

export const AdminDashboardPremium: React.FC<AdminDashboardPremiumProps> = ({
  users,
  stats,
  onSelectMember,
  onMemberAction,
  onTabChange,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('members');
  const [activeFilter, setActiveFilter] = useState<FilterId>('all');
  const [search, setSearch] = useState('');

  const counts = useMemo(
    () => ({
      all: users.length,
      online: users.filter((user) => user.status === 'online').length,
      offline: users.filter((user) => user.status === 'offline').length,
      vip: users.filter((user) => user.vipLevel > 0).length,
      suspended: users.filter((user) => user.status === 'suspended').length,
    }),
    [users]
  );

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();

    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.name.toLocaleLowerCase().includes(query) ||
        user.id.toLocaleLowerCase().includes(query);

      const matchesFilter =
        activeFilter === 'all' ||
        (activeFilter === 'vip' && user.vipLevel > 0) ||
        (activeFilter === 'suspended' && user.status === 'suspended') ||
        user.status === activeFilter;

      return matchesSearch && matchesFilter;
    });
  }, [users, search, activeFilter]);

  const selectTab = (tab: TabId) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-[#080809] text-white"
      style={{ colorScheme: 'dark' }}
    >
      <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 lg:px-8">
        <header className="mb-7 flex items-center justify-between border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-white/[0.04] text-white/85">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                  لوحة تحكم الإدارة
                </h1>
                <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold tracking-[0.16em] text-white/70">
                  ADMIN
                </span>
              </div>
              <p className="mt-1 text-xs text-white/40">
                إدارة الأعضاء والغرف والبلاغات
              </p>
            </div>
          </div>

          <span className="hidden text-xs tracking-[0.3em] text-white/35 sm:block">
            FFF KSA
          </span>
        </header>

        <section
          aria-label="إحصائيات الإدارة"
          className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          {[
            { label: 'الأعضاء', value: stats.members, icon: Users },
            { label: 'VIP', value: stats.vip, icon: Gem },
            { label: 'البلاغات', value: stats.reports, icon: Flag },
            { label: 'الغرف النشطة', value: stats.activeRooms, icon: Radio },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <article
                key={item.label}
                className="rounded-2xl border border-white/[0.10] bg-gradient-to-br from-white/[0.065] to-white/[0.02] p-4 shadow-[0_12px_32px_rgba(0,0,0,0.22)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-white/55">{item.label}</span>
                  <Icon className="h-[18px] w-[18px] text-white/60" />
                </div>
                <p className="mt-4 text-2xl font-bold tabular-nums">
                  {numberFormat.format(item.value)}
                </p>
              </article>
            );
          })}
        </section>

        <nav
          aria-label="أقسام الإدارة"
          className="mb-5 grid grid-cols-4 rounded-2xl border border-white/[0.10] bg-white/[0.025] p-1"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => selectTab(tab.id)}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-xs font-semibold transition ${
                  selected
                    ? 'border border-white/20 bg-white/[0.10] text-white shadow-inner'
                    : 'text-white/45 hover:bg-white/[0.04] hover:text-white/80'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <section className="mb-4 flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث بالاسم أو رقم العضوية..."
              className="h-12 w-full rounded-2xl border border-white/[0.10] bg-white/[0.035] pr-11 pl-11 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/30 focus:bg-white/[0.055]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="مسح البحث"
                className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-white/45 hover:bg-white/[0.07] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </label>

          <button
            type="button"
            className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.10] bg-white/[0.035] px-4 text-sm text-white/75 hover:bg-white/[0.07]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>تصفية</span>
            <ChevronDown className="h-4 w-4 text-white/40" />
          </button>
        </section>

        <section
          aria-label="تصفية الأعضاء"
          className="mb-5 flex gap-2 overflow-x-auto pb-1"
        >
          {filters.map((filter) => {
            const selected = activeFilter === filter.id;
            const count = counts[filter.id];

            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilter(filter.id)}
                className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition ${
                  selected
                    ? 'border-white/35 bg-white/[0.12] text-white'
                    : 'border-white/[0.09] bg-white/[0.025] text-white/50 hover:border-white/20 hover:text-white/80'
                }`}
              >
                <span>{filter.label}</span>
                <span className="tabular-nums text-white/40">
                  {numberFormat.format(count)}
                </span>
              </button>
            );
          })}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white/85">قائمة الأعضاء</h2>
            <span className="text-xs text-white/40">
              {numberFormat.format(visibleUsers.length)} عضو
            </span>
          </div>

          <div className="space-y-2">
            {visibleUsers.map((user) => (
              <article
                key={user.id}
                className="group flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.09] bg-gradient-to-l from-white/[0.045] to-white/[0.018] p-3 transition hover:border-white/20 hover:bg-white/[0.055] sm:flex-nowrap sm:px-4"
              >
                <button
                  type="button"
                  onClick={() => onSelectMember?.(user)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-right"
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border border-white/25 bg-white/[0.08] text-sm font-bold text-white/75">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt=""
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      user.name.slice(0, 1)
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-white/90">
                        {user.name}
                      </span>
                      {user.vipLevel > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.07] px-2 py-0.5 text-[10px] text-white/75">
                          <Crown className="h-3 w-3" />
                          VIP {numberFormat.format(user.vipLevel)}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-white/40">
                      <span>ID {user.id}</span>
                      <span>{numberFormat.format(user.points)} نقطة</span>
                    </span>
                  </span>
                </button>

                <span
                  className={`inline-flex min-h-8 items-center gap-2 rounded-full border px-3 text-[11px] ${
                    user.status === 'online'
                      ? 'border-white/20 bg-white/[0.07] text-white/75'
                      : user.status === 'suspended'
                        ? 'border-white/25 bg-white/[0.11] text-white/85'
                        : 'border-white/[0.09] bg-white/[0.025] text-white/45'
                  }`}
                >
                  {user.status === 'suspended' ? (
                    <Ban className="h-3.5 w-3.5" />
                  ) : (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        user.status === 'online' ? 'bg-white/80' : 'bg-white/25'
                      }`}
                    />
                  )}
                  {statusLabels[user.status]}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onMemberAction?.(user)}
                    className="flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.035] px-3 text-xs font-semibold text-white/70 hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
                  >
                    <span>إجراءات</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMemberAction?.(user)}
                    aria-label={`المزيد عن ${user.name}`}
                    className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.10] bg-white/[0.025] text-white/55 hover:bg-white/[0.08] hover:text-white"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}

            {visibleUsers.length === 0 && (
              <div className="rounded-2xl border border-dashed border-white/15 px-4 py-12 text-center">
                <Users className="mx-auto h-7 w-7 text-white/30" />
                <p className="mt-3 text-sm font-semibold text-white/70">
                  ما لقينا أعضاء
                </p>
                <p className="mt-1 text-xs text-white/35">
                  جرّب تغيير البحث أو الفلتر.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
