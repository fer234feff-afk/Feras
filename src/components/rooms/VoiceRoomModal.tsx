import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DocumentData,
  QueryDocumentSnapshot,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import {
  ArrowDownToLine,
  AtSign,
  AudioLines,
  BarChart2,
  Bell,
  Check,
  ChevronRight,
  Coins,
  Crown,
  Film,
  Flame,
  Gift,
  Hand,
  LayoutGrid,
  Lock,
  LogOut,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pencil,
  PhoneOff,
  Plus,
  Power,
  Search,
  Settings,
  Share,
  Shield,
  ShieldOff,
  Smile,
  Sparkles,
  Swords,
  Timer,
  Trash2,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { OperationType, auth, db, handleFirestoreError } from '../../firebase';
import {
  cheerRoomPk,
  claimRoomLuckyBag,
  clearRoomMessages,
  createRoomLuckyBag,
  deleteRoomMessage,
  describeRoomJoinError,
  endRoomPk,
  joinLiveDuel,
  joinRoom,
  joinRoomSeat,
  leaveRoom,
  leaveRoomSeat,
  moderateMember,
  pairId,
  sendGift,
  sendRoomMessage,
  setHandRaised,
  setRoomLockedSeats,
  setRoomPassword,
  setSelfMute,
  setSpeakingState,
  startRoomPk,
  submitReport,
  syncRoomLiveState,
  toggleSeatLock,
  unbanFromRoom,
  updateRoomAppearance,
  updateRoomSettings,
  voteRoomPoll,
} from '../../services/firestoreService';
import {
  LiveKitVoiceController,
  LiveKitVoiceState,
  RoomLiveEvent,
  RoomStageActivityPayload,
} from '../../services/livekitRoomService';
import {
  SOUNDBOARD_EFFECTS,
  SoundboardFxDef,
  SoundboardFxId,
  renderSoundboardEffectToNodes,
  resolveSoundboardFx,
} from '../../services/roomSoundboard';
import {
  AppNotification,
  DEFAULT_ROOM_MOD_PERMISSIONS,
  Friendship,
  GIFT_MESSAGE_THEMES,
  GIFT_MOTION_EFFECTS,
  GameType,
  GiftDefinition,
  GiftMessageThemeId,
  GiftMotionEffectId,
  LiveDuel,
  ROOM_GIFT_CATALOG,
  ROOM_GIFT_MULTIPLIERS,
  Relationship,
  RoomBan,
  RoomLiveState,
  RoomLuckyBag,
  RoomMember,
  RoomMessage,
  RoomPk,
  UserProfile,
  VoiceRoom,
  WalletData,
  formatNum,
  formatShortRoomId,
  formatTimeAgo,
  getPublicRoomShareUrl,
  relationLevelProgress,
  relationTypeSpec,
  resolveGiftMotionEffect,
  resolveGiftTheme,
  roomLevelFor,
  tsMillis,
  vipChatBubbleStyle,
  formatRoomDisplayTitle,
} from '../../types/app';
import { SeatRelationLayer, SeatRelationLink, SeatRelationBadge } from './SeatRelationLayer';
import { GamesModal } from '../games/GamesModal';
import { FfCatBetModal } from '../games/ffCatBetModal';
import {
  ActionSheetOption,
  BottomSheetModal,
  GoldAvatar,
  GoldButton,
  SecondaryButton,
  SegmentedTabs,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';
import { addLocalAudioFiles, loadLocalTracks, removeLocalTrack } from '../../services/localMusicStore';
import { RoomEditAppearanceModal } from './RoomEditAppearanceModal';
import { RoomSeatTile } from './RoomSeatTile';
import { RoomMemberProfileSheet } from './RoomMemberProfileSheet';
import { RelationDetailModal } from '../relations/RelationDetailModal';
import { ROOM_BACKGROUNDS, RoomSettingsModal } from './RoomSettingsModal';
import {
  FloatingStageReaction,
  PkVictoryEvent,
  RoomStageEffectsOverlay,
  StageEntranceEvent,
  StageGiftShowcaseEvent,
  resolveGiftVisual,
} from './RoomStageEffectsOverlay';
import {
  RoomInfoModal,
  RoomLuckyBagModal,
  RoomMusicModal,
  RoomPkSetupModal,
  RoomReportModal,
  RoomToolsSheet,
  RoomTrack,
  RoomVideoItem,
  RoomVideoSetupModals,
  fmtSec,
} from './RoomToolsModals';

const DEMO = false;
const SEAT_INDICES = Array.from({ length: 16 }, (_, i) => i);
const SEAT_RELATION_CACHE_TTL_MS = 5 * 60 * 1000;
const seatRelationCache = new Map<string, { rel: Relationship | null; ts: number }>();

export interface FFFBridgeSeatUser {
  name?: string;
  displayName?: string;
  img?: string;
  avatarUrl?: string;
  muted?: boolean;
  talking?: boolean;
  h?: number;
}

export interface FFFRoomBridge {
  setSeat: (n: number, user: FFFBridgeSeatUser | null) => void;
  addMessage: (who: string, text: string) => void;
  setUser: (u: Record<string, unknown>) => void;
  showGift: (big: string, text: string) => void;
}

interface FFFBridgeWindow extends Window {
  FFFRoom?: FFFRoomBridge;
  ReactNativeWebView?: { postMessage: (payload: string) => void };
  flutter_inappwebview?: { callHandler: (name: string, payload: unknown) => void };
}

function emitFffEvent(type: string, data: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return;
  const payload = { type, ...data };
  window.dispatchEvent(new CustomEvent('fff', { detail: payload }));
  const bridgeWin = window as FFFBridgeWindow;
  try {
    bridgeWin.ReactNativeWebView?.postMessage(JSON.stringify(payload));
  } catch {
    // Non-blocking native bridge post
  }
  try {
    bridgeWin.flutter_inappwebview?.callHandler('fff', payload);
  } catch {
    // Non-blocking Flutter bridge post
  }
}

const ROOM_CHALLENGE_POOL: Array<{ mode: 'truth' | 'dare'; prompt: string }> = [
  { mode: 'truth', prompt: 'ما أكثر موقف محرج حصلك على المايك أو في جلسة أصدقاء؟' },
  { mode: 'dare', prompt: 'تحدي: قدّم إهداء صوتي أو بيت شعر مرتجل للغرفة الآن!' },
  { mode: 'truth', prompt: 'لو بيدك تمنح تاج الغرفة لشخص واحد متواجد الآن، من تختار؟' },
  { mode: 'dare', prompt: 'تحدي: غنّي أول سطر يخطر ببالك من أغنية خليجية لمدة 5 ثوانٍ!' },
  { mode: 'truth', prompt: 'ما أفضل صفة تبحث عنها في الصديق المقرب؟' },
  { mode: 'dare', prompt: 'تحدي: أرسل تفاعل 🔥👑 في الغرفة وامدح الجالس بجانبك!' },
  { mode: 'truth', prompt: 'كم ساعة تقضيها يومياً في الغرف الصوتية؟ وبصراحة!' },
  { mode: 'dare', prompt: 'تحدي: أطلق تحية حماسية لأهل الغرفة بصوت مذيع مباريات!' },
];

export const VoiceRoomModal: React.FC<{
  room: VoiceRoom;
  profile: UserProfile;
  wallet: WalletData | null;
  minimized: boolean;
  onMinimize: () => void;
  onRestore: () => void;
  onClose: () => void;
  onOpenUserProfile: (userId: string) => void;
}> = ({ room: initialRoom, profile, wallet, minimized, onMinimize, onRestore, onClose, onOpenUserProfile }) => {
  const [room, setRoom] = useState<VoiceRoom>(initialRoom);
  const roomShortId = formatShortRoomId(room.id);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [liveMessages, setLiveMessages] = useState<RoomMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<RoomMessage[]>([]);
  const [hasMoreOlderMessages, setHasMoreOlderMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const oldestMsgCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const lastRoomMsgTailIdRef = useRef<string | null>(null);
  const [bans, setBans] = useState<RoomBan[]>([]);
  const [liveState, setLiveState] = useState<RoomLiveState | null>(null);
  const [myPollChoice, setMyPollChoice] = useState<{ pollId: string; choice: 'A' | 'B' } | null>(null);
  const [luckyBags, setLuckyBags] = useState<RoomLuckyBag[]>([]);

  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [emojiTrayOpen, setEmojiTrayOpen] = useState(false);
  const [soundboardOpen, setSoundboardOpen] = useState(false);
  const [roomExitSheetOpen, setRoomExitSheetOpen] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);

  const [selectedMember, setSelectedMember] = useState<RoomMember | null>(null);
  const [emptySeatIdx, setEmptySeatIdx] = useState<number | null>(null);
  const [inviteSeatTarget, setInviteSeatTarget] = useState<number | null>(null);
  const [seatActionBusy, setSeatActionBusy] = useState(false);
  const [locallyMutedSeats, setLocallyMutedSeats] = useState<number[]>([]);

  const [listenersOpen, setListenersOpen] = useState(false);
  const [listenersFilter, setListenersFilter] = useState<'all' | 'raised'>('all');
  const [giftSheetOpen, setGiftSheetOpen] = useState(false);
  const [giftSheetTab, setGiftSheetTab] = useState<'send' | 'supporters'>('send');
  const [selectedGift, setSelectedGift] = useState<GiftDefinition>(ROOM_GIFT_CATALOG[0]);
  const [giftQuantity, setGiftQuantity] = useState<number>(1);
  const [giftRecipient, setGiftRecipient] = useState<{ id: string; name: string } | null>(null);
  const [sendingGift, setSendingGift] = useState(false);
  const [giftCustomMessage, setGiftCustomMessage] = useState('');
  const [giftThemeId, setGiftThemeId] = useState<GiftMessageThemeId>(() => {
    try {
      const saved = localStorage.getItem(`fff_gift_prefs_${profile.id}`);
      if (saved) {
        const parsed = JSON.parse(saved) as { themeId?: GiftMessageThemeId };
        return resolveGiftTheme(parsed.themeId).id;
      }
    } catch {
      // ignore storage errors
    }
    return 'royal_gold';
  });
  const [giftEffectId, setGiftEffectId] = useState<GiftMotionEffectId>(() => {
    try {
      const saved = localStorage.getItem(`fff_gift_prefs_${profile.id}`);
      if (saved) {
        const parsed = JSON.parse(saved) as { effectId?: GiftMotionEffectId };
        return resolveGiftMotionEffect(parsed.effectId).id;
      }
    } catch {
      // ignore storage errors
    }
    return 'golden_burst';
  });
  const [giftCustomizeOpen, setGiftCustomizeOpen] = useState(false);
  const [giftPreviewNonce, setGiftPreviewNonce] = useState(0);
  const [comboState, setComboState] = useState<{
    gift: GiftDefinition;
    quantity: number;
    recipient: { id: string; name: string };
    comboCount: number;
    customMessage?: string;
    themeId: GiftMessageThemeId;
    effectId: GiftMotionEffectId;
  } | null>(null);
  const comboTimerRef = useRef<number | null>(null);

  const [fxOverlay, setFxOverlay] = useState<{ id: number; big: string; text: string } | null>(null);
  const [giftShowcase, setGiftShowcase] = useState<StageGiftShowcaseEvent | null>(null);
  const fxTimerRef = useRef<number | null>(null);
  const giftShowcaseTimerRef = useRef<number | null>(null);

  const [bridgeSeats, setBridgeSeats] = useState<Record<number, FFFBridgeSeatUser>>({});
  const [bridgeMessages, setBridgeMessages] = useState<Array<{ id: string; who: string; text: string }>>([]);
  const bridgeUserMetaRef = useRef<{ name?: string; avatarUrl?: string }>({});

  const [dmOpen, setDmOpen] = useState(false);
  const [dmSearch, setDmSearch] = useState('');
  const [dmSection, setDmSection] = useState<'menu' | 'room_notifs' | 'friends' | 'system_notifs'>('menu');
  const [dmNotifs, setDmNotifs] = useState<AppNotification[]>([]);
  const [dmFriendships, setDmFriendships] = useState<Friendship[]>([]);

  const [entranceEvent, setEntranceEvent] = useState<StageEntranceEvent | null>(null);
  const [fxBurstText, setFxBurstText] = useState<string | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<FloatingStageReaction[]>([]);
  const [seatReactions, setSeatReactions] = useState<Record<number, { emoji: string; nonce: number }>>({});
  const [stageActivity, setStageActivity] = useState<RoomStageActivityPayload | null>(null);
  const [pkVictory, setPkVictory] = useState<PkVictoryEvent | null>(null);
  const [pkBurstNotice, setPkBurstNotice] = useState<{ team: 'A' | 'B'; text: string; nonce: number } | null>(null);
  const [pkSetupOpen, setPkSetupOpen] = useState(false);
  const [dismissedInviteIds, setDismissedInviteIds] = useState<string[]>([]);
  const [lkState, setLkState] = useState<LiveKitVoiceState>({
    status: 'idle',
    errorMessage: null,
    remoteAudioCount: 0,
    activeSpeakerIds: [],
    micPublished: false,
    mediaBroadcastActive: false,
  });

  const [toolsOpen, setToolsOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicQuery, setMusicQuery] = useState('');
  const [localTracks, setLocalTracks] = useState<RoomTrack[]>([]);
  const [addingTracks, setAddingTracks] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<RoomTrack | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicProgress, setMusicProgress] = useState(0);
  const [musicVolume, setMusicVolume] = useState(65);
  const [musicShuffle, setMusicShuffle] = useState(false);
  const [musicRepeat, setMusicRepeat] = useState(false);

  const [luckyBagModalOpen, setLuckyBagModalOpen] = useState(false);
  const [luckyBagBusy, setLuckyBagBusy] = useState(false);
  const [claimingBagId, setClaimingBagId] = useState<string | null>(null);
  const [ffCatModalOpen, setFfCatModalOpen] = useState(false);

  const [videoConfirmOpen, setVideoConfirmOpen] = useState(false);
  const [videoRemovedAlertOpen, setVideoRemovedAlertOpen] = useState(false);
  const [addVideoOpen, setAddVideoOpen] = useState(false);

  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number | null>(null);
  const [pkSecondsLeft, setPkSecondsLeft] = useState<number | null>(null);

  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestionInput, setPollQuestionInput] = useState('');
  const [pollOpt1Input, setPollOpt1Input] = useState('نعم 🔥');
  const [pollOpt2Input, setPollOpt2Input] = useState('لا 😅');
  const [votingPoll, setVotingPoll] = useState(false);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eventTitleInput, setEventTitleInput] = useState('');
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const [editAppearanceOpen, setEditAppearanceOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const [pkState, setPkState] = useState<RoomPk | null>(null);
  const [roomDuels, setRoomDuels] = useState<LiveDuel[]>([]);
  const [roomGameOpen, setRoomGameOpen] = useState<GameType | null>(null);
  const [activeRoomDuelId, setActiveRoomDuelId] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [headerCoverFailed, setHeaderCoverFailed] = useState(false);
  const [stageCoverFailed, setStageCoverFailed] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [serverConfirmedJoin, setServerConfirmedJoin] = useState(false);
  const [myRelationships, setMyRelationships] = useState<Relationship[]>([]);
  const [seatRelations, setSeatRelations] = useState<Record<string, Relationship | null>>({});
  const [detailRelationModal, setDetailRelationModal] = useState<Relationship | null>(null);

  const fetchedPairIdsRef = useRef<Set<string>>(new Set());
  const lastGiftIdRef = useRef<string | null>(null);
  const hadJoinedRef = useRef(false);
  const autoJoinAttemptedRef = useRef(false);
  const isLeavingRef = useRef(false);
  const membersInitRef = useRef(false);
  const membersRef = useRef<RoomMember[]>([]);
  const profileRef = useRef<UserProfile>(profile);
  const prevMemberIdsRef = useRef<Set<string>>(new Set());
  const prevVideoModeRef = useRef(false);
  const lastFxMsRef = useRef(0);
  const lastLocalFxMsRef = useRef(0);
  const musicBusAttachedRef = useRef(false);
  const lkConnectedRef = useRef(false);
  const timerDoneRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const livekitRef = useRef<LiveKitVoiceController | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const localTracksRef = useRef<RoomTrack[]>([]);
  const currentTrackRef = useRef<RoomTrack | null>(null);
  const musicRepeatRef = useRef(false);
  const musicShuffleRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const stageActivityTimerRef = useRef<number | null>(null);
  const pkVictoryTimerRef = useRef<number | null>(null);
  const lastStageTapRef = useRef(0);
  const pkSettledKeyRef = useRef<string | null>(null);
  const applyLiveEventRef = useRef<(event: RoomLiveEvent) => void>(() => {});
  const { showToast } = useToast();

  const isPermissionDenied = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') return false;
    const code = (err as { code?: unknown }).code;
    const message = (err as { message?: unknown }).message;
    return (
      code === 'permission-denied' ||
      (typeof message === 'string' && message.toLowerCase().includes('missing or insufficient permissions'))
    );
  };

  useEffect(() => {
    const handleFff = (e: Event) => {
      const detail = (e as CustomEvent<{ name?: string }>).detail;
      if (detail && detail.name === 'ffcat') {
        setFfCatModalOpen(true);
      }
    };
    window.addEventListener('fff', handleFff);
    return () => window.removeEventListener('fff', handleFff);
  }, []);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
  }, [speakerMuted]);

  const roomLogoSrc = room.logoUrl || room.coverUrl || '';

  useEffect(() => {
    setHeaderCoverFailed(false);
  }, [roomLogoSrc]);

  useEffect(() => {
    setStageCoverFailed(false);
  }, [room.coverUrl]);

  const triggerFxOverlay = (big: string, text: string) => {
    const id = Date.now();
    setFxOverlay({ id, big, text });
    if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    fxTimerRef.current = window.setTimeout(() => {
      setFxOverlay((prev) => (prev?.id === id ? null : prev));
    }, 2600);
  };

  const triggerGiftShowcase = (event: StageGiftShowcaseEvent) => {
    setGiftShowcase(event);
    if (giftShowcaseTimerRef.current) window.clearTimeout(giftShowcaseTimerRef.current);
    giftShowcaseTimerRef.current = window.setTimeout(() => {
      setGiftShowcase((prev) => (prev?.id === event.id ? null : prev));
    }, 4200);
  };

  useEffect(() => {
    return () => {
      if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
      if (giftShowcaseTimerRef.current) window.clearTimeout(giftShowcaseTimerRef.current);
    };
  }, []);

  // Play soft synthesized celebration chime
  const playChimeAudio = () => {
    if (speakerMutedRef.current) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.08);
        gain.gain.setValueAtTime(0.07, ctx.currentTime + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.08 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.08);
        osc.stop(ctx.currentTime + i * 0.08 + 0.38);
      });
      window.setTimeout(() => void ctx.close(), 1200);
    } catch {
      // Ignore AudioContext restriction errors
    }
  };

  // Live room document listener
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'voiceRooms', initialRoom.id),
      (snap) => {
        if (snap.exists()) {
          setRoom({ ...(snap.data() as VoiceRoom), id: snap.id });
        } else if (!isLeavingRef.current && !snap.metadata.fromCache) {
          isLeavingRef.current = true;
          setIsLeaving(true);
          showToast('تم إغلاق هذه الغرفة.', 'gold');
          onClose();
        }
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) return;
        handleFirestoreError(err, OperationType.GET, `voiceRooms/${initialRoom.id}`);
      }
    );
    return unsub;
  }, [initialRoom.id, onClose, showToast]);

  // Live room members listener + entry effects + kick/ban detection
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'voiceRooms', initialRoom.id, 'members'), limit(120)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as RoomMember);
        membersRef.current = list;
        setMembers(list);

        const stillInRoom = list.some((m) => m.userId === profile.id);
        if (stillInRoom) {
          hadJoinedRef.current = true;
          if (!snap.metadata.hasPendingWrites) {
            setServerConfirmedJoin(true);
          }
        } else if (hadJoinedRef.current && !isLeavingRef.current && snap.metadata.hasPendingWrites === false) {
          isLeavingRef.current = true;
          setIsLeaving(true);
          showToast('تم إخراجك من الغرفة.', 'error');
          onClose();
          return;
        } else if (
          !hadJoinedRef.current &&
          !isLeavingRef.current &&
          !snap.metadata.fromCache &&
          !snap.metadata.hasPendingWrites &&
          !autoJoinAttemptedRef.current
        ) {
          autoJoinAttemptedRef.current = true;
          if (!initialRoom.isPrivate || initialRoom.ownerId === profile.id) {
            void joinRoom({
              roomId: initialRoom.id,
              profile: profileRef.current,
              isPrivate: initialRoom.isPrivate,
              ownerId: initialRoom.ownerId,
            })
              .then((status) => {
                if (status === 'banned' && !isLeavingRef.current) {
                  isLeavingRef.current = true;
                  setIsLeaving(true);
                  showToast('أنت محظور من دخول هذه الغرفة.', 'error');
                  onClose();
                } else if (status === 'password_required' && !isLeavingRef.current) {
                  isLeavingRef.current = true;
                  setIsLeaving(true);
                  showToast('هذه الغرفة تتطلب كلمة مرور للدخول.', 'gold');
                  onClose();
                }
              })
              .catch((err) => {
                if (!isLeavingRef.current) {
                  isLeavingRef.current = true;
                  setIsLeaving(true);
                  showToast(describeRoomJoinError(err), 'error');
                  onClose();
                }
              });
          }
        }

        const nextIds = new Set(list.map((m) => m.userId));
        if (membersInitRef.current) {
          const newcomer = list.find(
            (m) => !prevMemberIdsRef.current.has(m.userId) && m.userId !== profile.id
          );
          if (newcomer) {
            setEntranceEvent({
              id: `${newcomer.userId}_${Date.now()}`,
              name: newcomer.displayName,
              avatarUrl: newcomer.avatarUrl,
              vipLevel: newcomer.vipLevel,
              frameId: newcomer.activeFrameId,
              entryEffectId:
                newcomer.vipLevel >= 14
                  ? 'entry_royal_meteor'
                  : newcomer.vipLevel >= 7 || Boolean(newcomer.activeFrameId)
                    ? 'entry_golden_falcon'
                    : '',
            });
            window.setTimeout(() => setEntranceEvent(null), 3800);
          }
        } else if (list.length > 0) {
          membersInitRef.current = true;
        }
        prevMemberIdsRef.current = nextIds;
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) return;
        handleFirestoreError(err, OperationType.LIST, `voiceRooms/${initialRoom.id}/members`);
      }
    );
    return unsub;
  }, [initialRoom.id, initialRoom.isPrivate, initialRoom.ownerId, profile.id, onClose, showToast]);

  const myMember = useMemo(
    () => members.find((m) => m.userId === profile.id) || null,
    [members, profile.id]
  );

  const isOwner = room.ownerId === profile.id;
  const isModerator = (isOwner || myMember?.role === 'host' || myMember?.role === 'moderator') && !isLeaving;
  const hasJoinedRoom = Boolean(myMember) && (serverConfirmedJoin || isOwner) && !isLeaving;

  const modPerms = room.modPermissions || DEFAULT_ROOM_MOD_PERMISSIONS;
  const canLockSeats = isOwner || (isModerator && modPerms.canLockSeats);
  const canMuteMembers = isOwner || (isModerator && modPerms.canMuteMembers);
  const canKickBan = isOwner || (isModerator && modPerms.canKickBan);
  const canManageMedia = isOwner || (isModerator && modPerms.canManageMedia);
  const canClearChat = isOwner || (isModerator && modPerms.canClearChat);

  const activeSeatCount = room.seatCount || 16;
  const activeSeatIndices = useMemo(
    () => SEAT_INDICES.slice(0, activeSeatCount),
    [activeSeatCount]
  );
  const seatPerm = room.seatPermission || 'all';
  const chatPerm = room.chatPermission || 'all';
  const canSendChat =
    isModerator ||
    chatPerm === 'all' ||
    (chatPerm === 'members' && myMember?.seatNumber !== null && myMember?.seatNumber !== undefined);
  const roomBgClass = (
    ROOM_BACKGROUNDS.find((b) => b.id === (room.backgroundId || 'default')) || ROOM_BACKGROUNDS[0]
  ).bgClass;

  // Live 1v1 multiplayer duels inside this voice room (deferred until joined & visible)
  useEffect(() => {
    if (!hasJoinedRoom || minimized) return;
    const unsub = onSnapshot(
      query(collection(db, 'liveDuels'), where('roomId', '==', initialRoom.id), limit(8)),
      (snap) => {
        setRoomDuels(
          snap.docs
            .map((d) => ({ ...(d.data() as Omit<LiveDuel, 'id'>), id: d.id }))
            .filter((d) => d.status === 'waiting' || d.status === 'active')
        );
      },
      () => {
        // non-blocking
      }
    );
    return unsub;
  }, [initialRoom.id, hasJoinedRoom, minimized]);

  // Live PK battle listener
  useEffect(() => {
    if (!hasJoinedRoom) return;
    const unsub = onSnapshot(
      doc(db, 'voiceRooms', initialRoom.id, 'pk', 'current'),
      (snap) => {
        setPkState(snap.exists() ? (snap.data() as RoomPk) : null);
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) {
          setPkState(null);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `voiceRooms/${initialRoom.id}/pk/current`);
      }
    );
    return unsub;
  }, [initialRoom.id, hasJoinedRoom]);

  // Synced liveState listener
  useEffect(() => {
    if (!hasJoinedRoom) return;
    const unsub = onSnapshot(
      doc(db, 'voiceRooms', initialRoom.id, 'liveState', 'current'),
      (snap) => {
        if (!snap.exists()) {
          setLiveState(null);
          return;
        }
        const data = snap.data() as RoomLiveState;
        setLiveState(data);

        if (data.fxTriggeredAtMs && data.fxTriggeredAtMs > lastFxMsRef.current) {
          const isInitial = lastFxMsRef.current === 0;
          lastFxMsRef.current = data.fxTriggeredAtMs;
          if (!isInitial || Date.now() - data.fxTriggeredAtMs < 6000) {
            const rawFx = data.fxName || 'sparkle::0::✨ مؤثرات احتفالية مفعّلة في الغرفة!';
            const parts = rawFx.split('::');
            const fxId = (parts.length >= 3 ? parts[0] : 'sparkle') as SoundboardFxId;
            const wasStreamedLive = parts.length >= 3 && parts[1] === '1';
            const banner =
              parts.length >= 3 ? parts.slice(2).join('::') : rawFx;

            setFxBurstText(banner);
            window.setTimeout(() => setFxBurstText(null), 2600);

            const isMyRecentTrigger = Math.abs(data.fxTriggeredAtMs - lastLocalFxMsRef.current) < 1800;
            const shouldPlayFallback =
              !isMyRecentTrigger && (!wasStreamedLive || !lkConnectedRef.current);

            if (shouldPlayFallback && !speakerMutedRef.current) {
              try {
                const Ctx =
                  window.AudioContext ||
                  (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
                if (Ctx) {
                  const ctx = new Ctx();
                  renderSoundboardEffectToNodes(ctx, fxId, [ctx.destination]);
                  window.setTimeout(() => void ctx.close(), 1800);
                }
              } catch {
                playChimeAudio();
              }
            }
          }
        }
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) {
          setLiveState(null);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `voiceRooms/${initialRoom.id}/liveState/current`);
      }
    );
    return unsub;
  }, [initialRoom.id, hasJoinedRoom]);

  // User's poll vote listener (only when a poll is active and room is visible)
  const activePollId = liveState?.pollId || '';
  useEffect(() => {
    if (!hasJoinedRoom || minimized || !activePollId) {
      if (!activePollId) setMyPollChoice(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'voiceRooms', initialRoom.id, 'pollVotes', profile.id),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { pollId: string; choice: 'A' | 'B' };
          setMyPollChoice(data);
        } else {
          setMyPollChoice(null);
        }
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) {
          setMyPollChoice(null);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `voiceRooms/${initialRoom.id}/pollVotes/${profile.id}`);
      }
    );
    return unsub;
  }, [initialRoom.id, profile.id, hasJoinedRoom, minimized, activePollId]);

  // Live Lucky Bags listener (paused while minimized)
  useEffect(() => {
    if (!hasJoinedRoom || minimized) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'voiceRooms', initialRoom.id, 'luckyBags'),
        orderBy('createdAt', 'desc'),
        limit(4)
      ),
      (snap) => {
        setLuckyBags(snap.docs.map((d) => ({ ...(d.data() as Omit<RoomLuckyBag, 'id'>), id: d.id })));
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) {
          setLuckyBags([]);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, `voiceRooms/${initialRoom.id}/luckyBags`);
      }
    );
    return unsub;
  }, [initialRoom.id, hasJoinedRoom, minimized]);

  // Live room messages listener (latest 35 for fast mobile open & lower read quota)
  useEffect(() => {
    if (!hasJoinedRoom) return;
    setOlderMessages([]);
    setHasMoreOlderMessages(false);
    oldestMsgCursorRef.current = null;
    lastRoomMsgTailIdRef.current = null;

    const q = query(
      collection(db, 'voiceRooms', initialRoom.id, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(35)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<RoomMessage, 'id'>), id: d.id }))
          .reverse();
        setLiveMessages(list);
        if (!oldestMsgCursorRef.current && snap.docs.length > 0) {
          oldestMsgCursorRef.current = snap.docs[snap.docs.length - 1];
          setHasMoreOlderMessages(snap.docs.length === 35);
        } else if (snap.docs.length < 35) {
          setHasMoreOlderMessages(false);
        }
        const latestGift = [...list].reverse().find((m) => m.type === 'gift');
        if (latestGift && latestGift.id !== lastGiftIdRef.current) {
          if (lastGiftIdRef.current !== null) {
            const visual = resolveGiftVisual(latestGift.giftName);
            const recLabel = latestGift.recipientName || 'الغرفة';
            const senderMember = membersRef.current.find((m) => m.userId === latestGift.senderId);
            const effectSpec = resolveGiftMotionEffect(latestGift.giftEffect);
            triggerGiftShowcase({
              id: latestGift.id,
              senderName: latestGift.senderName,
              senderAvatar: senderMember?.avatarUrl || '',
              senderVipLevel: latestGift.senderVipLevel || 0,
              recipientName: recLabel,
              giftName: latestGift.giftName,
              giftCoins: latestGift.giftCoins || 0,
              emoji: visual.emoji,
              tierColor: visual.tierColor,
              quantity: visual.quantity,
              customMessage: latestGift.giftMessage,
              themeId: latestGift.giftTheme,
              effectId: latestGift.giftEffect,
            });
            triggerLiveEmojiReaction(visual.emoji, Math.min(7, Math.max(3, visual.quantity)));
            if (effectSpec.particles[0]) {
              triggerLiveEmojiReaction(effectSpec.particles[0], 3);
            }
            playChimeAudio();
          }
          lastGiftIdRef.current = latestGift.id;
        } else if (lastGiftIdRef.current === null) {
          lastGiftIdRef.current = latestGift?.id || 'init';
        }
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) {
          return;
        }
        handleFirestoreError(err, OperationType.LIST, `voiceRooms/${initialRoom.id}/messages`);
      }
    );
    return unsub;
  }, [initialRoom.id, hasJoinedRoom]);

  const messages = useMemo(() => {
    const liveIds = new Set(liveMessages.map((m) => m.id));
    return [...olderMessages.filter((m) => !liveIds.has(m.id)), ...liveMessages];
  }, [olderMessages, liveMessages]);

  const handleLoadOlderRoomMessages = async () => {
    if (!oldestMsgCursorRef.current || loadingOlderMessages) return;
    setLoadingOlderMessages(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'voiceRooms', initialRoom.id, 'messages'),
          orderBy('createdAt', 'desc'),
          startAfter(oldestMsgCursorRef.current),
          limit(40)
        )
      );
      const olderChunk = snap.docs
        .map((d) => ({ ...(d.data() as Omit<RoomMessage, 'id'>), id: d.id }))
        .reverse();
      setOlderMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...olderChunk.filter((m) => !seen.has(m.id)), ...prev];
      });
      oldestMsgCursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreOlderMessages(snap.docs.length === 40);
    } catch {
      // Non-blocking pagination
    } finally {
      setLoadingOlderMessages(false);
    }
  };

  const latestRoomMsgKey =
    bridgeMessages.length > 0
      ? `b_${bridgeMessages[bridgeMessages.length - 1].id}`
      : messages.length > 0
        ? `m_${messages[messages.length - 1].id}`
        : null;

  useEffect(() => {
    if (!minimized && latestRoomMsgKey && latestRoomMsgKey !== lastRoomMsgTailIdRef.current) {
      chatEndRef.current?.scrollIntoView({
        behavior: lastRoomMsgTailIdRef.current === null ? 'auto' : 'smooth',
      });
      lastRoomMsgTailIdRef.current = latestRoomMsgKey;
    }
  }, [latestRoomMsgKey, minimized]);

  // Real notifications & friend requests when DM/Inbox drawer is open
  useEffect(() => {
    if (!dmOpen || !hasJoinedRoom) return;
    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('userId', '==', profile.id),
        orderBy('createdAt', 'desc'),
        limit(25)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<AppNotification, 'id'>), id: d.id }));
        setDmNotifs(list);
      },
      () => {
        // non-blocking
      }
    );
    const unsubFriends = onSnapshot(
      query(
        collection(db, 'friendships'),
        where('users', 'array-contains', profile.id),
        orderBy('updatedAt', 'desc'),
        limit(25)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Friendship, 'id'>), id: d.id }));
        setDmFriendships(list);
      },
      () => {
        // non-blocking
      }
    );
    return () => {
      unsubNotifs();
      unsubFriends();
    };
  }, [dmOpen, hasJoinedRoom, profile.id]);

  // Bans listener (moderators only when settings sheet is open — avoids continuous reads)
  useEffect(() => {
    if (!isModerator || !settingsOpen) return;
    const unsub = onSnapshot(
      query(collection(db, 'voiceRooms', initialRoom.id, 'bans'), limit(50)),
      (snap) => setBans(snap.docs.map((d) => d.data() as RoomBan)),
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) {
          setBans([]);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, `voiceRooms/${initialRoom.id}/bans`);
      }
    );
    return unsub;
  }, [initialRoom.id, isModerator, settingsOpen]);

  // Force seated user off seat when room switches to Video Mode
  const videoMode = Boolean(liveState?.videoMode);
  useEffect(() => {
    if (videoMode && !prevVideoModeRef.current && myMember && myMember.seatNumber !== null) {
      void leaveRoomSeat(room.id, profile.id, myMember.role);
      setVideoRemovedAlertOpen(true);
    }
    prevVideoModeRef.current = videoMode;
  }, [videoMode, myMember, room.id, profile.id]);

  // Enforce global seat mute synced via liveState.mutedSeats
  const globalMutedSeats = liveState?.mutedSeats || [];
  useEffect(() => {
    if (!myMember || myMember.seatNumber === null) return;
    if (globalMutedSeats.includes(myMember.seatNumber) && !myMember.isMuted) {
      void setSelfMute(room.id, profile.id, true);
    }
  }, [globalMutedSeats, myMember, room.id, profile.id]);

  // Synced countdown timer ticker
  useEffect(() => {
    const endsAt = liveState?.timerEndsAtMs || 0;
    if (!endsAt || endsAt <= Date.now()) {
      setTimerSecondsLeft(null);
      return;
    }
    timerDoneRef.current = false;
    const updateTick = () => {
      const rem = Math.ceil((endsAt - Date.now()) / 1000);
      if (rem <= 0) {
        setTimerSecondsLeft(null);
        if (!timerDoneRef.current) {
          timerDoneRef.current = true;
          showToast('انتهى وقت المؤقت في الغرفة!', 'gold');
        }
        return;
      }
      setTimerSecondsLeft(rem);
    };
    updateTick();
    const id = window.setInterval(updateTick, 1000);
    return () => clearInterval(id);
  }, [liveState?.timerEndsAtMs, showToast]);

  // PK countdown ticker + automatic victory celebration banner on timer end
  useEffect(() => {
    if (!pkState?.isActive || !pkState.endsAtMs) {
      setPkSecondsLeft(null);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((pkState.endsAtMs - Date.now()) / 1000));
      setPkSecondsLeft(rem);
      if (rem === 0) {
        const settleKey = `${pkState.endsAtMs}`;
        if (pkSettledKeyRef.current !== settleKey) {
          pkSettledKeyRef.current = settleKey;
          const isTie = pkState.teamAScore === pkState.teamBScore;
          const winnerLabel = isTie
            ? 'تعادل مثير بين الفريقين!'
            : pkState.teamAScore > pkState.teamBScore
              ? `فاز ${pkState.teamAName} بالتحدي!`
              : `فاز ${pkState.teamBName} بالتحدي!`;
          setPkVictory({
            id: settleKey,
            winnerLabel,
            teamAName: pkState.teamAName,
            teamAScore: pkState.teamAScore,
            teamBName: pkState.teamBName,
            teamBScore: pkState.teamBScore,
            isTie,
          });
          playChimeAudio();
          if (pkVictoryTimerRef.current) window.clearTimeout(pkVictoryTimerRef.current);
          pkVictoryTimerRef.current = window.setTimeout(() => setPkVictory(null), 5500);
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [pkState?.isActive, pkState?.endsAtMs, pkState?.teamAScore, pkState?.teamBScore, pkState?.teamAName, pkState?.teamBName]);

  useEffect(() => {
    localTracksRef.current = localTracks;
  }, [localTracks]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    musicRepeatRef.current = musicRepeat;
  }, [musicRepeat]);

  useEffect(() => {
    musicShuffleRef.current = musicShuffle;
  }, [musicShuffle]);

  // Real HTML5 Local Audio Playback Engine & IndexedDB hydration
  useEffect(() => {
    let cancelled = false;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = Math.max(0, Math.min(1, musicVolume / 100));
    audio.muted = speakerMutedRef.current;
    audioRef.current = audio;

    const handleLoadedMetadata = () => {
      const cur = currentTrackRef.current;
      if (!cur) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const rounded = Math.round(audio.duration);
        if (cur.durationSec === 0 && rounded > 0) {
          setCurrentTrack((prev) =>
            prev && prev.id === cur.id ? { ...prev, durationSec: rounded } : prev
          );
          setLocalTracks((prev) =>
            prev.map((t) => (t.id === cur.id ? { ...t, durationSec: rounded } : t))
          );
        }
      }
    };

    const handleTimeUpdate = () => {
      setMusicProgress(Math.floor(audio.currentTime));
    };

    const handleEnded = () => {
      if (musicRepeatRef.current) {
        audio.currentTime = 0;
        setMusicProgress(0);
        void audio.play().catch(() => {
          setMusicPlaying(false);
        });
        return;
      }

      const list = localTracksRef.current;
      const cur = currentTrackRef.current;
      if (list.length <= 1) {
        audio.currentTime = 0;
        setMusicProgress(0);
        setMusicPlaying(false);
        return;
      }

      const idx = cur ? list.findIndex((t) => t.id === cur.id) : -1;
      let nextIdx = (idx + 1) % list.length;
      if (musicShuffleRef.current) {
        nextIdx = Math.floor(Math.random() * list.length);
        if (nextIdx === idx) nextIdx = (idx + 1) % list.length;
      }
      setCurrentTrack(list[nextIdx]);
      setMusicProgress(0);
      setMusicPlaying(true);
    };

    const handleError = () => {
      if (!currentTrackRef.current) return;
      setMusicPlaying(false);
      showToast('تعذر تشغيل هذا الملف الصوتي من الجهاز.', 'error');
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    void loadLocalTracks().then((tracks) => {
      if (cancelled) {
        tracks.forEach((t) => URL.revokeObjectURL(t.objectUrl));
        return;
      }
      setLocalTracks(tracks);
      if (tracks.length > 0) {
        setCurrentTrack((prev) => prev ?? tracks[0]);
      }
    });

    return () => {
      cancelled = true;
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
      loadedTrackIdRef.current = null;
      localTracksRef.current.forEach((t) => URL.revokeObjectURL(t.objectUrl));
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack) {
      audio.pause();
      if (loadedTrackIdRef.current !== null) {
        audio.removeAttribute('src');
        audio.load();
        loadedTrackIdRef.current = null;
      }
      return;
    }

    const trackChanged = loadedTrackIdRef.current !== currentTrack.id;
    if (trackChanged) {
      loadedTrackIdRef.current = currentTrack.id;
      audio.src = currentTrack.objectUrl;
      audio.currentTime = 0;
    }

    if (musicPlaying) {
      if (audio.paused || trackChanged) {
        void audio.play().catch((err) => {
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') return;
          setMusicPlaying(false);
          showToast('تعذر تشغيل الملف الصوتي من الجهاز.', 'error');
        });
      }
    } else if (!audio.paused) {
      audio.pause();
    }
  }, [currentTrack, musicPlaying, showToast]);

  // LiveKit real-time multi-user audio controller + DataChannel event bus
  useEffect(() => {
    const controller = new LiveKitVoiceController(setLkState, (ev) => {
      applyLiveEventRef.current(ev);
    });
    livekitRef.current = controller;
    return () => {
      livekitRef.current = null;
      if (stageActivityTimerRef.current) window.clearTimeout(stageActivityTimerRef.current);
      if (pkVictoryTimerRef.current) window.clearTimeout(pkVictoryTimerRef.current);
      void controller.disconnect();
    };
  }, [initialRoom.id]);

  // Real Web Audio API Microphone capture + LiveKit track sync when seated and unmuted
  const isUnmutedOnSeat = Boolean(
    !isLeaving &&
      myMember &&
      myMember.seatNumber !== null &&
      !myMember.isMuted &&
      !myMember.mutedByModerator &&
      !globalMutedSeats.includes(myMember.seatNumber)
  );
  const canPublishVoice = Boolean(
    !isLeaving && myMember && myMember.seatNumber !== null && !myMember.mutedByModerator
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (musicPlaying && livekitRef.current && !musicBusAttachedRef.current) {
      musicBusAttachedRef.current = livekitRef.current.attachMusicElement(audio);
    }

    if (musicBusAttachedRef.current && livekitRef.current) {
      audio.volume = 1;
      audio.muted = false;
      void livekitRef.current.syncMusicOutput({
        volume: musicVolume,
        speakerMuted,
        playing: musicPlaying,
      });
    } else {
      audio.volume = Math.max(0, Math.min(1, musicVolume / 100));
      audio.muted = speakerMuted;
    }
  }, [musicVolume, speakerMuted, musicPlaying, lkState.status, canPublishVoice]);

  // Connect & sync LiveKit room permissions & microphone publish state
  useEffect(() => {
    if (!hasJoinedRoom || !livekitRef.current) return;
    void livekitRef.current.syncPublishCapabilityAndMic({
      roomId: initialRoom.id,
      displayName: profile.displayName,
      canPublish: canPublishVoice,
      micEnabled: isUnmutedOnSeat,
      getIdToken: async (forceRefresh = false) =>
        auth.currentUser ? auth.currentUser.getIdToken(forceRefresh) : null,
    });
  }, [hasJoinedRoom, initialRoom.id, profile.displayName, canPublishVoice, isUnmutedOnSeat]);

  // Apply speaker-mute & per-seat mute filters onto live remote participant audio tracks
  useEffect(() => {
    if (!livekitRef.current) return;
    const mutedUserIds = members
      .filter(
        (m) =>
          m.seatNumber !== null &&
          (locallyMutedSeats.includes(m.seatNumber) || globalMutedSeats.includes(m.seatNumber))
      )
      .map((m) => m.userId);
    livekitRef.current.updateOutputSettings({ speakerMuted, mutedUserIds });
  }, [speakerMuted, locallyMutedSeats, globalMutedSeats, members]);

  const lastLkErrorRef = useRef<string | null>(null);
  useEffect(() => {
    lkConnectedRef.current = lkState.status === 'connected';
    if (lkState.status === 'error' && lkState.errorMessage && lkState.errorMessage !== lastLkErrorRef.current) {
      lastLkErrorRef.current = lkState.errorMessage;
      showToast(lkState.errorMessage, 'error');
    } else if (lkState.status === 'connected') {
      lastLkErrorRef.current = null;
    }
  }, [lkState.status, lkState.errorMessage, showToast]);

  useEffect(() => {
    if (!isUnmutedOnSeat) {
      setMicLevel(0);
      return;
    }

    if (lkState.status === 'connecting' || lkState.status === 'reconnecting') {
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let ownsStream = false;
    let audioCtx: AudioContext | null = null;
    let intervalId: number | null = null;
    let lastSpeaking = false;

    const startMicAnalyser = async () => {
      try {
        const lkTrack = livekitRef.current?.getLocalAudioTrack();
        if (lkTrack) {
          stream = new MediaStream([lkTrack]);
          ownsStream = false;
        } else if (lkState.status === 'connected') {
          // Wait for LiveKit mic publication update rather than opening a duplicate mic capture
          return;
        } else {
          if (!navigator.mediaDevices?.getUserMedia) return;
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          ownsStream = true;
        }

        if (cancelled) {
          if (ownsStream && stream) stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new Ctx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        intervalId = window.setInterval(() => {
          analyser.getByteFrequencyData(data);
          const startBin = 2;
          const endBin = Math.min(data.length, 42);
          let sum = 0;
          for (let i = startBin; i < endBin; i++) sum += data[i];
          const avg = sum / Math.max(1, endBin - startBin);
          setMicLevel(Math.min(100, Math.round(avg * 1.45)));
          const speakingNow = avg > 8;
          if (speakingNow !== lastSpeaking) {
            lastSpeaking = speakingNow;
            void setSpeakingState(initialRoom.id, profile.id, speakingNow);
          }
        }, 240);
      } catch {
        showToast('لم يتم السماح بالوصول للميكروفون، تم تفعيل وضع الكتم.', 'error');
        await setSelfMute(initialRoom.id, profile.id, true);
      }
    };

    void startMicAnalyser();

    return () => {
      cancelled = true;
      if (intervalId !== null) clearInterval(intervalId);
      if (ownsStream && stream) stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close();
      if (lastSpeaking && !isLeavingRef.current) {
        void setSpeakingState(initialRoom.id, profile.id, false);
      }
    };
  }, [isUnmutedOnSeat, lkState.status, lkState.micPublished, initialRoom.id, profile.id, showToast]);

  const seatMap = useMemo(() => {
    const map = new Map<number, RoomMember>();
    for (const m of members) {
      if (typeof m.seatNumber === 'number') {
        map.set(m.seatNumber, m);
      }
    }
    return map;
  }, [members]);

  // Listen to current user's relationships in real time (only once joined & visible)
  useEffect(() => {
    if (!hasJoinedRoom || minimized) return;
    const q = query(
      collection(db, 'relationships'),
      where('users', 'array-contains', profile.id),
      limit(35)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMyRelationships(
          snap.docs.map((d) => ({ ...(d.data() as Omit<Relationship, 'id'>), id: d.id }))
        );
      },
      () => {
        // non-blocking
      }
    );
    return unsub;
  }, [profile.id, hasJoinedRoom, minimized]);

  // Resolve public relationships for occupied seat pairs (deferred + 5-min cache to cut read spikes)
  useEffect(() => {
    if (!hasJoinedRoom || minimized) return;
    const cachedEntries: Array<readonly [string, Relationship | null]> = [];
    const pairsToCheck: Array<{ pid: string }> = [];
    const occupiedEntries = Array.from(seatMap.entries());
    const now = Date.now();

    for (let i = 0; i < occupiedEntries.length; i++) {
      for (let j = i + 1; j < occupiedEntries.length; j++) {
        const [, occA] = occupiedEntries[i];
        const [, occB] = occupiedEntries[j];
        if (!occA || !occB || occA.userId === occB.userId) continue;
        if (occA.userId === profile.id || occB.userId === profile.id) continue;
        const pid = pairId(occA.userId, occB.userId);
        if (fetchedPairIdsRef.current.has(pid)) continue;
        const cached = seatRelationCache.get(pid);
        if (cached && now - cached.ts < SEAT_RELATION_CACHE_TTL_MS) {
          fetchedPairIdsRef.current.add(pid);
          cachedEntries.push([pid, cached.rel]);
          continue;
        }
        fetchedPairIdsRef.current.add(pid);
        pairsToCheck.push({ pid });
      }
    }

    if (cachedEntries.length > 0) {
      setSeatRelations((prev) => {
        const next = { ...prev };
        cachedEntries.forEach(([pid, rel]) => {
          next[pid] = rel;
        });
        return next;
      });
    }

    if (pairsToCheck.length === 0) return;

    // Defer slightly so room stage & audio initialize first, and cap batch to 20 reads
    const batch = pairsToCheck.slice(0, 20);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all(
        batch.map(async ({ pid }) => {
          try {
            const snap = await getDoc(doc(db, 'relationships', pid));
            const rel = snap.exists()
              ? ({ ...(snap.data() as Omit<Relationship, 'id'>), id: snap.id } as Relationship)
              : null;
            seatRelationCache.set(pid, { rel, ts: Date.now() });
            return [pid, rel] as const;
          } catch {
            fetchedPairIdsRef.current.delete(pid);
            return [pid, null] as const;
          }
        })
      ).then((entries) => {
        if (cancelled) return;
        setSeatRelations((prev) => {
          const next = { ...prev };
          entries.forEach(([pid, rel]) => {
            next[pid] = rel;
          });
          return next;
        });
      });
    }, 750);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [seatMap, profile.id, hasJoinedRoom, minimized]);

  const myRelationMap = useMemo(() => {
    const map = new Map<string, Relationship>();
    myRelationships.forEach((rel) => {
      map.set(rel.id, rel);
    });
    return map;
  }, [myRelationships]);

  const getActivePairRelation = (uidA?: string, uidB?: string): Relationship | null => {
    if (!uidA || !uidB || uidA === uidB) return null;
    const pid = pairId(uidA, uidB);
    const rel = myRelationMap.get(pid) ?? seatRelations[pid] ?? null;
    return rel && rel.status === 'active' ? rel : null;
  };

  const seatRelationLinks = useMemo(() => {
    const list: SeatRelationLink[] = [];
    const occupiedEntries = Array.from(seatMap.entries());

    for (let i = 0; i < occupiedEntries.length; i++) {
      for (let j = i + 1; j < occupiedEntries.length; j++) {
        const [seatA, occA] = occupiedEntries[i];
        const [seatB, occB] = occupiedEntries[j];
        if (!occA || !occB || occA.userId === occB.userId) continue;

        const rel = getActivePairRelation(occA.userId, occB.userId);
        if (rel && rel.status === 'active') {
          const pid = pairId(occA.userId, occB.userId);
          const lvl = relationLevelProgress(rel.interactionPoints || 0).level;
          list.push({
            id: pid,
            rel,
            seatA,
            seatB,
            speaking: Boolean(occA.isSpeaking || occB.isSpeaking),
            level: lvl,
          });
        }
      }
    }
    return list;
  }, [seatMap, myRelationships, seatRelations]);

  const seatRelationBadges = useMemo(() => {
    const map: Record<number, SeatRelationBadge> = {};
    const occupiedEntries = Array.from(seatMap.entries());

    occupiedEntries.forEach(([seatIdx, occupant]) => {
      if (!occupant) return;
      const relMatches: Relationship[] = [];

      occupiedEntries.forEach(([otherSeatIdx, otherOccupant]) => {
        if (otherSeatIdx === seatIdx || !otherOccupant || otherOccupant.userId === occupant.userId) return;
        const rel = getActivePairRelation(occupant.userId, otherOccupant.userId);
        if (rel && rel.status === 'active') {
          relMatches.push(rel as Relationship);
        }
      });

      const bestRel = relMatches.reduce<Relationship | null>((max, curr) => {
        if (!max) return curr;
        const lvlMax = relationLevelProgress(max.interactionPoints || 0).level;
        const lvlCurr = relationLevelProgress(curr.interactionPoints || 0).level;
        return lvlCurr > lvlMax ? curr : max;
      }, null);

      if (bestRel) {
        const spec = relationTypeSpec(bestRel.relationType);
        const lvl = relationLevelProgress(bestRel.interactionPoints || 0).level;
        map[seatIdx] = {
          accentHex: spec.accentHex,
          beamDeep: spec.beamDeep,
          beamGlow: spec.beamGlow,
          level: lvl,
          symbol: spec.beamSymbol,
          label: spec.label,
          relationType: spec.id,
        };
      }
    });

    return map;
  }, [seatMap, myRelationships, seatRelations]);

  const seatsContainerRef = useRef<HTMLDivElement>(null);

  const listeners = useMemo(() => members.filter((m) => m.seatNumber === null), [members]);
  const handRaisedMembers = useMemo(
    () => listeners.filter((m) => m.handRaised),
    [listeners]
  );

  // Claimable lucky bags for current user
  const claimableBags = useMemo(
    () => luckyBags.filter((b) => b.sharesRemaining > 0 && !b.claimedBy.includes(profile.id)),
    [luckyBags, profile.id]
  );

  // Incoming seat invite directed to current user while listening
  const pendingSeatInvite = useMemo(() => {
    if (!myMember || myMember.seatNumber !== null) return null;
    const nowMs = Date.now();
    return (
      [...messages]
        .reverse()
        .find(
          (m) =>
            m.type === 'system' &&
            m.giftName === 'seat_invite' &&
            m.recipientName === profile.displayName &&
            m.giftCoins >= 1 &&
            m.giftCoins <= 16 &&
            !dismissedInviteIds.includes(m.id) &&
            (tsMillis(m.createdAt) === 0 || nowMs - tsMillis(m.createdAt) < 120000)
        ) || null
    );
  }, [messages, myMember, profile.displayName, dismissedInviteIds]);

  const firstOpenSeatIdx = useMemo(
    () =>
      activeSeatIndices.find(
        (idx) => !seatMap.has(idx) && !(room.lockedSeats || []).includes(idx)
      ) ?? null,
    [activeSeatIndices, seatMap, room.lockedSeats]
  );

  const handleSeatTap = (seatIdx: number) => {
    const occupant = seatMap.get(seatIdx);
    if (occupant) {
      setSelectedMember(occupant);
      return;
    }
    if (!isModerator) {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(10);
        } catch {
          // ignore
        }
      }
      void handleSitOnEmptySeat(seatIdx);
      return;
    }
    setEmptySeatIdx(seatIdx);
  };

  const handleSitOnEmptySeat = async (seatIdx: number, bypassMemberRule = false) => {
    if (seatActionBusy) return;
    if (seatIdx < 0 || seatIdx >= activeSeatCount) {
      showToast('هذا المقعد غير متاح في إعدادات الغرفة الحالية.', 'error');
      return;
    }
    const isLocked = room.lockedSeats?.includes(seatIdx);
    if (isLocked) {
      triggerFxOverlay('', 'المقعد مقفل');
      showToast('هذا المقعد مقفل من إدارة الغرفة.', 'error');
      return;
    }
    if (videoMode) {
      setEmptySeatIdx(null);
      setVideoRemovedAlertOpen(true);
      return;
    }
    if (!myMember) return;
    if (
      seatPerm === 'members' &&
      !isModerator &&
      !bypassMemberRule &&
      myMember.seatNumber === null
    ) {
      showToast('الجلوس مقتصر على الأعضاء المعتمدين أو بدعوة — ارفع يدك لطلب المايك.', 'error');
      return;
    }
    setSeatActionBusy(true);
    try {
      await joinRoomSeat({
        roomId: room.id,
        uid: profile.id,
        seatNumber: seatIdx,
        currentRole: myMember.role,
        mutedByModerator: myMember.mutedByModerator,
        displayName: profile.displayName,
      });
      setEmptySeatIdx(null);
      emitFffEvent('takeSeat', { seat: seatIdx + 1, roomId: room.id });
      showToast(`أنت الآن على المقعد ${seatIdx + 1} 🎙️`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر الجلوس على المقعد.';
      showToast(msg, 'error');
    } finally {
      setSeatActionBusy(false);
    }
  };

  const handleToggleMic = async () => {
    if (!myMember) return;
    if (myMember.seatNumber === null) {
      triggerFxOverlay('', 'اجلس على مقعد أول');
      showToast('اجلس على أحد المقاعد أولاً لاستخدام المايك.', 'error');
      return;
    }
    if (myMember.isMuted && myMember.mutedByModerator) {
      showToast('تم كتمك من قِبل المشرف ولا يمكنك فتح المايك بنفسك.', 'error');
      return;
    }
    if (myMember.isMuted && globalMutedSeats.includes(myMember.seatNumber)) {
      showToast('هذا المقعد مكتوم حالياً من إدارة الغرفة.', 'error');
      return;
    }
    const nextMuted = !myMember.isMuted;
    await setSelfMute(room.id, profile.id, nextMuted);
    emitFffEvent('mic', { muted: nextMuted, roomId: room.id });
  };

  const handleLeaveRoom = async () => {
    if (isLeavingRef.current) return;
    isLeavingRef.current = true;
    hadJoinedRef.current = false;
    setIsLeaving(true);
    setMusicPlaying(false);
    void livekitRef.current?.disconnect();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 40));
    try {
      await leaveRoom(room.id, profile.id);
    } finally {
      onClose();
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSendChat) {
      showToast(
        chatPerm === 'moderators'
          ? 'الدردشة متاحة للمشرفين فقط.'
          : 'الدردشة متاحة للجالسين على المقاعد فقط.',
        'error'
      );
      return;
    }
    const text = chatInput.trim();
    if (!text) return;
    setSendingChat(true);
    try {
      await sendRoomMessage({ roomId: room.id, profile, text });
      emitFffEvent('message', { text, roomId: room.id });
      setChatInput('');
    } catch {
      showToast('تعذر إرسال الرسالة.', 'error');
    } finally {
      setSendingChat(false);
    }
  };

  const handleShareRoom = async () => {
    emitFffEvent('share', { roomId: room.id, roomShortId });
    const roomUrl = getPublicRoomShareUrl(room.id);
    const txt = `انضم لغرفتي الصوتية "${room.title}" في FFF KSA (ID: ${roomShortId})\n${roomUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: room.title, text: txt, url: roomUrl });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fallback to clipboard if share API fails for a non-cancel reason
      }
    }
    try {
      await navigator.clipboard.writeText(txt);
      triggerFxOverlay('', 'تم نسخ رابط الغرفة');
      showToast('تم نسخ رابط ودعوة الغرفة', 'success');
    } catch {
      showToast(`معرّف الغرفة: ${roomShortId}`, 'gold');
    }
  };

  const handleConfirmEnableVideo = async () => {
    setVideoConfirmOpen(false);
    if (!canManageMedia) {
      showToast('تشغيل وضع الفيديو غير مفعل لصلاحيتك حالياً.', 'error');
      return;
    }
    if (myMember && myMember.seatNumber !== null) {
      await leaveRoomSeat(room.id, profile.id, myMember.role);
      setVideoRemovedAlertOpen(true);
    }
    await syncRoomLiveState(room.id, profile.id, { videoMode: true });
    await sendRoomMessage({
      roomId: room.id,
      profile,
      type: 'system',
      text: `🎬 فعّل ${profile.displayName} وضع عرض الفيديو الجماعي في الغرفة`,
    });
  };

  const handleTriggerSoundboard = async (fx: SoundboardFxDef) => {
    const now = Date.now();
    lastLocalFxMsRef.current = now;
    setFxBurstText(fx.bannerText);
    window.setTimeout(() => setFxBurstText(null), 2400);

    const streamedLive = livekitRef.current
      ? await livekitRef.current.playSoundboardEffect(fx.id, speakerMutedRef.current)
      : false;

    if (isModerator || myMember?.seatNumber !== null) {
      try {
        if (isModerator) {
          await syncRoomLiveState(room.id, profile.id, {
            fxName: `${fx.id}::${streamedLive ? '1' : '0'}::${fx.bannerText}`,
            fxTriggeredAtMs: now,
          });
        }
      } catch {
        // Non-blocking
      }
    }
  };

  const handlePlayFxChime = async () => {
    setEmojiTrayOpen(false);
    setSoundboardOpen(true);
    await handleTriggerSoundboard(resolveSoundboardFx('sparkle'));
  };

  const scheduleComboDismiss = () => {
    if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
    comboTimerRef.current = window.setTimeout(() => {
      setComboState(null);
    }, 5500);
  };

  useEffect(() => {
    return () => {
      if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
    };
  }, []);

  const supportersLeaderboard = useMemo(() => {
    const map = new Map<
      string,
      { userId: string; name: string; vipLevel: number; avatarUrl: string; totalCoins: number; giftCount: number }
    >();
    const memberById = new Map(members.map((m) => [m.userId, m]));
    for (const m of messages) {
      if (m.type !== 'gift' || !m.senderId || (m.giftCoins || 0) <= 0) continue;
      const member = memberById.get(m.senderId);
      const prev = map.get(m.senderId);
      const nextCoins = (prev?.totalCoins || 0) + (m.giftCoins || 0);
      map.set(m.senderId, {
        userId: m.senderId,
        name: member?.displayName || m.senderName,
        vipLevel: Math.max(prev?.vipLevel || 0, member?.vipLevel || 0, m.senderVipLevel || 0),
        avatarUrl: member?.avatarUrl || prev?.avatarUrl || '',
        totalCoins: nextCoins,
        giftCount: (prev?.giftCount || 0) + 1,
      });
    }
    return Array.from(map.values()).sort((a, b) => b.totalCoins - a.totalCoins);
  }, [messages, members]);

  const applyLiveEvent = (event: RoomLiveEvent) => {
    if (event.type === 'floating_reaction') {
      const burstCount = Math.min(8, Math.max(1, event.count ?? 4));
      const created: FloatingStageReaction[] = Array.from({ length: burstCount }, (_, i) => ({
        id: `${event.id}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        emoji: event.emoji,
        xPct: 16 + Math.random() * 68,
        driftX: Math.round((Math.random() - 0.5) * 52),
        scale: 0.88 + Math.random() * 0.45,
      }));
      setFloatingReactions((prev) => [...prev, ...created].slice(-36));
      const ids = new Set(created.map((c) => c.id));
      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 1950);
      return;
    }

    if (event.type === 'seat_reaction') {
      const { seatIdx, emoji, nonce } = event;
      setSeatReactions((prev) => ({ ...prev, [seatIdx]: { emoji, nonce } }));
      window.setTimeout(() => {
        setSeatReactions((prev) => {
          if (prev[seatIdx]?.nonce !== nonce) return prev;
          const next = { ...prev };
          delete next[seatIdx];
          return next;
        });
      }, 2800);
      return;
    }

    if (event.type === 'stage_activity') {
      setStageActivity(event.activity);
      if (stageActivityTimerRef.current) window.clearTimeout(stageActivityTimerRef.current);
      const durationMs = event.activity.kind === 'challenge' ? 11000 : 7500;
      stageActivityTimerRef.current = window.setTimeout(() => {
        setStageActivity(null);
      }, durationMs);
      return;
    }

    if (event.type === 'pk_burst') {
      setPkBurstNotice({
        team: event.team,
        text: `🔥 ${event.senderName} +${event.points}`,
        nonce: event.nonce,
      });
      window.setTimeout(() => {
        setPkBurstNotice((prev) => (prev?.nonce === event.nonce ? null : prev));
      }, 1700);
    }
  };

  applyLiveEventRef.current = applyLiveEvent;

  const broadcastRoomEvent = (event: RoomLiveEvent) => {
    applyLiveEvent(event);
    void livekitRef.current?.publishRoomEvent(event);
  };

  const triggerLiveEmojiReaction = (emoji: string, count = 4) => {
    const now = Date.now();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(12);
      } catch {
        // ignore vibration unsupported
      }
    }
    triggerFxOverlay(emoji, profile.displayName);
    emitFffEvent('emoji', { emoji, roomId: room.id });
    broadcastRoomEvent({
      type: 'floating_reaction',
      id: `${profile.id}_${now}`,
      emoji,
      senderId: profile.id,
      senderName: profile.displayName,
      count,
    });
    if (myMember && typeof myMember.seatNumber === 'number') {
      broadcastRoomEvent({
        type: 'seat_reaction',
        seatIdx: myMember.seatNumber,
        emoji,
        senderId: profile.id,
        nonce: now,
      });
    }
  };

  // Expose window.FFFRoom bridge (synced live state, DEMO = false, zero local wallet spoofing)
  useEffect(() => {
    const bridgeWin = window as FFFBridgeWindow;
    bridgeWin.FFFRoom = {
      setSeat(n, user) {
        if (n < 1 || n > 16) return;
        const idx = n - 1;
        if (!user) {
          setBridgeSeats((prev) => {
            const next = { ...prev };
            delete next[idx];
            return next;
          });
          const selfMember = membersRef.current.find((m) => m.userId === profileRef.current.id);
          if (selfMember && selfMember.seatNumber === idx) {
            void leaveRoomSeat(initialRoom.id, profileRef.current.id, selfMember.role);
          }
          return;
        }
        setBridgeSeats((prev) => ({ ...prev, [idx]: user }));
      },
      addMessage(who, text) {
        const cleanWho = String(who || '').trim() || 'النظام';
        const cleanText = String(text || '').trim();
        if (!cleanText) return;
        setBridgeMessages((prev) => [
          ...prev.slice(-99),
          { id: `bridge_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, who: cleanWho, text: cleanText },
        ]);
      },
      setUser(u) {
        if (!u || typeof u !== 'object') return;
        // Coins/wallet balance strictly come from Firestore server — strip any client-side balance fields
        const safeName = typeof u.name === 'string' ? u.name : typeof u.displayName === 'string' ? u.displayName : undefined;
        const safeAvatar = typeof u.avatarUrl === 'string' ? u.avatarUrl : typeof u.img === 'string' ? u.img : undefined;
        bridgeUserMetaRef.current = { name: safeName, avatarUrl: safeAvatar };
      },
      showGift(big, text) {
        triggerFxOverlay(String(big || ''), String(text || ''));
      },
    };
    return () => {
      if (bridgeWin.FFFRoom) {
        delete bridgeWin.FFFRoom;
      }
    };
  }, [initialRoom.id]);

  const handleStageDoubleTapCheck = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button,input,textarea,a,[role="button"]')) return;
    const now = Date.now();
    if (now - lastStageTapRef.current < 340) {
      lastStageTapRef.current = 0;
      const picks = ['❤️', '🔥', '✨'];
      const chosen = picks[Math.floor(Math.random() * picks.length)];
      triggerLiveEmojiReaction(chosen, 6);
    } else {
      lastStageTapRef.current = now;
    }
  };

  const triggerDiceActivity = async () => {
    const value = Math.floor(Math.random() * 6) + 1;
    const nonce = Date.now();
    void livekitRef.current?.playSoundboardEffect('drumroll', speakerMutedRef.current);
    broadcastRoomEvent({
      type: 'stage_activity',
      activity: {
        kind: 'dice',
        actorId: profile.id,
        actorName: profile.displayName,
        value,
        nonce,
      },
    });
    await sendRoomMessage({
      roomId: room.id,
      profile,
      type: 'system',
      text: `🎲 رمى ${profile.displayName} النرد وحصل على: ${value}`,
    });
  };

  const triggerLuckyNumberActivity = async () => {
    const value = Math.floor(Math.random() * 100) + 1;
    const nonce = Date.now();
    void livekitRef.current?.playSoundboardEffect('sparkle', speakerMutedRef.current);
    broadcastRoomEvent({
      type: 'stage_activity',
      activity: {
        kind: 'lucky_num',
        actorId: profile.id,
        actorName: profile.displayName,
        value,
        nonce,
      },
    });
    await sendRoomMessage({
      roomId: room.id,
      profile,
      type: 'system',
      text: `🎯 رقم الحظ لـ ${profile.displayName}: (${value})`,
    });
  };

  const triggerRandomDrawActivity = async () => {
    const pool = members.length > 0 ? members : [{ displayName: profile.displayName }];
    const winner = pool[Math.floor(Math.random() * pool.length)];
    const candidates = pool.slice(0, 12).map((m) => m.displayName);
    const nonce = Date.now();
    void livekitRef.current?.playSoundboardEffect('fanfare', speakerMutedRef.current);
    broadcastRoomEvent({
      type: 'stage_activity',
      activity: {
        kind: 'draw',
        actorId: profile.id,
        actorName: profile.displayName,
        winnerName: winner.displayName,
        candidates,
        nonce,
      },
    });
    await sendRoomMessage({
      roomId: room.id,
      profile,
      type: 'system',
      text: `🏆 فائز القرعة المباشرة الآن: ${winner.displayName}!`,
    });
  };

  const triggerChallengeActivity = async () => {
    const seatedOrAll = members.filter((m) => m.seatNumber !== null);
    const pool = seatedOrAll.length > 0 ? seatedOrAll : members;
    const targetMember =
      pool.length > 0
        ? pool[Math.floor(Math.random() * pool.length)]
        : { displayName: profile.displayName };
    const card = ROOM_CHALLENGE_POOL[Math.floor(Math.random() * ROOM_CHALLENGE_POOL.length)];
    const nonce = Date.now();
    void livekitRef.current?.playSoundboardEffect('hype', speakerMutedRef.current);
    broadcastRoomEvent({
      type: 'stage_activity',
      activity: {
        kind: 'challenge',
        actorId: profile.id,
        actorName: profile.displayName,
        targetName: targetMember.displayName,
        mode: card.mode,
        prompt: card.prompt,
        nonce,
      },
    });
  };

  const handleCheerPkTeam = async (team: 'A' | 'B', points: number) => {
    const nonce = Date.now();
    broadcastRoomEvent({
      type: 'pk_burst',
      team,
      points,
      senderName: profile.displayName,
      nonce,
    });
    triggerLiveEmojiReaction(team === 'A' ? '🔥' : '⚡', 3);
    await cheerRoomPk(room.id, team, points);
  };

  const handleSendGift = async (
    gift: GiftDefinition,
    qty: number = giftQuantity,
    explicitRecipient?: { id: string; name: string },
    isComboRepeat = false,
    overrideCustomization?: {
      customMessage?: string;
      themeId: GiftMessageThemeId;
      effectId: GiftMotionEffectId;
    }
  ) => {
    const otherMember = members.find((m) => m.userId !== profile.id);
    const target =
      explicitRecipient ||
      giftRecipient ||
      (otherMember
        ? { id: otherMember.userId, name: otherMember.displayName }
        : { id: room.ownerId, name: room.ownerName });
    const cost = Math.floor(gift.coins * qty);
    if ((wallet?.balance || 0) < cost) {
      triggerFxOverlay('', 'رصيدك لا يكفي');
      showToast('رصيدك غير كافٍ لإرسال هذه الهدية.', 'error');
      return;
    }
    const activeMessage = (
      overrideCustomization ? overrideCustomization.customMessage || '' : giftCustomMessage
    )
      .trim()
      .slice(0, 120);
    const activeTheme = overrideCustomization?.themeId || giftThemeId;
    const activeEffect = overrideCustomization?.effectId || giftEffectId;

    setSendingGift(true);
    try {
      const res = await sendGift({
        sender: profile,
        recipientId: target.id,
        recipientName: target.name,
        roomId: room.id,
        gift,
        quantity: qty,
        giftMessage: activeMessage,
        giftTheme: activeTheme,
        giftEffect: activeEffect,
      });
      try {
        localStorage.setItem(
          `fff_gift_prefs_${profile.id}`,
          JSON.stringify({ themeId: activeTheme, effectId: activeEffect })
        );
      } catch {
        // ignore storage errors
      }
      setGiftSheetOpen(false);
      setComboState((prev) => ({
        gift,
        quantity: qty,
        recipient: target,
        comboCount:
          isComboRepeat && prev && prev.gift.id === gift.id && prev.recipient.id === target.id
            ? prev.comboCount + 1
            : 1,
        customMessage: activeMessage || undefined,
        themeId: activeTheme,
        effectId: activeEffect,
      }));
      scheduleComboDismiss();

      emitFffEvent('gift', {
        gift: gift.name,
        qty,
        cost: res.totalCoins,
        recipientId: target.id,
        roomId: room.id,
      });

      if (pkState?.isActive && (pkSecondsLeft === null || pkSecondsLeft > 0)) {
        const targetMember = members.find((m) => m.userId === target.id);
        const pkSide: 'A' | 'B' =
          target.id === room.ownerId || ((targetMember?.seatNumber ?? 0) % 2 === 0) ? 'A' : 'B';
        const giftPkPts = Math.max(10, gift.coins * qty);
        void handleCheerPkTeam(pkSide, giftPkPts);
      }

      showToast(`تم إرسال ${res.giftLabel} إلى ${target.name} (+${formatNum(res.totalVipBonus)} VIP)`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إرسال الهدية.';
      triggerFxOverlay('', msg);
      showToast(msg, 'error');
    } finally {
      setSendingGift(false);
    }
  };

  const handleVotePoll = async (choice: 'A' | 'B') => {
    if (!liveState?.pollId || votingPoll) return;
    setVotingPoll(true);
    try {
      await voteRoomPoll(room.id, profile.id, liveState.pollId, choice);
    } catch {
      showToast('تعذر تسجيل التصويت الآن.', 'error');
    } finally {
      setVotingPoll(false);
    }
  };

  if (minimized) {
    const isSeated = Boolean(myMember && myMember.seatNumber !== null);
    const isSeatLockedByAdmin = Boolean(
      myMember &&
        (myMember.mutedByModerator ||
          (myMember.seatNumber !== null && globalMutedSeats.includes(myMember.seatNumber)))
    );
    const anyRemoteSpeaking =
      lkState.activeSpeakerIds.length > 0 ||
      members.some((m) => m.seatNumber !== null && !m.isMuted && m.isSpeaking);
    const isAudioLive = anyRemoteSpeaking || isUnmutedOnSeat || musicPlaying || micLevel > 0.04;
    const liveMemberCount = Math.max(members.length, room.memberCount || 0);

    const statusLabel = isUnmutedOnSeat
      ? 'المايك مفتوح'
      : isSeated && isSeatLockedByAdmin
        ? 'المقعد مكتوم'
        : isSeated
          ? 'المايك مكتوم'
          : musicPlaying
            ? 'موسيقى نشطة'
            : 'استماع مباشر';

    const statusToneClass = isUnmutedOnSeat
      ? 'text-[#2DD4BF]'
      : isSeated && isSeatLockedByAdmin
        ? 'text-[#F5B82E]'
        : musicPlaying
          ? 'text-[#F5B82E]'
          : 'text-[#9A9AA6]';

    const micButtonClass = isUnmutedOnSeat
      ? 'bg-[#2DD4BF]/18 border-[#2DD4BF]/50 text-[#2DD4BF] hover:bg-[#2DD4BF]/28 shadow-[0_0_16px_rgba(45,212,191,0.18)]'
      : isSeated && isSeatLockedByAdmin
        ? 'bg-[#F5B82E]/12 border-[#F5B82E]/35 text-[#F5B82E] hover:bg-[#F5B82E]/20'
        : isSeated
          ? 'bg-white/[0.08] border-white/[0.16] text-white hover:bg-white/[0.14]'
          : 'bg-white/[0.04] border-white/[0.08] text-[#7D7D8C] hover:text-white hover:bg-white/[0.08]';

    return (
      <aside
        dir="rtl"
        aria-label={`الغرفة النشطة: ${room.title}`}
        className="fixed bottom-[calc(5.05rem+env(safe-area-inset-bottom))] lg:bottom-6 left-3 right-3 lg:left-6 lg:right-auto lg:w-[392px] z-30"
      >
        <div
          className={`relative overflow-hidden rounded-[20px] bg-[#111118]/92 backdrop-blur-2xl border px-2.5 py-2 flex items-center justify-between gap-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.68),0_0_24px_rgba(45,212,191,0.14),inset_0_1px_0_rgba(255,255,255,0.1)] transition-[border-color,box-shadow] duration-200 ${
            isAudioLive ? 'border-[#2DD4BF]/50' : 'border-white/[0.14]'
          }`}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#2DD4BF]/55 to-transparent"
          />

          <button
            type="button"
            onClick={onRestore}
            aria-label={`العودة إلى غرفة ${room.title}`}
            className="flex-1 min-w-0 flex items-center gap-2.5 text-right rounded-xl p-0.5 hover:bg-white/[0.03] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/70 transition-transform duration-150 cursor-pointer"
          >
            {/* Miniature Room Image */}
            <span
              className={`relative w-11 h-11 rounded-[14px] shrink-0 overflow-hidden bg-[linear-gradient(145deg,#252533,#13131b)] border flex items-center justify-center ${
                isAudioLive
                  ? 'border-[#2DD4BF]/65 shadow-[0_0_14px_rgba(45,212,191,0.28)]'
                  : 'border-white/15'
              }`}
            >
              {roomLogoSrc && !headerCoverFailed ? (
                <img
                  src={roomLogoSrc}
                  alt={room.title}
                  referrerPolicy="no-referrer"
                  onError={() => setHeaderCoverFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <AudioLines className="w-5 h-5 text-[#2DD4BF]" />
              )}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent"
              />
            </span>

            {/* Room Title, Live Sound Waves & Status */}
            <span className="min-w-0 flex-1 overflow-hidden">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0"
                >
                  <span
                    className={`w-[2.5px] h-3.5 rounded-full origin-bottom transition-opacity duration-200 ${
                      isAudioLive ? 'bg-[#2DD4BF] opacity-100' : 'bg-[#6F7285] opacity-55 scale-y-[0.35]'
                    }`}
                    style={isAudioLive ? { animation: 'vipAudioBar 0.72s ease-in-out infinite' } : undefined}
                  />
                  <span
                    className={`w-[2.5px] h-3.5 rounded-full origin-bottom transition-opacity duration-200 ${
                      isAudioLive ? 'bg-[#5EEAD4] opacity-100' : 'bg-[#6F7285] opacity-55 scale-y-[0.55]'
                    }`}
                    style={
                      isAudioLive ? { animation: 'vipAudioBar 0.92s ease-in-out 0.16s infinite' } : undefined
                    }
                  />
                  <span
                    className={`w-[2.5px] h-3.5 rounded-full origin-bottom transition-opacity duration-200 ${
                      isAudioLive ? 'bg-[#F5B82E] opacity-100' : 'bg-[#6F7285] opacity-55 scale-y-[0.35]'
                    }`}
                    style={
                      isAudioLive ? { animation: 'vipAudioBar 0.64s ease-in-out 0.3s infinite' } : undefined
                    }
                  />
                  <span
                    className={`w-[2.5px] h-3.5 rounded-full origin-bottom transition-opacity duration-200 ${
                      isAudioLive ? 'bg-[#2DD4BF] opacity-100' : 'bg-[#6F7285] opacity-55 scale-y-[0.45]'
                    }`}
                    style={
                      isAudioLive ? { animation: 'vipAudioBar 0.84s ease-in-out 0.42s infinite' } : undefined
                    }
                  />
                </span>
                <b className="block text-[13px] font-extrabold text-white truncate leading-snug">
                  {formatRoomDisplayTitle(room.title)}
                </b>
              </span>

              <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold truncate">
                <span className={statusToneClass}>{statusLabel}</span>
                <span className="text-white/25">·</span>
                <span className="text-[#9A9AA6] tabular-nums">
                  {formatNum(liveMemberCount)} متواجد
                </span>
              </span>
            </span>
          </button>

          {/* One-Tap Quick Controls: Mic, Return, Leave */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleMic()}
              aria-label={isUnmutedOnSeat ? 'كتم المايك' : 'فتح المايك'}
              title={isUnmutedOnSeat ? 'كتم المايك' : 'فتح المايك'}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/70 transition-all duration-150 cursor-pointer ${micButtonClass}`}
            >
              {isUnmutedOnSeat ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onRestore}
              aria-label="العودة للغرفة"
              title="العودة للغرفة"
              className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white flex items-center justify-center active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/70 transition-all duration-150 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => void handleLeaveRoom()}
              disabled={isLeaving}
              aria-label="مغادرة الغرفة"
              title="مغادرة الغرفة"
              className="w-10 h-10 rounded-xl bg-[#E5484D]/15 hover:bg-[#E5484D]/25 border border-[#E5484D]/35 text-[#FB7185] flex items-center justify-center active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FB7185]/70 disabled:opacity-50 transition-all duration-150 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    );
  }

  const roomLevel = roomLevelFor(room.roomXp, room.memberCount || members.length);
  const roomXpProgressPct = Math.min(
    96,
    Math.max(16, Math.round((((room.roomXp || 0) % 180) / 180) * 100))
  );

  const activePollExists = Boolean(liveState?.pollId && liveState?.pollQuestion);
  const pollTotalVotes = (liveState?.pollVotesA || 0) + (liveState?.pollVotesB || 0);
  const myCurrentPollVote =
    myPollChoice && liveState?.pollId && myPollChoice.pollId === liveState.pollId
      ? myPollChoice.choice
      : null;

  const shownListeners = listenersFilter === 'raised' ? handRaisedMembers : members;
  const isCustomBg = Boolean(room.backgroundId && room.backgroundId !== 'default');
  const effectiveBgClass = isCustomBg
    ? roomBgClass
    : 'bg-[linear-gradient(#141417,#050506_70%,#000000)]';

  const seatsLockedAll =
    activeSeatIndices.length > 0 &&
    activeSeatIndices.every(
      (idx) => seatMap.has(idx) || Boolean(room.lockedSeats?.includes(idx))
    );

  const handleToggleLockAllSeats = async () => {
    if (!canLockSeats) {
      showToast('صلاحية قفل المقاعد معطلة.', 'error');
      return;
    }
    const freeIndices = activeSeatIndices.filter((idx) => !seatMap.has(idx));
    const currentlyLockedFree = freeIndices.some((idx) => room.lockedSeats?.includes(idx));
    const existingOccupiedLocked = (room.lockedSeats || []).filter((idx) => seatMap.has(idx));
    const targetNext = currentlyLockedFree
      ? existingOccupiedLocked
      : Array.from(new Set([...existingOccupiedLocked, ...freeIndices]));
    try {
      await setRoomLockedSeats(room.id, targetNext, profile.displayName);
      emitFffEvent('lock', { locked: !currentlyLockedFree, roomId: room.id });
      showToast(!currentlyLockedFree ? 'تم قفل المقاعد الفارغة' : 'تم فتح المقاعد', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تعديل قفل المقاعد.';
      showToast(msg, 'error');
    }
  };

  return (
    <div className={`font-room fixed inset-0 h-dvh z-40 ${effectiveBgClass} text-white flex flex-col overflow-hidden`}>
      {room.coverUrl && !stageCoverFailed && (
        <>
          <img
            src={room.coverUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setStageCoverFailed(true)}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-30"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(#141417d9,#050506eb_70%,#000000f5)]"
          />
        </>
      )}

      {/* Top Header matching FFF KSA HTML Template */}
      <header className="relative z-10 px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1.5 shrink-0">
        <div className="max-w-md lg:max-w-6xl mx-auto flex items-center gap-2 min-w-0">
          {/* #back: clean arrow icon on right in RTL */}
          <button
            type="button"
            id="back"
            onClick={() => {
              emitFffEvent('back', { roomId: room.id });
              setRoomExitSheetOpen(true);
            }}
            aria-label="رجوع وخيارات الغرفة"
            className="w-9 h-9 flex items-center justify-center text-white hover:text-[#F6E3A1] active:scale-90 transition-transform cursor-pointer shrink-0 text-lg font-semibold"
          >
            ❯
          </button>

          {/* #info: dark #0b0b0d pill with 48px rounded-13px FFF/cover logo + Title + ID */}
          <button
            type="button"
            id="info"
            onClick={() => setRoomInfoOpen(true)}
            className="flex items-center gap-2.5 text-right bg-[#0B0B0D] border border-white/[0.08] hover:border-[#D4AF37]/45 rounded-[18px] p-[5px] pl-3.5 sm:pl-[20px] min-w-0 flex-1 max-w-[260px] sm:max-w-[330px] ml-auto overflow-hidden transition-colors cursor-pointer"
          >
            <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-[13px] shrink-0 overflow-hidden bg-[linear-gradient(145deg,#F6E3A1,#D4AF37_45%,#6b5214)] text-[#0B0B0F] font-extrabold text-xs flex items-center justify-center">
              {roomLogoSrc && !headerCoverFailed ? (
                <img
                  src={roomLogoSrc}
                  alt={room.title}
                  referrerPolicy="no-referrer"
                  onError={() => setHeaderCoverFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>FFF</span>
              )}
            </span>
            <span className="min-w-0 flex-1 overflow-hidden">
              <span className="flex items-center gap-1 min-w-0">
                <b className="block text-[14px] font-bold text-white truncate leading-snug">
                  {formatRoomDisplayTitle(room.title)}
                </b>
                {room.isPrivate && <Lock className="w-3 h-3 text-[#D4AF37] shrink-0" />}
              </span>
              <small className="block text-[11px] font-normal text-[#9C98A8] tabular-nums truncate">
                ID {roomShortId}
              </small>
            </span>
          </button>

          {/* Left action controls (clean borderless icons preserving .ic { background: none; border: 0 }) */}
          <div className="flex items-center gap-1 shrink-0">
            {isModerator && handRaisedMembers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setListenersFilter('raised');
                  setListenersOpen(true);
                }}
                aria-label="طلبات المايك"
                className="h-9 px-2 rounded-full bg-[#D4AF37]/20 text-[#F6E3A1] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span className="tabular-nums">{handRaisedMembers.length}</span>
              </button>
            )}
            {isModerator && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="إعدادات الغرفة"
                className="w-9 h-9 flex items-center justify-center text-[#9C98A8] hover:text-white active:scale-90 transition-transform cursor-pointer"
              >
                <Settings className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onMinimize}
              aria-label="تصغير الغرفة"
              className="w-9 h-9 flex items-center justify-center text-[#9C98A8] hover:text-white active:scale-90 transition-transform cursor-pointer"
            >
              <Minimize2 className="w-[19px] h-[19px]" />
            </button>
            <button
              type="button"
              id="share"
              onClick={() => void handleShareRoom()}
              aria-label="مشاركة"
              className="w-9 h-9 flex items-center justify-center text-white hover:text-[#F6E3A1] active:scale-90 transition-transform cursor-pointer"
            >
              <Share className="w-[21px] h-[21px]" />
            </button>
          </div>
        </div>
      </header>

      {/* Centered FX Pop Overlay (from HTML #fx) */}
      {fxOverlay && (
        <div
          key={fxOverlay.id}
          role="status"
          className="pointer-events-none fixed inset-0 z-30 grid place-items-center overflow-hidden"
        >
          <div className="text-center animate-[fffFxPop_2.6s_forwards] px-4">
            {fxOverlay.big && (
              <b className="block text-[96px] sm:text-[110px] leading-none drop-shadow-[0_0_30px_#D4AF37]">
                {fxOverlay.big}
              </b>
            )}
            <span className="inline-block mt-2 px-4 py-2 rounded-full bg-[#2b2209]/95 border border-[#D4AF37] text-[#F6E3A1] text-sm font-bold shadow-lg">
              {fxOverlay.text}
            </span>
          </div>
        </div>
      )}

      {/* Stage Activity / Entrance / Customized Gift Showcase / Floating Reactions / PK Victory Overlay */}
      <RoomStageEffectsOverlay
        entrance={entranceEvent}
        giftShowcase={giftShowcase}
        fxBurstText={fxBurstText}
        floatingReactions={floatingReactions}
        stageActivity={stageActivity}
        pkVictory={pkVictory}
        onDismissActivity={() => setStageActivity(null)}
        onNextChallenge={() => void triggerChallengeActivity()}
        onCompleteChallenge={(targetName) => {
          triggerLiveEmojiReaction('👏', 7);
          void livekitRef.current?.playSoundboardEffect('fanfare', speakerMutedRef.current);
          setStageActivity(null);
          void sendRoomMessage({
            roomId: room.id,
            profile,
            type: 'system',
            text: `👏 أتمّ ${targetName} التحدي بنجاح وسط تصفيق الغرفة!`,
          });
        }}
        onRerollDice={() => void triggerDiceActivity()}
        onRedrawWheel={() => void triggerRandomDrawActivity()}
        onNewLuckyNumber={() => void triggerLuckyNumberActivity()}
      />

      {/* Main Content Area: Exact mobile vertical flow on mobile, responsive 2-col split on desktop */}
      <div className="relative z-10 flex-1 min-h-0 max-w-[480px] lg:max-w-6xl w-full mx-auto flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 overflow-hidden">
        {/* Stage Column */}
        <div
          onPointerUp={handleStageDoubleTapCheck}
          className="shrink-0 lg:col-span-7 flex flex-col gap-1 lg:min-h-0 select-none"
        >
          {/* Orange-red Level Pill matching HTML .level */}
          <div className="self-start mr-4 sm:mr-14 mb-1 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[linear-gradient(90deg,#c0392f,#ee9556)] text-white font-semibold text-[11px] tabular-nums shadow-sm">
            <span>مستوى {roomLevel}</span>
            <div className="w-16 sm:w-20 h-[3px] rounded-[3px] bg-white/25 overflow-hidden">
              <i
                className="block h-full bg-[linear-gradient(90deg,#F6E3A1,#D4AF37)]"
                style={{ width: `${roomXpProgressPct}%` }}
              />
            </div>
            <span>{roomLevel + 1}</span>
          </div>

          <div className="space-y-2 px-1">
            {/* Interactive Seat Invite Banner */}
            {pendingSeatInvite && (
              <div className="mx-2 bg-[#35D39A]/15 border border-[#35D39A]/45 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#D8FFF8] truncate">
                  📢 دعاك {pendingSeatInvite.senderName} للجلوس على المقعد {pendingSeatInvite.giftCoins}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={seatActionBusy}
                    onClick={async () => {
                      setDismissedInviteIds((prev) => [...prev, pendingSeatInvite.id]);
                      await handleSitOnEmptySeat(pendingSeatInvite.giftCoins - 1, true);
                    }}
                    className="px-3 py-1 rounded-xl bg-[#35D39A] text-black font-black text-xs cursor-pointer"
                  >
                    قبول والجلوس
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedInviteIds((prev) => [...prev, pendingSeatInvite.id])}
                    className="p-1 text-[#9C98A8] hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Claimable Lucky Bag Banner */}
            {claimableBags.slice(0, 1).map((bag) => (
              <div
                key={bag.id}
                className="mx-2 bg-gradient-to-l from-[#F0516B]/20 via-[#D4AF37]/20 to-[#15141B] border border-[#D4AF37]/50 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-[linear-gradient(145deg,#F6E3A1,#D4AF37)] text-black flex items-center justify-center text-base shrink-0">
                    🧧
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#F6E3A1] truncate">
                      كيس حظ من {bag.creatorName} ({formatNum(bag.totalCoins)} عملة)
                    </p>
                    <p className="text-[11px] text-[#E4E4EA] tabular-nums">
                      متبقي {bag.sharesRemaining} من {bag.sharesTotal} حصص
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={claimingBagId === bag.id}
                  onClick={async () => {
                    setClaimingBagId(bag.id);
                    try {
                      const won = await claimRoomLuckyBag({
                        roomId: room.id,
                        bagId: bag.id,
                        claimer: profile,
                      });
                      playChimeAudio();
                      triggerFxOverlay('🧧', `مبروك! +${formatNum(won)} عملة`);
                      showToast(`مبروك! حصلت على ${formatNum(won)} عملة من كيس الحظ`, 'success');
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'تعذر فتح كيس الحظ.';
                      showToast(msg, 'error');
                    } finally {
                      setClaimingBagId(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[linear-gradient(90deg,#F6E3A1,#D4AF37)] text-black font-black text-xs shrink-0 cursor-pointer"
                >
                  {claimingBagId === bag.id ? 'جاري الفتح...' : 'افتح واربح!'}
                </button>
              </div>
            ))}

            {/* Synced Timer */}
            {timerSecondsLeft !== null && (
              <div className="mx-2 inline-flex items-center gap-1.5 bg-[#35D39A]/15 border border-[#35D39A]/40 rounded-full px-3 py-1 text-xs font-black text-[#35D39A] tabular-nums">
                <Timer className="w-3.5 h-3.5" />
                <span>{fmtSec(timerSecondsLeft)}</span>
                {isModerator && (
                  <button
                    type="button"
                    onClick={() => void syncRoomLiveState(room.id, profile.id, { timerEndsAtMs: 0 })}
                    className="mr-1 text-[#9C98A8] hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {/* Live 1v1 Room Duel Banner */}
            {roomDuels.slice(0, 1).map((duel) => {
              const isMine = duel.hostId === profile.id || duel.guestId === profile.id;
              const isWaiting = duel.status === 'waiting';
              return (
                <div
                  key={duel.id}
                  className="mx-2 bg-gradient-to-l from-[#103431]/90 via-[#15141B]/95 to-[#201E28]/90 border border-[#35D39A]/45 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-[#35D39A]/20 text-[#35D39A] flex items-center justify-center shrink-0">
                      <Swords className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white truncate">
                        {duel.gameType === 'connect4' ? 'الأربعة في صف' : 'تحدي XO'}: {duel.hostName}
                        {duel.guestName ? ` × ${duel.guestName}` : ''}
                      </p>
                      <p className="text-[10px] font-bold text-[#6EE7B7]">
                        {isWaiting ? 'طاولة مفتوحة — انضم وتحدَّ الآن!' : 'مباراة جارية داخل الغرفة'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!isMine && isWaiting) {
                        try {
                          await joinLiveDuel(duel.id, profile);
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'تعذر الانضمام للتحدي.',
                            'error'
                          );
                          return;
                        }
                      }
                      setActiveRoomDuelId(duel.id);
                      setRoomGameOpen(duel.gameType);
                    }}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-black shrink-0 cursor-pointer ${
                      isMine
                        ? 'bg-[#35D39A] text-black'
                        : isWaiting
                          ? 'bg-[linear-gradient(90deg,#F6E3A1,#D4AF37)] text-black'
                          : 'bg-white/[0.1] text-white'
                    }`}
                  >
                    {isMine ? 'متابعة' : isWaiting ? 'انضم والعب!' : 'شاهد'}
                  </button>
                </div>
              );
            })}

            {/* Synced Poll Bar */}
            {activePollExists && liveState && (
              <div className="mx-2 bg-white/[0.06] border border-white/10 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#F6E3A1] inline-flex items-center gap-1.5">
                    <BarChart2 className="w-3.5 h-3.5" />
                    {liveState.pollQuestion}
                  </span>
                  {isModerator && (
                    <button
                      type="button"
                      onClick={() =>
                        void syncRoomLiveState(room.id, profile.id, {
                          pollId: '',
                          pollQuestion: '',
                          pollVotesA: 0,
                          pollVotesB: 0,
                        })
                      }
                      className="text-[#9C98A8] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'A', label: liveState.pollOptionA, count: liveState.pollVotesA },
                      { key: 'B', label: liveState.pollOptionB, count: liveState.pollVotesB },
                    ] as const
                  ).map((opt) => {
                    const pct = pollTotalVotes > 0 ? Math.round((opt.count / pollTotalVotes) * 100) : 0;
                    const picked = myCurrentPollVote === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={votingPoll}
                        onClick={() => void handleVotePoll(opt.key)}
                        className={`relative overflow-hidden min-h-[36px] rounded-xl px-3 text-xs font-extrabold flex items-center justify-between border cursor-pointer ${
                          picked
                            ? opt.key === 'A'
                              ? 'bg-[#35D39A]/20 border-[#35D39A] text-[#35D39A]'
                              : 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F6E3A1]'
                            : 'bg-[#201E28] border-white/10 text-white'
                        }`}
                      >
                        <span
                          className={`absolute inset-y-0 right-0 ${
                            opt.key === 'A' ? 'bg-[#35D39A]/15' : 'bg-[#D4AF37]/15'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                        <span className="relative z-10 truncate">{opt.label}</span>
                        <span className="relative z-10 tabular-nums">
                          {opt.count} ({pct}%)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live PK Battle Bar */}
            {pkState?.isActive && (() => {
              const totalPkPts = pkState.teamAScore + pkState.teamBScore;
              const teamAPct =
                totalPkPts === 0
                  ? 50
                  : Math.max(12, Math.min(88, (pkState.teamAScore / totalPkPts) * 100));
              const isFinalRush = pkSecondsLeft !== null && pkSecondsLeft > 0 && pkSecondsLeft <= 15;
              const leader: 'A' | 'B' | 'tie' =
                pkState.teamAScore > pkState.teamBScore
                  ? 'A'
                  : pkState.teamBScore > pkState.teamAScore
                    ? 'B'
                    : 'tie';
              return (
              <div
                className={`mx-2 rounded-2xl p-2.5 space-y-1.5 relative overflow-hidden border transition-colors ${
                  isFinalRush
                    ? 'bg-[#2A1016]/85 border-[#F43F5E]/70 shadow-[0_0_24px_rgba(244,63,94,0.28)]'
                    : 'bg-white/[0.06] border-[#D4AF37]/35'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-extrabold gap-1">
                  <span className="text-[#F6E3A1] truncate flex items-center gap-1.5">
                    {leader === 'A' && <Crown className="w-3 h-3 text-[#F5B82E] shrink-0" />}
                    <span>{pkState.teamAName} ({formatNum(pkState.teamAScore)})</span>
                    {pkBurstNotice?.team === 'A' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#D4AF37] text-black text-[9px] font-black animate-[seatBubblePop_240ms_ease-out]">
                        {pkBurstNotice.text}
                      </span>
                    )}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] tabular-nums shrink-0 ${
                      isFinalRush
                        ? 'bg-[#F43F5E] text-white font-black animate-pulse'
                        : 'bg-[#F0516B]/20 text-[#FF8C90]'
                    }`}
                  >
                    <Flame className="w-3 h-3" />
                    {isFinalRush
                      ? `حاسمة ${fmtSec(pkSecondsLeft)}`
                      : `PK ${pkSecondsLeft !== null && pkSecondsLeft > 0 ? fmtSec(pkSecondsLeft) : 'منتهي'}`}
                  </span>
                  <span className="text-[#4FC3FF] truncate flex items-center gap-1.5">
                    {pkBurstNotice?.team === 'B' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#4FC3FF] text-black text-[9px] font-black animate-[seatBubblePop_240ms_ease-out]">
                        {pkBurstNotice.text}
                      </span>
                    )}
                    <span>{pkState.teamBName} ({formatNum(pkState.teamBScore)})</span>
                    {leader === 'B' && <Crown className="w-3 h-3 text-[#4FC3FF] shrink-0" />}
                  </span>
                </div>
                <div className="relative h-2.5 rounded-full bg-[#4FC3FF]/35 overflow-hidden flex">
                  <div
                    className="h-full bg-gradient-to-l from-[#F0516B] to-[#D4AF37] transition-all duration-300"
                    style={{ width: `${teamAPct}%` }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 -translate-y-1/2 w-2 h-3.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] transition-all duration-300"
                    style={{ right: `calc(${teamAPct}% - 4px)` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleCheerPkTeam('A', 10)}
                      className="min-h-[30px] px-2.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/45 text-[#F6E3A1] text-[11px] font-extrabold active:scale-95 cursor-pointer"
                    >
                      +10
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheerPkTeam('A', 50)}
                      className="min-h-[30px] px-2.5 rounded-xl bg-[linear-gradient(90deg,#F6E3A1,#D4AF37)] text-black text-[11px] font-black active:scale-95 cursor-pointer"
                    >
                      🔥 +50
                    </button>
                  </div>
                  {isModerator && (
                    <button
                      type="button"
                      onClick={() => void endRoomPk(room.id)}
                      className="text-[11px] font-bold text-[#9C98A8] hover:text-[#FF8C90] cursor-pointer"
                    >
                      إنهاء PK
                    </button>
                  )}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleCheerPkTeam('B', 50)}
                      className="min-h-[30px] px-2.5 rounded-xl bg-[#4FC3FF] text-black text-[11px] font-black active:scale-95 cursor-pointer"
                    >
                      ⚡ +50
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheerPkTeam('B', 10)}
                      className="min-h-[30px] px-2.5 rounded-xl bg-[#4FC3FF]/20 border border-[#4FC3FF]/45 text-[#4FC3FF] text-[11px] font-extrabold active:scale-95 cursor-pointer"
                    >
                      +10
                    </button>
                  </div>
                </div>
              </div>
              );
            })()}

            {/* Video Mode Stage vs 4x4 Dashed Mic Seats */}
            {videoMode ? (
              <div className="space-y-2.5 px-2">
                <div className="relative aspect-video w-full rounded-2xl bg-[#0B0B0F] border border-white/[0.08] overflow-hidden flex items-center justify-center">
                  {liveState?.videoSource ? (
                    liveState.videoKind === 'youtube' ? (
                      <iframe
                        src={liveState.videoSource}
                        title={liveState.videoTitle || 'فيديو الغرفة'}
                        allow="autoplay; encrypted-media"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <video
                        src={liveState.videoSource}
                        controls
                        autoPlay
                        playsInline
                        className="w-full h-full object-contain bg-black"
                      />
                    )
                  ) : (
                    <div className="text-center space-y-3 p-4">
                      <Film className="w-10 h-10 text-[#35D39A]/75 mx-auto" />
                      <p className="text-xs font-bold text-[#9C98A8]">
                        {isModerator
                          ? 'شاشة الفيديو الجماعية جاهزة للعرض'
                          : 'بانتظار اختيار المقطع من إدارة الغرفة...'}
                      </p>
                      {isModerator && (
                        <button
                          type="button"
                          onClick={() => setAddVideoOpen(true)}
                          className="min-h-[40px] px-5 rounded-full bg-[linear-gradient(90deg,#F6E3A1,#D4AF37)] text-black font-black text-xs inline-flex items-center gap-1.5 shadow cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>إضافة فيديو</span>
                        </button>
                      )}
                    </div>
                  )}

                  {isModerator && (
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      {liveState?.videoSource && (
                        <button
                          type="button"
                          onClick={() => setAddVideoOpen(true)}
                          className="h-8 px-2.5 rounded-lg bg-black/70 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#35D39A]" />
                          <span>تغيير</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void syncRoomLiveState(room.id, profile.id, {
                            videoMode: false,
                            videoTitle: '',
                            videoSource: '',
                          })
                        }
                        className="h-8 px-2.5 rounded-lg bg-[#F0516B]/90 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>إغلاق الفيديو</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 flex items-center gap-3 overflow-x-auto">
                  {activeSeatIndices.map((seatIdx) => {
                    const occupant = seatMap.get(seatIdx);
                    const liveOccupant = occupant
                      ? {
                          ...occupant,
                          isSpeaking:
                            occupant.isSpeaking || lkState.activeSpeakerIds.includes(occupant.userId),
                        }
                      : undefined;
                    return (
                      <RoomSeatTile
                        key={seatIdx}
                        variant="strip"
                        seatIdx={seatIdx}
                        occupant={liveOccupant}
                        isLocked={Boolean(room.lockedSeats?.includes(seatIdx))}
                        isGloballyMuted={globalMutedSeats.includes(seatIdx)}
                        isLocallyMuted={locallyMutedSeats.includes(seatIdx)}
                        isSelf={occupant?.userId === profile.id}
                        localMicLevel={micLevel}
                        seatReaction={seatReactions[seatIdx] || null}
                        relation={seatRelationBadges[seatIdx] || null}
                        onRelationClick={() => {
                          if (!occupant) return;
                          let foundRel: Relationship | null = null;
                          seatMap.forEach((otherOcc) => {
                            if (otherOcc.userId === occupant.userId) return;
                            const rel = getActivePairRelation(occupant.userId, otherOcc.userId);
                            if (rel && rel.status === 'active') foundRel = rel;
                          });
                          if (foundRel) setDetailRelationModal(foundRel);
                        }}
                        onClick={() => handleSeatTap(seatIdx)}
                      />
                    );
                  })}
                </div>
              </div>
            ) : (
              <main
                id="seats"
                ref={seatsContainerRef}
                className="relative grid grid-cols-4 items-start gap-x-1 gap-y-3 sm:gap-y-3.5 [@media(max-height:720px)]:gap-y-1 px-2 pt-2 pb-1"
              >
                <SeatRelationLayer
                  containerRef={seatsContainerRef}
                  links={seatRelationLinks}
                  onSelectRelation={(rel) => setDetailRelationModal(rel)}
                />
                {activeSeatIndices.map((seatIdx) => {
                  const occupant = seatMap.get(seatIdx);
                  const bridgeOcc = !occupant && !DEMO ? bridgeSeats[seatIdx] : undefined;
                  const mergedOccupant: RoomMember | undefined = occupant
                    ? {
                        ...occupant,
                        isSpeaking:
                          occupant.isSpeaking || lkState.activeSpeakerIds.includes(occupant.userId),
                      }
                    : bridgeOcc
                      ? {
                          userId: `bridge_${seatIdx}`,
                          displayName: bridgeOcc.displayName || bridgeOcc.name || `مقعد ${seatIdx + 1}`,
                          avatarUrl: bridgeOcc.avatarUrl || bridgeOcc.img || '',
                          vipLevel: 0,
                          activeFrameId: '',
                          role: 'speaker',
                          seatNumber: seatIdx,
                          isMuted: Boolean(bridgeOcc.muted),
                          mutedByModerator: false,
                          handRaised: false,
                          isSpeaking: Boolean(bridgeOcc.talking),
                        }
                      : undefined;
                  return (
                    <div key={seatIdx} className="relative w-full flex flex-col items-center">
                      <RoomSeatTile
                        variant="grid"
                        seatIdx={seatIdx}
                        occupant={mergedOccupant}
                        isLocked={Boolean(room.lockedSeats?.includes(seatIdx))}
                        isGloballyMuted={globalMutedSeats.includes(seatIdx)}
                        isLocallyMuted={locallyMutedSeats.includes(seatIdx)}
                        isSelf={occupant?.userId === profile.id}
                        localMicLevel={micLevel}
                        seatReaction={seatReactions[seatIdx] || null}
                        relation={seatRelationBadges[seatIdx] || null}
                        onRelationClick={() => {
                          if (!occupant) return;
                          let foundRel: Relationship | null = null;
                          seatMap.forEach((otherOcc) => {
                            if (otherOcc.userId === occupant.userId) return;
                            const rel = getActivePairRelation(occupant.userId, otherOcc.userId);
                            if (rel && rel.status === 'active') foundRel = rel;
                          });
                          if (foundRel) setDetailRelationModal(foundRel);
                        }}
                        onClick={() => handleSeatTap(seatIdx)}
                      />
                    </div>
                  );
                })}
              </main>
            )}
          </div>

          {/* #people counter pill aligned to left end in RTL */}
          <div className="flex items-center justify-end px-3.5 pt-1">
            <button
              type="button"
              id="people"
              onClick={() => {
                setListenersFilter('all');
                setListenersOpen(true);
              }}
              aria-label="المتواجدين"
              className="h-[30px] px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4 text-white/90" />
              <span className="tabular-nums">{members.length}</span>
            </button>
          </div>
        </div>

        {/* Live Chat + Bottom Bar Column */}
        <div className="lg:col-span-5 flex flex-col flex-1 min-h-0">
          {/* #chat transparent bubbles with top fade mask */}
          <div
            id="chat"
            aria-live="polite"
            className="flex-1 min-h-[40px] overflow-y-auto px-3 py-2 flex flex-col gap-1.5 [mask-image:linear-gradient(transparent,#000_28px)]"
          >
            {/* Room welcome bubble pushed down with mt-auto when chat is short */}
            <p className="mt-auto self-start max-w-[85%] rounded-[16px] bg-white/[0.08] px-3 py-1.5 text-[13px] leading-[1.65] text-white/95">
              <b className="text-[#F6E3A1] font-semibold ml-1.5">Room</b>
              <span>
                {room.announcement?.trim()
                  ? room.announcement
                  : 'حياكم الله، اضغط أي مقعد للجلوس'}
              </span>
            </p>

            {hasMoreOlderMessages && (
              <button
                type="button"
                disabled={loadingOlderMessages}
                onClick={() => void handleLoadOlderRoomMessages()}
                className="self-center px-3 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-bold text-[#2DD4BF] disabled:opacity-50 cursor-pointer"
              >
                {loadingOlderMessages ? 'جاري التحميل...' : 'عرض رسائل أقدم'}
              </button>
            )}

            {messages
              .filter(
                (m) =>
                  !(
                    m.type === 'system' &&
                    (m.giftName === 'seat_join' || /^جلس\s+.+\s+على المقعد\s+\d+$/.test(m.text))
                  )
              )
              .map((m) =>
                m.type === 'system' ? (
                  <div
                    key={m.id}
                    className="self-start max-w-[88%] rounded-[16px] bg-white/[0.06] px-3 py-1.5 text-[12.5px] leading-[1.6] text-[#E4E4EA] flex items-center gap-2"
                  >
                    <span className="break-words">{m.text}</span>
                    {(m.senderId === profile.id || canClearChat) && (
                      <button
                        type="button"
                        onClick={() => void deleteRoomMessage(room.id, m.id)}
                        aria-label="حذف التنبيه"
                        className="text-[#9C98A8] opacity-50 hover:opacity-100 hover:text-[#F0516B] shrink-0 p-0.5 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ) : m.type === 'gift' ? (
                  (() => {
                    const gTheme = resolveGiftTheme(m.giftTheme);
                    const gEffect = resolveGiftMotionEffect(m.giftEffect);
                    const gVisual = resolveGiftVisual(m.giftName);
                    return (
                      <div
                        key={m.id}
                        style={{
                          background: gTheme.cardBgCss,
                          borderColor: gTheme.borderHex,
                          boxShadow: gTheme.glowShadow,
                        }}
                        className="relative self-start max-w-[90%] overflow-hidden rounded-[18px] border px-3 py-2 text-[13px] leading-[1.6] animate-[giftChatCardIn_260ms_ease-out]"
                      >
                        <div
                          aria-hidden="true"
                          className="gift-sheen-bar opacity-40"
                          style={{
                            background: `linear-gradient(90deg, transparent 0%, ${gTheme.secondaryHex}24 50%, transparent 100%)`,
                          }}
                        />
                        <div className="relative flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <span
                              className="w-8 h-8 rounded-xl border flex items-center justify-center text-base shrink-0 mt-0.5"
                              style={{
                                background: `linear-gradient(145deg, ${gTheme.primaryHex}28, rgba(0,0,0,0.45))`,
                                borderColor: gTheme.borderHex,
                              }}
                            >
                              {gVisual.emoji}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="break-words">
                                {m.senderVipLevel > 0 ? (
                                  <span className="inline-flex items-center gap-1 ml-1.5 align-middle">
                                    <VipBadge level={m.senderVipLevel} size="xs" />
                                    <VipUsername
                                      name={m.senderName}
                                      vipLevel={m.senderVipLevel}
                                      truncate={false}
                                      className="font-semibold text-[13px]"
                                    />
                                  </span>
                                ) : (
                                  <b
                                    className="font-semibold ml-1.5"
                                    style={{ color: gTheme.textHex }}
                                  >
                                    {m.senderName}
                                  </b>
                                )}
                                <span style={{ color: gTheme.textHex }}>{m.text}</span>
                              </div>

                              {m.giftMessage && (
                                <p
                                  className="mt-1.5 rounded-xl border px-2.5 py-1 text-[12px] font-bold leading-relaxed break-words"
                                  style={{
                                    backgroundColor: gTheme.quoteBgCss,
                                    borderColor: gTheme.borderHex,
                                    color: gTheme.quoteHex,
                                  }}
                                >
                                  «{m.giftMessage}»
                                </p>
                              )}

                              <div className="mt-1 flex items-center gap-2 text-[10.5px] font-bold opacity-80 tabular-nums">
                                <span style={{ color: gTheme.textHex }}>
                                  {gEffect.emojiHint} {gEffect.label}
                                </span>
                                <span aria-hidden="true" className="text-white/35">
                                  ·
                                </span>
                                <span style={{ color: gTheme.secondaryHex }}>
                                  {formatNum(m.giftCoins)} عملة
                                </span>
                              </div>
                            </div>
                          </div>

                          {(m.senderId === profile.id || canClearChat) && (
                            <button
                              type="button"
                              onClick={() => void deleteRoomMessage(room.id, m.id)}
                              aria-label="حذف الرسالة"
                              className="text-[#9C98A8] opacity-55 hover:opacity-100 hover:text-[#F0516B] shrink-0 p-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div
                    key={m.id}
                    style={vipChatBubbleStyle(m.senderVipLevel)}
                    className="self-start max-w-[85%] rounded-[16px] px-3 py-1.5 text-[13px] leading-[1.65] flex items-start justify-between gap-2 bg-white/[0.08] text-white"
                  >
                    <div className="min-w-0 break-words">
                      {m.senderVipLevel > 0 ? (
                        <span className="inline-flex items-center gap-1 ml-1.5 align-middle">
                          <VipBadge level={m.senderVipLevel} size="xs" />
                          <VipUsername
                            name={m.senderName}
                            vipLevel={m.senderVipLevel}
                            truncate={false}
                            className="font-semibold text-[13px]"
                          />
                        </span>
                      ) : (
                        <b className="text-[#F6E3A1] font-semibold ml-1.5">{m.senderName}</b>
                      )}
                      <span>{m.text}</span>
                    </div>

                    {(m.senderId === profile.id || canClearChat) && (
                      <button
                        type="button"
                        onClick={() => void deleteRoomMessage(room.id, m.id)}
                        aria-label="حذف الرسالة"
                        className="text-[#9C98A8] opacity-45 hover:opacity-100 hover:text-[#F0516B] shrink-0 p-0.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )
              )}

            {bridgeMessages.map((bm) => (
              <p
                key={bm.id}
                className="self-start max-w-[85%] rounded-[16px] bg-white/[0.08] px-3 py-1.5 text-[13px] leading-[1.65] text-white"
              >
                <b className="text-[#F6E3A1] font-semibold ml-1.5">{bm.who}</b>
                <span>{bm.text}</span>
              </p>
            ))}

            <div ref={chatEndRef} />
          </div>

          {/* Interactive Soundboard FX Tray */}
          {soundboardOpen && (
            <div className="mx-2 mb-2 rounded-2xl border border-[#F5B82E]/25 bg-[#121118]/95 p-3 space-y-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.65)] backdrop-blur-2xl shrink-0">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 text-xs font-black text-[#F6E3A1]">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#F5B82E]/15 border border-[#F5B82E]/30">
                    <Sparkles className="w-3.5 h-3.5 text-[#F5B82E]" />
                  </span>
                  <span>لوحة المؤثرات الصوتية</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-[#2DD4BF]">
                    {canPublishVoice && lkState.status === 'connected'
                      ? 'بث مباشر للغرفة'
                      : 'تشغيل تفاعلي'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSoundboardOpen(false)}
                    aria-label="إغلاق لوحة المؤثرات"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05] text-[#9C98A8] hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SOUNDBOARD_EFFECTS.map((fx) => (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => void handleTriggerSoundboard(fx)}
                    style={{
                      borderColor: `${fx.accentHex}38`,
                      background: `linear-gradient(155deg, ${fx.accentHex}18 0%, rgba(255,255,255,0.03) 100%)`,
                    }}
                    className="group relative min-h-[44px] overflow-hidden rounded-xl border px-2.5 py-2 text-[11px] font-extrabold text-white flex items-center justify-between gap-1.5 transition-all hover:brightness-125 active:scale-[0.95] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="text-base leading-none shrink-0">{fx.emoji}</span>
                      <span className="truncate">{fx.label}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="inline-flex items-end gap-[2px] h-3 shrink-0 opacity-70 group-hover:opacity-100"
                    >
                      <span
                        className="w-[2px] h-1.5 rounded-full"
                        style={{ backgroundColor: fx.accentHex }}
                      />
                      <span
                        className="w-[2px] h-3 rounded-full"
                        style={{ backgroundColor: fx.accentHex }}
                      />
                      <span
                        className="w-[2px] h-2 rounded-full"
                        style={{ backgroundColor: fx.accentHex }}
                      />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Emoji Tray (exact 8 emojis from HTML + floating live burst) */}
          {emojiTrayOpen && (
            <div className="mx-2 mb-2 bg-[#15141B]/95 border border-[#D4AF37]/35 rounded-2xl px-3 py-2.5 space-y-2 backdrop-blur-xl shrink-0">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#9C98A8]">
                <span>التعابير</span>
                <button
                  type="button"
                  onClick={() => setEmojiTrayOpen(false)}
                  className="text-[#9C98A8] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {['😂', '😍', '🥹', '😡', '👏', '🔥', '🤍', '🫡'].map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      triggerLiveEmojiReaction(em, 5);
                      setEmojiTrayOpen(false);
                    }}
                    className="min-h-[44px] rounded-2xl bg-[#201E28] hover:bg-white/[0.12] active:scale-90 text-2xl flex items-center justify-center transition-transform cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Combo Repeat Trigger */}
          {comboState && (
            <div className="mx-2 mb-1.5 flex items-center justify-end animate-[fadeIn_180ms_ease-out]">
              <button
                type="button"
                disabled={sendingGift}
                onClick={() =>
                  void handleSendGift(
                    comboState.gift,
                    comboState.quantity,
                    comboState.recipient,
                    true,
                    {
                      customMessage: comboState.customMessage,
                      themeId: comboState.themeId,
                      effectId: comboState.effectId,
                    }
                  )
                }
                className="min-h-[42px] pl-3.5 pr-2.5 rounded-full bg-[linear-gradient(90deg,#F6E3A1,#D4AF37)] text-black font-black text-xs shadow-[0_8px_24px_rgba(212,175,55,0.45)] flex items-center gap-2 active:scale-95 transition-transform cursor-pointer disabled:opacity-60"
              >
                <span className="text-lg leading-none">{comboState.gift.emoji}</span>
                <span>إرسال متتالي</span>
                <span
                  dir="ltr"
                  className="px-2 py-0.5 rounded-full bg-black text-[#F6E3A1] text-[11px] font-black tabular-nums"
                >
                  ×{comboState.comboCount}
                </span>
              </button>
            </div>
          )}

          {/* Bottom Toolbar matching exact HTML 7-item RTL bar */}
          <footer className="shrink-0 flex items-center gap-0.5 px-1.5 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {/* 1. Speaker toggle (#spk) */}
            <button
              type="button"
              id="spk"
              onClick={() => {
                const next = !speakerMuted;
                setSpeakerMuted(next);
                if (next && musicPlaying) setMusicPlaying(false);
                emitFffEvent('speaker', { on: !next, roomId: room.id });
                showToast(next ? 'تم كتم صوت الغرفة' : 'تم تشغيل صوت الغرفة', 'gold');
              }}
              aria-label="الصوت"
              className={`w-[38px] h-[38px] flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform ${
                speakerMuted ? 'text-[#9C98A8]' : 'text-white'
              }`}
            >
              {speakerMuted ? <VolumeX className="w-[22px] h-[22px]" /> : <Volume2 className="w-[22px] h-[22px]" />}
            </button>

            {/* 2. Mic toggle (#mic) — always visible in footer per HTML */}
            <button
              type="button"
              id="mic"
              onClick={() => void handleToggleMic()}
              aria-label="المايك"
              className="w-[38px] h-[38px] flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
              style={{ color: isUnmutedOnSeat ? '#35D39A' : '#FFFFFF' }}
            >
              {isUnmutedOnSeat ? <Mic className="w-[22px] h-[22px]" /> : <MicOff className="w-[22px] h-[22px]" />}
            </button>

            {/* 3. Emoji toggle (#emo) */}
            <button
              type="button"
              id="emo"
              onClick={() => {
                setSoundboardOpen(false);
                setEmojiTrayOpen((v) => !v);
              }}
              aria-label="التعابير"
              className={`w-[38px] h-[38px] flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform ${
                emojiTrayOpen ? 'text-[#F6E3A1]' : 'text-white'
              }`}
            >
              <Smile className="w-[22px] h-[22px]" />
            </button>

            {/* 4. Pill Input "قل شيئاً…" (#msg) */}
            <form
              onSubmit={handleSendChat}
              className={`flex-1 min-w-0 h-[44px] rounded-full bg-[#201E28] px-3.5 flex items-center gap-1.5 ${
                !canSendChat ? 'opacity-60' : ''
              }`}
            >
              <input
                ref={chatInputRef}
                id="msg"
                type="text"
                maxLength={500}
                enterKeyHint="send"
                disabled={!canSendChat}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  !canSendChat
                    ? chatPerm === 'moderators'
                      ? 'الدردشة للمشرفين فقط'
                      : 'الدردشة للأعضاء على المقاعد'
                    : 'قل شيئاً…'
                }
                aria-label="رسالة"
                className="flex-1 min-w-0 bg-transparent text-[13px] text-white placeholder:text-[#9C98A8] outline-none disabled:cursor-not-allowed"
              />
              {canSendChat && chatInput.trim().length > 0 && (
                <button
                  type="submit"
                  disabled={sendingChat}
                  aria-label="إرسال"
                  className="text-[#F6E3A1] hover:text-white shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              )}
            </form>

            {/* 5. Tools grid button (#tools) */}
            <button
              type="button"
              id="tools"
              onClick={() => setToolsOpen(true)}
              aria-label="الأدوات"
              className="relative w-[38px] h-[38px] flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-90 transition-transform"
            >
              <LayoutGrid className="w-[22px] h-[22px]" />
              {(claimableBags.length > 0 || (isModerator && handRaisedMembers.length > 0)) && (
                <span className="w-2 h-2 rounded-full bg-[#D4AF37] absolute top-1.5 right-1.5" />
              )}
            </button>

            {/* 6. Coral-red Gift button (#gift) */}
            <button
              type="button"
              id="gift"
              onClick={() => {
                setGiftRecipient(null);
                setGiftSheetTab('send');
                setGiftSheetOpen(true);
              }}
              aria-label="الهدايا"
              className="w-[38px] h-[38px] flex items-center justify-center text-[#F0516B] shrink-0 cursor-pointer active:scale-90 transition-transform"
            >
              <Gift className="w-[22px] h-[22px]" />
            </button>

            {/* 7. DM / Messages & Notifications button (#dm) */}
            <button
              type="button"
              id="dm"
              onClick={() => {
                setDmSection('menu');
                setDmOpen(true);
              }}
              aria-label="الرسائل"
              className="relative w-[38px] h-[38px] flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-90 transition-transform"
            >
              <MessageCircle className="w-[22px] h-[22px]" />
              {myMember?.seatNumber === null && myMember?.handRaised && (
                <span className="w-2 h-2 rounded-full bg-[#D4AF37] absolute top-1.5 right-1.5" />
              )}
            </button>
          </footer>
        </div>
      </div>

      {/* Room Back / Exit / Minimize Sheet triggered from top-right > button */}
      <BottomSheetModal
        open={roomExitSheetOpen}
        onClose={() => setRoomExitSheetOpen(false)}
        title={room.title}
        subtitle={`ID ${roomShortId} · مستوى ${roomLevel}`}
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setRoomExitSheetOpen(false)}>
            إلغاء
          </SecondaryButton>
        }
      >
        <div className="space-y-2.5">
          <ActionSheetOption
            variant="teal"
            icon={<Minimize2 className="w-4 h-4" />}
            label="تصغير الغرفة"
            hint="الاستمرار في الاستماع أثناء تصفح التطبيق"
            onClick={() => {
              setRoomExitSheetOpen(false);
              onMinimize();
            }}
          />
          {isOwner && (
            <ActionSheetOption
              icon={<Pencil className="w-4 h-4 text-[#F5B82E]" />}
              label="تعديل العنوان والشعار والغلاف"
              hint="تغيير عنوان الغرفة وشعارها وصورة الغلاف مباشرة"
              onClick={() => {
                setRoomExitSheetOpen(false);
                setEditAppearanceOpen(true);
              }}
            />
          )}
          {isModerator && (
            <ActionSheetOption
              icon={<Settings className="w-4 h-4 text-[#2DD4BF]" />}
              label="إعدادات الغرفة"
              hint="تعديل الاسم، الفئة، القفل، والمحظورين"
              onClick={() => {
                setRoomExitSheetOpen(false);
                setSettingsOpen(true);
              }}
            />
          )}
          <ActionSheetOption
            variant="danger"
            icon={<LogOut className="w-4 h-4" />}
            label="مغادرة الغرفة"
            hint="الخروج النهائي من هذه الغرفة الصوتية"
            onClick={() => {
              setRoomExitSheetOpen(false);
              void handleLeaveRoom();
            }}
          />
        </div>
      </BottomSheetModal>

      {/* Empty Seat Action Sheet */}
      <BottomSheetModal
        open={emptySeatIdx !== null}
        onClose={() => setEmptySeatIdx(null)}
        title={emptySeatIdx !== null ? `المقعد ${emptySeatIdx + 1}` : ''}
        subtitle={
          emptySeatIdx !== null && room.lockedSeats?.includes(emptySeatIdx)
            ? 'هذا المقعد مقفل حالياً'
            : 'إجراءات المقعد الصوتي'
        }
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setEmptySeatIdx(null)}>
            إلغاء
          </SecondaryButton>
        }
      >
        {emptySeatIdx !== null && (
          <div className="space-y-2.5">
            <ActionSheetOption
              variant="teal"
              icon={<Mic className="w-4 h-4" />}
              disabled={seatActionBusy}
              label={
                myMember?.seatNumber !== null
                  ? `الانتقال إلى المقعد ${emptySeatIdx + 1}`
                  : 'الجلوس على المقعد'
              }
              hint="فتح المايك والمشاركة بالحديث"
              onClick={() => void handleSitOnEmptySeat(emptySeatIdx)}
            />

            {(isModerator || myMember?.seatNumber !== null) && (
              <ActionSheetOption
                icon={<Users className="w-4 h-4 text-[#2DD4BF]" />}
                label="دعوة عضو إلى المقعد"
                hint="إرسال دعوة مباشرة لأحد المستمعين"
                onClick={() => {
                  setInviteSeatTarget(emptySeatIdx);
                  setEmptySeatIdx(null);
                }}
              />
            )}

            {canLockSeats && (
              <ActionSheetOption
                icon={<Lock className="w-4 h-4 text-[#F5B82E]" />}
                label={room.lockedSeats?.includes(emptySeatIdx) ? 'فتح المقعد' : 'قفل المقعد'}
                hint={
                  room.lockedSeats?.includes(emptySeatIdx)
                    ? 'السماح للأعضاء بالجلوس عليه'
                    : 'منع الجلوس على هذا المقعد'
                }
                onClick={async () => {
                  await toggleSeatLock(
                    room.id,
                    emptySeatIdx,
                    room.lockedSeats || [],
                    profile.displayName
                  );
                  const locked = room.lockedSeats?.includes(emptySeatIdx);
                  showToast(
                    locked ? `تم فتح المقعد ${emptySeatIdx + 1}` : `تم قفل المقعد ${emptySeatIdx + 1}`,
                    'success'
                  );
                  setEmptySeatIdx(null);
                }}
              />
            )}

            {canMuteMembers ? (
              <ActionSheetOption
                icon={<MicOff className="w-4 h-4 text-[#9A9AA6]" />}
                label={
                  globalMutedSeats.includes(emptySeatIdx)
                    ? 'إلغاء كتم المقعد للجميع'
                    : 'كتم المقعد للجميع'
                }
                onClick={async () => {
                  const exists = globalMutedSeats.includes(emptySeatIdx);
                  const next = exists
                    ? globalMutedSeats.filter((s) => s !== emptySeatIdx)
                    : [...globalMutedSeats, emptySeatIdx];
                  await syncRoomLiveState(room.id, profile.id, { mutedSeats: next });
                  setEmptySeatIdx(null);
                  showToast(exists ? 'تم إلغاء كتم المقعد للغرفة' : 'تم كتم المقعد للغرفة', 'gold');
                }}
              />
            ) : (
              <ActionSheetOption
                icon={<MicOff className="w-4 h-4 text-[#9A9AA6]" />}
                label={
                  locallyMutedSeats.includes(emptySeatIdx)
                    ? 'إلغاء كتم المقعد عندي'
                    : 'كتم المقعد عندي'
                }
                onClick={() => {
                  setLocallyMutedSeats((prev) =>
                    prev.includes(emptySeatIdx)
                      ? prev.filter((s) => s !== emptySeatIdx)
                      : [...prev, emptySeatIdx]
                  );
                  setEmptySeatIdx(null);
                  showToast('تم تحديث كتم الصوت المحلي للمقعد', 'gold');
                }}
              />
            )}
          </div>
        )}
      </BottomSheetModal>

      {/* Invite Listener to Seat Sheet */}
      <BottomSheetModal
        open={inviteSeatTarget !== null}
        onClose={() => setInviteSeatTarget(null)}
        title={`دعوة عضو للمقعد ${(inviteSeatTarget ?? 0) + 1}`}
        subtitle="اختر عضواً من قائمة المستمعين"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setInviteSeatTarget(null)}>
            إلغاء
          </SecondaryButton>
        }
      >
        {listeners.length === 0 ? (
          <p className="text-center text-xs text-[#9A9AA6] py-8">
            لا يوجد مستمعون متاحون حالياً في الغرفة.
          </p>
        ) : (
          <div className="space-y-2">
            {listeners.map((l) => (
              <div
                key={l.userId}
                className="bg-[#1C1C23] border border-white/[0.07] rounded-2xl p-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <GoldAvatar url={l.avatarUrl} name={l.displayName} size="sm" frameId={l.activeFrameId} vipLevel={l.vipLevel} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <VipUsername
                        name={l.displayName}
                        vipLevel={l.vipLevel}
                        className="font-bold text-sm"
                      />
                      {l.vipLevel > 0 && <VipBadge level={l.vipLevel} size="xs" />}
                    </div>
                    {l.handRaised && (
                      <span className="text-[10px] font-bold text-[#F5B82E]">✋ يطلب المايك</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const targetSeatNum = (inviteSeatTarget ?? 0) + 1;
                    await sendRoomMessage({
                      roomId: room.id,
                      profile,
                      type: 'system',
                      giftName: 'seat_invite',
                      giftCoins: targetSeatNum,
                      recipientName: l.displayName,
                      text: `📢 دعوة إلى ${l.displayName} للجلوس على المقعد ${targetSeatNum}`,
                    });
                    setInviteSeatTarget(null);
                    showToast(`تمت دعوة ${l.displayName}`, 'success');
                  }}
                  className="min-h-[36px] px-3.5 rounded-xl lux-teal-gradient text-black text-xs font-black shrink-0 cursor-pointer"
                >
                  دعوة
                </button>
              </div>
            ))}
          </div>
        )}
      </BottomSheetModal>

      {/* Modular Tools Sheet */}
      <RoomToolsSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        isModerator={isModerator}
        videoMode={videoMode}
        seatsLockedAll={seatsLockedAll}
        canLockSeats={canLockSeats}
        canClearChat={canClearChat}
        onOpenMusic={() => {
          emitFffEvent('tool', { name: 'music', roomId: room.id });
          setMusicOpen(true);
        }}
        onLuckyNumber={triggerLuckyNumberActivity}
        onRollDice={triggerDiceActivity}
        onChallenge={triggerChallengeActivity}
        onOpenLuckyBag={() => setLuckyBagModalOpen(true)}
        onVideoTool={() => {
          if (!canManageMedia) {
            showToast('إدارة وضع الفيديو غير مفعلة لصلاحيتك حالياً.', 'error');
            return;
          }
          if (videoMode) {
            setAddVideoOpen(true);
          } else {
            setVideoConfirmOpen(true);
          }
        }}
        onOpenReport={() => setReportOpen(true)}
        onPlayFx={handlePlayFxChime}
        onRandomDraw={triggerRandomDrawActivity}
        onOpenEvent={() => setEventModalOpen(true)}
        onStartTimer={async (seconds) => {
          if (!canManageMedia) {
            showToast('تشغيل المؤقت الجماعي غير مفعل لصلاحيتك حالياً.', 'error');
            return;
          }
          await syncRoomLiveState(room.id, profile.id, {
            timerEndsAtMs: Date.now() + seconds * 1000,
          });
          showToast(`تم تشغيل مؤقت ${Math.round(seconds / 60)} دقيقة في الغرفة`, 'success');
        }}
        onStartPk={async () => {
          if (!canManageMedia) {
            showToast('بدء تحدي PK غير مفعل لصلاحيتك حالياً.', 'error');
            return;
          }
          setPkSetupOpen(true);
        }}
        onOpenPoll={() => {
          if (!canManageMedia) {
            showToast('إنشاء التصويت غير مفعل لصلاحيتك حالياً.', 'error');
            return;
          }
          setPollOpen(true);
        }}
        onOpenGame={(game) => {
          emitFffEvent('tool', { name: 'games', game, roomId: room.id });
          setActiveRoomDuelId(null);
          setRoomGameOpen(game);
        }}
        onToggleLockAllSeats={handleToggleLockAllSeats}
        onClearChat={async () => {
          await clearRoomMessages(room.id, profile.displayName);
          showToast('تم مسح المحادثة للجميع.', 'success');
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onLeaveRoom={() => void handleLeaveRoom()}
      />

      <RoomPkSetupModal
        open={pkSetupOpen}
        onClose={() => setPkSetupOpen(false)}
        onStartPk={async (teamA, teamB, durationSec) => {
          await startRoomPk(room.id, teamA, teamB, durationSec);
          showToast(`بدأ تحدي ${teamA} × ${teamB}!`, 'success');
        }}
      />

      {/* Modular Music Player Sheet */}
      <RoomMusicModal
        open={musicOpen}
        onClose={() => setMusicOpen(false)}
        tracks={localTracks}
        addingTracks={addingTracks}
        currentTrack={currentTrack}
        musicPlaying={musicPlaying}
        musicProgress={musicProgress}
        musicVolume={musicVolume}
        musicShuffle={musicShuffle}
        musicRepeat={musicRepeat}
        musicQuery={musicQuery}
        onChangeQuery={setMusicQuery}
        onAddFiles={async (files) => {
          setAddingTracks(true);
          try {
            const added = await addLocalAudioFiles(files);
            setLocalTracks((prev) => [...added, ...prev]);
            if (added.length > 0) {
              if (!musicPlaying) {
                setCurrentTrack(added[0]);
                setMusicProgress(0);
                setMusicPlaying(true);
              }
              showToast(
                added.length === 1
                  ? `تمت إضافة «${added[0].title}»`
                  : `تمت إضافة ${added.length} مقاطع صوتية`,
                'success'
              );
            }
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'تعذر إضافة الملف الصوتي.', 'error');
          } finally {
            setAddingTracks(false);
          }
        }}
        onDeleteTrack={async (trackId) => {
          const target = localTracks.find((t) => t.id === trackId);
          const remaining = localTracks.filter((t) => t.id !== trackId);
          setLocalTracks(remaining);
          await removeLocalTrack(trackId);
          if (target) {
            URL.revokeObjectURL(target.objectUrl);
          }
          if (currentTrack?.id === trackId) {
            setMusicPlaying(false);
            setMusicProgress(0);
            setCurrentTrack(remaining[0] ?? null);
          }
          showToast('تم حذف المقطع الصوتي', 'success');
        }}
        onSelectTrack={(trk) => {
          if (currentTrack?.id === trk.id) {
            setMusicPlaying((v) => !v);
          } else {
            setCurrentTrack(trk);
            setMusicProgress(0);
            setMusicPlaying(true);
          }
        }}
        onTogglePlay={() => {
          if (localTracks.length === 0) return;
          if (!currentTrack) {
            setCurrentTrack(localTracks[0]);
            setMusicProgress(0);
            setMusicPlaying(true);
          } else {
            setMusicPlaying((v) => !v);
          }
        }}
        onPrev={() => {
          if (localTracks.length === 0) return;
          const idx = currentTrack ? localTracks.findIndex((t) => t.id === currentTrack.id) : 0;
          const prevIdx = (idx - 1 + localTracks.length) % localTracks.length;
          setCurrentTrack(localTracks[prevIdx]);
          setMusicProgress(0);
          setMusicPlaying(true);
        }}
        onNext={() => {
          if (localTracks.length === 0) return;
          const idx = currentTrack ? localTracks.findIndex((t) => t.id === currentTrack.id) : -1;
          let nextIdx = (idx + 1) % localTracks.length;
          if (musicShuffle && localTracks.length > 1) {
            nextIdx = Math.floor(Math.random() * localTracks.length);
            if (nextIdx === idx) nextIdx = (idx + 1) % localTracks.length;
          }
          setCurrentTrack(localTracks[nextIdx]);
          setMusicProgress(0);
          setMusicPlaying(true);
        }}
        onToggleShuffle={() => setMusicShuffle((v) => !v)}
        onToggleRepeat={() => setMusicRepeat((v) => !v)}
        onChangeProgress={(val) => {
          setMusicProgress(val);
          if (audioRef.current) {
            audioRef.current.currentTime = val;
          }
        }}
        onChangeVolume={setMusicVolume}
      />

      {/* Real Wallet Lucky Bag Dropper */}
      <RoomLuckyBagModal
        open={luckyBagModalOpen}
        onClose={() => setLuckyBagModalOpen(false)}
        wallet={wallet}
        busy={luckyBagBusy}
        onCreateBag={async (coins, shares) => {
          setLuckyBagBusy(true);
          try {
            await createRoomLuckyBag({
              roomId: room.id,
              creator: profile,
              totalCoins: coins,
              sharesTotal: shares,
            });
            setLuckyBagModalOpen(false);
            playChimeAudio();
            showToast('تم إطلاق كيس الحظ للجميع في الغرفة!', 'success');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر إطلاق كيس الحظ.';
            showToast(msg, 'error');
          } finally {
            setLuckyBagBusy(false);
          }
        }}
      />

      {/* Video Mode Modals */}
      <RoomVideoSetupModals
        videoConfirmOpen={videoConfirmOpen}
        onCloseConfirm={() => setVideoConfirmOpen(false)}
        onConfirmEnable={handleConfirmEnableVideo}
        videoRemovedAlertOpen={videoRemovedAlertOpen}
        onCloseRemovedAlert={() => setVideoRemovedAlertOpen(false)}
        addVideoOpen={addVideoOpen}
        onCloseAddVideo={() => setAddVideoOpen(false)}
        onSelectVideo={async (vid: RoomVideoItem) => {
          await syncRoomLiveState(room.id, profile.id, {
            videoMode: true,
            videoTitle: vid.title,
            videoSource: vid.source,
            videoKind: vid.kind,
          });
          showToast(`تم تشغيل: ${vid.title}`, 'success');
        }}
      />

      {/* Synced Poll Creator Modal */}
      <BottomSheetModal open={pollOpen} onClose={() => setPollOpen(false)} title="إنشاء تصويت مباشر">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pollQuestionInput.trim()) return;
            await syncRoomLiveState(room.id, profile.id, {
              pollId: `poll_${Date.now()}`,
              pollQuestion: pollQuestionInput.trim(),
              pollOptionA: pollOpt1Input.trim() || 'نعم',
              pollOptionB: pollOpt2Input.trim() || 'لا',
              pollVotesA: 0,
              pollVotesB: 0,
            });
            setPollQuestionInput('');
            setPollOpen(false);
            showToast('تم نشر التصويت المباشر للغرفة', 'success');
          }}
          className="space-y-3"
        >
          <input
            type="text"
            required
            maxLength={90}
            value={pollQuestionInput}
            onChange={(e) => setPollQuestionInput(e.target.value)}
            placeholder="سؤال التصويت (مثال: نبدأ تحدي لودو الآن؟)"
            className="w-full min-h-[44px] bg-[#1C1C23] border border-white/10 rounded-2xl px-4 text-sm text-white outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              maxLength={30}
              value={pollOpt1Input}
              onChange={(e) => setPollOpt1Input(e.target.value)}
              className="min-h-[42px] bg-[#1C1C23] border border-white/10 rounded-2xl px-3 text-xs text-white outline-none"
            />
            <input
              type="text"
              maxLength={30}
              value={pollOpt2Input}
              onChange={(e) => setPollOpt2Input(e.target.value)}
              className="min-h-[42px] bg-[#1C1C23] border border-white/10 rounded-2xl px-3 text-xs text-white outline-none"
            />
          </div>
          <GoldButton type="submit" size="lg" className="w-full">
            نشر التصويت
          </GoldButton>
        </form>
      </BottomSheetModal>

      {/* Quick Event Announcer Modal */}
      <BottomSheetModal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title="إعلان فعالية في الغرفة"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!eventTitleInput.trim()) return;
            await sendRoomMessage({
              roomId: room.id,
              profile,
              type: 'system',
              text: `📣 فعالية الغرفة: ${eventTitleInput.trim()}`,
            });
            setEventTitleInput('');
            setEventModalOpen(false);
            showToast('تم إعلان الفعالية في الغرفة', 'success');
          }}
          className="space-y-3"
        >
          <input
            type="text"
            required
            maxLength={120}
            value={eventTitleInput}
            onChange={(e) => setEventTitleInput(e.target.value)}
            placeholder="عنوان الفعالية (مثال: مسابقة فوازير الساعة 10)"
            className="w-full min-h-[44px] bg-[#1C1C23] border border-white/10 rounded-2xl px-4 text-sm text-white outline-none"
          />
          <GoldButton type="submit" size="lg" className="w-full">
            إرسال الإعلان
          </GoldButton>
        </form>
      </BottomSheetModal>

      {/* In-Room Mini-Games Modal */}
      <GamesModal
        gameType={roomGameOpen}
        profile={profile}
        roomId={room.id}
        initialDuelId={activeRoomDuelId}
        onClose={() => {
          setRoomGameOpen(null);
          setActiveRoomDuelId(null);
        }}
      />

      {/* Occupied Seat Member Profile Sheet */}
      <RoomMemberProfileSheet
        member={selectedMember}
        currentUser={profile}
        room={room}
        isModerator={isModerator}
        isOwner={isOwner}
        canMuteMembers={canMuteMembers}
        canKickBan={canKickBan}
        onClose={() => setSelectedMember(null)}
        onSendGift={(mem) => {
          setGiftRecipient({ id: mem.userId, name: mem.displayName });
          setGiftSheetTab('send');
          setSelectedMember(null);
          setGiftSheetOpen(true);
        }}
        onMention={(mem) => {
          const nameToMention = mem.displayName;
          setSelectedMember(null);
          setChatInput((prev) => `${prev ? prev.trimEnd() + ' ' : ''}@${nameToMention} `);
          window.setTimeout(() => chatInputRef.current?.focus(), 60);
        }}
        onOpenConversation={(mem) => {
          setSelectedMember(null);
          onOpenUserProfile(mem.userId);
        }}
        onOpenFullProfile={(uid) => {
          setSelectedMember(null);
          onOpenUserProfile(uid);
        }}
        onSelectRelation={(rel) => {
          setDetailRelationModal(rel);
        }}
        onToggleSelfMic={async () => {
          setSelectedMember(null);
          await handleToggleMic();
        }}
        onLeaveSeat={async () => {
          if (!selectedMember || selectedMember.seatNumber === null) return;
          const prevSeat = selectedMember.seatNumber;
          await leaveRoomSeat(room.id, profile.id, selectedMember.role);
          if (prevSeat !== null) {
            emitFffEvent('leaveSeat', { seat: prevSeat + 1, roomId: room.id });
          }
          setSelectedMember(null);
        }}
        onModerate={async (action) => {
          if (!selectedMember) return;
          await moderateMember({
            roomId: room.id,
            targetUserId: selectedMember.userId,
            targetCurrentRole: selectedMember.role,
            targetSeatNumber: selectedMember.seatNumber,
            action,
            actorName: profile.displayName,
            targetDisplayName: selectedMember.displayName,
          });
          setSelectedMember(null);
          showToast(
            action === 'mute'
              ? 'تم كتم العضو'
              : action === 'unmute'
                ? 'تم فك الكتم'
                : action === 'remove_from_seat'
                  ? 'تم إنزال العضو من المقعد'
                  : action === 'make_moderator'
                    ? 'تم تعيينه مشرفاً'
                    : action === 'remove_moderator'
                      ? 'تمت إزالة الإشراف'
                      : action === 'kick'
                        ? 'تم طرد العضو'
                        : 'تم حظر العضو',
            'success'
          );
        }}
      />

      {/* Listeners & Raised Hands Sheet */}
      <BottomSheetModal
        open={listenersOpen}
        onClose={() => setListenersOpen(false)}
        title={`المتواجدون في الغرفة (${members.length})`}
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setListenersOpen(false)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-3">
          {isModerator && canMuteMembers && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const allMuted = activeSeatIndices.every((idx) => globalMutedSeats.includes(idx));
                  const next = allMuted ? [] : [...activeSeatIndices];
                  await syncRoomLiveState(room.id, profile.id, { mutedSeats: next });
                  showToast(
                    allMuted ? 'تم إلغاء كتم جميع المقاعد.' : 'تم كتم جميع المقاعد فوراً.',
                    'gold'
                  );
                }}
                className={`flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                  activeSeatIndices.every((idx) => globalMutedSeats.includes(idx))
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/40 text-[#5EEAD4]'
                    : 'bg-[#F5B82E]/12 border-[#F5B82E]/35 text-[#FDE68A]'
                }`}
              >
                {activeSeatIndices.every((idx) => globalMutedSeats.includes(idx)) ? (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    <span>فتح جميع المايكات</span>
                  </>
                ) : (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    <span>كتم جميع المايكات</span>
                  </>
                )}
              </button>
            </div>
          )}

          {handRaisedMembers.length > 0 && (
            <SegmentedTabs
              fullWidth
              value={listenersFilter}
              onChange={setListenersFilter}
              options={[
                { id: 'all', label: 'الكل', badge: members.length },
                { id: 'raised', label: 'يطلبون المايك', badge: handRaisedMembers.length },
              ]}
            />
          )}

          <div className="space-y-2.5">
            {shownListeners.map((m) => {
              const canActOnRow = isModerator && m.userId !== profile.id && m.role !== 'host';
              return (
                <div
                  key={m.userId}
                  className="w-full flex items-center justify-between p-3 rounded-2xl bg-[#1C1C23] border border-white/[0.07] gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setListenersOpen(false);
                      setSelectedMember(m);
                    }}
                    className="flex items-center gap-3 text-right flex-1 min-w-0 cursor-pointer"
                  >
                    <GoldAvatar url={m.avatarUrl} name={m.displayName} size="sm" frameId={m.activeFrameId} vipLevel={m.vipLevel} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <VipUsername
                          name={m.displayName}
                          vipLevel={m.vipLevel}
                          className="font-bold text-sm"
                        />
                        <VipBadge level={m.vipLevel} size="sm" />
                      </div>
                      <span className="text-xs text-[#9A9AA6]">
                        {m.seatNumber !== null ? `على مقعد ${m.seatNumber + 1}` : 'مستمع'}
                        {m.mutedByModerator ? ' · مكتوم' : ''}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.handRaised && isModerator && firstOpenSeatIdx !== null ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await sendRoomMessage({
                            roomId: room.id,
                            profile,
                            type: 'system',
                            giftName: 'seat_invite',
                            giftCoins: firstOpenSeatIdx + 1,
                            recipientName: m.displayName,
                            text: `📢 دعوة إلى ${m.displayName} للجلوس على المقعد ${firstOpenSeatIdx + 1}`,
                          });
                          setListenersOpen(false);
                          showToast(`تمت دعوة ${m.displayName} للمقعد ${firstOpenSeatIdx + 1}`, 'success');
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl lux-teal-gradient text-black text-[11px] font-black shrink-0 cursor-pointer"
                      >
                        دعوة
                      </button>
                    ) : (
                      m.handRaised && (
                        <span className="px-2 py-1 rounded-full bg-[#F5B82E]/20 text-[#F5B82E] text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
                          <Hand className="w-3 h-3" />
                          يطلب مايك
                        </span>
                      )
                    )}

                    {canActOnRow && canMuteMembers && (
                      <button
                        type="button"
                        onClick={async () => {
                          const action = m.mutedByModerator ? 'unmute' : 'mute';
                          await moderateMember({
                            roomId: room.id,
                            targetUserId: m.userId,
                            targetCurrentRole: m.role,
                            targetSeatNumber: m.seatNumber,
                            action,
                            actorName: profile.displayName,
                            targetDisplayName: m.displayName,
                          });
                          showToast(action === 'mute' ? `تم كتم ${m.displayName}` : `تم فك كتم ${m.displayName}`, 'success');
                        }}
                        aria-label={m.mutedByModerator ? 'فك كتم العضو' : 'كتم العضو'}
                        title={m.mutedByModerator ? 'فك الكتم' : 'كتم'}
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                          m.mutedByModerator
                            ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/40 text-[#5EEAD4]'
                            : 'bg-[#F5B82E]/10 border-[#F5B82E]/30 text-[#FDE68A]'
                        }`}
                      >
                        {m.mutedByModerator ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                      </button>
                    )}

                    {canActOnRow && canKickBan && (
                      <button
                        type="button"
                        onClick={async () => {
                          await moderateMember({
                            roomId: room.id,
                            targetUserId: m.userId,
                            targetCurrentRole: m.role,
                            targetSeatNumber: m.seatNumber,
                            action: 'kick',
                            actorName: profile.displayName,
                            targetDisplayName: m.displayName,
                          });
                          showToast(`تم طرد ${m.displayName}`, 'success');
                        }}
                        aria-label="طرد العضو"
                        title="طرد من الغرفة"
                        className="w-9 h-9 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {shownListeners.length === 0 && (
              <p className="text-center text-sm text-[#9A9AA6] py-6">لا يوجد أعضاء في هذه القائمة.</p>
            )}
          </div>
        </div>
      </BottomSheetModal>

      {/* Server-Verified Gift Tray & Room Supporters Leaderboard Sheet */}
      <BottomSheetModal
        open={giftSheetOpen}
        onClose={() => setGiftSheetOpen(false)}
        title={
          giftSheetTab === 'supporters'
            ? 'داعمو الغرفة'
            : `الهدايا — رصيدك ${formatNum(wallet?.balance || 0)}`
        }
        subtitle={
          giftSheetTab === 'supporters'
            ? 'أكثر الأعضاء دعماً في هذه الجلسة'
            : 'يتم التحقق من الرصيد وخصمه عبر الخادم'
        }
        footer={
          giftSheetTab === 'send' ? (
            (() => {
              const totalCoinsCost = selectedGift.coins * giftQuantity;
              const expectedVip = selectedGift.vipBonus * giftQuantity;
              const canAfford = (wallet?.balance || 0) >= totalCoinsCost;
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="text-[#9C98A8]">
                      نقاط VIP المكتسبة:{' '}
                      <strong className="text-[#35D39A] tabular-nums">+{formatNum(expectedVip)}</strong>
                    </span>
                    <span
                      className={`font-extrabold tabular-nums ${
                        canAfford ? 'text-[#F6E3A1]' : 'text-[#F0516B]'
                      }`}
                    >
                      {canAfford
                        ? `الإجمالي: ${formatNum(totalCoinsCost)} عملة`
                        : `الرصيد لا يكفي (${formatNum(totalCoinsCost)})`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <SecondaryButton
                      variant="neutral"
                      className="col-span-1"
                      onClick={() => setGiftSheetOpen(false)}
                    >
                      إغلاق
                    </SecondaryButton>
                    <GoldButton
                      disabled={sendingGift || !canAfford}
                      onClick={() => void handleSendGift(selectedGift, giftQuantity)}
                      className="col-span-2"
                    >
                      {sendingGift
                        ? 'جاري التحقق والإرسال...'
                        : `إرسال ${selectedGift.emoji} ${selectedGift.name}${
                            giftQuantity > 1 ? ` ×${giftQuantity}` : ''
                          }`}
                    </GoldButton>
                  </div>
                </div>
              );
            })()
          ) : (
            <SecondaryButton variant="neutral" className="w-full" onClick={() => setGiftSheetOpen(false)}>
              إغلاق
            </SecondaryButton>
          )
        }
      >
        <div className="space-y-4">
          <SegmentedTabs
            fullWidth
            value={giftSheetTab}
            onChange={setGiftSheetTab}
            options={[
              { id: 'send', label: 'إرسال هدية' },
              {
                id: 'supporters',
                label: 'داعمو الغرفة',
                badge: supportersLeaderboard.length,
              },
            ]}
          />

          {giftSheetTab === 'supporters' ? (
            supportersLeaderboard.length === 0 ? (
              <div className="py-12 text-center bg-[#201E28] border border-white/[0.06] rounded-3xl space-y-2">
                <Trophy className="w-10 h-10 text-[#D4AF37]/75 mx-auto" />
                <p className="text-sm font-bold text-white">لا توجد هدايا مرسلة في الغرفة بعد</p>
                <p className="text-xs text-[#9C98A8]">كن أول الداعمين وتصدّر قائمة الغرفة!</p>
                <GoldButton
                  size="sm"
                  onClick={() => setGiftSheetTab('send')}
                  className="mx-auto mt-1"
                >
                  أرسل أول هدية
                </GoldButton>
              </div>
            ) : (
              <div className="space-y-2">
                {supportersLeaderboard.map((sup, idx) => {
                  const rankColors =
                    idx === 0
                      ? 'bg-[#D4AF37] text-black'
                      : idx === 1
                        ? 'bg-[#E2E8F0] text-black'
                        : idx === 2
                          ? 'bg-[#D97706] text-white'
                          : 'bg-white/[0.08] text-[#9C98A8]';
                  return (
                    <div
                      key={sup.userId}
                      className="bg-[#201E28] border border-white/[0.07] rounded-2xl p-3 flex items-center justify-between gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setGiftSheetOpen(false);
                          onOpenUserProfile(sup.userId);
                        }}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
                      >
                        <span
                          className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 tabular-nums ${rankColors}`}
                        >
                          {idx + 1}
                        </span>
                        <GoldAvatar url={sup.avatarUrl} name={sup.name} size="sm" vipLevel={sup.vipLevel} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <VipUsername
                              name={sup.name}
                              vipLevel={sup.vipLevel}
                              className="text-xs font-black"
                            />
                            <VipBadge level={sup.vipLevel} size="xs" />
                          </div>
                          <p className="text-[11px] text-[#9C98A8] tabular-nums">
                            {sup.giftCount} هدية مرسلة
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-xs font-black text-[#F6E3A1] tabular-nums">
                          <Coins className="w-3.5 h-3.5" />
                          {formatNum(sup.totalCoins)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <>
              <div className="flex items-center justify-between bg-[#201E28] border border-[#D4AF37]/25 rounded-2xl px-4 py-2.5 text-xs">
                <span className="text-[#9C98A8] truncate">
                  المستلم:{' '}
                  <strong className="text-[#F6E3A1]">
                    {giftRecipient?.name ||
                      members.find((m) => m.userId !== profile.id)?.displayName ||
                      room.ownerName}
                  </strong>
                </span>
                <span className="font-extrabold text-[#F6E3A1] tabular-nums shrink-0">
                  {formatNum(wallet?.balance || 0)} عملة
                </span>
              </div>

              {members.filter((m) => m.userId !== profile.id).length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {members
                    .filter((m) => m.userId !== profile.id)
                    .map((m) => {
                      const activeTarget =
                        (giftRecipient?.id ||
                          members.find((x) => x.userId !== profile.id)?.userId) === m.userId;
                      return (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() => setGiftRecipient({ id: m.userId, name: m.displayName })}
                          className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold shrink-0 border inline-flex items-center gap-1.5 cursor-pointer ${
                            activeTarget
                              ? 'border-[#D4AF37] text-[#F6E3A1] bg-[#D4AF37]/15'
                              : 'bg-[#201E28] text-white border-transparent'
                          }`}
                        >
                          <VipUsername
                            name={m.displayName}
                            vipLevel={m.vipLevel}
                            className="max-w-[90px]"
                          />
                          {m.vipLevel > 0 && <VipBadge level={m.vipLevel} size="xs" />}
                        </button>
                      );
                    })}
                </div>
              )}

              {/* 4-Column Gift Grid matching HTML template */}
              <div className="grid grid-cols-4 gap-2">
                {ROOM_GIFT_CATALOG.map((g) => {
                  const selected = selectedGift.id === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={sendingGift}
                      onClick={() => setSelectedGift(g)}
                      className={`relative rounded-[18px] py-2.5 px-1 flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer border ${
                        selected
                          ? 'border-[#D4AF37] bg-[#d4af3718]'
                          : 'border-transparent bg-[#201E28] hover:border-white/15'
                      }`}
                    >
                      <span className="text-[28px] leading-none">{g.emoji}</span>
                      <span className="font-semibold text-[11px] text-white truncate max-w-full">
                        {g.name}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#D4AF37] tabular-nums">
                        {formatNum(g.coins)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Quantity Chips matching HTML: ×1, ×7, ×17, ×77 */}
              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <div className="flex items-center gap-2">
                  {ROOM_GIFT_MULTIPLIERS.map((mult) => {
                    const active = giftQuantity === mult;
                    return (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => setGiftQuantity(mult)}
                        dir="ltr"
                        className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                          active
                            ? 'border-[#D4AF37] text-[#F6E3A1] bg-[#201E28]'
                            : 'bg-[#201E28] text-white border-transparent hover:border-white/15'
                        }`}
                      >
                        ×{mult}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setGiftCustomizeOpen((v) => !v)}
                  className={`min-h-[40px] px-3.5 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    giftCustomizeOpen || giftCustomMessage.trim().length > 0
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F6E3A1]'
                      : 'border-white/10 bg-[#201E28] text-white/80 hover:border-white/25'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>تخصيص الرسالة والمؤثر</span>
                </button>
              </div>

              {/* Luxury Gift Message, Theme & Motion Effect Customizer */}
              {giftCustomizeOpen && (() => {
                const activeThemeSpec = resolveGiftTheme(giftThemeId);
                const activeEffectSpec = resolveGiftMotionEffect(giftEffectId);
                const recipientDisplayName =
                  giftRecipient?.name ||
                  members.find((m) => m.userId !== profile.id)?.displayName ||
                  room.ownerName;

                return (
                  <div className="rounded-3xl border border-white/10 bg-[#17161F] p-3.5 space-y-3.5">
                    {/* Custom Dedication Message */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#9C98A8]">
                        <span>رسالة الإهداء الخاصة</span>
                        <span className="tabular-nums text-white/60">
                          {giftCustomMessage.length}/120
                        </span>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          value={giftCustomMessage}
                          maxLength={120}
                          onChange={(e) => setGiftCustomMessage(e.target.value.slice(0, 120))}
                          placeholder="اكتب إهداءً خاصاً يظهر مع تأثير الهدية في الغرفة..."
                          className="w-full min-h-[44px] rounded-2xl border border-white/10 bg-[#0D0D13] pr-3.5 pl-10 text-xs font-semibold text-white placeholder:text-white/35 focus:outline-none focus:border-[#D4AF37]/70"
                        />
                        {giftCustomMessage && (
                          <button
                            type="button"
                            onClick={() => setGiftCustomMessage('')}
                            aria-label="مسح نص الإهداء"
                            className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl flex items-center justify-center text-white/45 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Theme Selector */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-bold text-[#9C98A8]">
                        طابع بطاقة الهدية
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {GIFT_MESSAGE_THEMES.map((themeItem) => {
                          const active = giftThemeId === themeItem.id;
                          return (
                            <button
                              key={themeItem.id}
                              type="button"
                              onClick={() => {
                                setGiftThemeId(themeItem.id);
                                setGiftPreviewNonce((n) => n + 1);
                              }}
                              className={`min-h-[44px] px-2.5 rounded-2xl border text-[11px] font-extrabold flex items-center justify-between gap-2 transition cursor-pointer ${
                                active
                                  ? 'text-white'
                                  : 'border-white/10 bg-[#201E28] text-white/70 hover:text-white'
                              }`}
                              style={
                                active
                                  ? {
                                      background: themeItem.cardBgCss,
                                      borderColor: themeItem.primaryHex,
                                      boxShadow: `0 0 16px ${themeItem.primaryHex}33`,
                                    }
                                  : undefined
                              }
                            >
                              <span className="flex items-center gap-1.5 min-w-0 truncate">
                                <span
                                  className="w-3 h-3 rounded-full shrink-0"
                                  style={{ background: themeItem.badgeBgCss }}
                                />
                                <span className="truncate">{themeItem.label}</span>
                              </span>
                              {active && (
                                <Check
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: themeItem.primaryHex }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Motion Effect Selector */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#9C98A8]">
                          التأثير الحركي الفاخر
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setGiftPreviewNonce((n) => n + 1);
                            triggerLiveEmojiReaction(selectedGift.emoji, 4);
                            if (activeEffectSpec.particles[0]) {
                              triggerLiveEmojiReaction(activeEffectSpec.particles[0], 3);
                            }
                          }}
                          className="min-h-[34px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-extrabold text-[#F6E3A1] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>معاينة التأثير</span>
                        </button>
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        {GIFT_MOTION_EFFECTS.map((ef) => {
                          const active = giftEffectId === ef.id;
                          return (
                            <button
                              key={ef.id}
                              type="button"
                              onClick={() => {
                                setGiftEffectId(ef.id);
                                setGiftPreviewNonce((n) => n + 1);
                              }}
                              className={`min-h-[44px] px-3 rounded-2xl border text-[11px] font-extrabold shrink-0 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F6E3A1]'
                                  : 'border-white/10 bg-[#201E28] text-white/75 hover:text-white'
                              }`}
                            >
                              <span>{ef.emojiHint}</span>
                              <span>{ef.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Interactive Live Animated Preview Card */}
                    <div className="space-y-1.5">
                      <span className="block text-[10.5px] font-bold text-white/50">
                        معاينة مباشرة لظهور الهدية في الغرفة:
                      </span>
                      <div
                        key={giftPreviewNonce}
                        className="relative overflow-hidden rounded-2xl border px-3.5 py-2.5 animate-[giftShowcaseEnter_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
                        style={{
                          background: activeThemeSpec.cardBgCss,
                          borderColor: activeThemeSpec.borderHex,
                          boxShadow: activeThemeSpec.glowShadow,
                        }}
                      >
                        {(activeEffectSpec.id === 'golden_burst' ||
                          activeEffectSpec.id === 'diamond_shimmer' ||
                          activeEffectSpec.id === 'royal_shockwave') && (
                          <div
                            aria-hidden="true"
                            className="gift-sheen-bar"
                            style={{
                              background: `linear-gradient(90deg, transparent 0%, ${activeThemeSpec.secondaryHex}30 48%, transparent 100%)`,
                            }}
                          />
                        )}

                        {activeEffectSpec.id === 'starlight_cascade' && (
                          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                            {activeEffectSpec.particles.slice(0, 3).map((sym, idx) => (
                              <span
                                key={idx}
                                style={{
                                  left: `${20 + idx * 28}%`,
                                  top: '6%',
                                  animationDelay: `${idx * 240}ms`,
                                }}
                                className="absolute text-xs select-none animate-[giftStarDrop_1.65s_ease-in-out_infinite]"
                              >
                                {sym}
                              </span>
                            ))}
                          </div>
                        )}

                        {activeEffectSpec.id === 'floating_petals' && (
                          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                            {activeEffectSpec.particles.slice(0, 3).map((sym, idx) => (
                              <span
                                key={idx}
                                style={
                                  {
                                    left: `${18 + idx * 30}%`,
                                    bottom: '6%',
                                    animationDelay: `${idx * 260}ms`,
                                    '--drift-x': idx % 2 === 0 ? '10px' : '-10px',
                                  } as React.CSSProperties
                                }
                                className="absolute text-xs select-none animate-[giftPetalFloat_1.9s_ease-out_infinite]"
                              >
                                {sym}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="relative flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              {activeEffectSpec.id === 'royal_shockwave' && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 rounded-xl border-2 animate-[giftShockwaveRing_1.4s_cubic-bezier(0.16,1,0.3,1)_infinite]"
                                  style={{ borderColor: activeThemeSpec.primaryHex }}
                                />
                              )}
                              <div
                                className="w-10 h-10 rounded-xl border flex items-center justify-center text-xl"
                                style={{
                                  background: `linear-gradient(145deg, ${activeThemeSpec.primaryHex}30, rgba(0,0,0,0.48))`,
                                  borderColor: activeThemeSpec.borderHex,
                                }}
                              >
                                {selectedGift.emoji}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] font-black text-white truncate">
                                {profile.displayName}{' '}
                                <span className="font-bold text-white/60">أهدى</span>{' '}
                                {recipientDisplayName}
                              </p>
                              <p
                                className="text-xs font-extrabold truncate"
                                style={{ color: activeThemeSpec.textHex }}
                              >
                                {selectedGift.name}
                                {giftQuantity > 1 ? ` ×${giftQuantity}` : ''} · {activeEffectSpec.label}
                              </p>
                            </div>
                          </div>
                          <span
                            className="px-2 py-0.5 rounded-lg text-[10.5px] font-black text-black tabular-nums shrink-0"
                            style={{ background: activeThemeSpec.badgeBgCss }}
                          >
                            {formatNum(selectedGift.coins * giftQuantity)}
                          </span>
                        </div>

                        {giftCustomMessage.trim() && (
                          <p
                            className="relative mt-2 rounded-xl border px-2.5 py-1 text-[11.5px] font-bold break-words"
                            style={{
                              backgroundColor: activeThemeSpec.quoteBgCss,
                              borderColor: activeThemeSpec.borderHex,
                              color: activeThemeSpec.quoteHex,
                            }}
                          >
                            «{giftCustomMessage.trim()}»
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </BottomSheetModal>

      {/* In-Room Messages & Notifications Sheet (#dm) */}
      <BottomSheetModal
        open={dmOpen}
        onClose={() => setDmOpen(false)}
        title={
          dmSection === 'menu'
            ? 'الرسائل'
            : dmSection === 'room_notifs'
              ? 'إشعارات الغرف'
              : dmSection === 'friends'
                ? 'طلبات الصداقة'
                : 'إشعارات النظام'
        }
        footer={
          dmSection === 'menu' ? (
            <SecondaryButton variant="neutral" className="w-full" onClick={() => setDmOpen(false)}>
              إغلاق
            </SecondaryButton>
          ) : (
            <SecondaryButton
              variant="neutral"
              className="w-full"
              onClick={() => setDmSection('menu')}
            >
              رجوع للرسائل
            </SecondaryButton>
          )
        }
      >
        {dmSection === 'menu' ? (
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9C98A8] absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dmSearch}
                onChange={(e) => setDmSearch(e.target.value)}
                placeholder="ابحث عن صديق أو مجموعة"
                className="w-full h-11 rounded-full bg-[#201E28] pr-10 pl-4 text-sm text-white placeholder:text-[#9C98A8] outline-none"
              />
            </div>

            {dmSearch.trim() && (
              <div className="bg-[#201E28] rounded-2xl p-2 space-y-1">
                {members
                  .filter((m) => m.displayName.toLowerCase().includes(dmSearch.trim().toLowerCase()))
                  .slice(0, 6)
                  .map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => {
                        setDmOpen(false);
                        setSelectedMember(m);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.06] flex items-center justify-between text-right cursor-pointer"
                    >
                      <span className="text-xs font-bold text-white">{m.displayName}</span>
                      <span className="text-[10px] text-[#9C98A8]">
                        {m.seatNumber !== null ? `مقعد ${m.seatNumber + 1}` : 'مستمع'}
                      </span>
                    </button>
                  ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                emitFffEvent('inbox', { section: 'إشعارات الغرف', roomId: room.id });
                setDmSection('room_notifs');
              }}
              className="w-full py-3.5 px-2 flex items-center justify-between border-b border-white/[0.08] text-sm font-semibold text-white hover:bg-white/[0.03] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Users className="w-5 h-5 text-[#F6E3A1]" />
                <span>إشعارات الغرف</span>
              </span>
              <span className="text-xs text-[#9C98A8] tabular-nums">
                {dmNotifs.filter((n) => n.type === 'room' || n.type === 'gift').length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                emitFffEvent('inbox', { section: 'طلبات الصداقة', roomId: room.id });
                setDmSection('friends');
              }}
              className="w-full py-3.5 px-2 flex items-center justify-between border-b border-white/[0.08] text-sm font-semibold text-white hover:bg-white/[0.03] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <UserPlus className="w-5 h-5 text-[#35D39A]" />
                <span>طلبات الصداقة</span>
              </span>
              <span className="text-xs text-[#9C98A8] tabular-nums">
                {dmFriendships.filter((f) => f.status === 'pending').length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                emitFffEvent('inbox', { section: 'إشعارات النظام', roomId: room.id });
                setDmSection('system_notifs');
              }}
              className="w-full py-3.5 px-2 flex items-center justify-between border-b border-white/[0.08] text-sm font-semibold text-white hover:bg-white/[0.03] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Bell className="w-5 h-5 text-[#D4AF37]" />
                <span>إشعارات النظام</span>
              </span>
              <span className="text-xs text-[#9C98A8] tabular-nums">
                {dmNotifs.filter((n) => n.type === 'system' || n.type === 'vip').length}
              </span>
            </button>

            <div className="pt-2 grid grid-cols-2 gap-2">
              {myMember?.seatNumber === null && myMember && (
                <button
                  type="button"
                  onClick={() => {
                    void setHandRaised(room.id, profile.id, !myMember.handRaised);
                    setDmOpen(false);
                  }}
                  className="min-h-[42px] rounded-2xl bg-[#201E28] hover:bg-white/[0.08] text-xs font-bold text-[#F6E3A1] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Hand className="w-4 h-4" />
                  <span>{myMember.handRaised ? 'إلغاء طلب المايك' : 'طلب المايك'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDmOpen(false);
                  setSoundboardOpen(true);
                }}
                className={`min-h-[42px] rounded-2xl bg-[#201E28] hover:bg-white/[0.08] text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer ${
                  myMember?.seatNumber !== null ? 'col-span-2' : ''
                }`}
              >
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                <span>المؤثرات الصوتية</span>
              </button>
            </div>
          </div>
        ) : dmSection === 'friends' ? (
          <div className="space-y-2">
            {dmFriendships.filter((f) => f.status === 'pending').length === 0 ? (
              <p className="text-center text-xs text-[#9C98A8] py-8">لا توجد طلبات صداقة معلقة.</p>
            ) : (
              dmFriendships
                .filter((f) => f.status === 'pending')
                .map((f) => (
                  <div
                    key={f.id}
                    className="bg-[#201E28] rounded-2xl p-3 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-bold text-white">
                      {f.requesterId === profile.id ? 'طلب مرسل منك' : 'طلب صداقة وارد'}
                    </span>
                    <span className="text-[11px] text-[#9C98A8]">{formatTimeAgo(f.createdAt)}</span>
                  </div>
                ))
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {dmNotifs
              .filter((n) =>
                dmSection === 'room_notifs'
                  ? n.type === 'room' || n.type === 'gift'
                  : n.type === 'system' || n.type === 'vip'
              )
              .slice(0, 20)
              .map((n) => (
                <div key={n.id} className="bg-[#201E28] rounded-2xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F6E3A1]">{n.title}</span>
                    <span className="text-[10px] text-[#9C98A8]">{formatTimeAgo(n.createdAt)}</span>
                  </div>
                  <p className="text-xs text-[#E4E4EA] leading-relaxed">{n.body}</p>
                </div>
              ))}
            {dmNotifs.filter((n) =>
              dmSection === 'room_notifs'
                ? n.type === 'room' || n.type === 'gift'
                : n.type === 'system' || n.type === 'vip'
            ).length === 0 && (
              <p className="text-center text-xs text-[#9C98A8] py-8">لا توجد إشعارات حالياً.</p>
            )}
          </div>
        )}
      </BottomSheetModal>

      {/* Room Info Sheet ("معلومات الغرفة") */}
      <RoomInfoModal
        open={roomInfoOpen}
        onClose={() => setRoomInfoOpen(false)}
        room={room}
        roomShortId={roomShortId}
        members={members}
        isOwner={isOwner}
        isModerator={isModerator}
        onViewAllMembers={() => {
          setListenersFilter('all');
          setListenersOpen(true);
        }}
        onSelectMember={(m) => setSelectedMember(m)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenEditAppearance={() => setEditAppearanceOpen(true)}
        onOpenReport={() => setReportOpen(true)}
        onInvite={() => void handleShareRoom()}
      />

      {/* Direct Room Appearance Edit Modal (Title, Logo, Cover) */}
      <RoomEditAppearanceModal
        open={editAppearanceOpen}
        onClose={() => setEditAppearanceOpen(false)}
        room={room}
        roomShortId={roomShortId}
        onSave={async ({ title, logoUrl, coverUrl }) => {
          try {
            await updateRoomAppearance({
              roomId: room.id,
              title,
              logoUrl,
              coverUrl,
              actorName: profile.displayName,
            });
            setEditAppearanceOpen(false);
            showToast('تم تحديث إعدادات الغرفة بنجاح.', 'success');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر حفظ التعديلات.';
            showToast(msg, 'error');
          }
        }}
      />

      {/* Video-Exact Full Room Settings Screen */}
      <RoomSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        room={room}
        profile={profile}
        isOwner={isOwner}
        members={members}
        bans={bans}
        globalMutedSeats={globalMutedSeats}
        firstOpenSeatIdx={firstOpenSeatIdx}
        onSaveSettings={async (params) => {
          try {
            await updateRoomSettings({
              roomId: room.id,
              ...params,
              actorName: profile.displayName,
            });
            setSettingsOpen(false);
            showToast('تم حفظ إعدادات الغرفة.', 'success');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.';
            showToast(msg, 'error');
          }
        }}
        onSetPassword={async (password) => {
          await setRoomPassword(room.id, profile.id, password);
          showToast(
            password ? 'تم قفل الغرفة بكلمة مرور.' : 'تم فتح الغرفة للجميع.',
            'success'
          );
        }}
        onToggleSeatLock={async (seatIndex) => {
          await toggleSeatLock(
            room.id,
            seatIndex,
            room.lockedSeats || [],
            profile.displayName
          );
        }}
        onToggleGlobalSeatMute={async (seatIndex) => {
          const exists = globalMutedSeats.includes(seatIndex);
          const next = exists
            ? globalMutedSeats.filter((s) => s !== seatIndex)
            : [...globalMutedSeats, seatIndex];
          await syncRoomLiveState(room.id, profile.id, { mutedSeats: next });
        }}
        onModerateMember={async (member, action) => {
          await moderateMember({
            roomId: room.id,
            targetUserId: member.userId,
            targetCurrentRole: member.role,
            targetSeatNumber: member.seatNumber,
            action,
            actorName: profile.displayName,
            targetDisplayName: member.displayName,
          });
        }}
        onInviteToSeat={async (member, seatIndex) => {
          await sendRoomMessage({
            roomId: room.id,
            profile,
            type: 'system',
            giftName: 'seat_invite',
            giftCoins: seatIndex + 1,
            recipientName: member.displayName,
            text: `📢 دعوة إلى ${member.displayName} للجلوس على المقعد ${seatIndex + 1}`,
          });
        }}
        onDismissHandRaise={async (uid) => {
          await setHandRaised(room.id, uid, false);
        }}
        onUnbanUser={async (uid) => {
          await unbanFromRoom(room.id, uid, profile.displayName);
        }}
        onClearChat={async () => {
          await clearRoomMessages(room.id, profile.displayName);
          showToast('تم مسح المحادثة للجميع.', 'success');
        }}
      />

      {/* Room Report Modal */}
      <RoomReportModal
        reportOpen={reportOpen}
        onCloseReport={() => setReportOpen(false)}
        onSubmitReport={async (reason, details) => {
          await submitReport({ reporterId: profile.id, roomId: room.id, reason, details });
          setReportOpen(false);
          showToast('تم إرسال البلاغ للمراجعة بنجاح.', 'success');
        }}
      />

      <RelationDetailModal
        relationship={detailRelationModal}
        onClose={() => setDetailRelationModal(null)}
        me={profile}
      />

      <FfCatBetModal
        open={ffCatModalOpen}
        profile={profile}
        walletBalance={wallet?.balance ?? 0}
        roomId={room.id}
        onClose={() => setFfCatModalOpen(false)}
        onPlaceBet={async (amount, multiplier, won, catName) => {
          if (won) {
            await sendRoomMessage({
              roomId: room.id,
              profile,
              type: 'system',
              text: `🐱 فاز ${profile.displayName} في سباق ff cat (${catName} ×${multiplier}) وربح ${(amount * multiplier).toLocaleString('en-US')} عملة!`,
            });
          }
        }}
      />
    </div>
  );
};
