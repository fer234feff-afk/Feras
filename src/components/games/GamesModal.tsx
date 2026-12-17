import React, { Suspense, lazy } from 'react';
import { GameType, UserProfile } from '../../types/app';
import { BottomSheetModal } from '../ui/LuxUI';

const Connect4Game = lazy(() =>
  import('./Connect4Game').then((m) => ({ default: m.Connect4Game }))
);
const DominoGame = lazy(() =>
  import('./DominoGame').then((m) => ({ default: m.DominoGame }))
);
const LudoGame = lazy(() =>
  import('./LudoGame').then((m) => ({ default: m.LudoGame }))
);
const UnoGame = lazy(() =>
  import('./UnoGame').then((m) => ({ default: m.UnoGame }))
);
const XoGame = lazy(() =>
  import('./XoGame').then((m) => ({ default: m.XoGame }))
);

const TITLES: Record<GameType, string> = {
  ludo: 'لودو الملكي',
  domino: 'دومينو النخبة',
  uno: 'كروت الألوان (UNO)',
  xo: 'تحدي XO المباشر',
  connect4: 'الأربعة في صف (1v1)',
};

const GameLoader: React.FC = () => (
  <div className="py-12 flex flex-col items-center justify-center gap-2.5">
    <div className="w-8 h-8 rounded-full border-2 border-[#F5B82E]/25 border-t-[#F5B82E] animate-spin" />
    <span className="text-xs font-bold text-[#9A9AA6]">جاري تجهيز اللعبة...</span>
  </div>
);

export const GamesModal: React.FC<{
  gameType: GameType | null;
  profile: UserProfile;
  roomId?: string;
  initialDuelId?: string | null;
  onClose: () => void;
}> = ({ gameType, profile, roomId, initialDuelId = null, onClose }) => {
  return (
    <BottomSheetModal
      open={Boolean(gameType)}
      onClose={onClose}
      title={gameType ? TITLES[gameType] : 'الألعاب'}
      maxWidthClass="md:max-w-xl"
    >
      <Suspense fallback={<GameLoader />}>
        {gameType === 'ludo' && <LudoGame profile={profile} roomId={roomId} />}
        {gameType === 'domino' && <DominoGame profile={profile} roomId={roomId} />}
        {gameType === 'uno' && <UnoGame profile={profile} roomId={roomId} />}
        {gameType === 'xo' && (
          <XoGame profile={profile} roomId={roomId} initialDuelId={initialDuelId} />
        )}
        {gameType === 'connect4' && (
          <Connect4Game profile={profile} roomId={roomId} initialDuelId={initialDuelId} />
        )}
      </Suspense>
    </BottomSheetModal>
  );
};
