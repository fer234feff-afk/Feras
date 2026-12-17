import React from 'react';
import { AudioLines, Crown, Gamepad2, Lock, Music2, Radio, Users } from 'lucide-react';
import { VoiceRoom, formatNum, formatRoomDisplayTitle, formatShortRoomId } from '../../types/app';

function getRoomActivityMeta(room: VoiceRoom, isOccupied: boolean): {
  label: string;
  toneClass: string;
  dotClass: string;
  kind: 'challenge' | 'music' | 'featured' | 'live' | 'idle';
} {
  const cat = room.category || '';
  if (cat.includes('ألعاب') || cat.includes('تحدي')) {
    return {
      label: isOccupied ? 'تحدي مباشر' : 'تحدي',
      toneClass: 'text-[#F5B82E]',
      dotClass: 'bg-[#F5B82E]',
      kind: 'challenge',
    };
  }
  if (cat.includes('موسيقى') || cat.includes('طرب')) {
    return {
      label: isOccupied ? 'موسيقى حية' : 'موسيقى',
      toneClass: 'text-[#C084FC]',
      dotClass: 'bg-[#C084FC]',
      kind: 'music',
    };
  }
  if (room.isFeatured || cat.includes('فعال')) {
    return {
      label: isOccupied ? 'Room مميز' : 'فعالية',
      toneClass: 'text-[#F5B82E]',
      dotClass: 'bg-[#F5B82E]',
      kind: 'featured',
    };
  }
  if (isOccupied) {
    return {
      label: 'مباشر',
      toneClass: 'text-[#2DD4BF]',
      dotClass: 'bg-[#2DD4BF]',
      kind: 'live',
    };
  }
  const normalizedCat = cat === 'مجلس عام' ? 'Room عام' : cat === 'مجلس' ? 'Room' : cat;
  return {
    label: normalizedCat || 'Room',
    toneClass: 'text-[#8E8E9B]',
    dotClass: 'bg-[#6E6E7A]',
    kind: 'idle',
  };
}

export const RoomCard: React.FC<{
  room: VoiceRoom;
  levelNum: number;
  isCurrent?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ room, levelNum, isCurrent = false, disabled = false, onClick }) => {
  const [logoFailed, setLogoFailed] = React.useState(false);
  const [coverFailed, setCoverFailed] = React.useState(false);

  const logoSrc = room.logoUrl || room.coverUrl || '';

  React.useEffect(() => {
    setLogoFailed(false);
  }, [logoSrc]);

  React.useEffect(() => {
    setCoverFailed(false);
  }, [room.coverUrl]);

  const memberCount = room.memberCount || 0;
  const isOccupied = memberCount > 0;
  const activity = getRoomActivityMeta(room, isOccupied);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`group relative overflow-hidden w-full rounded-[20px] p-3.5 flex items-center justify-between gap-3 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/70 active:scale-[0.985] transition-all duration-150 cursor-pointer disabled:opacity-60 ${
        isCurrent
          ? 'bg-gradient-to-l from-[#10282A]/95 via-[#141721] to-[#111218] border border-[#2DD4BF]/65 shadow-[0_8px_24px_rgba(45,212,191,0.14)]'
          : room.isFeatured
            ? 'bg-gradient-to-l from-[#191613] via-[#14141C] to-[#101016] border border-[#F5B82E]/25 hover:border-[#F5B82E]/50'
            : 'bg-[#121218] border border-white/[0.07] hover:border-white/[0.16]'
      }`}
    >
      {/* Subtle top rim highlight */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent to-transparent ${
          isCurrent
            ? 'via-[#2DD4BF]/60'
            : room.isFeatured
              ? 'via-[#F5B82E]/40'
              : 'via-white/15'
        }`}
      />

      {room.coverUrl && !coverFailed && (
        <>
          <img
            src={room.coverUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20 group-hover:scale-[1.03] transition-transform duration-500"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#0E0E14] via-[#121218]/90 to-[#121218]/65"
          />
        </>
      )}

      {/* Room Thumbnail & Main Info */}
      <div className="relative z-10 flex items-center gap-3.5 min-w-0 flex-1">
        <div
          className={`relative w-[62px] h-[62px] rounded-2xl overflow-hidden bg-gradient-to-bl from-[#2DD4BF]/20 via-[#1C1C26] to-[#0D0D12] border shrink-0 flex items-center justify-center shadow-[0_6px_16px_rgba(0,0,0,0.4)] ${
            isCurrent
              ? 'border-[#2DD4BF]/60'
              : room.isFeatured
                ? 'border-[#F5B82E]/35'
                : 'border-white/[0.08]'
          }`}
        >
          {logoSrc && !logoFailed ? (
            <img
              src={logoSrc}
              alt={room.title}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <AudioLines className="w-6 h-6 text-[#2DD4BF]" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          {/* Title Row */}
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="font-extrabold text-[15px] text-white truncate">
              {formatRoomDisplayTitle(room.title)}
            </h3>
            {room.isPrivate && (
              <Lock className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" aria-label="غرفة خاصة" />
            )}
            {isCurrent && (
              <span className="text-[10.5px] font-black text-[#2DD4BF] shrink-0 whitespace-nowrap">
                · متصل الآن
              </span>
            )}
          </div>

          {/* Subtitle / Announcement */}
          <p className="text-xs text-[#9C9CA9] truncate">
            {room.announcement?.trim()
              ? room.announcement
              : `${room.category === 'مجلس عام' ? 'Room عام' : room.category} · ${room.ownerName}`}
          </p>

          {/* Clean Horizontal Activity & Metadata Row */}
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#8E8E9B] truncate tabular-nums">
            <span className={`inline-flex items-center gap-1 shrink-0 ${activity.toneClass}`}>
              {activity.kind === 'challenge' ? (
                <Gamepad2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : activity.kind === 'music' ? (
                <Music2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : activity.kind === 'featured' ? (
                <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : activity.kind === 'live' ? (
                <Radio className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : null}
              <span>{activity.label}</span>
            </span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span className="text-[#9E9EAD] shrink-0">ID {formatShortRoomId(room.id)}</span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span className="text-[#E6D19A] shrink-0">Lv.{levelNum}</span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span className="truncate">{room.ownerName}</span>
          </div>
        </div>
      </div>

      {/* Horizontal Member Count & Live Audio Indicator */}
      <div className="relative z-10 flex items-center gap-2 shrink-0 pl-0.5">
        {isOccupied ? (
          <div className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-xl bg-[#2DD4BF]/10 border border-[#2DD4BF]/25">
            <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
              <span
                className="w-[2px] h-full rounded-full bg-[#2DD4BF] origin-bottom"
                style={{ animation: 'vipAudioBar 0.75s ease-in-out infinite' }}
              />
              <span
                className="w-[2px] h-full rounded-full bg-[#2DD4BF] origin-bottom"
                style={{ animation: 'vipAudioBar 0.95s ease-in-out 0.18s infinite' }}
              />
              <span
                className="w-[2px] h-full rounded-full bg-[#2DD4BF] origin-bottom"
                style={{ animation: 'vipAudioBar 0.65s ease-in-out 0.34s infinite' }}
              />
            </span>
            <span className="text-xs font-black text-[#2DD4BF] tabular-nums">
              {formatNum(memberCount)}
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1 text-[#72727F] px-1.5 h-8">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="text-xs font-bold tabular-nums">{formatNum(memberCount)}</span>
          </div>
        )}
      </div>
    </button>
  );
};
