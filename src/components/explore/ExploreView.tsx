import React, { useState } from 'react';
import { Compass, Lock, Plus } from 'lucide-react';
import { createVoiceRoom, describeRoomJoinError, joinRoom } from '../../services/firestoreService';
import { UserProfile, VoiceRoom, WalletData } from '../../types/app';
import { GamesLobbyView } from '../games/GamesLobbyView';
import {
  BottomSheetModal,
  GoldButton,
  SecondaryButton,
  SegmentedTabs,
  useToast,
} from '../ui/LuxUI';
import { MomentsView } from './MomentsView';

export const ExploreView: React.FC<{
  profile: UserProfile;
  wallet?: WalletData | null;
  blockedIds: Set<string>;
  onOpenUserProfile: (userId: string) => void;
  onOpenConversation: (conversationId: string, partnerName: string) => void;
  onEnterRoom?: (room: VoiceRoom) => void;
}> = ({ profile, wallet = null, blockedIds, onOpenUserProfile, onOpenConversation, onEnterRoom }) => {
  const [section, setSection] = useState<'games' | 'moments'>('games');
  const [privateRoomOpen, setPrivateRoomOpen] = useState(false);
  const [privateRoomTitle, setPrivateRoomTitle] = useState('');
  const [privateRoomPin, setPrivateRoomPin] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);

  const { showToast } = useToast();

  const handleCreatePrivateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = privateRoomTitle.trim() || `غرفة ${profile.displayName} الخاصة`;
    const pin = privateRoomPin.trim();
    if (pin.length < 4 || pin.length > 12) {
      showToast('كلمة المرور يجب أن تكون 4 إلى 12 حرفاً.', 'error');
      return;
    }
    setCreatingRoom(true);
    try {
      const id = await createVoiceRoom({
        owner: profile,
        title,
        category: 'Room عام',
        announcement: 'غرفة صوتية خاصة',
        isFeatured: false,
        password: pin,
      });
      const newRoom: VoiceRoom = {
        id,
        title,
        category: 'Room عام',
        coverUrl: '',
        announcement: 'غرفة صوتية خاصة',
        ownerId: profile.id,
        ownerName: profile.displayName,
        isActive: true,
        isFeatured: false,
        isPrivate: true,
        lockedSeats: [],
        memberCount: 0,
      };
      const status = await joinRoom({
        roomId: id,
        profile,
        password: pin,
        isPrivate: true,
        ownerId: profile.id,
      });
      setPrivateRoomOpen(false);
      setPrivateRoomTitle('');
      setPrivateRoomPin('');
      if (status === 'ok' && onEnterRoom) {
        onEnterRoom(newRoom);
        showToast('تم إنشاء الغرفة الخاصة ودخولها!', 'success');
      } else {
        showToast('تم إنشاء الغرفة الخاصة.', 'success');
      }
    } catch (err) {
      showToast(describeRoomJoinError(err), 'error');
    } finally {
      setCreatingRoom(false);
    }
  };

  if (section === 'moments') {
    return (
      <MomentsView
        profile={profile}
        blockedIds={blockedIds}
        onOpenUserProfile={onOpenUserProfile}
        onOpenConversation={onOpenConversation}
        onBack={() => setSection('games')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F3EE] dark:bg-[#07070A] pb-28 lg:pb-10">
      <header className="sticky top-0 z-30 lux-glass border-b border-black/[0.06] dark:border-white/[0.07] pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <Compass className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF]" />
            <h1 className="font-display text-base sm:text-lg font-black text-[#15161D] dark:text-white">استكشاف</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPrivateRoomOpen(true)}
              className="hidden sm:inline-flex min-h-[34px] px-3 rounded-full bg-white dark:bg-[linear-gradient(180deg,rgba(28,28,36,0.92),rgba(18,18,24,0.96))] border border-black/[0.09] dark:border-white/[0.11] hover:border-[#0D9488]/50 dark:hover:border-[#2DD4BF]/50 text-xs font-bold text-[#15161D] dark:text-white items-center gap-1.5 shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.09)] lux-press cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
              <span>غرفة خاصة</span>
            </button>

            <SegmentedTabs
              value={section}
              onChange={(v) => setSection(v)}
              options={[
                { id: 'games', label: 'الرومات والمجتمع' },
                { id: 'moments', label: 'لحظاتي' },
              ]}
            />
          </div>
        </div>
      </header>

      <div className="sm:hidden max-w-7xl mx-auto px-3 pt-3 flex justify-end">
        <button
          type="button"
          onClick={() => setPrivateRoomOpen(true)}
          className="min-h-[36px] px-3.5 rounded-full bg-white dark:bg-[linear-gradient(180deg,rgba(28,28,36,0.92),rgba(18,18,24,0.96))] border border-black/[0.09] dark:border-white/[0.11] hover:border-[#0D9488]/50 dark:hover:border-[#2DD4BF]/50 text-xs font-bold text-[#15161D] dark:text-white inline-flex items-center gap-1.5 shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.09)] lux-press cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
          <span>إنشاء غرفة خاصة</span>
        </button>
      </div>

      <GamesLobbyView
        embedded
        profile={profile}
        wallet={wallet}
        onEnterRoom={(room) => onEnterRoom?.(room)}
        onOpenExplore={() => setSection('moments')}
        onOpenUserProfile={onOpenUserProfile}
      />

      <BottomSheetModal
        open={privateRoomOpen}
        onClose={() => setPrivateRoomOpen(false)}
        title="إنشاء غرفة لعب خاصة"
      >
        <form onSubmit={handleCreatePrivateRoom} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C6070] dark:text-[#9A9AA6] mb-1">اسم الغرفة الخاصة</label>
            <input
              type="text"
              maxLength={60}
              value={privateRoomTitle}
              onChange={(e) => setPrivateRoomTitle(e.target.value)}
              placeholder={`غرفة ${profile.displayName} الخاصة`}
              className="w-full min-h-[44px] bg-black/[0.04] dark:bg-[#1F1F26] border border-black/[0.1] dark:border-white/10 focus:border-[#0D9488]/60 dark:focus:border-[#2DD4BF]/70 rounded-2xl px-4 text-sm text-[#15161D] dark:text-white outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C6070] dark:text-[#9A9AA6] mb-1">كلمة المرور (4-12 حرفاً)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#5C6070] dark:text-[#9A9AA6] absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={4}
                maxLength={12}
                value={privateRoomPin}
                onChange={(e) => setPrivateRoomPin(e.target.value)}
                placeholder="أدخل رمز الغرفة"
                className="w-full min-h-[44px] bg-black/[0.04] dark:bg-[#1F1F26] border border-black/[0.1] dark:border-white/10 focus:border-[#0D9488]/60 dark:focus:border-[#2DD4BF]/70 rounded-2xl pr-10 pl-4 text-sm text-[#15161D] dark:text-white outline-none transition-colors"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <SecondaryButton variant="neutral" size="lg" onClick={() => setPrivateRoomOpen(false)}>
              إلغاء
            </SecondaryButton>
            <GoldButton type="submit" size="lg" disabled={creatingRoom}>
              {creatingRoom ? 'جاري الإنشاء...' : 'إنشاء ودخول الغرفة'}
            </GoldButton>
          </div>
        </form>
      </BottomSheetModal>
    </div>
  );
};
