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
  ArrowDown,
  ArrowDownToLine,
  AtSign,
  AudioLines,
  BarChart2,
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Clock,
  Coins,
  CornerUpLeft,
  Crown,
  Film,
  Flame,
  Gift,
  Hand,
  Heart,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Pause,
  Pencil,
  PhoneOff,
  Pin,
  PinOff,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Share,
  Shield,
  ShieldOff,
  Smile,
  Sparkles,
  SunMedium,
  Swords,
  Timer,
  Trophy,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Youtube,
} from 'lucide-react';
import { OperationType, auth, db, handleFirestoreError } from '../../firebase';
import {
  cheerRoomPk,
  claimRoomLuckyBag,
  clearRoomMessages,
  contributeToClubWar,
  createRoomLuckyBag,
  describeRoomJoinError,
  endRoomPk,
  joinRoom,
  joinRoomSeat,
  leaveRoom,
  leaveRoomSeat,
  moderateMember,
  pairId,
  resolveRoomSeats,
  resyncActiveVoiceRoomState,
  sendGift,
  sendRoomMessage,
  setHandRaised,
  setRoomLockedSeats,
  setRoomPassword,
  setSelfMute,
  setSpeakingState,
  startRoomPk,
  submitReport,
  subscribeSecurityConfig,
  syncRoomLiveState,
  toggleSeatLock,
  unbanFromRoom,
  updateRoomAppearance,
  updateRoomSettings,
  voteRoomPoll,
} from '../../services/firestoreService';
import { checkMessageAgainstAntiSpam } from '../../services/antiSpamGuard';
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
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  AppNotification,
  DEFAULT_ROOM_MOD_PERMISSIONS,
  DEFAULT_SECURITY_CONFIG,
  Friendship,
  GIFT_MESSAGE_THEMES,
  GIFT_MOTION_EFFECTS,
  GiftDefinition,
  GiftMessageThemeId,
  GiftMotionEffectId,
  ROOM_GIFT_CATALOG,
  ROOM_GIFT_MULTIPLIERS,
  Relationship,
  RoomBan,
  RoomLiveState,
  RoomLuckyBag,
  RoomMember,
  RoomMessage,
  RoomPk,
  SecurityConfig,
  UserProfile,
  VoiceRoom,
  WalletData,
  formatNum,
  formatShortRoomId,
  formatTimeAgo,
  getPublicRoomShareUrl,
  getSavedClubId,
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
import { useTheme } from '../../context/ThemeContext';
import { addLocalAudioFiles, loadLocalTracks, removeLocalTrack } from '../../services/localMusicStore';
import { RoomEditAppearanceModal } from './RoomEditAppearanceModal';
import { RoomSeatTile, RoomVipTag } from './RoomSeatTile';
import { RoomMemberProfileSheet } from './RoomMemberProfileSheet';
import { RelationDetailModal } from '../relations/RelationDetailModal';
import { ROOM_BACKGROUNDS, RoomSettingsModal } from './RoomSettingsModal';
import {
  DEFAULT_AMBIENCE,
  RoomAmbienceConfig,
  RoomAmbienceLayer,
  RoomAmbiencePanel,
  getAmbiencePresetMeta,
  sanitizeAmbienceConfig,
} from './RoomAmbiencePanel';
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
  extractYouTubeId,
  fmtSec,
} from './RoomToolsModals';

const DEMO = false;
const SEAT_GRID_COLS = 4;
const SEAT_INDICES = Array.from({ length: 16 }, (_, i) => i);
const EMPTY_NUMBER_LIST: number[] = [];

function areSeatsHorizontallyAdjacent(
  seatA: number,
  seatB: number,
  seatIndices: number[],
  cols: number = SEAT_GRID_COLS
): boolean {
  const posA = seatIndices.indexOf(seatA);
  const posB = seatIndices.indexOf(seatB);
  if (posA < 0 || posB < 0 || posA === posB) return false;
  return (
    Math.floor(posA / cols) === Math.floor(posB / cols) &&
    Math.abs((posA % cols) - (posB % cols)) === 1
  );
}
const SEAT_RELATION_CACHE_TTL_MS = 5 * 60 * 1000;
const seatRelationCache = new Map<string, { rel: Relationship | null; ts: number }>();

type SystemMsgCategory = 'internal' | 'welcome' | 'activity' | 'invite' | 'mod' | 'general';

function classifySystemMessage(m: RoomMessage): SystemMsgCategory {
  if (m.type !== 'system') return 'general';
  const g = m.giftName || '';
  const text = (m.text || '').trim();
  if (
    g === 'seat_join' ||
    g === 'seat_leave' ||
    g === 'pinned_msg' ||
    g === 'pinned_clear' ||
    /^جلس\s+.+\s+على المقعد\s+\d+$/.test(text)
  ) {
    return 'internal';
  }
  if (g === 'auto_welcome') return 'welcome';
  if (g === 'seat_invite') return 'invite';
  if (
    g === 'lucky_bag_claim' ||
    g === 'farm_big_win' ||
    /^(🎲|🎯|🏆|👏|📣|🐱|🎬|🌾|رمى|رقم الحظ)/.test(text)
  ) {
    return 'activity';
  }
  if (/^(كتم|حظر|طرد|تم تنظيف|تم تغيير|أزال|منح|تعيين|انضم|غادر|نزل)/.test(text)) {
    return 'mod';
  }
  return 'general';
}

function isCollapsibleSystemMsg(m: RoomMessage, category: SystemMsgCategory): boolean {
  if (category === 'internal') return true;
  const g = m.giftName || '';
  const text = (m.text || '').trim();
  if (g === 'lucky_bag_claim' || g === 'seat_invite') return true;
  if (/^(انضم|غادر|نزل|رمى|رقم الحظ)/.test(text) || /^(🎲|🎯)/.test(text)) return true;
  return false;
}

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
  onRoomSync?: (room: VoiceRoom) => void;
  onOpenUserProfile: (userId: string) => void;
}> = ({
  room: initialRoom,
  profile,
  wallet,
  minimized,
  onMinimize,
  onRestore,
  onClose,
  onRoomSync,
  onOpenUserProfile,
}) => {
  useBodyScrollLock(!minimized);
  const { isDark, darkContrast, voiceNightComfort } = useTheme();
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
  const [selectedChatMsgId, setSelectedChatMsgId] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<{
    id: string;
    senderId: string;
    senderName: string;
    snippet: string;
  } | null>(null);
  const [hideSystemMessages, setHideSystemMessages] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('fff_hide_system_msgs');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [chatFilter, setChatFilter] = useState<'all' | 'chat' | 'gifts' | 'system'>('all');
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
    remoteMediaActive: false,
    audioPlaybackBlocked: false,
  });

  const [toolsOpen, setToolsOpen] = useState(false);
  const [ambienceOpen, setAmbienceOpen] = useState(false);
  const [ambienceSaving, setAmbienceSaving] = useState(false);
  const [ambienceScope, setAmbienceScope] = useState<'room' | 'local'>('local');
  const [ambienceLocalOverride, setAmbienceLocalOverride] = useState<RoomAmbienceConfig | null>(() => {
    try {
      const raw = localStorage.getItem(`fff_room_ambience_${initialRoom.id}`);
      if (!raw) return null;
      return sanitizeAmbienceConfig(JSON.parse(raw));
    } catch {
      return null;
    }
  });
  const [ambienceDraft, setAmbienceDraft] = useState<RoomAmbienceConfig>(DEFAULT_AMBIENCE);
  const [isChatFocused, setIsChatFocused] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [visualViewportHeight, setVisualViewportHeight] = useState<number | null>(null);
  const [isChatScrolledUp, setIsChatScrolledUp] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [showSlowConnectingBanner, setShowSlowConnectingBanner] = useState(false);
  const [retryingVoice, setRetryingVoice] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicQuery, setMusicQuery] = useState('');
  const [localTracks, setLocalTracks] = useState<RoomTrack[]>([]);
  const [addingTracks, setAddingTracks] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<RoomTrack | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicProgress, setMusicProgress] = useState(0);
  const [musicVolume, setMusicVolume] = useState(65);
  const [syncedMusicSec, setSyncedMusicSec] = useState(0);
  const [musicShuffle, setMusicShuffle] = useState(false);
  const [musicRepeat, setMusicRepeat] = useState(false);
  const [musicMutedByListener, setMusicMutedByListener] = useState(false);
  const [remoteNowPlaying, setRemoteNowPlaying] = useState<{
    senderId: string;
    senderName: string;
    title: string;
    playing: boolean;
  } | null>(null);

  const [luckyBagModalOpen, setLuckyBagModalOpen] = useState(false);
  const [luckyBagBusy, setLuckyBagBusy] = useState(false);
  const [claimingBagId, setClaimingBagId] = useState<string | null>(null);

  const [videoConfirmOpen, setVideoConfirmOpen] = useState(false);
  const [videoRemovedAlertOpen, setVideoRemovedAlertOpen] = useState(false);
  const [addVideoOpen, setAddVideoOpen] = useState(false);
  const [closingVideo, setClosingVideo] = useState(false);
  const [syncedVideoSec, setSyncedVideoSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [videoVolume, setVideoVolume] = useState(75);
  const [videoMutedByListener, setVideoMutedByListener] = useState(false);
  const [videoAutoplayMuted, setVideoAutoplayMuted] = useState(false);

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
  const [micLevel, setMicLevel] = useState(0);
  const [headerCoverFailed, setHeaderCoverFailed] = useState(false);
  const [stageCoverFailed, setStageCoverFailed] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [serverConfirmedJoin, setServerConfirmedJoin] = useState(false);
  const [myRelationships, setMyRelationships] = useState<Relationship[]>([]);
  const [seatRelations, setSeatRelations] = useState<Record<string, Relationship | null>>({});
  const [detailRelationModal, setDetailRelationModal] = useState<Relationship | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);
  const [queueNowMs, setQueueNowMs] = useState(() => Date.now());
  const [autoWelcomeEnabled, setAutoWelcomeEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(`fff_room_autowelcome_${initialRoom.id}`);
      if (!raw) return true;
      const parsed = JSON.parse(raw) as { enabled?: boolean };
      return typeof parsed.enabled === 'boolean' ? parsed.enabled : true;
    } catch {
      return true;
    }
  });
  const [autoWelcomeTemplate, setAutoWelcomeTemplate] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(`fff_room_autowelcome_${initialRoom.id}`);
      if (!raw) return 'يا هلا ومرحباً {name}، نوّرت الغرفة ✨';
      const parsed = JSON.parse(raw) as { template?: string };
      return typeof parsed.template === 'string' && parsed.template.trim()
        ? parsed.template
        : 'يا هلا ومرحباً {name}، نوّرت الغرفة ✨';
    } catch {
      return 'يا هلا ومرحباً {name}، نوّرت الغرفة ✨';
    }
  });

  const [resyncingRoom, setResyncingRoom] = useState(false);
  const [seatRelationsRefreshNonce, setSeatRelationsRefreshNonce] = useState(0);
  const resyncInFlightRef = useRef(false);
  const lastAutoResyncAtRef = useRef(0);
  const prevMinimizedRef = useRef(minimized);
  const minimizedRef = useRef(minimized);
  minimizedRef.current = minimized;
  const lastSelfSeatRepairKeyRef = useRef('');
  const onRoomSyncRef = useRef(onRoomSync);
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
  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const isChatNearBottomRef = useRef(true);
  const forceScrollBottomRef = useRef(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const livekitRef = useRef<LiveKitVoiceController | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const localTracksRef = useRef<RoomTrack[]>([]);
  const currentTrackRef = useRef<RoomTrack | null>(null);
  const musicRepeatRef = useRef(false);
  const musicShuffleRef = useRef(false);
  const musicPlayingRef = useRef(false);
  const musicVolumeRef = useRef(65);
  const liveStateRef = useRef<RoomLiveState | null>(null);
  const serverClockOffsetRef = useRef(0);
  const wasLocallyPlayingRef = useRef(false);
  const canSyncMusicRef = useRef(false);
  const musicVolumeSyncTimerRef = useRef<number | null>(null);
  const lastLocalPlayStartMsRef = useRef(0);
  const mp4VideoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytReadyRef = useRef(false);
  const videoVolumeRef = useRef(75);
  const videoVolumeSyncTimerRef = useRef<number | null>(null);
  const lastLocalVideoSyncAtRef = useRef(0);
  const speakerMutedRef = useRef(false);
  const stageActivityTimerRef = useRef<number | null>(null);
  const pkVictoryTimerRef = useRef<number | null>(null);
  const entranceTimerRef = useRef<number | null>(null);
  const lastStageTapRef = useRef(0);
  const pkSettledKeyRef = useRef<string | null>(null);
  const applyLiveEventRef = useRef<(event: RoomLiveEvent) => void>(() => {});
  const onParticipantJoinedRef = useRef<() => void>(() => {});
  const autoWelcomeRef = useRef<{ enabled: boolean; template: string }>({
    enabled: autoWelcomeEnabled,
    template: autoWelcomeTemplate,
  });
  const welcomedUserTimesRef = useRef<Map<string, number>>(new Map());
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const { showToast } = useToast();
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    autoWelcomeRef.current = { enabled: autoWelcomeEnabled, template: autoWelcomeTemplate };
    try {
      localStorage.setItem(
        `fff_room_autowelcome_${initialRoom.id}`,
        JSON.stringify({ enabled: autoWelcomeEnabled, template: autoWelcomeTemplate })
      );
    } catch {
      // ignore storage errors
    }
  }, [autoWelcomeEnabled, autoWelcomeTemplate, initialRoom.id]);

  useEffect(() => {
    if (!listenersOpen) return;
    setQueueNowMs(Date.now());
    const id = window.setInterval(() => setQueueNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [listenersOpen]);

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
    onRoomSyncRef.current = onRoomSync;
  }, [onRoomSync]);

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
    const isCinematic = (event.giftCoins || 0) >= 1000 || (event.quantity || 1) >= 5;
    giftShowcaseTimerRef.current = window.setTimeout(() => {
      setGiftShowcase((prev) => (prev?.id === event.id ? null : prev));
    }, isCinematic ? 5000 : 4200);
  };

  useEffect(() => {
    return () => {
      if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
      if (giftShowcaseTimerRef.current) window.clearTimeout(giftShowcaseTimerRef.current);
      if (entranceTimerRef.current) window.clearTimeout(entranceTimerRef.current);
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
          const nextRoom = { ...(snap.data() as VoiceRoom), id: snap.id };
          setRoom(nextRoom);
          onRoomSyncRef.current?.(nextRoom);
        } else if (!isLeavingRef.current && !snap.metadata.fromCache) {
          isLeavingRef.current = true;
          setIsLeaving(true);
          showToastRef.current('تم إغلاق هذه الغرفة.', 'gold');
          onCloseRef.current();
        }
      },
      (err) => {
        if (isLeavingRef.current || isPermissionDenied(err)) return;
        handleFirestoreError(err, OperationType.GET, `voiceRooms/${initialRoom.id}`);
      }
    );
    return unsub;
  }, [initialRoom.id]);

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
          showToastRef.current('تم إخراجك من الغرفة.', 'error');
          onCloseRef.current();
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
                  showToastRef.current('أنت محظور من دخول هذه الغرفة.', 'error');
                  onCloseRef.current();
                } else if (status === 'password_required' && !isLeavingRef.current) {
                  isLeavingRef.current = true;
                  setIsLeaving(true);
                  showToastRef.current('هذه الغرفة تتطلب كلمة مرور للدخول.', 'gold');
                  onCloseRef.current();
                }
              })
              .catch((err) => {
                if (!isLeavingRef.current) {
                  isLeavingRef.current = true;
                  setIsLeaving(true);
                  showToastRef.current(describeRoomJoinError(err), 'error');
                  onCloseRef.current();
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
            const entId = `${newcomer.userId}_${Date.now()}`;
            setEntranceEvent({
              id: entId,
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
            if (entranceTimerRef.current) window.clearTimeout(entranceTimerRef.current);
            entranceTimerRef.current = window.setTimeout(() => {
              setEntranceEvent((prev) => (prev?.id === entId ? null : prev));
            }, 4400);

            // Deduplicated automatic newcomer welcome (owner sends; fallback to first mod if owner absent)
            const aw = autoWelcomeRef.current;
            if (aw.enabled && !isLeavingRef.current) {
              const ownerPresent = list.some((m) => m.userId === initialRoom.ownerId);
              const myEntry = list.find((m) => m.userId === profile.id);
              const sortedMods = list
                .filter((m) => m.role === 'host' || m.role === 'moderator')
                .map((m) => m.userId)
                .sort();
              const isDesignatedGreeter =
                profile.id === initialRoom.ownerId ||
                (!ownerPresent &&
                  (myEntry?.role === 'host' || myEntry?.role === 'moderator') &&
                  sortedMods[0] === profile.id);

              if (isDesignatedGreeter) {
                const nowMs = Date.now();
                const lastWelcomedAt = welcomedUserTimesRef.current.get(newcomer.userId) || 0;
                if (nowMs - lastWelcomedAt > 10 * 60 * 1000) {
                  welcomedUserTimesRef.current.set(newcomer.userId, nowMs);
                  const welcomeText = (aw.template.trim() || 'يا هلا ومرحباً {name}، نوّرت الغرفة ✨')
                    .replace(/\{name\}/g, newcomer.displayName)
                    .slice(0, 240);
                  void sendRoomMessage({
                    roomId: initialRoom.id,
                    profile: profileRef.current,
                    type: 'system',
                    giftName: 'auto_welcome',
                    recipientName: newcomer.displayName,
                    text: welcomeText,
                  }).catch(() => {
                    // non-blocking
                  });
                }
              }
            }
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
  }, [initialRoom.id, initialRoom.isPrivate, initialRoom.ownerId, profile.id]);

  const myMember = useMemo(
    () => members.find((m) => m.userId === profile.id) || null,
    [members, profile.id]
  );
  const resolvedRoomSeats = useMemo(
    () => resolveRoomSeats(members, room),
    [members, room]
  );
  const seatMap = resolvedRoomSeats.seatMap;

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
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(DEFAULT_SECURITY_CONFIG);

  useEffect(() => {
    const unsub = subscribeSecurityConfig((cfg) => {
      setSecurityConfig(cfg);
    });
    return () => unsub();
  }, []);

  const canSendChat =
    isModerator ||
    chatPerm === 'all' ||
    (chatPerm === 'members' && myMember?.seatNumber !== null && myMember?.seatNumber !== undefined);
  const roomBgClass = (
    ROOM_BACKGROUNDS.find((b) => b.id === (room.backgroundId || 'default')) || ROOM_BACKGROUNDS[0]
  ).bgClass;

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
          liveStateRef.current = null;
          setLiveState(null);
          return;
        }
        const data = snap.data() as RoomLiveState;
        liveStateRef.current = data;
        setLiveState(data);

        if (
          typeof data.musicVolume === 'number' &&
          Number.isFinite(data.musicVolume) &&
          (data.updatedBy !== profile.id || !musicPlayingRef.current)
        ) {
          const clampedVol = Math.max(0, Math.min(100, Math.round(data.musicVolume)));
          if (clampedVol !== musicVolumeRef.current) {
            setMusicVolume(clampedVol);
          }
        }

        if (typeof data.videoVolume === 'number' && Number.isFinite(data.videoVolume)) {
          const clampedVideoVol = Math.max(0, Math.min(100, Math.round(data.videoVolume)));
          if (clampedVideoVol !== videoVolumeRef.current) {
            setVideoVolume(clampedVideoVol);
          }
        }

        const remoteUpdatedMs = tsMillis(data.updatedAt);
        if (
          data.musicPlaying &&
          data.updatedBy !== profile.id &&
          musicPlayingRef.current &&
          remoteUpdatedMs > lastLocalPlayStartMsRef.current + 1200
        ) {
          wasLocallyPlayingRef.current = false;
          setMusicPlaying(false);
          showToast(
            `تولّى ${data.musicDjName || 'عضو آخر'} تشغيل الموسيقى في الغرفة.`,
            'gold'
          );
        }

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

  const toggleHideSystemMessages = () => {
    const next = !hideSystemMessages;
    setHideSystemMessages(next);
    try {
      localStorage.setItem('fff_hide_system_msgs', next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    showToast(
      next ? 'تمت تصفية رسائل النظام داخل الدردشة' : 'تم إظهار رسائل النظام داخل الدردشة',
      'gold'
    );
  };

  const { chatCounts, visibleChatMessages } = useMemo(() => {
    let chat = 0;
    let gifts = 0;
    let system = 0;
    let all = 0;
    const visible: Array<{ msg: RoomMessage; systemCategory: SystemMsgCategory }> = [];

    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (m.type === 'system') {
        const category = classifySystemMessage(m);
        if (category === 'internal') continue;
        system += 1;
        const hiddenInAll = hideSystemMessages && isCollapsibleSystemMsg(m, category);
        if (!hiddenInAll) all += 1;
        if (chatFilter === 'system' || (chatFilter === 'all' && !hiddenInAll)) {
          visible.push({ msg: m, systemCategory: category });
        }
        continue;
      }
      if (m.type === 'gift') {
        gifts += 1;
        all += 1;
        if (chatFilter === 'all' || chatFilter === 'gifts') {
          visible.push({ msg: m, systemCategory: 'general' });
        }
        continue;
      }
      chat += 1;
      all += 1;
      if (chatFilter === 'all' || chatFilter === 'chat') {
        visible.push({ msg: m, systemCategory: 'general' });
      }
    }

    return {
      chatCounts: { all, chat, gifts, system },
      visibleChatMessages: visible,
    };
  }, [messages, hideSystemMessages, chatFilter]);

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

  const scrollChatToBottom = (behavior: ScrollBehavior = 'smooth') => {
    isChatNearBottomRef.current = true;
    setIsChatScrolledUp(false);
    setUnreadChatCount(0);
    chatEndRef.current?.scrollIntoView({ behavior, block: 'end' });
  };

  const handleChatScroll = () => {
    const el = chatContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= 76;
    isChatNearBottomRef.current = nearBottom;
    setIsChatScrolledUp(!nearBottom);
    if (nearBottom) {
      setUnreadChatCount(0);
    }
  };

  const prevMinimizedChatRef = useRef(minimized);
  useEffect(() => {
    const wasMinimized = prevMinimizedChatRef.current;
    prevMinimizedChatRef.current = minimized;
    if (minimized) return;

    if (wasMinimized) {
      isChatNearBottomRef.current = true;
      setIsChatScrolledUp(false);
      setUnreadChatCount(0);
      window.requestAnimationFrame(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
      });
      if (latestRoomMsgKey) {
        lastRoomMsgTailIdRef.current = latestRoomMsgKey;
      }
      return;
    }

    if (latestRoomMsgKey && latestRoomMsgKey !== lastRoomMsgTailIdRef.current) {
      const isInitial = lastRoomMsgTailIdRef.current === null;
      const latestMsg = messages.length > 0 ? messages[messages.length - 1] : null;
      const isMineLatest = Boolean(latestMsg && latestMsg.senderId === profile.id);
      lastRoomMsgTailIdRef.current = latestRoomMsgKey;

      if (isInitial || isChatNearBottomRef.current || forceScrollBottomRef.current || isMineLatest) {
        forceScrollBottomRef.current = false;
        isChatNearBottomRef.current = true;
        setIsChatScrolledUp(false);
        setUnreadChatCount(0);
        chatEndRef.current?.scrollIntoView({
          behavior: isInitial ? 'auto' : 'smooth',
          block: 'end',
        });
      } else {
        setUnreadChatCount((c) => Math.min(99, c + 1));
      }
    }
  }, [latestRoomMsgKey, minimized, messages, profile.id]);

  // Track mobile software keyboard via visualViewport so chat & footer stay anchored cleanly
  useEffect(() => {
    if (minimized || typeof window === 'undefined') {
      setIsKeyboardOpen(false);
      setVisualViewportHeight(null);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;
    let baseHeight = Math.max(window.innerHeight, vv.height);

    const handleViewportUpdate = () => {
      if (window.innerWidth >= 1024) {
        setIsKeyboardOpen(false);
        setVisualViewportHeight(null);
        return;
      }
      baseHeight = Math.max(baseHeight, window.innerHeight);
      const shrink = baseHeight - vv.height;
      const open = shrink >= 120;
      setIsKeyboardOpen(open);
      setVisualViewportHeight(open ? Math.round(vv.height) : null);
      if (open && isChatNearBottomRef.current) {
        window.setTimeout(() => {
          chatEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
        }, 60);
      }
    };

    const handleOrientation = () => {
      baseHeight = window.innerHeight;
      handleViewportUpdate();
    };

    handleViewportUpdate();
    vv.addEventListener('resize', handleViewportUpdate);
    vv.addEventListener('scroll', handleViewportUpdate);
    window.addEventListener('orientationchange', handleOrientation);
    return () => {
      vv.removeEventListener('resize', handleViewportUpdate);
      vv.removeEventListener('scroll', handleViewportUpdate);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, [minimized]);

  // Surface live audio connecting status cleanly if handshake takes > 1s
  useEffect(() => {
    if (lkState.status !== 'connecting') {
      setShowSlowConnectingBanner(false);
      return;
    }
    const t = window.setTimeout(() => setShowSlowConnectingBanner(true), 1000);
    return () => window.clearTimeout(t);
  }, [lkState.status]);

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

  // Force seated user off seat when room switches to Video Mode + synced YouTube/MP4 playback engine
  const videoMode = Boolean(liveState?.videoMode);
  const videoSourceKey = videoMode ? liveState?.videoSource || '' : '';
  const videoPlayingFlag = Boolean(videoMode && liveState?.videoSource && liveState?.videoPlaying !== false);

  const computeExpectedVideoMs = (state: RoomLiveState | null): number => {
    if (!state || !state.videoMode || !state.videoSource) return 0;
    const isPlaying = state.videoPlaying !== false;
    const baseMs = typeof state.videoPositionMs === 'number' ? state.videoPositionMs : 0;
    if (!isPlaying) return Math.max(0, baseMs);
    const anchorMs = tsMillis(state.updatedAt);
    if (anchorMs > 0) {
      const nowServerMs = Date.now() + serverClockOffsetRef.current;
      return Math.max(0, baseMs + Math.max(0, nowServerMs - anchorMs));
    }
    return Math.max(0, baseMs);
  };

  const sendYtCommand = (func: string, args: unknown[] = []) => {
    const win = ytIframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
    } catch {
      // Non-blocking iframe postMessage
    }
  };

  useEffect(() => {
    videoVolumeRef.current = videoVolume;
  }, [videoVolume]);

  useEffect(() => {
    if (videoMode && !prevVideoModeRef.current && myMember && myMember.seatNumber !== null && !isLeavingRef.current) {
      void leaveRoomSeat(room.id, profile.id, myMember.role).catch(() => {});
      setVideoRemovedAlertOpen(true);
    }
    prevVideoModeRef.current = videoMode;
  }, [videoMode, myMember, room.id, profile.id]);

  // Reset per-video metrics whenever active source changes
  useEffect(() => {
    setVideoDurationSec(0);
    setVideoAutoplayMuted(false);
    ytReadyRef.current = false;
  }, [videoSourceKey]);

  // Synchronized 250ms ticker for room video position (YouTube & MP4)
  useEffect(() => {
    if (!videoMode || !liveState?.videoSource) {
      setSyncedVideoSec(0);
      return;
    }
    const computeSec = () => {
      const expectedSec = Math.floor(computeExpectedVideoMs(liveState) / 1000);
      return videoDurationSec > 0 ? Math.min(expectedSec, Math.floor(videoDurationSec)) : expectedSec;
    };
    const nextInitial = computeSec();
    setSyncedVideoSec((prev) => (prev === nextInitial ? prev : nextInitial));
    if (!videoPlayingFlag || minimized) return;
    const id = window.setInterval(() => {
      const next = computeSec();
      setSyncedVideoSec((prev) => (prev === next ? prev : next));
    }, 500);
    return () => window.clearInterval(id);
  }, [
    videoMode,
    minimized,
    liveState?.videoSource,
    liveState?.videoPlaying,
    liveState?.videoPositionMs,
    liveState?.updatedAt,
    videoDurationSec,
    videoPlayingFlag,
  ]);

  // Memoized initial YouTube embed URL keyed ONLY by active videoSource so timeline ticks/seeks never reload the iframe
  const ytEmbedSrc = useMemo(() => {
    if (!videoMode || liveState?.videoKind !== 'youtube' || !liveState?.videoSource) return '';
    const ytId = extractYouTubeId(liveState.videoSource);
    if (!ytId) return liveState.videoSource;
    const initialStartSec = Math.max(
      0,
      Math.floor(computeExpectedVideoMs(liveStateRef.current) / 1000)
    );
    const params = new URLSearchParams({
      enablejsapi: '1',
      playsinline: '1',
      rel: '0',
      modestbranding: '1',
      controls: '0',
      iv_load_policy: '3',
      autoplay: liveState.videoPlaying !== false ? '1' : '0',
    });
    if (initialStartSec > 0) {
      params.set('start', String(initialStartSec));
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      params.set('origin', window.location.origin);
    }
    return `https://www.youtube.com/embed/${ytId}?${params.toString()}`;
  }, [videoMode, liveState?.videoKind, liveState?.videoSource]);

  // Apply synced play/pause & timeline position to active MP4 or YouTube player
  useEffect(() => {
    if (!videoMode || !liveState?.videoSource) return;
    const expectedSec = computeExpectedVideoMs(liveState) / 1000;

    if (liveState.videoKind === 'mp4') {
      const vid = mp4VideoRef.current;
      if (!vid) return;
      const boundedSec =
        Number.isFinite(vid.duration) && vid.duration > 0
          ? Math.min(expectedSec, Math.max(0, vid.duration - 0.1))
          : expectedSec;
      const drift = Math.abs((vid.currentTime || 0) - boundedSec);
      if (drift > (videoPlayingFlag ? 1.2 : 0.35)) {
        try {
          vid.currentTime = boundedSec;
        } catch {
          // Ignore seek before metadata loaded
        }
      }
      if (videoPlayingFlag) {
        if (vid.paused) {
          void vid.play().catch(() => {
            vid.muted = true;
            setVideoAutoplayMuted(true);
            void vid.play().catch(() => {});
          });
        }
      } else if (!vid.paused) {
        vid.pause();
      }
      return;
    }

    if (liveState.videoKind === 'youtube' && ytReadyRef.current) {
      sendYtCommand('seekTo', [expectedSec, true]);
      sendYtCommand(videoPlayingFlag ? 'playVideo' : 'pauseVideo');
    }
  }, [
    videoMode,
    liveState?.videoSource,
    liveState?.videoKind,
    liveState?.videoPlaying,
    liveState?.videoPositionMs,
    liveState?.updatedAt,
    videoPlayingFlag,
  ]);

  // Apply synchronized room volume + local speaker/listener mute without touching timeline seek
  useEffect(() => {
    if (!videoMode || !liveState?.videoSource) return;
    const safeVol = Math.max(0, Math.min(100, Math.round(videoVolume)));
    const effectiveMuted = speakerMuted || videoMutedByListener || videoAutoplayMuted;

    if (liveState.videoKind === 'mp4') {
      const vid = mp4VideoRef.current;
      if (!vid) return;
      vid.volume = safeVol / 100;
      vid.muted = effectiveMuted;
      return;
    }

    if (liveState.videoKind === 'youtube' && ytReadyRef.current) {
      sendYtCommand('setVolume', [safeVol]);
      sendYtCommand(effectiveMuted ? 'mute' : 'unMute');
    }
  }, [
    videoMode,
    liveState?.videoSource,
    liveState?.videoKind,
    videoVolume,
    speakerMuted,
    videoMutedByListener,
    videoAutoplayMuted,
  ]);

  // Periodic MP4 drift correction every 1.5s while playing so late joiners & buffered clients stay on the exact second
  useEffect(() => {
    if (!videoMode || liveState?.videoKind !== 'mp4' || !videoPlayingFlag) return;
    const id = window.setInterval(() => {
      const vid = mp4VideoRef.current;
      const cur = liveStateRef.current;
      if (!vid || !cur || !cur.videoMode || cur.videoKind !== 'mp4') return;
      if (Date.now() - lastLocalVideoSyncAtRef.current < 800) return;
      const expectedSec = computeExpectedVideoMs(cur) / 1000;
      const boundedSec =
        Number.isFinite(vid.duration) && vid.duration > 0
          ? Math.min(expectedSec, Math.max(0, vid.duration - 0.1))
          : expectedSec;
      if (Math.abs((vid.currentTime || 0) - boundedSec) > 1.5) {
        try {
          vid.currentTime = boundedSec;
        } catch {
          // Non-blocking
        }
      }
      if (vid.paused && cur.videoPlaying !== false) {
        void vid.play().catch(() => {
          vid.muted = true;
          setVideoAutoplayMuted(true);
          void vid.play().catch(() => {});
        });
      }
    }, 1500);
    return () => window.clearInterval(id);
  }, [videoMode, liveState?.videoKind, videoPlayingFlag]);

  // Listen to YouTube IFrame Player API infoDelivery events for duration, drift correction & state enforcement
  useEffect(() => {
    if (!videoMode || liveState?.videoKind !== 'youtube') return;
    const onYtMessage = (e: MessageEvent) => {
      if (
        typeof e.origin !== 'string' ||
        (!e.origin.includes('youtube.com') && !e.origin.includes('youtube-nocookie.com'))
      ) {
        return;
      }
      let payload: { event?: string; info?: { duration?: number; currentTime?: number; playerState?: number } } | null = null;
      if (typeof e.data === 'string') {
        try {
          payload = JSON.parse(e.data);
        } catch {
          return;
        }
      } else if (e.data && typeof e.data === 'object') {
        payload = e.data;
      }
      if (!payload) return;

      const cur = liveStateRef.current;
      if (!cur || !cur.videoMode || cur.videoKind !== 'youtube') return;
      const expectedPlaying = cur.videoPlaying !== false;
      const expectedSec = computeExpectedVideoMs(cur) / 1000;
      const safeVol = Math.max(0, Math.min(100, Math.round(videoVolumeRef.current)));
      const shouldMute = speakerMutedRef.current || videoMutedByListener || videoAutoplayMuted;

      if (payload.event === 'onReady' || (!ytReadyRef.current && payload.event === 'infoDelivery')) {
        ytReadyRef.current = true;
        sendYtCommand('setVolume', [safeVol]);
        sendYtCommand(shouldMute ? 'mute' : 'unMute');
        sendYtCommand('seekTo', [expectedSec, true]);
        sendYtCommand(expectedPlaying ? 'playVideo' : 'pauseVideo');
      }

      if (payload.event === 'infoDelivery' && payload.info) {
        const { duration, currentTime, playerState } = payload.info;
        if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
          setVideoDurationSec(Math.round(duration));
        }
        if (typeof currentTime === 'number' && Number.isFinite(currentTime)) {
          const drift = Math.abs(currentTime - expectedSec);
          if (drift > 2.0 && Date.now() - lastLocalVideoSyncAtRef.current > 900) {
            sendYtCommand('seekTo', [expectedSec, true]);
          }
        }
        if (typeof playerState === 'number' && Date.now() - lastLocalVideoSyncAtRef.current > 900) {
          if (expectedPlaying && playerState === 2) {
            sendYtCommand('playVideo');
          } else if (!expectedPlaying && playerState === 1) {
            sendYtCommand('pauseVideo');
          }
        }
      }
    };
    window.addEventListener('message', onYtMessage);
    return () => window.removeEventListener('message', onYtMessage);
  }, [videoMode, liveState?.videoKind, videoMutedByListener, videoAutoplayMuted]);

  // Enforce global/moderator seat mute & clean up stale/conflicting self seat state
  const globalMutedSeats = useMemo(
    () => liveState?.mutedSeats ?? EMPTY_NUMBER_LIST,
    [liveState?.mutedSeats]
  );
  useEffect(() => {
    if (!myMember || isLeavingRef.current) return;
    const seatIdx = myMember.seatNumber;
    const maxSeats = room.seatCount || 16;

    if (typeof seatIdx === 'number') {
      const outOfBounds = seatIdx < 0 || seatIdx >= maxSeats;
      const conflictWinner = seatMap.get(seatIdx);
      const lostSeatConflict = !outOfBounds && Boolean(conflictWinner && conflictWinner.userId !== profile.id);
      if (outOfBounds || lostSeatConflict) {
        const repairKey = `${room.id}:${seatIdx}:${maxSeats}:${conflictWinner?.userId || 'oob'}`;
        if (lastSelfSeatRepairKeyRef.current !== repairKey) {
          lastSelfSeatRepairKeyRef.current = repairKey;
          void leaveRoomSeat(room.id, profile.id, myMember.role).catch(() => {});
        }
        return;
      }
      if ((myMember.mutedByModerator || globalMutedSeats.includes(seatIdx)) && !myMember.isMuted) {
        void setSelfMute(room.id, profile.id, true).catch(() => {});
      }
      return;
    }

    if (!myMember.isMuted || myMember.isSpeaking || myMember.role === 'speaker') {
      const repairKey = `${room.id}:unseated:${myMember.role}:${myMember.isMuted}:${myMember.isSpeaking}`;
      if (lastSelfSeatRepairKeyRef.current !== repairKey) {
        lastSelfSeatRepairKeyRef.current = repairKey;
        void leaveRoomSeat(room.id, profile.id, myMember.role).catch(() => {});
      }
    }
  }, [globalMutedSeats, myMember, room.id, room.seatCount, profile.id, seatMap]);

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
          showToastRef.current('انتهى وقت المؤقت في الغرفة!', 'gold');
        }
        return;
      }
      setTimerSecondsLeft(rem);
    };
    updateTick();
    const id = window.setInterval(updateTick, 1000);
    return () => clearInterval(id);
  }, [liveState?.timerEndsAtMs]);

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

  useEffect(() => {
    musicPlayingRef.current = musicPlaying;
  }, [musicPlaying]);

  useEffect(() => {
    musicVolumeRef.current = musicVolume;
  }, [musicVolume]);

  // Real HTML5 Local Audio Playback Engine & IndexedDB hydration
  useEffect(() => {
    let cancelled = false;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = Math.max(0, Math.min(1, musicVolumeRef.current / 100));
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
        if (canSyncMusicRef.current && currentTrackRef.current) {
          void syncRoomLiveState(initialRoom.id, profile.id, {
            musicTrackId: currentTrackRef.current.id.slice(0, 64),
            musicPlaying: true,
            musicTitle: currentTrackRef.current.title.slice(0, 100),
            musicDjName: profileRef.current.displayName.slice(0, 40),
            musicPositionMs: 0,
            musicVolume: Math.round(musicVolumeRef.current),
          }).catch(() => {});
        }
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
      const nextTrack = list[nextIdx];
      setCurrentTrack(nextTrack);
      setMusicProgress(0);
      setMusicPlaying(true);
      if (canSyncMusicRef.current && nextTrack) {
        void syncRoomLiveState(initialRoom.id, profile.id, {
          musicTrackId: nextTrack.id.slice(0, 64),
          musicPlaying: true,
          musicTitle: nextTrack.title.slice(0, 100),
          musicDjName: profileRef.current.displayName.slice(0, 40),
          musicPositionMs: 0,
          musicVolume: Math.round(musicVolumeRef.current),
        }).catch(() => {});
      }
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
          showToastRef.current('تعذر تشغيل الملف الصوتي من الجهاز.', 'error');
        });
      }
    } else if (!audio.paused) {
      audio.pause();
    }
  }, [currentTrack, musicPlaying]);

  // LiveKit real-time multi-user audio controller + DataChannel event bus
  useEffect(() => {
    musicBusAttachedRef.current = false;
    const controller = new LiveKitVoiceController(
      setLkState,
      (ev) => {
        applyLiveEventRef.current(ev);
      },
      () => {
        onParticipantJoinedRef.current();
      }
    );
    livekitRef.current = controller;
    return () => {
      livekitRef.current = null;
      musicBusAttachedRef.current = false;
      if (stageActivityTimerRef.current) window.clearTimeout(stageActivityTimerRef.current);
      if (pkVictoryTimerRef.current) window.clearTimeout(pkVictoryTimerRef.current);
      if (musicVolumeSyncTimerRef.current) window.clearTimeout(musicVolumeSyncTimerRef.current);
      if (videoVolumeSyncTimerRef.current) window.clearTimeout(videoVolumeSyncTimerRef.current);
      void controller.disconnect();
    };
  }, [initialRoom.id]);

  // Estimate server-client clock offset via /api/health (RTT/2 compensation) for accurate song timing across devices
  useEffect(() => {
    let cancelled = false;
    const syncServerClock = async () => {
      try {
        const t0 = Date.now();
        const res = await fetch('/api/health', { cache: 'no-store' });
        const t1 = Date.now();
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { serverTimeMs?: number };
        if (typeof data.serverTimeMs === 'number' && Number.isFinite(data.serverTimeMs)) {
          const rtt = Math.max(0, t1 - t0);
          const estimatedClientMid = t0 + rtt / 2;
          serverClockOffsetRef.current = data.serverTimeMs - estimatedClientMid;
        }
      } catch {
        // Non-blocking fallback to 0ms clock offset
      }
    };
    void syncServerClock();
    return () => {
      cancelled = true;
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
  // Moderators & room owners can also broadcast room music/soundboard even when off-seat
  const canBroadcastMedia = Boolean(
    !isLeaving && (canPublishVoice || (isModerator && !myMember?.mutedByModerator))
  );
  const canSyncMusic = Boolean(
    hasJoinedRoom && (serverConfirmedJoin || isOwner) && (isModerator || canBroadcastMedia)
  );

  useEffect(() => {
    canSyncMusicRef.current = canSyncMusic;
  }, [canSyncMusic]);

  // Synchronized second counter derived from Firestore server timestamp + positionMs
  useEffect(() => {
    if (!liveState?.musicPlaying) {
      const stoppedSec = Math.max(0, Math.floor((liveState?.musicPositionMs || 0) / 1000));
      setSyncedMusicSec((prev) => (prev === stoppedSec ? prev : stoppedSec));
      return;
    }
    const computeSyncedSec = () => {
      const baseMs = typeof liveState.musicPositionMs === 'number' ? liveState.musicPositionMs : 0;
      const anchorMs = tsMillis(liveState.updatedAt);
      if (anchorMs > 0) {
        const nowServerMs = Date.now() + serverClockOffsetRef.current;
        const elapsedMs = Math.max(0, nowServerMs - anchorMs);
        return Math.max(0, Math.floor((baseMs + elapsedMs) / 1000));
      }
      return Math.max(0, Math.floor(baseMs / 1000));
    };
    const nextInitial = computeSyncedSec();
    setSyncedMusicSec((prev) => (prev === nextInitial ? prev : nextInitial));
    if (minimized) return;
    const id = window.setInterval(() => {
      const next = computeSyncedSec();
      setSyncedMusicSec((prev) => (prev === next ? prev : next));
    }, 500);
    return () => window.clearInterval(id);
  }, [liveState?.musicPlaying, liveState?.musicPositionMs, liveState?.updatedAt, minimized]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (musicPlaying && livekitRef.current && !musicBusAttachedRef.current) {
      musicBusAttachedRef.current = livekitRef.current.prepareMusicBroadcast(audio);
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
  }, [musicVolume, speakerMuted, musicPlaying, lkState.status, canBroadcastMedia]);

  // Announce playing track via LiveKit DataChannel + synchronize exact playback position/volume in Firestore
  useEffect(() => {
    if (!hasJoinedRoom) return;
    if (lkState.status === 'connected' && canBroadcastMedia) {
      void livekitRef.current?.publishRoomEvent({
        type: 'music_now_playing',
        senderId: profile.id,
        senderName: profile.displayName,
        title: currentTrack?.title || '',
        playing: Boolean(musicPlaying && currentTrack),
      });
    }
    if (!canSyncMusic) return;

    const isActivelyPlaying = Boolean(musicPlaying && currentTrack);
    const shouldSyncStop = wasLocallyPlayingRef.current && !isActivelyPlaying;
    wasLocallyPlayingRef.current = isActivelyPlaying;

    if (isActivelyPlaying) {
      lastLocalPlayStartMsRef.current = Date.now() + serverClockOffsetRef.current;
    }

    if (!isActivelyPlaying && !shouldSyncStop) {
      return;
    }

    const targetId = isActivelyPlaying && currentTrack ? currentTrack.id.slice(0, 64) : '';
    const targetTitle = currentTrack ? currentTrack.title.slice(0, 100) : '';
    const currentPosMs = Math.max(0, Math.round((audioRef.current?.currentTime || 0) * 1000));
    const currentVol = Math.max(0, Math.min(100, Math.round(musicVolumeRef.current)));
    const curState = liveStateRef.current;

    if (
      !curState ||
      curState.musicPlaying !== isActivelyPlaying ||
      curState.musicTrackId !== targetId ||
      (isActivelyPlaying && (curState.musicTitle || '') !== targetTitle) ||
      (shouldSyncStop && curState.updatedBy === profile.id)
    ) {
      void syncRoomLiveState(initialRoom.id, profile.id, {
        musicTrackId: targetId,
        musicPlaying: isActivelyPlaying,
        musicTitle: targetTitle,
        musicDjName: isActivelyPlaying ? profile.displayName.slice(0, 40) : '',
        musicPositionMs: isActivelyPlaying || !currentTrack ? currentPosMs : currentPosMs,
        musicVolume: currentVol,
      }).catch(() => {});
    }
  }, [
    hasJoinedRoom,
    lkState.status,
    canBroadcastMedia,
    canSyncMusic,
    musicPlaying,
    currentTrack?.id,
    currentTrack?.title,
    profile.id,
    profile.displayName,
    initialRoom.id,
  ]);

  // Lightweight playback drift correction (~4s interval) while this device is the active room DJ
  useEffect(() => {
    if (!musicPlaying || !currentTrack || !canSyncMusic) return;
    const id = window.setInterval(() => {
      const audio = audioRef.current;
      const cur = liveStateRef.current;
      if (!audio || audio.paused || !cur || !cur.musicPlaying || cur.updatedBy !== profile.id) return;
      const anchorMs = tsMillis(cur.updatedAt);
      if (anchorMs <= 0) return;
      const expectedMs =
        (cur.musicPositionMs || 0) +
        Math.max(0, Date.now() + serverClockOffsetRef.current - anchorMs);
      const actualMs = Math.max(0, Math.round(audio.currentTime * 1000));
      if (Math.abs(actualMs - expectedMs) > 1600) {
        void syncRoomLiveState(initialRoom.id, profile.id, {
          musicPositionMs: actualMs,
          musicVolume: Math.max(0, Math.min(100, Math.round(musicVolumeRef.current))),
        }).catch(() => {});
      }
    }, 4000);
    return () => window.clearInterval(id);
  }, [musicPlaying, currentTrack, canSyncMusic, initialRoom.id, profile.id]);

  // Clear stale remoteNowPlaying if remote media track stops completely
  useEffect(() => {
    if (!lkState.remoteMediaActive && remoteNowPlaying?.playing) {
      const t = window.setTimeout(() => {
        setRemoteNowPlaying((prev) => (prev?.playing ? null : prev));
      }, 2500);
      return () => window.clearTimeout(t);
    }
  }, [lkState.remoteMediaActive, remoteNowPlaying?.playing]);

  // Re-announce active track to newly joining participants
  useEffect(() => {
    onParticipantJoinedRef.current = () => {
      if (musicPlaying && currentTrack && canBroadcastMedia) {
        void livekitRef.current?.publishRoomEvent({
          type: 'music_now_playing',
          senderId: profile.id,
          senderName: profile.displayName,
          title: currentTrack.title,
          playing: true,
        });
      }
    };
  }, [musicPlaying, currentTrack, canBroadcastMedia, profile.id, profile.displayName]);

  // Connect & sync LiveKit room permissions & microphone publish state
  useEffect(() => {
    if (!hasJoinedRoom || !livekitRef.current) return;
    void livekitRef.current.syncPublishCapabilityAndMic({
      roomId: initialRoom.id,
      displayName: profile.displayName,
      canPublish: canBroadcastMedia,
      micEnabled: isUnmutedOnSeat,
      getIdToken: async (forceRefresh = false) =>
        auth.currentUser ? auth.currentUser.getIdToken(forceRefresh) : null,
    });
  }, [hasJoinedRoom, initialRoom.id, profile.displayName, canBroadcastMedia, isUnmutedOnSeat]);

  // Apply speaker-mute, music-only mute & per-seat mute filters onto live remote participant audio tracks
  useEffect(() => {
    if (!livekitRef.current) return;
    const mutedUserIds = members
      .filter(
        (m) =>
          m.seatNumber !== null &&
          (locallyMutedSeats.includes(m.seatNumber) || globalMutedSeats.includes(m.seatNumber))
      )
      .map((m) => m.userId);
    livekitRef.current.updateOutputSettings({
      speakerMuted,
      mutedUserIds,
      musicMutedByListener,
    });
  }, [speakerMuted, musicMutedByListener, locallyMutedSeats, globalMutedSeats, members]);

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

        let lastUiLevel = -1;
        intervalId = window.setInterval(() => {
          analyser.getByteFrequencyData(data);
          const startBin = 2;
          const endBin = Math.min(data.length, 42);
          let sum = 0;
          for (let i = startBin; i < endBin; i++) sum += data[i];
          const avg = sum / Math.max(1, endBin - startBin);
          const quantizedLevel =
            avg < 3 ? 0 : Math.min(100, Math.round((avg * 1.45) / 8) * 8);
          const uiLevel = minimizedRef.current ? (quantizedLevel > 0 ? 1 : 0) : quantizedLevel;
          if (uiLevel !== lastUiLevel) {
            lastUiLevel = uiLevel;
            setMicLevel(uiLevel);
          }
          const speakingNow = avg > 8;
          if (speakingNow !== lastSpeaking) {
            lastSpeaking = speakingNow;
            void setSpeakingState(initialRoom.id, profile.id, speakingNow);
          }
        }, 280);
      } catch {
        if (!cancelled && !isLeavingRef.current) {
          showToastRef.current('لم يتم السماح بالوصول للميكروفون، تم تفعيل وضع الكتم.', 'error');
          await setSelfMute(initialRoom.id, profile.id, true).catch(() => {});
        }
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
  }, [isUnmutedOnSeat, lkState.status, lkState.micPublished, initialRoom.id, profile.id]);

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
        const hasChange = cachedEntries.some(([pid, rel]) => prev[pid] !== rel);
        if (!hasChange) return prev;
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
  }, [seatMap, profile.id, hasJoinedRoom, minimized, seatRelationsRefreshNonce]);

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
        if (!areSeatsHorizontallyAdjacent(seatA, seatB, activeSeatIndices)) continue;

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
  }, [seatMap, activeSeatIndices, myRelationships, seatRelations]);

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
  const memberByIdMap = useMemo(() => {
    const map = new Map<string, RoomMember>();
    for (const m of members) map.set(m.userId, m);
    return map;
  }, [members]);

  const handRaisedMembers = useMemo(
    () =>
      listeners
        .filter((m) => m.handRaised)
        .sort((a, b) => {
          const ta = tsMillis(a.updatedAt) || tsMillis(a.joinedAt);
          const tb = tsMillis(b.updatedAt) || tsMillis(b.joinedAt);
          if (ta !== tb) return ta - tb;
          return a.displayName.localeCompare(b.displayName, 'ar');
        }),
    [listeners]
  );

  const myQueuePosition = useMemo(() => {
    const idx = handRaisedMembers.findIndex((m) => m.userId === profile.id);
    return idx >= 0 ? idx + 1 : null;
  }, [handRaisedMembers, profile.id]);

  const activePinnedMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.type === 'system' && m.giftName === 'pinned_clear') return null;
      if (m.type === 'system' && m.giftName === 'pinned_msg') return m;
    }
    return null;
  }, [messages]);

  const formatQueueWait = (m: RoomMember): string => {
    const raisedAt = tsMillis(m.updatedAt) || tsMillis(m.joinedAt);
    if (!raisedAt) return 'الآن';
    const diffSec = Math.max(0, Math.floor((queueNowMs - raisedAt) / 1000));
    if (diffSec < 45) return 'الآن';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `منذ ${mins} د`;
    return `منذ ${Math.floor(mins / 60)} س`;
  };

  const handlePinRoomMessage = async (textToPin: string) => {
    if (!isModerator) return;
    const clean = textToPin.trim().slice(0, 260);
    if (!clean) return;
    setPinSaving(true);
    try {
      await sendRoomMessage({
        roomId: room.id,
        profile,
        type: 'system',
        giftName: 'pinned_msg',
        text: clean,
      });
      setPinnedExpanded(false);
      setPinModalOpen(false);
      setPinDraft('');
      showToast('تم تثبيت الرسالة أعلى الدردشة 📌', 'success');
    } catch {
      showToast('تعذر تثبيت الرسالة.', 'error');
    } finally {
      setPinSaving(false);
    }
  };

  const handleClearPinnedMessage = async () => {
    if (!isModerator) return;
    try {
      await sendRoomMessage({
        roomId: room.id,
        profile,
        type: 'system',
        giftName: 'pinned_clear',
        text: 'تم إلغاء تثبيت الرسالة',
      });
      setPinnedExpanded(false);
      showToast('تم إلغاء تثبيت الرسالة.', 'gold');
    } catch {
      showToast('تعذر إلغاء التثبيت.', 'error');
    }
  };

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
    if (Boolean(room.hostSeatReserved) && seatIdx === 0 && !isModerator) {
      triggerFxOverlay('', 'مقعد المضيف');
      showToast('المقعد 1 محجوز للمضيف والمشرفين فقط.', 'error');
      return;
    }
    const vipSeatIdx = typeof room.vipSeatIndex === 'number' ? room.vipSeatIndex : -1;
    const vipSeatMin =
      typeof room.vipSeatMinLevel === 'number' && room.vipSeatMinLevel >= 1
        ? room.vipSeatMinLevel
        : 1;
    if (vipSeatIdx === seatIdx && !isModerator && (myMember.vipLevel || 0) < vipSeatMin) {
      triggerFxOverlay('', `مقعد VIP ${vipSeatMin}+`);
      showToast(`هذا المقعد مخصص لمستوى VIP ${vipSeatMin} فأعلى.`, 'error');
      return;
    }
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
    try {
      await setSelfMute(room.id, profile.id, nextMuted);
      emitFffEvent('mic', { muted: nextMuted, roomId: room.id });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحديث حالة المايك.';
      showToast(msg, 'error');
    }
  };

  const handleLeaveRoom = async () => {
    if (isLeavingRef.current) return;
    isLeavingRef.current = true;
    hadJoinedRef.current = false;
    setIsLeaving(true);
    const wasPlaying = musicPlayingRef.current;
    wasLocallyPlayingRef.current = false;
    setMusicPlaying(false);
    if (musicVolumeSyncTimerRef.current) {
      window.clearTimeout(musicVolumeSyncTimerRef.current);
      musicVolumeSyncTimerRef.current = null;
    }
    if (videoVolumeSyncTimerRef.current) {
      window.clearTimeout(videoVolumeSyncTimerRef.current);
      videoVolumeSyncTimerRef.current = null;
    }
    if (
      (wasPlaying ||
        (liveStateRef.current?.musicPlaying && liveStateRef.current?.updatedBy === profile.id)) &&
      canSyncMusicRef.current
    ) {
      await syncRoomLiveState(room.id, profile.id, {
        musicPlaying: false,
        musicDjName: '',
        musicPositionMs: Math.max(0, Math.round((audioRef.current?.currentTime || 0) * 1000)),
      }).catch(() => {});
    }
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
    const rawText = chatInput.trim();
    if (!rawText) return;
    const isExemptFromSpam = isModerator || profile.role === 'admin';
    const spamCheck = checkMessageAgainstAntiSpam(
      room.id,
      rawText,
      securityConfig,
      isExemptFromSpam
    );
    if (!spamCheck.allowed) {
      showToast(spamCheck.reason || 'تم حظر الرسالة مؤقتاً بواسطة درع الحماية.', 'error');
      return;
    }
    const text = replyTarget
      ? `↩ ${replyTarget.senderName}: ${rawText}`.slice(0, 500)
      : rawText;
    setSendingChat(true);
    try {
      forceScrollBottomRef.current = true;
      await sendRoomMessage({ roomId: room.id, profile, text });
      emitFffEvent('message', { text, roomId: room.id });
      setChatInput('');
      setReplyTarget(null);
      setSelectedChatMsgId(null);
      scrollChatToBottom('smooth');
    } catch {
      forceScrollBottomRef.current = false;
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
    prevVideoModeRef.current = true;
    if (myMember && myMember.seatNumber !== null) {
      await leaveRoomSeat(room.id, profile.id, myMember.role);
    }
    await syncRoomLiveState(room.id, profile.id, { videoMode: true });
    setAddVideoOpen(true);
    await sendRoomMessage({
      roomId: room.id,
      profile,
      type: 'system',
      text: `🎬 فعّل ${profile.displayName} وضع عرض الفيديو الجماعي في الغرفة`,
    });
  };

  const handleCloseVideoMode = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (closingVideo) return;
    if (!canManageMedia) {
      showToast('إغلاق وضع الفيديو متاح لمالك ومشرفي الغرفة فقط.', 'error');
      return;
    }
    setClosingVideo(true);
    try {
      if (mp4VideoRef.current) {
        try {
          mp4VideoRef.current.pause();
          mp4VideoRef.current.currentTime = 0;
        } catch {
          // ignore player cleanup error
        }
      }
      if (liveStateRef.current?.videoKind === 'youtube') {
        sendYtCommand('pauseVideo');
        sendYtCommand('stopVideo');
      }
      await syncRoomLiveState(room.id, profile.id, {
        videoMode: false,
        videoTitle: '',
        videoSource: '',
        videoPlaying: false,
        videoPositionMs: 0,
        videoHostName: '',
      });
      if (liveStateRef.current) {
        const cleared: RoomLiveState = {
          ...liveStateRef.current,
          videoMode: false,
          videoTitle: '',
          videoSource: '',
          videoPlaying: false,
          videoPositionMs: 0,
          videoHostName: '',
        };
        liveStateRef.current = cleared;
        setLiveState(cleared);
      }
      setVideoDurationSec(0);
      setSyncedVideoSec(0);
      setVideoAutoplayMuted(false);
      setAddVideoOpen(false);
      showToast('تم إغلاق الفيديو وإرجاع الغرفة لوضع المايكات', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إغلاق وضع الفيديو، حاول مجدداً.';
      showToast(msg, 'error');
    } finally {
      setClosingVideo(false);
    }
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
      return;
    }

    if (event.type === 'music_now_playing') {
      if (event.senderId !== profile.id) {
        setRemoteNowPlaying(
          event.playing
            ? {
                senderId: event.senderId,
                senderName: event.senderName,
                title: event.title,
                playing: true,
              }
            : null
        );
      }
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

      const myClubId = getSavedClubId(profile.id);
      const warPts = Math.min(500000, Math.max(10, Math.floor(res.totalCoins)));
      if (myClubId) {
        void contributeToClubWar(myClubId, profile.id, warPts).then((applied) => {
          if (applied) {
            showToast(`+${formatNum(warPts)} نقطة حرب لقبيلتك!`, 'gold');
          }
        });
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

  const handleResyncRoomAndSeats = async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent);
    if (resyncInFlightRef.current || isLeavingRef.current) return;
    resyncInFlightRef.current = true;
    lastAutoResyncAtRef.current = Date.now();
    if (!silent) setResyncingRoom(true);
    try {
      const result = await resyncActiveVoiceRoomState({
        roomId: initialRoom.id,
        uid: profileRef.current.id,
        profile: profileRef.current,
        repairAuthorizedState: true,
      });
      if (isLeavingRef.current) return;
      if (result.status === 'closed') {
        isLeavingRef.current = true;
        setIsLeaving(true);
        showToast('تم إغلاق هذه الغرفة.', 'gold');
        onClose();
        return;
      }

      setRoom(result.room);
      onRoomSyncRef.current?.(result.room);
      membersRef.current = result.members;
      setMembers(result.members);
      liveStateRef.current = result.liveState;
      setLiveState(result.liveState);
      setPkState(result.pkState);

      if (!silent) {
        const freshSeatMap = resolveRoomSeats(result.members, result.room).seatMap;
        const occupied = Array.from(freshSeatMap.values());
        for (let i = 0; i < occupied.length; i++) {
          for (let j = i + 1; j < occupied.length; j++) {
            const pid = pairId(occupied[i].userId, occupied[j].userId);
            fetchedPairIdsRef.current.delete(pid);
            seatRelationCache.delete(pid);
          }
        }
        setSeatRelationsRefreshNonce((n) => n + 1);
      }

      const freshMe = result.members.find((m) => m.userId === profileRef.current.id) || null;
      const freshMutedSeats = result.liveState?.mutedSeats || [];
      const freshIsOwner = result.room.ownerId === profileRef.current.id;
      const freshIsMod =
        freshIsOwner || freshMe?.role === 'host' || freshMe?.role === 'moderator';
      const freshCanPublishVoice = Boolean(
        freshMe && freshMe.seatNumber !== null && !freshMe.mutedByModerator
      );
      const freshCanBroadcast = Boolean(
        freshCanPublishVoice || (freshIsMod && !freshMe?.mutedByModerator)
      );
      const freshUnmutedOnSeat = Boolean(
        freshMe &&
          freshMe.seatNumber !== null &&
          !freshMe.isMuted &&
          !freshMe.mutedByModerator &&
          !freshMutedSeats.includes(freshMe.seatNumber)
      );
      if (livekitRef.current && freshMe) {
        void livekitRef.current.syncPublishCapabilityAndMic({
          roomId: result.room.id,
          displayName: profileRef.current.displayName,
          canPublish: freshCanBroadcast,
          micEnabled: freshUnmutedOnSeat,
          getIdToken: async (forceRefresh = false) =>
            auth.currentUser ? auth.currentUser.getIdToken(forceRefresh) : null,
        });
      }

      if (!silent) {
        showToast(
          result.repairedCount > 0
            ? 'تمت إعادة مزامنة بيانات الغرفة وتصحيح حالة المقاعد بنجاح.'
            : 'تمت إعادة مزامنة بيانات الغرفة وحالة المقاعد الحالية.',
          'success'
        );
      }
    } catch (err) {
      if (!silent && !isLeavingRef.current && !isPermissionDenied(err)) {
        const msg =
          err instanceof Error && !err.message.startsWith('{')
            ? err.message
            : 'تعذر إعادة مزامنة بيانات الغرفة، حاول مجدداً.';
        showToast(msg, 'error');
      }
    } finally {
      resyncInFlightRef.current = false;
      if (!silent) setResyncingRoom(false);
    }
  };

  const resyncHandlerRef = useRef(handleResyncRoomAndSeats);
  resyncHandlerRef.current = handleResyncRoomAndSeats;

  // Resync active room & seat states automatically when restoring from minimized mode or network reconnect
  useEffect(() => {
    const wasMinimized = prevMinimizedRef.current;
    prevMinimizedRef.current = minimized;
    if (wasMinimized && !minimized && hasJoinedRoom && !isLeavingRef.current) {
      if (Date.now() - lastAutoResyncAtRef.current > 4000) {
        void resyncHandlerRef.current({ silent: true });
      }
    }
  }, [minimized, hasJoinedRoom]);

  useEffect(() => {
    if (!hasJoinedRoom) return;
    let hiddenAtMs = 0;
    const handleOnline = () => {
      if (Date.now() - lastAutoResyncAtRef.current > 8000) {
        void resyncHandlerRef.current({ silent: true });
      }
    };
    const handleVisibility = () => {
      if (document.hidden) {
        hiddenAtMs = Date.now();
        return;
      }
      if (hiddenAtMs > 0 && Date.now() - hiddenAtMs > 15000 && Date.now() - lastAutoResyncAtRef.current > 15000) {
        void resyncHandlerRef.current({ silent: true });
      }
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hasJoinedRoom, initialRoom.id]);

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
    const isAudioLive =
      anyRemoteSpeaking ||
      isUnmutedOnSeat ||
      musicPlaying ||
      Boolean(liveState?.musicPlaying) ||
      lkState.remoteMediaActive ||
      micLevel > 0.04;
    const liveMemberCount = Math.max(members.length, room.memberCount || 0);

    const statusLabel = isUnmutedOnSeat
      ? 'المايك مفتوح'
      : isSeated && isSeatLockedByAdmin
        ? 'المقعد مكتوم'
        : isSeated
          ? 'المايك مكتوم'
          : musicPlaying || lkState.remoteMediaActive || liveState?.musicPlaying
            ? 'موسيقى متزامنة'
            : 'استماع مباشر';

    const statusToneClass = isUnmutedOnSeat
      ? 'text-[#2DD4BF]'
      : isSeated && isSeatLockedByAdmin
        ? 'text-[#F5B82E]'
        : musicPlaying || liveState?.musicPlaying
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
        onPointerDownCapture={() => {
          if (lkState.audioPlaybackBlocked && !speakerMuted) {
            void livekitRef.current?.unlockAudio();
          }
        }}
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
                  decoding="async"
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

          {/* One-Tap Quick Controls: Audio Unlock, Mic, Return, Leave */}
          <div className="flex items-center gap-1.5 shrink-0">
            {lkState.audioPlaybackBlocked && !speakerMuted && (
              <button
                type="button"
                onClick={() => void livekitRef.current?.unlockAudio()}
                aria-label="تفعيل صوت الغرفة"
                title="تفعيل صوت الغرفة"
                className="w-10 h-10 rounded-xl bg-[#F5B82E]/20 hover:bg-[#F5B82E]/30 border border-[#F5B82E]/55 text-[#F6E3A1] flex items-center justify-center active:scale-95 transition-all duration-150 cursor-pointer animate-pulse"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            )}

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
  const roomHeartCount = supportersLeaderboard.reduce((acc, s) => acc + s.giftCount, 0);

  const activePollExists = Boolean(liveState?.pollId && liveState?.pollQuestion);
  const pollTotalVotes = (liveState?.pollVotesA || 0) + (liveState?.pollVotesB || 0);
  const myCurrentPollVote =
    myPollChoice && liveState?.pollId && myPollChoice.pollId === liveState.pollId
      ? myPollChoice.choice
      : null;

  const shownListeners = listenersFilter === 'raised' ? handRaisedMembers : listeners;
  const isCustomBg = Boolean(room.backgroundId && room.backgroundId !== 'default');
  const defaultRoomBgClass =
    isDark && darkContrast === 'comfort'
      ? 'bg-[radial-gradient(ellipse_90%_50%_at_50%_0%,rgba(232,226,215,0.025),transparent_60%),linear-gradient(180deg,#151720_0%,#0F1117_60%,#0A0B0F_100%)]'
      : isDark && darkContrast === 'oled'
        ? 'bg-[linear-gradient(180deg,#050507_0%,#020203_60%,#000000_100%)]'
        : 'bg-[radial-gradient(ellipse_90%_50%_at_50%_0%,rgba(255,255,255,0.03),transparent_60%),linear-gradient(180deg,#0D0D10_0%,#060607_60%,#000000_100%)]';
  const effectiveBgClass = isCustomBg ? roomBgClass : defaultRoomBgClass;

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

  const syncedAmbience = sanitizeAmbienceConfig({
    preset: liveState?.ambiencePreset,
    mood: liveState?.ambienceMood,
    intensity: liveState?.ambienceIntensity,
    dim: liveState?.ambienceDim,
  });
  const activeAmbience = ambienceOpen
    ? ambienceDraft
    : ambienceLocalOverride || syncedAmbience;
  const isAmbienceActive =
    activeAmbience.preset !== 'off' ||
    activeAmbience.mood !== 'none' ||
    activeAmbience.dim > 0;
  const activeAmbienceMeta = getAmbiencePresetMeta(activeAmbience.preset);
  const isAmbienceAudioActive = Boolean(
    musicPlaying ||
      liveState?.musicPlaying ||
      lkState.remoteMediaActive ||
      lkState.activeSpeakerIds.length > 0
  );

  const openAmbiencePanel = () => {
    const defaultScope: 'room' | 'local' = canManageMedia ? 'room' : 'local';
    setAmbienceScope(defaultScope);
    setAmbienceDraft(ambienceLocalOverride || syncedAmbience);
    setAmbienceOpen(true);
  };

  const handleAmbienceScopeChange = (nextScope: 'room' | 'local') => {
    setAmbienceScope(nextScope);
    if (nextScope === 'room') {
      setAmbienceDraft(syncedAmbience);
    } else {
      setAmbienceDraft(ambienceLocalOverride || syncedAmbience);
    }
  };

  const handleAmbienceDraftChange = (next: RoomAmbienceConfig) => {
    setAmbienceDraft(next);
    if (ambienceScope === 'local') {
      setAmbienceLocalOverride(next);
      try {
        localStorage.setItem(`fff_room_ambience_${room.id}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const handleApplyRoomAmbience = async () => {
    if (!canManageMedia) {
      showToast('إدارة أجواء الغرفة للجميع غير مفعلة لصلاحيتك حالياً.', 'error');
      return;
    }
    setAmbienceSaving(true);
    try {
      await syncRoomLiveState(room.id, profile.id, {
        ambiencePreset: ambienceDraft.preset,
        ambienceMood: ambienceDraft.mood,
        ambienceIntensity: ambienceDraft.intensity,
        ambienceDim: ambienceDraft.dim,
      });
      setAmbienceLocalOverride(null);
      try {
        localStorage.removeItem(`fff_room_ambience_${room.id}`);
      } catch {
        // ignore
      }
      showToast('تم تطبيق أجواء الغرفة لجميع الأعضاء.', 'success');
      setAmbienceOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحديث أجواء الغرفة.';
      showToast(msg, 'error');
    } finally {
      setAmbienceSaving(false);
    }
  };

  const handleResetAmbience = async () => {
    setAmbienceDraft(DEFAULT_AMBIENCE);
    if (ambienceScope === 'room' && canManageMedia) {
      setAmbienceSaving(true);
      try {
        await syncRoomLiveState(room.id, profile.id, {
          ambiencePreset: 'off',
          ambienceMood: 'none',
          ambienceIntensity: 65,
          ambienceDim: 0,
        });
        setAmbienceLocalOverride(null);
        try {
          localStorage.removeItem(`fff_room_ambience_${room.id}`);
        } catch {
          // ignore
        }
        showToast('تمت إعادة ضبط أجواء الغرفة.', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر إعادة ضبط الأجواء.';
        showToast(msg, 'error');
      } finally {
        setAmbienceSaving(false);
      }
    } else {
      setAmbienceLocalOverride(null);
      try {
        localStorage.removeItem(`fff_room_ambience_${room.id}`);
      } catch {
        // ignore
      }
      showToast('تمت العودة لأجواء الغرفة الافتراضية على شاشتك.', 'success');
    }
  };

  const isCompactTypingMode = (isKeyboardOpen || isChatFocused) && !videoMode;
  const showVoiceStatusBanner =
    lkState.status === 'reconnecting' ||
    lkState.status === 'error' ||
    showSlowConnectingBanner;

  const handleRetryVoiceConnection = async () => {
    if (!livekitRef.current || retryingVoice) return;
    setRetryingVoice(true);
    try {
      await livekitRef.current.syncPublishCapabilityAndMic({
        roomId: initialRoom.id,
        displayName: profile.displayName,
        canPublish: canBroadcastMedia,
        micEnabled: isUnmutedOnSeat,
        getIdToken: async (forceRefresh = false) =>
          auth.currentUser ? auth.currentUser.getIdToken(forceRefresh) : null,
      });
    } catch {
      showToast('تعذرت إعادة الاتصال بالصوت، حاول مجدداً.', 'error');
    } finally {
      setRetryingVoice(false);
    }
  };

  return (
    <div
      onPointerDownCapture={() => {
        if (lkState.audioPlaybackBlocked) {
          void livekitRef.current?.unlockAudio();
        }
      }}
      style={
        visualViewportHeight
          ? { height: `${visualViewportHeight}px` }
          : undefined
      }
      className={`voice-room-shell font-room fixed z-40 ${
        visualViewportHeight ? 'inset-x-0 top-0' : 'inset-0'
      } ${effectiveBgClass} text-white flex flex-col overflow-hidden transition-[height] duration-150`}
    >
      {room.coverUrl && !stageCoverFailed && (
        <>
          <img
            src={room.coverUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setStageCoverFailed(true)}
            className={`pointer-events-none absolute inset-0 w-full h-full object-cover ${
              isDark && voiceNightComfort ? 'opacity-20' : 'opacity-30'
            }`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(#141417d9,#050506eb_70%,#000000f5)]"
          />
        </>
      )}

      {/* Room Ambience Lighting & Mood Layer */}
      <RoomAmbienceLayer config={activeAmbience} audioActive={isAmbienceAudioActive} />

      {/* Warm Eye-Comfort Night Veil for long late-night voice room sessions */}
      {isDark && voiceNightComfort && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-[#161007]/[0.24] transition-opacity duration-300"
        />
      )}

      {/* Top Header matching matte obsidian reference */}
      <header className="relative z-10 px-2.5 sm:px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-0.5 shrink-0">
        <div className="max-w-md lg:max-w-6xl mx-auto flex items-center gap-1.5 sm:gap-2 min-w-0">
          {/* #back: clean bare white chevron on right in RTL */}
          <button
            type="button"
            id="back"
            onClick={() => {
              emitFffEvent('back', { roomId: room.id });
              setRoomExitSheetOpen(true);
            }}
            aria-label="رجوع وخيارات الغرفة"
            className="w-7 h-8 sm:w-8 sm:h-9 flex items-center justify-center text-white hover:text-white/80 active:scale-90 transition-all cursor-pointer shrink-0"
          >
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
          </button>

          {/* #info: matte dark capsule with square thumbnail + title + ID */}
          <button
            type="button"
            id="info"
            onClick={() => setRoomInfoOpen(true)}
            className="flex items-center gap-2 text-right bg-white/[0.045] hover:bg-white/[0.08] border border-white/[0.06] rounded-[14px] sm:rounded-[16px] p-[4px] pl-3 min-w-0 flex-1 max-w-[220px] sm:max-w-[295px] ml-auto overflow-hidden transition-colors cursor-pointer"
          >
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] sm:rounded-[12px] shrink-0 overflow-hidden bg-[linear-gradient(145deg,#F6E3A1,#D4AF37_45%,#6b5214)] text-[#0B0B0F] font-extrabold text-[10px] sm:text-xs flex items-center justify-center">
              {roomLogoSrc && !headerCoverFailed ? (
                <img
                  src={roomLogoSrc}
                  alt={room.title}
                  decoding="async"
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
                <b className="block text-[12.5px] sm:text-[13.5px] font-bold text-white truncate leading-tight">
                  {formatRoomDisplayTitle(room.title)}
                </b>
                {room.isPrivate && <Lock className="w-3 h-3 text-[#FF8750] shrink-0" />}
              </span>
              <small className="flex items-center gap-1.5 text-[10.5px] sm:text-[11.5px] font-semibold text-[#9C9CA3] tabular-nums truncate mt-0.5 leading-none">
                <span className="truncate">ID {roomShortId}</span>
                {lkState.status === 'connected' && (
                  <span className="inline-flex items-center gap-1 text-[#2DD4BF] shrink-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full bg-[#2DD4BF] ${
                        lkState.activeSpeakerIds.length > 0 || isUnmutedOnSeat || musicPlaying || liveState?.musicPlaying
                          ? 'animate-pulse'
                          : 'opacity-75'
                      }`}
                    />
                    <span className="text-[9.5px] font-extrabold">مباشر</span>
                  </span>
                )}
              </small>
            </span>
          </button>

          {/* Clean bare left action icons */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {isModerator && handRaisedMembers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setListenersFilter('raised');
                  setListenersOpen(true);
                }}
                aria-label="طلبات المايك"
                className="h-7 px-1.5 sm:px-2 rounded-full bg-[#FF6542]/20 border border-[#FF6542]/45 text-[#FFD2C4] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
              >
                <Hand className="w-3 h-3" />
                <span className="tabular-nums">{handRaisedMembers.length}</span>
              </button>
            )}
            {isModerator && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="إعدادات الغرفة"
                className="w-7 h-8 sm:w-8 sm:h-9 flex items-center justify-center text-white/75 hover:text-white active:scale-90 transition-all cursor-pointer"
              >
                <Settings className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]" />
              </button>
            )}
            <button
              type="button"
              id="ambience"
              onClick={openAmbiencePanel}
              aria-label="أجواء وإضاءة الغرفة وراحة العين"
              title="أجواء وإضاءة الغرفة وراحة العين"
              className="relative w-7 h-8 sm:w-8 sm:h-9 flex items-center justify-center text-white/80 hover:text-white active:scale-90 transition-all cursor-pointer"
            >
              <SunMedium
                className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px]"
                style={
                  isAmbienceActive && activeAmbience.preset !== 'off'
                    ? { color: activeAmbienceMeta.accentColor }
                    : isDark && voiceNightComfort
                      ? { color: '#E8C67A' }
                      : undefined
                }
              />
              {(isAmbienceActive || (isDark && (voiceNightComfort || darkContrast !== 'balanced'))) && (
                <span
                  className="w-1.5 h-1.5 rounded-full absolute top-1.5 right-1"
                  style={{
                    backgroundColor: isAmbienceActive
                      ? activeAmbience.preset === 'off'
                        ? '#FF8750'
                        : activeAmbienceMeta.accentColor
                      : '#E8C67A',
                  }}
                />
              )}
            </button>
            <button
              type="button"
              onClick={onMinimize}
              aria-label="تصغير الغرفة"
              className="w-7 h-8 sm:w-8 sm:h-9 flex items-center justify-center text-white/75 hover:text-white active:scale-90 transition-all cursor-pointer"
            >
              <Minimize2 className="w-[16px] h-[16px] sm:w-[18px] sm:h-[18px]" />
            </button>
            <button
              type="button"
              id="share"
              onClick={() => void handleShareRoom()}
              aria-label="مشاركة"
              className="w-7 h-8 sm:w-8 sm:h-9 flex items-center justify-center text-white hover:text-white/80 active:scale-90 transition-all cursor-pointer"
            >
              <Share className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px]" />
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
          className={`shrink-0 lg:col-span-7 flex flex-col gap-0.5 lg:min-h-0 lg:max-h-none lg:overflow-visible select-none ${
            activeSeatIndices.length > 8
              ? 'max-h-[48%] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
              : ''
          }`}
        >
          {/* Coral Level & Heart Pills right below the room info capsule */}
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 pt-0 pb-1">
            <div className="flex items-center gap-1.5 mr-6 sm:mr-7 min-w-0">
              <button
                type="button"
                onClick={() => setRoomInfoOpen(true)}
                className="h-[22px] sm:h-[24px] px-2.5 sm:px-3 rounded-full bg-[linear-gradient(90deg,#FF6542_0%,#FF8750_100%)] text-white text-[11px] sm:text-[11.5px] font-extrabold inline-flex items-center justify-center shadow-[0_3px_10px_rgba(255,101,66,0.26)] tabular-nums active:scale-95 transition-transform cursor-pointer"
              >
                مستوى {roomLevel}
              </button>

              <button
                type="button"
                onClick={() => {
                  setGiftSheetTab('supporters');
                  setGiftSheetOpen(true);
                }}
                aria-label="قلوب وداعمو الغرفة"
                className="h-[22px] sm:h-[24px] px-2.5 rounded-full bg-[#120C0F] hover:bg-[#1B1116] border border-[#F0516B]/55 text-white text-[11px] sm:text-[11.5px] font-bold inline-flex items-center gap-1 tabular-nums active:scale-95 transition-all cursor-pointer"
              >
                <Heart className="w-3 h-3 fill-white text-white" />
                <span>{roomHeartCount}</span>
              </button>
            </div>

            {isCompactTypingMode && (
              <button
                type="button"
                onClick={() => {
                  setIsChatFocused(false);
                  chatInputRef.current?.blur();
                }}
                className="lg:hidden h-[24px] px-2.5 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-white/90 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 transition-all"
              >
                <span>إظهار المقاعد</span>
                <Users className="w-3 h-3 text-white/75" />
              </button>
            )}
          </div>

          {/* Subtle Voice Connection Status Banner (only shown when weak/reconnecting/disconnected) */}
          {showVoiceStatusBanner && (
            <div
              role="status"
              aria-live="polite"
              className={`mx-3 mb-0.5 rounded-xl border px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px] font-bold backdrop-blur-md room-msg-enter ${
                lkState.status === 'error'
                  ? 'bg-[#2A1015]/85 border-[#F0516B]/45 text-[#FFD2DA]'
                  : 'bg-[#241B0B]/85 border-[#F5B82E]/40 text-[#F6E3A1]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {lkState.status === 'error' ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#FF6B85]" />
                ) : (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#F5B82E]" />
                )}
                <span className="truncate">
                  {lkState.status === 'error'
                    ? 'انقطع اتصال الصوت — تحقق من الشبكة'
                    : lkState.status === 'connecting'
                      ? 'جاري تجهيز البث الصوتي المباشر…'
                      : 'جاري إعادة الاتصال بالصوت…'}
                </span>
              </span>
              {lkState.status === 'error' && (
                <button
                  type="button"
                  disabled={retryingVoice}
                  onClick={() => void handleRetryVoiceConnection()}
                  className="px-2.5 py-0.5 rounded-lg bg-[#F0516B]/25 hover:bg-[#F0516B]/40 text-white text-[11px] font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {retryingVoice ? '...' : 'إعادة'}
                </button>
              )}
            </div>
          )}

          <div
            className={`space-y-1 px-0.5 sm:px-1 transition-all duration-200 lg:block ${
              isCompactTypingMode ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* Browser Audio Autoplay Unlock Prompt */}
            {lkState.audioPlaybackBlocked && !speakerMuted && (
              <button
                type="button"
                onClick={() => void livekitRef.current?.unlockAudio()}
                className="w-[calc(100%-1rem)] mx-2 rounded-2xl bg-[linear-gradient(90deg,rgba(245,184,46,0.22),rgba(45,212,191,0.18))] border border-[#F5B82E]/50 px-3.5 py-2 flex items-center justify-between gap-2 text-right cursor-pointer active:scale-[0.99] transition-transform"
              >
                <span className="flex items-center gap-2 min-w-0 text-xs font-extrabold text-[#F6E3A1]">
                  <Volume2 className="w-4 h-4 shrink-0 text-[#F5B82E] animate-pulse" />
                  <span className="truncate">اضغط هنا لتشغيل صوت الغرفة والموسيقى</span>
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-[#F5B82E] text-black text-[11px] font-black shrink-0">
                  تفعيل الصوت
                </span>
              </button>
            )}

            {/* Live Room Music Now-Playing Mini Strip (Firestore synced second & volume across all room members) */}
            {(musicPlaying ||
              lkState.remoteMediaActive ||
              remoteNowPlaying?.playing ||
              liveState?.musicPlaying) && (() => {
              const effectiveVol = Math.round(
                musicPlaying
                  ? musicVolume
                  : typeof liveState?.musicVolume === 'number'
                    ? liveState.musicVolume
                    : musicVolume
              );
              const isActivelyStreaming = Boolean(musicPlaying || liveState?.musicPlaying);
              return (
                <div className="mx-2 rounded-xl bg-[#11131D]/90 border border-[#2DD4BF]/25 shadow-[0_8px_22px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.05)] px-3 py-2 flex items-center justify-between gap-2.5 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setMusicOpen(true)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-[#2DD4BF]/18 text-[#5EEAD4] flex items-center justify-center shrink-0">
                      {isActivelyStreaming ? (
                        <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                          <span className="w-[2px] h-1.5 bg-[#5EEAD4] rounded-full animate-pulse" />
                          <span className="w-[2px] h-3 bg-[#5EEAD4] rounded-full animate-pulse [animation-delay:140ms]" />
                          <span className="w-[2px] h-2 bg-[#5EEAD4] rounded-full animate-pulse [animation-delay:280ms]" />
                        </span>
                      ) : (
                        <Music className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-bold text-white truncate">
                        {musicPlaying
                          ? `تبث الآن: ${currentTrack?.title || 'مقطع صوتي'}`
                          : liveState?.musicPlaying && liveState.musicTitle
                            ? `يعزف الآن: ${liveState.musicTitle}`
                            : remoteNowPlaying?.title
                              ? `يعزف الآن: ${remoteNowPlaying.title}`
                              : 'موسيقى مباشرة في الغرفة'}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-medium text-[#5EEAD4]/90 truncate tabular-nums">
                        <span className="truncate">
                          {musicPlaying
                            ? lkState.mediaBroadcastActive
                              ? 'مزامنة وبث مباشر'
                              : canBroadcastMedia
                                ? 'جاري البث...'
                                : 'تشغيل محلي فقط'
                            : liveState?.musicPlaying && liveState.musicDjName
                              ? `بواسطة ${liveState.musicDjName}`
                              : remoteNowPlaying?.senderName
                                ? `بواسطة ${remoteNowPlaying.senderName}`
                                : 'مزامنة الغرفة'}
                        </span>
                        <span aria-hidden="true" className="text-white/25">·</span>
                        <span className="font-mono shrink-0">
                          {fmtSec(musicPlaying ? musicProgress : syncedMusicSec)}
                        </span>
                        <span aria-hidden="true" className="text-white/25">·</span>
                        <span className="inline-flex items-center gap-1 text-[#F6E3A1] shrink-0">
                          <Volume2 className="w-3 h-3" />
                          <span>{effectiveVol}%</span>
                        </span>
                      </p>
                    </div>
                  </button>
                  {!musicPlaying && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = !musicMutedByListener;
                        setMusicMutedByListener(next);
                        showToast(
                          next ? 'تم كتم صوت الموسيقى لديك فقط' : 'تم تشغيل صوت الموسيقى',
                          'gold'
                        );
                      }}
                      aria-label={musicMutedByListener ? 'تشغيل الموسيقى' : 'كتم الموسيقى عندي'}
                      title={musicMutedByListener ? 'تشغيل الموسيقى' : 'كتم الموسيقى عندي'}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        musicMutedByListener
                          ? 'bg-white/[0.06] text-[#9C98A8] hover:text-white'
                          : 'bg-[#2DD4BF]/15 text-[#5EEAD4] hover:bg-[#2DD4BF]/25'
                      }`}
                    >
                      {musicMutedByListener ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              );
            })()}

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

            {/* Video Mode Cinema Theater vs 4x4 Dashed Mic Seats */}
            {videoMode ? (
              <div className="space-y-2 px-2">
                {/* Unified Cinema Frame: Non-overlapping Header Bar + Viewport + Integrated Control Dock */}
                <div className="rounded-2xl overflow-hidden bg-[#0A0A0F] border border-white/[0.1] shadow-[0_18px_48px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.06)]">
                  {/* Dedicated Cinema Top Header Bar ABOVE the iframe so touch/clicks are never intercepted */}
                  <div className="bg-[#12121C]/95 border-b border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          liveState?.videoSource
                            ? videoPlayingFlag
                              ? 'bg-[#35D39A] animate-pulse'
                              : 'bg-[#F5B82E]'
                            : 'bg-[#2DD4BF]'
                        }`}
                      />
                      <span className="text-[11.5px] font-extrabold text-white truncate">
                        {liveState?.videoSource
                          ? liveState.videoKind === 'youtube'
                            ? 'يوتيوب المباشر'
                            : 'عرض الفيديو'
                          : 'الشاشة الجماعية'}
                      </span>
                      {liveState?.videoSource && (
                        <>
                          <span className="text-white/25 text-xs">·</span>
                          <span className="text-[11px] font-bold font-mono text-[#5EEAD4] tabular-nums shrink-0">
                            {fmtSec(syncedVideoSec)}
                          </span>
                        </>
                      )}
                    </div>

                    {canManageMedia && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAddVideoOpen(true);
                          }}
                          className="h-8 px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.1] text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Youtube className="w-3.5 h-3.5 text-[#FF4E45]" />
                          <span>{liveState?.videoSource ? 'تغيير' : 'اختيار'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={closingVideo}
                          onClick={(e) => void handleCloseVideoMode(e)}
                          aria-label="إغلاق وضع الفيديو"
                          className="h-8 px-3 rounded-lg bg-[#E5484D] hover:bg-[#DC3E42] disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(229,72,77,0.35)] active:scale-95 transition-all cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{closingVideo ? 'جاري الإغلاق...' : 'إغلاق الفيديو'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="relative aspect-video w-full bg-black flex items-center justify-center">
                    {liveState?.videoSource ? (
                      liveState.videoKind === 'youtube' ? (
                        <iframe
                          ref={ytIframeRef}
                          src={ytEmbedSrc}
                          title={liveState.videoTitle || 'فيديو الغرفة'}
                          allow="autoplay; encrypted-media; picture-in-picture"
                          allowFullScreen
                          onLoad={() => {
                            try {
                              ytIframeRef.current?.contentWindow?.postMessage(
                                JSON.stringify({ event: 'listening', id: 1 }),
                                'https://www.youtube.com'
                              );
                            } catch {
                              // Ignore postMessage origin timing issues
                            }
                          }}
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <video
                          ref={mp4VideoRef}
                          src={liveState.videoSource}
                          autoPlay
                          playsInline
                          preload="auto"
                          onLoadedMetadata={(e) => {
                            const el = e.currentTarget;
                            if (Number.isFinite(el.duration) && el.duration > 0) {
                              setVideoDurationSec(Math.round(el.duration));
                            }
                            const expectedSec = computeExpectedVideoMs(liveStateRef.current) / 1000;
                            const bounded =
                              Number.isFinite(el.duration) && el.duration > 0
                                ? Math.min(expectedSec, Math.max(0, el.duration - 0.1))
                                : expectedSec;
                            if (Math.abs((el.currentTime || 0) - bounded) > 0.4) {
                              try {
                                el.currentTime = bounded;
                              } catch {
                                // Ignore seek failure
                              }
                            }
                            el.volume = Math.max(0, Math.min(1, videoVolumeRef.current / 100));
                            el.muted = speakerMutedRef.current || videoMutedByListener || videoAutoplayMuted;
                            if (liveStateRef.current?.videoPlaying !== false) {
                              void el.play().catch(() => {
                                el.muted = true;
                                setVideoAutoplayMuted(true);
                                void el.play().catch(() => {});
                              });
                            }
                          }}
                          onEnded={() => {
                            if (canManageMedia) {
                              void syncRoomLiveState(room.id, profile.id, {
                                videoPlaying: false,
                                videoPositionMs: 0,
                                videoHostName: profile.displayName.slice(0, 40),
                              }).catch(() => {});
                            }
                          }}
                          className="w-full h-full object-contain bg-black"
                        />
                      )
                    ) : (
                      <div className="w-full h-full bg-[radial-gradient(ellipse_at_center,rgba(45,212,191,0.12),transparent_68%),linear-gradient(180deg,#11121B_0%,#0A0A0F_100%)] flex flex-col items-center justify-center text-center p-5 space-y-3">
                        <span className="w-12 h-12 rounded-2xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 text-[#5EEAD4] flex items-center justify-center">
                          <Film className="w-6 h-6" />
                        </span>
                        <div className="space-y-1">
                          <p className="text-sm font-extrabold text-white">
                            {canManageMedia ? 'الشاشة الجماعية جاهزة' : 'في انتظار العرض الجماعي'}
                          </p>
                          <p className="text-[11.5px] text-[#9C98A8]">
                            {canManageMedia
                              ? 'تصفح يوتيوب مباشرة أو اختر مقطعاً ليشاهده الجميع بنفس الثانية'
                              : 'سيظهر الفيديو هنا فور تشغيله من إدارة الغرفة'}
                          </p>
                        </div>
                        {canManageMedia && (
                          <button
                            type="button"
                            onClick={() => setAddVideoOpen(true)}
                            className="min-h-[40px] px-5 rounded-xl bg-[linear-gradient(90deg,#F6E3A1,#D4AF37)] text-black font-black text-xs inline-flex items-center gap-2 shadow-[0_8px_22px_rgba(212,175,55,0.28)] active:scale-95 transition-transform cursor-pointer"
                          >
                            <Youtube className="w-4 h-4 text-[#B91C1C]" />
                            <span>فتح يوتيوب / فيديو</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Transparent guard preventing accidental iframe pause/seek desync by non-moderator viewers */}
                    {liveState?.videoSource && !canManageMedia && (
                      <div aria-hidden="true" className="absolute inset-0 z-10 bg-transparent" />
                    )}

                    {/* Autoplay sound-unlock CTA if browser muted video automatically */}
                    {liveState?.videoSource && videoAutoplayMuted && (
                      <button
                        type="button"
                        onClick={() => {
                          setVideoAutoplayMuted(false);
                          const expectedSec = computeExpectedVideoMs(liveStateRef.current) / 1000;
                          if (liveState.videoKind === 'mp4' && mp4VideoRef.current) {
                            mp4VideoRef.current.muted = speakerMuted || videoMutedByListener;
                            mp4VideoRef.current.volume = Math.max(0, Math.min(1, videoVolume / 100));
                            try {
                              mp4VideoRef.current.currentTime = expectedSec;
                            } catch {
                              // non-blocking
                            }
                            void mp4VideoRef.current.play().catch(() => {});
                          } else if (liveState.videoKind === 'youtube') {
                            sendYtCommand('unMute');
                            sendYtCommand('setVolume', [Math.round(videoVolume)]);
                            sendYtCommand('seekTo', [expectedSec, true]);
                            sendYtCommand(videoPlayingFlag ? 'playVideo' : 'pauseVideo');
                          }
                        }}
                        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 min-h-[34px] px-4 rounded-xl bg-[#F5B82E] hover:bg-[#FDE68A] text-black text-xs font-black inline-flex items-center gap-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.45)] cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>تشغيل صوت الفيديو</span>
                      </button>
                    )}
                  </div>

                  {/* Integrated Bottom Cinema Control Dock */}
                  {liveState?.videoSource && (
                    <div className="bg-[#11121A]/95 border-t border-white/[0.08] px-3.5 py-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {canManageMedia && (
                            <button
                              type="button"
                              onClick={() => {
                                lastLocalVideoSyncAtRef.current = Date.now();
                                const curPosMs =
                                  liveState.videoKind === 'mp4' && mp4VideoRef.current
                                    ? Math.max(0, Math.round(mp4VideoRef.current.currentTime * 1000))
                                    : Math.max(0, Math.round(computeExpectedVideoMs(liveStateRef.current)));
                                void syncRoomLiveState(room.id, profile.id, {
                                  videoPlaying: !videoPlayingFlag,
                                  videoPositionMs: curPosMs,
                                  videoVolume: Math.round(videoVolumeRef.current),
                                  videoHostName: profile.displayName.slice(0, 40),
                                }).catch(() => {});
                              }}
                              aria-label={videoPlayingFlag ? 'إيقاف الفيديو مؤقتاً' : 'تشغيل الفيديو'}
                              className="w-9 h-9 rounded-full lux-teal-gradient text-black flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(45,212,191,0.3)] active:scale-95 transition-transform cursor-pointer"
                            >
                              {videoPlayingFlag ? (
                                <Pause className="w-4 h-4" />
                              ) : (
                                <Play className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-bold text-white truncate">
                              {liveState.videoTitle || 'فيديو الغرفة الجماعي'}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-medium text-[#5EEAD4]/90 truncate tabular-nums">
                              {liveState.videoHostName && (
                                <>
                                  <span className="truncate">بواسطة {liveState.videoHostName}</span>
                                  <span aria-hidden="true" className="text-white/25">·</span>
                                </>
                              )}
                              <span className="font-mono shrink-0">
                                {fmtSec(syncedVideoSec)}
                                {videoDurationSec > 0 ? ` / ${fmtSec(videoDurationSec)}` : ''}
                              </span>
                              <span aria-hidden="true" className="text-white/25">·</span>
                              <span className="inline-flex items-center gap-1 text-[#F6E3A1] shrink-0">
                                <Volume2 className="w-3 h-3" />
                                <span>{Math.round(videoVolume)}%</span>
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setVideoAutoplayMuted(false);
                              const expectedSec = computeExpectedVideoMs(liveStateRef.current) / 1000;
                              setSyncedVideoSec(Math.floor(expectedSec));
                              if (liveState.videoKind === 'mp4' && mp4VideoRef.current) {
                                try {
                                  mp4VideoRef.current.currentTime = expectedSec;
                                } catch {
                                  // non-blocking
                                }
                                mp4VideoRef.current.volume = Math.max(0, Math.min(1, videoVolume / 100));
                                mp4VideoRef.current.muted = speakerMuted || videoMutedByListener;
                                if (videoPlayingFlag) {
                                  void mp4VideoRef.current.play().catch(() => {});
                                }
                              } else if (liveState.videoKind === 'youtube') {
                                sendYtCommand('setVolume', [Math.round(videoVolume)]);
                                sendYtCommand(
                                  speakerMuted || videoMutedByListener ? 'mute' : 'unMute'
                                );
                                sendYtCommand('seekTo', [expectedSec, true]);
                                sendYtCommand(videoPlayingFlag ? 'playVideo' : 'pauseVideo');
                              }
                              showToast('تمت إعادة مزامنة توقيت الفيديو مع الغرفة', 'success');
                            }}
                            title="مزامنة التوقيت الآن"
                            className="h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] font-bold text-[#D4D4DC] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3 text-[#2DD4BF]" />
                            <span>مزامنة</span>
                          </button>

                          {!canManageMedia && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = !videoMutedByListener;
                                setVideoMutedByListener(next);
                                showToast(
                                  next ? 'تم كتم صوت الفيديو لديك فقط' : 'تم تفعيل صوت الفيديو',
                                  'gold'
                                );
                              }}
                              aria-label={videoMutedByListener ? 'تفعيل صوت الفيديو' : 'كتم الفيديو عندي'}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                videoMutedByListener
                                  ? 'bg-white/[0.06] text-[#9C98A8] hover:text-white'
                                  : 'bg-[#2DD4BF]/15 text-[#5EEAD4] hover:bg-[#2DD4BF]/25'
                              }`}
                            >
                              {videoMutedByListener ? (
                                <VolumeX className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {videoDurationSec > 0 &&
                        (canManageMedia ? (
                          <input
                            type="range"
                            min={0}
                            max={videoDurationSec}
                            value={Math.min(syncedVideoSec, videoDurationSec)}
                            aria-label="تقدم الفيديو"
                            onChange={(e) => {
                              const targetSec = Number(e.target.value);
                              lastLocalVideoSyncAtRef.current = Date.now();
                              setSyncedVideoSec(targetSec);
                              if (liveState.videoKind === 'mp4' && mp4VideoRef.current) {
                                try {
                                  mp4VideoRef.current.currentTime = targetSec;
                                } catch {
                                  // non-blocking
                                }
                              } else if (liveState.videoKind === 'youtube') {
                                sendYtCommand('seekTo', [targetSec, true]);
                              }
                              void syncRoomLiveState(room.id, profile.id, {
                                videoPositionMs: Math.max(0, Math.round(targetSec * 1000)),
                                videoVolume: Math.round(videoVolumeRef.current),
                                videoHostName: profile.displayName.slice(0, 40),
                              }).catch(() => {});
                            }}
                            className="w-full h-1.5 accent-[#2DD4BF] cursor-pointer"
                          />
                        ) : (
                          <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                            <div
                              className="h-full bg-[#2DD4BF] transition-[width] duration-200"
                              style={{
                                width: `${Math.min(100, Math.max(0, (syncedVideoSec / videoDurationSec) * 100))}%`,
                              }}
                            />
                          </div>
                        ))}

                      {canManageMedia && (
                        <div className="flex items-center gap-2.5 pt-1 border-t border-white/[0.06]">
                          <Volume2 className="w-3.5 h-3.5 text-[#F6E3A1] shrink-0" />
                          <span className="text-[10.5px] font-bold text-[#9C98A8] shrink-0">
                            الصوت المتزامن
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={videoVolume}
                            aria-label="مستوى صوت الفيديو المتزامن"
                            onChange={(e) => {
                              const clamped = Math.max(0, Math.min(100, Math.round(Number(e.target.value))));
                              setVideoVolume(clamped);
                              if (videoVolumeSyncTimerRef.current) {
                                window.clearTimeout(videoVolumeSyncTimerRef.current);
                              }
                              videoVolumeSyncTimerRef.current = window.setTimeout(() => {
                                videoVolumeSyncTimerRef.current = null;
                                const curPosMs =
                                  liveState.videoKind === 'mp4' && mp4VideoRef.current
                                    ? Math.max(0, Math.round(mp4VideoRef.current.currentTime * 1000))
                                    : Math.max(
                                        0,
                                        Math.round(computeExpectedVideoMs(liveStateRef.current))
                                      );
                                void syncRoomLiveState(room.id, profile.id, {
                                  videoVolume: clamped,
                                  videoPositionMs: curPosMs,
                                }).catch(() => {});
                              }, 200);
                            }}
                            className="flex-1 h-1.5 accent-[#F5B82E] cursor-pointer"
                          />
                          <span className="text-[10.5px] font-bold font-mono text-[#F6E3A1] tabular-nums w-8 text-left">
                            {Math.round(videoVolume)}%
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Airy Horizontal Mic Seats Strip */}
                <div className="border-y border-white/[0.06] bg-white/[0.02] rounded-xl px-2 py-1.5 flex items-center gap-3 overflow-x-auto">
                  {activeSeatIndices.map((seatIdx) => {
                    const occupant = seatMap.get(seatIdx);
                    const liveOccupant = occupant
                      ? {
                          ...occupant,
                          isSpeaking:
                            occupant.isSpeaking || lkState.activeSpeakerIds.includes(occupant.userId),
                        }
                      : undefined;
                    const vipSeatIdx =
                      typeof room.vipSeatIndex === 'number' ? room.vipSeatIndex : -1;
                    const reservedKind: 'host' | 'vip' | null =
                      room.hostSeatReserved && seatIdx === 0
                        ? 'host'
                        : vipSeatIdx === seatIdx
                          ? 'vip'
                          : null;
                    return (
                      <RoomSeatTile
                        key={seatIdx}
                        variant="strip"
                        seatIdx={seatIdx}
                        occupant={liveOccupant}
                        isLocked={Boolean(room.lockedSeats?.includes(seatIdx))}
                        isGloballyMuted={globalMutedSeats.includes(seatIdx)}
                        isLocallyMuted={locallyMutedSeats.includes(seatIdx)}
                        reservedKind={reservedKind}
                        vipMinLevel={room.vipSeatMinLevel || 1}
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
                className={`relative grid grid-cols-4 items-start gap-x-1.5 px-2 ${
                  activeSeatIndices.length > 8
                    ? 'gap-y-1.5 sm:gap-y-2.5 lg:gap-y-4 pt-0.5 pb-0.5'
                    : 'gap-y-2.5 sm:gap-y-3.5 lg:gap-y-4 [@media(max-height:700px)]:gap-y-1.5 pt-1.5 pb-1'
                }`}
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
                  const vipSeatIdx =
                    typeof room.vipSeatIndex === 'number' ? room.vipSeatIndex : -1;
                  const reservedKind: 'host' | 'vip' | null =
                    room.hostSeatReserved && seatIdx === 0
                      ? 'host'
                      : vipSeatIdx === seatIdx
                        ? 'vip'
                        : null;
                  return (
                    <div key={seatIdx} className="relative z-10 w-full flex flex-col items-center">
                      <RoomSeatTile
                        variant="grid"
                        compact={activeSeatIndices.length > 8}
                        seatIdx={seatIdx}
                        occupant={mergedOccupant}
                        isLocked={Boolean(room.lockedSeats?.includes(seatIdx))}
                        isGloballyMuted={globalMutedSeats.includes(seatIdx)}
                        isLocallyMuted={locallyMutedSeats.includes(seatIdx)}
                        reservedKind={reservedKind}
                        vipMinLevel={room.vipSeatMinLevel || 1}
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

            {/* Audience Avatars, People Count Pill & Quick Playlist Bar (matching screenshot) */}
            <div className="flex items-center justify-between gap-2 px-2.5 sm:px-3.5 pt-0.5 pb-1.5">
              {/* Right (RTL start): Circular 3-bar playlist / music button */}
              <button
                type="button"
                onClick={() => setMusicOpen(true)}
                aria-label="الموسيقى وقائمة التشغيل"
                className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-90 transition-all"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-[22px] h-[22px] sm:w-[24px] sm:h-[24px]"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10.5" fill="currentColor" />
                  <path
                    d="M7.6 8.9C10.5 8.1 13.8 8.2 16.6 9.3M8.1 12.1C10.6 11.4 13.5 11.5 15.9 12.5M8.7 15.2C10.8 14.6 13.2 14.7 15.2 15.5"
                    stroke="#0A0A0C"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </svg>
                {(musicPlaying || liveState?.musicPlaying) && (
                  <span className="w-2 h-2 rounded-full bg-[#35D39A] absolute top-0.5 right-0.5 ring-2 ring-[#0A0A0C]" />
                )}
              </button>

              {/* Left (RTL end): Online avatars with VIP tags + #people matte pill */}
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {members.slice(0, 3).map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => {
                        setListenersFilter('all');
                        setListenersOpen(true);
                      }}
                      title={m.displayName}
                      aria-label={m.displayName}
                      className="relative w-8 h-8 sm:w-9 sm:h-9 shrink-0 cursor-pointer active:scale-95 transition-transform room-avatar-enter"
                    >
                      <span className="block w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden bg-white/[0.08] ring-1 ring-white/[0.12]">
                        {m.avatarUrl ? (
                          <img
                            src={m.avatarUrl}
                            alt={m.displayName}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="w-full h-full flex items-center justify-center text-[11px] font-bold text-white/85">
                            {(m.displayName || 'م').slice(0, 1)}
                          </span>
                        )}
                      </span>
                      {m.vipLevel > 0 && (
                        <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-10 scale-[0.9] sm:scale-100">
                          <RoomVipTag level={m.vipLevel} compact />
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  id="people"
                  dir="ltr"
                  onClick={() => {
                    setListenersFilter('all');
                    setListenersOpen(true);
                  }}
                  aria-label="المتواجدون في الغرفة"
                  className="h-[30px] sm:h-[32px] px-2.5 sm:px-3 rounded-full bg-white/[0.12] hover:bg-white/[0.18] text-white text-[12px] sm:text-[12.5px] font-bold inline-flex items-center gap-1.5 tabular-nums shrink-0 cursor-pointer active:scale-95 transition-all"
                >
                  <span>{members.length}</span>
                  <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/90" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Chat + Bottom Bar Column */}
        <div className="lg:col-span-5 flex flex-col flex-1 min-h-0 lg:my-2 lg:rounded-3xl lg:border lg:border-white/[0.07] lg:bg-[#09090D]/52 lg:backdrop-blur-md lg:overflow-hidden lg:shadow-[0_18px_46px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.05)]">
          {/* Pinned Important Message Banner above chat */}
          {activePinnedMessage && (
            <div className="mx-3 mt-1.5 mb-0.5 rounded-2xl bg-[linear-gradient(135deg,rgba(36,28,14,0.88)_0%,rgba(18,17,24,0.88)_100%)] border border-[#D4AF37]/38 backdrop-blur-xl px-3 py-2 flex items-start justify-between gap-2 shrink-0 shadow-[0_8px_22px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(246,227,161,0.14)]">
              <button
                type="button"
                onClick={() => setPinnedExpanded((v) => !v)}
                className="flex items-start gap-2.5 text-right min-w-0 flex-1 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/35 text-[#F6E3A1] flex items-center justify-center shrink-0 mt-0.5">
                  <Pin className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[10px] font-bold text-[#F6E3A1]/90 leading-tight">
                    <span>رسالة مثبتة</span>
                    <span aria-hidden="true" className="opacity-45">·</span>
                    <span className="text-white/60 truncate">{activePinnedMessage.senderName}</span>
                  </span>
                  <p
                    className={`mt-0.5 text-[12.5px] font-medium text-white/95 leading-snug break-words ${
                      pinnedExpanded ? '' : 'line-clamp-1'
                    }`}
                  >
                    {activePinnedMessage.text}
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Organized Single-Row Filter Strip + Quick System Toggle above live chat */}
          <div className="shrink-0 px-3 pt-1.5 pb-1 flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="تصفية الدردشة"
              className="inline-flex min-w-0 items-center gap-0.5 rounded-full bg-black/30 border border-white/[0.06] p-0.5 backdrop-blur-sm overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {(
                [
                  { id: 'all', label: 'الكل', count: chatCounts.all },
                  { id: 'chat', label: 'الدردشة', count: chatCounts.chat },
                  { id: 'gifts', label: 'الهدايا', count: chatCounts.gifts },
                  { id: 'system', label: 'النظام', count: chatCounts.system },
                ] as const
              ).map((opt) => {
                const active = chatFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setChatFilter(opt.id)}
                    className={`h-[26px] px-2.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                      active
                        ? opt.id === 'gifts'
                          ? 'bg-[#D4AF37]/24 text-[#F6E3A1] shadow-[inset_0_1px_0_rgba(246,227,161,0.2)]'
                          : opt.id === 'system'
                            ? 'bg-[#2DD4BF]/20 text-[#99F6E4] shadow-[inset_0_1px_0_rgba(153,246,228,0.2)]'
                            : 'bg-white/[0.15] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                        : 'text-white/58 hover:text-white/88'
                    }`}
                  >
                    {opt.id === 'gifts' && (
                      <Gift className={`w-2.5 h-2.5 shrink-0 ${active ? 'text-[#F5B82E]' : 'text-white/45'}`} />
                    )}
                    <span>{opt.label}</span>
                    {opt.count > 0 && opt.id !== 'all' && (
                      <span
                        className={`text-[9.5px] font-semibold tabular-nums ${
                          active ? 'opacity-90' : 'opacity-55'
                        }`}
                      >
                        {opt.count > 99 ? '99+' : opt.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={toggleHideSystemMessages}
              aria-pressed={!hideSystemMessages}
              aria-label={
                hideSystemMessages
                  ? 'إظهار رسائل النظام في عرض الكل'
                  : 'إخفاء رسائل النظام المزعجة في عرض الكل'
              }
              title={
                hideSystemMessages
                  ? 'رسائل النظام مخفية في عرض الكل — اضغط لإظهارها'
                  : 'رسائل النظام ظاهرة في عرض الكل — اضغط لإخفائها'
              }
              className={`h-[28px] px-2 rounded-full border inline-flex items-center gap-1 text-[10px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                hideSystemMessages
                  ? 'bg-black/28 border-white/[0.08] text-white/55 hover:text-white/85'
                  : 'bg-[#2DD4BF]/14 border-[#2DD4BF]/28 text-[#99F6E4] hover:bg-[#2DD4BF]/22'
              }`}
            >
              {hideSystemMessages ? (
                <BellOff className="w-3 h-3 shrink-0" />
              ) : (
                <Bell className="w-3 h-3 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {hideSystemMessages ? 'إظهار النظام' : 'النظام ظاهر'}
              </span>
            </button>
          </div>

          {/* #chat airy eye-comfort stream with gentle top fade & subtle bottom readability scrim */}
          <div className="relative flex-1 min-h-[120px] flex flex-col overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-[linear-gradient(180deg,transparent_0%,rgba(8,8,12,0.28)_55%,rgba(8,8,12,0.56)_100%)]"
            />
            <div
              id="chat"
              ref={chatContainerRef}
              onScroll={handleChatScroll}
              aria-live="polite"
              className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain [contain:layout_style] px-3 pt-2.5 pb-2 flex flex-col gap-1.5 scroll-smooth [mask-image:linear-gradient(transparent_0%,#000_12px)]"
            >
            {/* Room welcome line pushed down with mt-auto when chat is short */}
            <div className="mt-auto mb-1.5 w-full rounded-xl bg-[#16141F]/78 border border-[#D4AF37]/32 px-3 py-2 text-[12px] leading-[1.52] text-white/95 flex items-start gap-2 backdrop-blur-sm shadow-[0_2px_10px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(246,227,161,0.1)]">
              <span className="w-5 h-5 rounded-md bg-[#D4AF37]/20 border border-[#D4AF37]/32 flex items-center justify-center shrink-0 mt-0.5">
                <Crown className="w-3 h-3 text-[#F6E3A1]" />
              </span>
              <p className="min-w-0 break-words flex-1">
                <b className="text-[#FDE68A] font-bold ml-1.5">ترحيب:</b>
                <span className="text-white/92">
                  {room.announcement?.trim()
                    ? room.announcement
                    : 'حياكم الله، اضغط أي مقعد للجلوس'}
                </span>
              </p>
            </div>

            {hasMoreOlderMessages && (
              <button
                type="button"
                disabled={loadingOlderMessages}
                onClick={() => void handleLoadOlderRoomMessages()}
                className="self-center px-3 py-0.5 rounded-full bg-black/30 hover:bg-black/45 text-[11px] font-bold text-[#5EEAD4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loadingOlderMessages ? 'جاري التحميل...' : 'عرض رسائل أقدم'}
              </button>
            )}

            {(() => {
              const renderInlineMentions = (body: string) => {
                const parts = body.split(/(@[\p{L}\p{N}_.-]+)/gu);
                if (parts.length <= 1) return body;
                return parts.map((part, i) =>
                  part.startsWith('@') && part.length > 1 ? (
                    <span key={i} className="text-[#5EEAD4] font-bold">
                      {part}
                    </span>
                  ) : (
                    <React.Fragment key={i}>{part}</React.Fragment>
                  )
                );
              };

              if (visibleChatMessages.length === 0 && chatFilter !== 'all') {
                return (
                  <div className="self-center my-2 rounded-2xl bg-black/32 border border-white/[0.08] px-3.5 py-2 flex flex-col items-center gap-1.5 text-center backdrop-blur-sm">
                    <span className="text-[11px] font-semibold text-white/65">
                      {chatFilter === 'gifts'
                        ? 'لا توجد هدايا مرسلة في الدردشة بعد'
                        : chatFilter === 'system'
                          ? 'لا توجد رسائل نظامية حالياً'
                          : 'لا توجد رسائل دردشة حالياً'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setChatFilter('all')}
                      className="text-[10.5px] font-bold text-[#5EEAD4] hover:text-[#99F6E4] transition-colors cursor-pointer"
                    >
                      العودة إلى الكل
                    </button>
                  </div>
                );
              }

              return visibleChatMessages.map(({ msg: m, systemCategory }, idx) => {
                const prevEntry = idx > 0 ? visibleChatMessages[idx - 1] : null;
                const nextEntry =
                  idx < visibleChatMessages.length - 1 ? visibleChatMessages[idx + 1] : null;
                const prev = prevEntry?.msg ?? null;
                const next = nextEntry?.msg ?? null;

                if (m.type === 'system') {
                  const hasChatBefore = Boolean(prev && prev.type !== 'system');
                  const hasChatAfter = Boolean(next && next.type !== 'system');
                  const msgMs = tsMillis(m.createdAt);
                  const sysTime =
                    msgMs > 0
                      ? new Date(msgMs).toLocaleTimeString('ar-SA', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';

                  const sysTheme =
                    systemCategory === 'welcome'
                      ? {
                          container:
                            'bg-[linear-gradient(90deg,rgba(212,175,55,0.20)_0%,rgba(24,21,30,0.84)_100%)] border-[#F5B82E]/38 text-[#FFF4CC]',
                          iconBox: 'bg-[#F5B82E]/22 border-[#F5B82E]/36 text-[#FDE68A]',
                        }
                      : systemCategory === 'activity'
                        ? {
                            container:
                              'bg-[linear-gradient(90deg,rgba(245,184,46,0.16)_0%,rgba(22,20,29,0.82)_100%)] border-[#F5B82E]/30 text-[#FEF3C7]',
                            iconBox: 'bg-[#F5B82E]/18 border-[#F5B82E]/32 text-[#F5B82E]',
                          }
                        : systemCategory === 'invite'
                          ? {
                              container:
                                'bg-[linear-gradient(90deg,rgba(45,212,191,0.18)_0%,rgba(16,24,28,0.82)_100%)] border-[#2DD4BF]/32 text-[#D8FBF5]',
                              iconBox: 'bg-[#2DD4BF]/20 border-[#2DD4BF]/34 text-[#5EEAD4]',
                            }
                          : systemCategory === 'mod'
                            ? {
                                container:
                                  'bg-white/[0.12] border-white/[0.20] text-white/95',
                                iconBox: 'bg-white/[0.14] border-white/[0.20] text-white/90',
                              }
                            : {
                                container:
                                  'bg-[#1B1B24]/84 border-white/[0.15] text-white/92',
                                iconBox: 'bg-white/[0.11] border-white/[0.16] text-white/80',
                              };

                  const sysIcon =
                    systemCategory === 'welcome' ? (
                      <Sparkles className="w-3 h-3 shrink-0" />
                    ) : systemCategory === 'activity' ? (
                      m.text.trim().startsWith('🎬') ? (
                        <Film className="w-3 h-3 shrink-0" />
                      ) : m.text.trim().startsWith('🏆') || m.text.trim().startsWith('🐱') ? (
                        <Trophy className="w-3 h-3 shrink-0" />
                      ) : (
                        <Flame className="w-3 h-3 shrink-0" />
                      )
                    ) : systemCategory === 'invite' ? (
                      <UserPlus className="w-3 h-3 shrink-0" />
                    ) : systemCategory === 'mod' ? (
                      <Shield className="w-3 h-3 shrink-0" />
                    ) : (
                      <Bell className="w-3 h-3 shrink-0" />
                    );

                  return (
                    <div
                      key={m.id}
                      className={`w-full rounded-xl border px-2.5 py-1.5 text-[11.5px] font-medium leading-[1.48] flex items-center gap-2 backdrop-blur-sm shadow-[0_2px_10px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.08)] room-msg-enter ${
                        hasChatBefore ? 'mt-1.5' : ''
                      } ${hasChatAfter ? 'mb-1.5' : ''} ${sysTheme.container}`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${sysTheme.iconBox}`}
                      >
                        {sysIcon}
                      </span>
                      <span className="break-words min-w-0 flex-1">{m.text}</span>
                      {sysTime && (
                        <span className="text-[9.5px] font-semibold text-white/55 tabular-nums shrink-0">
                          {sysTime}
                        </span>
                      )}
                    </div>
                  );
                }

                const liveSender = memberByIdMap.get(m.senderId);
                const senderAvatar = liveSender?.avatarUrl || '';
                const senderRole =
                  m.senderId === room.ownerId
                    ? 'host'
                    : liveSender?.role === 'moderator'
                      ? 'moderator'
                      : null;

                if (m.type === 'gift') {
                  const gTheme = resolveGiftTheme(m.giftTheme);
                  const gVisual = resolveGiftVisual(m.giftName);
                  return (
                    <div
                      key={m.id}
                      style={{
                        background: gTheme.cardBgCss,
                        borderColor: gTheme.borderHex,
                      }}
                      className="relative self-start max-w-[95%] overflow-hidden rounded-2xl border px-2.5 py-1.5 text-[12px] leading-[1.45] animate-[giftChatCardIn_260ms_ease-out] shadow-[0_4px_14px_rgba(0,0,0,0.28)]"
                    >
                      <div
                        aria-hidden="true"
                        className="gift-sheen-bar opacity-30"
                        style={{
                          background: `linear-gradient(90deg, transparent 0%, ${gTheme.secondaryHex}28 50%, transparent 100%)`,
                        }}
                      />
                      <div className="relative flex items-center gap-2 min-w-0">
                        <span
                          className="w-7 h-7 rounded-xl border flex items-center justify-center text-[15px] leading-none shrink-0"
                          style={{
                            background: `linear-gradient(145deg, ${gTheme.primaryHex}34, rgba(0,0,0,0.48))`,
                            borderColor: gTheme.borderHex,
                          }}
                        >
                          {gVisual.emoji}
                        </span>

                        <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1 break-words">
                            {m.senderVipLevel > 0 ? (
                              <span className="inline-flex items-center gap-1 ml-1 align-middle">
                                <VipBadge level={m.senderVipLevel} size="xs" />
                                <VipUsername
                                  name={m.senderName}
                                  vipLevel={m.senderVipLevel}
                                  truncate={false}
                                  className="font-bold text-[12px]"
                                />
                              </span>
                            ) : (
                              <b
                                className="font-bold ml-1 text-[12px]"
                                style={{ color: gTheme.textHex }}
                              >
                                {m.senderName}
                              </b>
                            )}
                            <span style={{ color: gTheme.textHex }} className="opacity-95">
                              {m.text}
                            </span>
                          </div>

                          <span
                            className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums border"
                            style={{
                              color: gTheme.secondaryHex,
                              borderColor: `${gTheme.borderHex}`,
                              backgroundColor: 'rgba(0,0,0,0.28)',
                            }}
                          >
                            {formatNum(m.giftCoins)}
                          </span>
                        </div>
                      </div>

                      {m.giftMessage && (
                        <p
                          className="relative mt-1 mr-9 border-r-2 pr-2 text-[11px] font-semibold leading-snug break-words opacity-95"
                          style={{
                            borderColor: gTheme.secondaryHex,
                            color: gTheme.quoteHex,
                          }}
                        >
                          {m.giftMessage}
                        </p>
                      )}
                    </div>
                  );
                }

                // Group consecutive regular chat messages from the same sender within 2 minutes
                const sameSenderAsPrev = Boolean(
                  prev &&
                    prev.type === 'chat' &&
                    prev.senderId === m.senderId &&
                    Math.abs(tsMillis(m.createdAt) - tsMillis(prev.createdAt)) < 120000
                );
                const isMine = m.senderId === profile.id;
                const isSelected = selectedChatMsgId === m.id;
                const vipStyle = vipChatBubbleStyle(m.senderVipLevel);
                const replyMatch = m.text.match(/^↩\s*([^:\n]{1,40}):\s*(.+)$/s);

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setSelectedChatMsgId((cur) => (cur === m.id ? null : m.id))
                    }
                    style={
                      vipStyle
                        ? {
                            background: vipStyle.background,
                            border: vipStyle.border,
                            boxShadow: '0 2px 10px rgba(0,0,0,0.32)',
                          }
                        : undefined
                    }
                    className={`self-start max-w-[96%] text-right rounded-xl px-2.5 py-1.5 text-[12.8px] leading-[1.52] flex items-start gap-1.5 transition-colors cursor-pointer [text-shadow:0_1px_2px_rgba(0,0,0,0.5)] room-msg-enter ${
                      sameSenderAsPrev ? '-mt-0.5' : 'mt-0.5'
                    } ${
                      isSelected
                        ? 'bg-white/[0.14] ring-1 ring-white/[0.22]'
                        : vipStyle
                          ? 'opacity-95'
                          : isMine
                            ? 'bg-[#0D2B29]/44 hover:bg-[#0D2B29]/56 border-r-2 border-[#2DD4BF]/55'
                            : senderRole === 'host'
                              ? 'bg-[#1D170B]/44 hover:bg-[#1D170B]/56 border-r-2 border-[#F5B82E]/65'
                              : senderRole === 'moderator'
                                ? 'bg-[#0D1F21]/40 hover:bg-[#0D1F21]/52 border-r-2 border-[#5EEAD4]/48'
                                : 'bg-[#0B0A10]/36 hover:bg-[#0B0A10]/50'
                    }`}
                  >
                    {/* Tiny inline avatar (or subtle spacer when grouped) */}
                    {sameSenderAsPrev ? (
                      <span className="w-[19px] shrink-0" aria-hidden="true" />
                    ) : (
                      <span
                        className={`w-[19px] h-[19px] rounded-full shrink-0 overflow-hidden mt-[2px] flex items-center justify-center text-[9.5px] font-bold bg-[#23212D] text-[#F6E3A1] ring-1 ${
                          senderRole === 'host'
                            ? 'ring-[#F5B82E]/90'
                            : senderRole === 'moderator'
                              ? 'ring-[#2DD4BF]/85'
                              : m.senderVipLevel >= 7
                                ? 'ring-[#F6E3A1]/70'
                                : 'ring-white/[0.16]'
                        }`}
                      >
                        {senderAvatar ? (
                          <img
                            src={senderAvatar}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{m.senderName.charAt(0)}</span>
                        )}
                      </span>
                    )}

                    <span className="min-w-0 flex-1 break-words">
                      {!sameSenderAsPrev && (
                        <span className="inline-flex flex-wrap items-center gap-1 ml-1.5 align-middle">
                          {m.senderVipLevel > 0 ? (
                            <>
                              <VipBadge level={m.senderVipLevel} size="xs" />
                              <VipUsername
                                name={m.senderName}
                                vipLevel={m.senderVipLevel}
                                truncate={false}
                                className="font-bold text-[12.5px]"
                              />
                            </>
                          ) : (
                            <b
                              className={`text-[12.5px] font-bold ${
                                isMine ? 'text-[#7DF3E2]' : 'text-[#F6E3A1]'
                              }`}
                            >
                              {m.senderName}
                            </b>
                          )}
                          {senderRole === 'host' && (
                            <span className="text-[9px] font-extrabold text-[#F5B82E] bg-[#F5B82E]/18 rounded px-1 py-[1px] leading-none shrink-0">
                              المضيف
                            </span>
                          )}
                          {senderRole === 'moderator' && (
                            <span className="text-[9px] font-extrabold text-[#5EEAD4] bg-[#2DD4BF]/18 rounded px-1 py-[1px] leading-none shrink-0">
                              مشرف
                            </span>
                          )}
                          <span className="text-white/40 font-normal">:</span>
                        </span>
                      )}

                      {replyMatch ? (
                        <span className="block text-white/95 space-y-0.5">
                          <span className="flex items-center gap-1 border-r-2 border-[#2DD4BF]/60 pr-1.5 text-[11px] font-semibold text-[#7DF3E2]/90 leading-tight">
                            <CornerUpLeft className="w-2.5 h-2.5 shrink-0 opacity-85" />
                            <span className="truncate">رد على {replyMatch[1]}</span>
                          </span>
                          <span className="block leading-[1.48]">
                            {renderInlineMentions(replyMatch[2])}
                          </span>
                        </span>
                      ) : (
                        <span className="text-white/94">
                          {renderInlineMentions(m.text)}
                        </span>
                      )}
                    </span>
                  </button>
                );
              });
            })()}

            {bridgeMessages.map((bm) => (
              <div
                key={bm.id}
                className="self-start max-w-[92%] rounded-xl bg-[#0B0A10]/28 px-2.5 py-[3px] text-[13px] leading-[1.52] text-white/95 [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]"
              >
                <b className="text-[#F6E3A1] font-bold ml-1.5">{bm.who}:</b>
                <span>{bm.text}</span>
              </div>
            ))}

            <div ref={chatEndRef} />
            </div>

            {/* Floating "New Messages" / Jump-to-Bottom Pill */}
            {(isChatScrolledUp || unreadChatCount > 0) && (
              <button
                type="button"
                onClick={() => scrollChatToBottom('smooth')}
                aria-label="الانتقال إلى آخر الرسائل"
                className={`absolute bottom-2 left-1/2 -translate-x-1/2 z-20 h-8 px-3 rounded-full text-[11.5px] font-extrabold inline-flex items-center gap-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.55)] backdrop-blur-xl active:scale-95 transition-all cursor-pointer room-msg-enter ${
                  unreadChatCount > 0
                    ? 'bg-[linear-gradient(90deg,#FF6542,#FF8750)] text-white border border-white/25'
                    : 'bg-[#17171D]/92 text-white/90 border border-white/[0.15] hover:bg-[#22222B]'
                }`}
              >
                <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                {unreadChatCount > 0 ? (
                  <span className="tabular-nums">
                    {unreadChatCount === 1
                      ? 'رسالة جديدة'
                      : `${unreadChatCount} رسائل جديدة`}
                  </span>
                ) : (
                  <span>آخر الرسائل</span>
                )}
              </button>
            )}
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
                    {canBroadcastMedia && lkState.status === 'connected'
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

          {/* Quick Tap Shortcut Bar (Reply / Mention / Profile) for selected message */}
          {(() => {
            const activeMsg = selectedChatMsgId
              ? messages.find((item) => item.id === selectedChatMsgId && item.type === 'chat')
              : null;
            if (!activeMsg) return null;
            const liveTarget = memberByIdMap.get(activeMsg.senderId);
            return (
              <div className="mx-2.5 mb-1.5 rounded-full bg-[#15141D]/92 border border-white/[0.12] px-2 py-1 flex items-center justify-between gap-1.5 shrink-0 shadow-[0_6px_18px_rgba(0,0,0,0.4)]">
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      const cleanSnippet = activeMsg.text
                        .replace(/^↩\s*[^:\n]{1,40}:\s*/s, '')
                        .slice(0, 42);
                      setReplyTarget({
                        id: activeMsg.id,
                        senderId: activeMsg.senderId,
                        senderName: activeMsg.senderName,
                        snippet: cleanSnippet,
                      });
                      setSelectedChatMsgId(null);
                      window.setTimeout(() => chatInputRef.current?.focus(), 40);
                    }}
                    className="min-h-[30px] px-2.5 rounded-full bg-[#2DD4BF]/18 hover:bg-[#2DD4BF]/28 text-[#5EEAD4] text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <CornerUpLeft className="w-3 h-3" />
                    <span>رد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const mentionToken = `@${activeMsg.senderName} `;
                      setChatInput((prev) =>
                        prev.includes(`@${activeMsg.senderName}`)
                          ? prev
                          : `${prev ? `${prev.trimEnd()} ` : ''}${mentionToken}`
                      );
                      setSelectedChatMsgId(null);
                      window.setTimeout(() => chatInputRef.current?.focus(), 40);
                    }}
                    className="min-h-[30px] px-2.5 rounded-full bg-[#F5B82E]/16 hover:bg-[#F5B82E]/28 text-[#F6E3A1] text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <AtSign className="w-3 h-3" />
                    <span>منشن</span>
                  </button>
                  {liveTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMember(liveTarget);
                        setSelectedChatMsgId(null);
                      }}
                      className="min-h-[30px] px-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/90 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                    >
                      <User className="w-3 h-3" />
                      <span>الملف</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {(() => {
                    const ms = tsMillis(activeMsg.createdAt);
                    if (!ms) return null;
                    const t = new Date(ms).toLocaleTimeString('ar-SA', {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <span className="text-[10.5px] font-semibold text-white/45 tabular-nums pl-1">
                        {t}
                      </span>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setSelectedChatMsgId(null)}
                    aria-label="إغلاق الخيارات"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-white/60 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Active Reply Preview Chip */}
          {replyTarget && (
            <div className="mx-2.5 mb-1.5 rounded-xl bg-[#0E1E1D]/92 border border-[#2DD4BF]/25 border-r-2 border-r-[#2DD4BF]/75 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0 backdrop-blur-md">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 text-[11.5px]">
                <CornerUpLeft className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                <span className="font-bold text-[#5EEAD4] shrink-0">
                  رد على {replyTarget.senderName}:
                </span>
                <span className="text-white/75 truncate">{replyTarget.snippet}</span>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="إلغاء الرد"
                className="w-6 h-6 rounded-full flex items-center justify-center text-white/60 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Bottom Eye-Comfort Matte Obsidian Dock Toolbar */}
          <footer className="relative z-20 shrink-0 flex items-center gap-1 border-t border-white/[0.08] bg-[#09090D]/95 backdrop-blur-2xl shadow-[0_-8px_24px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.05)] px-2 sm:px-2.5 pt-2 pb-[max(0.625rem,calc(0.5rem+env(safe-area-inset-bottom)))]">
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
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-all ${
                speakerMuted
                  ? 'bg-white/[0.04] text-[#7E7E8A] hover:text-white/85'
                  : 'text-white/85 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              {speakerMuted ? <VolumeX className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" /> : <Volume2 className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />}
            </button>

            {/* 2. Mic toggle (#mic) */}
            <button
              type="button"
              id="mic"
              onClick={() => void handleToggleMic()}
              aria-label="المايك"
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-all ${
                isUnmutedOnSeat
                  ? 'bg-[#35D39A]/20 text-[#35D39A] ring-1 ring-[#35D39A]/35 shadow-[0_0_14px_rgba(53,211,154,0.28)]'
                  : 'text-white/85 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              {isUnmutedOnSeat ? <Mic className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" /> : <MicOff className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />}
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
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-all ${
                emojiTrayOpen
                  ? 'bg-[#FF8750]/16 text-[#FF9B6B] ring-1 ring-[#FF8750]/35'
                  : 'text-white/85 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <Smile className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
            </button>

            {/* 4. Soft Obsidian Pill Input "قل شيئاً…" (#msg) */}
            <form
              onSubmit={handleSendChat}
              className={`flex-1 min-w-[116px] h-[38px] rounded-full bg-white/[0.08] border border-white/[0.12] focus-within:bg-white/[0.12] focus-within:border-[#2DD4BF]/50 px-3 flex items-center gap-1.5 transition-all ${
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
                onFocus={() => {
                  setIsChatFocused(true);
                  if (isChatNearBottomRef.current) {
                    window.setTimeout(() => {
                      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                    }, 120);
                  }
                }}
                onBlur={() => {
                  window.setTimeout(() => setIsChatFocused(false), 120);
                }}
                placeholder={
                  !canSendChat
                    ? chatPerm === 'moderators'
                      ? 'الدردشة للمشرفين فقط'
                      : 'الدردشة للأعضاء على المقاعد'
                    : 'قل شيئاً…'
                }
                aria-label="رسالة"
                className="flex-1 min-w-0 bg-transparent text-[12.5px] sm:text-[13px] text-white placeholder:text-[#8E8E95] outline-none disabled:cursor-not-allowed"
              />
              {canSendChat && chatInput.trim().length > 0 && (
                <button
                  type="submit"
                  disabled={sendingChat}
                  aria-label="إرسال"
                  className="text-[#FF8750] hover:text-white shrink-0 cursor-pointer"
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
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-white/90 hover:text-white shrink-0 cursor-pointer active:scale-90 transition-all"
            >
              <LayoutGrid className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
              {(claimableBags.length > 0 || (isModerator && handRaisedMembers.length > 0)) && (
                <span className="w-2 h-2 rounded-full bg-[#FF6542] absolute top-1 right-1" />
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
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[#F0516B] hover:text-[#FF6B85] shrink-0 cursor-pointer active:scale-90 transition-all"
            >
              <Gift className="w-[19px] h-[19px] sm:w-[20px] sm:h-[20px]" />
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
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-white/90 hover:text-white shrink-0 cursor-pointer active:scale-90 transition-all"
            >
              <MessageCircle className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
              {myMember?.seatNumber === null && myMember?.handRaised && (
                <span className="w-2 h-2 rounded-full bg-[#FF6542] absolute top-1 right-1" />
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
              icon={<Pin className="w-4 h-4 text-[#F6E3A1]" />}
              label="تثبيت رسالة والترحيب التلقائي"
              hint="تثبيت رسالة مهمة أعلى الشات أو تفعيل الترحيب التلقائي"
              onClick={() => {
                setRoomExitSheetOpen(false);
                setPinDraft(activePinnedMessage?.text || '');
                setPinModalOpen(true);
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
            icon={
              hideSystemMessages ? (
                <BellOff className="w-4 h-4 text-[#9C98A8]" />
              ) : (
                <Bell className="w-4 h-4 text-[#5EEAD4]" />
              )
            }
            label={hideSystemMessages ? 'إظهار رسائل النظام' : 'إخفاء رسائل النظام'}
            hint={
              hideSystemMessages
                ? 'حالياً عرض الكل مصفّى من إشعارات الدخول والنرد والحظ'
                : 'حالياً تظهر كافة إشعارات النظام داخل الدردشة'
            }
            onClick={() => {
              toggleHideSystemMessages();
              setRoomExitSheetOpen(false);
            }}
          />
          <ActionSheetOption
            icon={<RefreshCw className={`w-4 h-4 text-[#2DD4BF] ${resyncingRoom ? 'animate-spin' : ''}`} />}
            disabled={resyncingRoom}
            label={resyncingRoom ? 'جاري إعادة المزامنة...' : 'إعادة مزامنة الغرفة والمقاعد'}
            hint="تحديث بيانات الغرفة والمقاعد وحالة الصوت فوراً"
            onClick={() => {
              setRoomExitSheetOpen(false);
              void handleResyncRoomAndSeats({ silent: false });
            }}
          />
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
        canManageMedia={canManageMedia}
        videoMode={videoMode}
        seatsLockedAll={seatsLockedAll}
        canLockSeats={canLockSeats}
        canClearChat={canClearChat}
        handRaisedCount={handRaisedMembers.length}
        claimableBagsCount={claimableBags.length}
        claimingBag={Boolean(claimingBagId)}
        musicPlaying={Boolean(musicPlaying || remoteNowPlaying?.playing || liveState?.musicPlaying)}
        timerActive={timerSecondsLeft !== null}
        onOpenRaisedHands={() => {
          setListenersFilter('raised');
          setListenersOpen(true);
        }}
        onClaimNextBag={async () => {
          const bag = claimableBags[0];
          if (!bag) {
            setLuckyBagModalOpen(true);
            return;
          }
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
        onToggleLockAllSeats={handleToggleLockAllSeats}
        onClearChat={async () => {
          await clearRoomMessages(room.id, profile.displayName);
          showToast('تم مسح المحادثة للجميع.', 'success');
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAmbience={openAmbiencePanel}
        onResyncRoom={() => handleResyncRoomAndSeats({ silent: false })}
        resyncingRoom={resyncingRoom}
        onLeaveRoom={() => void handleLeaveRoom()}
      />

      <RoomAmbiencePanel
        open={ambienceOpen}
        onClose={() => setAmbienceOpen(false)}
        draft={ambienceDraft}
        syncedConfig={syncedAmbience}
        hasLocalOverride={Boolean(ambienceLocalOverride)}
        canSyncRoom={canManageMedia}
        scope={ambienceScope}
        isSaving={ambienceSaving}
        onScopeChange={handleAmbienceScopeChange}
        onChangeDraft={handleAmbienceDraftChange}
        onApply={handleApplyRoomAmbience}
        onReset={handleResetAmbience}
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
          if (livekitRef.current?.prepareMusicBroadcast(audioRef.current)) {
            musicBusAttachedRef.current = true;
          }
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
          if (livekitRef.current?.prepareMusicBroadcast(audioRef.current)) {
            musicBusAttachedRef.current = true;
          }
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
          if (livekitRef.current?.prepareMusicBroadcast(audioRef.current)) {
            musicBusAttachedRef.current = true;
          }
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
          if (livekitRef.current?.prepareMusicBroadcast(audioRef.current)) {
            musicBusAttachedRef.current = true;
          }
          const idx = currentTrack ? localTracks.findIndex((t) => t.id === currentTrack.id) : 0;
          const prevIdx = (idx - 1 + localTracks.length) % localTracks.length;
          setCurrentTrack(localTracks[prevIdx]);
          setMusicProgress(0);
          setMusicPlaying(true);
        }}
        onNext={() => {
          if (localTracks.length === 0) return;
          if (livekitRef.current?.prepareMusicBroadcast(audioRef.current)) {
            musicBusAttachedRef.current = true;
          }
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
          if (canSyncMusic && (musicPlaying || liveStateRef.current?.updatedBy === profile.id)) {
            void syncRoomLiveState(room.id, profile.id, {
              musicPositionMs: Math.max(0, Math.round(val * 1000)),
              musicVolume: Math.max(0, Math.min(100, Math.round(musicVolumeRef.current))),
            }).catch(() => {});
          }
        }}
        onChangeVolume={(val) => {
          const clamped = Math.max(0, Math.min(100, Math.round(val)));
          setMusicVolume(clamped);
          if (
            canSyncMusic &&
            (musicPlaying || isModerator || liveStateRef.current?.updatedBy === profile.id)
          ) {
            if (musicVolumeSyncTimerRef.current) {
              window.clearTimeout(musicVolumeSyncTimerRef.current);
            }
            musicVolumeSyncTimerRef.current = window.setTimeout(() => {
              musicVolumeSyncTimerRef.current = null;
              const curPosMs = Math.max(0, Math.round((audioRef.current?.currentTime || 0) * 1000));
              const patch: Partial<Omit<RoomLiveState, 'roomId' | 'updatedBy' | 'updatedAt'>> = {
                musicVolume: clamped,
              };
              if (musicPlayingRef.current) {
                patch.musicPositionMs = curPosMs;
              }
              void syncRoomLiveState(room.id, profile.id, patch).catch(() => {});
            }, 220);
          }
        }}
        broadcastState={{
          canBroadcast: canBroadcastMedia,
          lkStatus: lkState.status,
          mediaBroadcastActive: lkState.mediaBroadcastActive,
        }}
        syncedState={
          liveState?.musicPlaying
            ? {
                active: true,
                title: liveState.musicTitle || remoteNowPlaying?.title || '',
                djName: liveState.musicDjName || remoteNowPlaying?.senderName || '',
                positionSec: syncedMusicSec,
                volume:
                  typeof liveState.musicVolume === 'number'
                    ? liveState.musicVolume
                    : Math.round(musicVolume),
              }
            : undefined
        }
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
        videoMode={videoMode}
        closingVideo={closingVideo}
        onCloseVideoMode={handleCloseVideoMode}
        onSelectVideo={async (vid: RoomVideoItem) => {
          lastLocalVideoSyncAtRef.current = Date.now();
          await syncRoomLiveState(room.id, profile.id, {
            videoMode: true,
            videoTitle: vid.title,
            videoSource: vid.source,
            videoKind: vid.kind,
            videoPlaying: true,
            videoPositionMs: 0,
            videoVolume: Math.round(videoVolumeRef.current),
            videoHostName: profile.displayName.slice(0, 40),
          });
          showToast(`تم تشغيل ومزامنة: ${vid.title}`, 'success');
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
            placeholder="سؤال التصويت (مثال: نفتح المايك للجميع الآن؟)"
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
        title={`المستمعون غير على المايك (${listeners.length})`}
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

          {myQueuePosition !== null && (
            <div className="rounded-2xl bg-[#F5B82E]/12 border border-[#F5B82E]/35 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#FDE68A]">
                <Hand className="w-4 h-4 shrink-0" />
                <span>
                  دورك في قائمة انتظار المايك:{' '}
                  <strong className="tabular-nums text-white">#{myQueuePosition}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await setHandRaised(room.id, profile.id, false);
                  showToast('تم إنزال اليد وإلغاء الطلب.', 'gold');
                }}
                className="text-[11px] font-bold text-[#F6E3A1] hover:text-white cursor-pointer"
              >
                إلغاء الطلب
              </button>
            </div>
          )}

          {handRaisedMembers.length > 0 && (
            <SegmentedTabs
              fullWidth
              value={listenersFilter}
              onChange={setListenersFilter}
              options={[
                { id: 'all', label: 'الكل', badge: listeners.length },
                { id: 'raised', label: 'يطلبون المايك', badge: handRaisedMembers.length },
              ]}
            />
          )}

          {listenersFilter === 'raised' && isModerator && handRaisedMembers.length > 0 && firstOpenSeatIdx !== null && (
            <button
              type="button"
              onClick={async () => {
                const nextUp = handRaisedMembers[0];
                await sendRoomMessage({
                  roomId: room.id,
                  profile,
                  type: 'system',
                  giftName: 'seat_invite',
                  giftCoins: firstOpenSeatIdx + 1,
                  recipientName: nextUp.displayName,
                  text: `📢 دعوة إلى ${nextUp.displayName} للجلوس على المقعد ${firstOpenSeatIdx + 1}`,
                });
                setListenersOpen(false);
                showToast(`تمت دعوة التالي في الدور: ${nextUp.displayName} للمقعد ${firstOpenSeatIdx + 1}`, 'success');
              }}
              className="w-full min-h-[42px] px-4 rounded-xl lux-teal-gradient text-black text-xs font-black inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>
                دعوة التالي في الدور (#1 {handRaisedMembers[0].displayName}) للمقعد {firstOpenSeatIdx + 1}
              </span>
            </button>
          )}

          <div className="space-y-2.5">
            {shownListeners.map((m) => {
              const canActOnRow = isModerator && m.userId !== profile.id && m.role !== 'host';
              const queueIdx = m.handRaised
                ? handRaisedMembers.findIndex((h) => h.userId === m.userId)
                : -1;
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
                    {queueIdx >= 0 && listenersFilter === 'raised' && (
                      <span
                        className={`w-7 h-7 rounded-lg text-[11px] font-black tabular-nums flex items-center justify-center shrink-0 ${
                          queueIdx === 0
                            ? 'bg-[#D4AF37] text-black'
                            : 'bg-white/[0.08] text-[#F6E3A1]'
                        }`}
                      >
                        #{queueIdx + 1}
                      </span>
                    )}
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
                      <span className="text-xs text-[#9A9AA6] inline-flex items-center gap-1.5 flex-wrap">
                        <span>
                          {m.seatNumber !== null ? `على مقعد ${m.seatNumber + 1}` : 'مستمع'}
                          {m.mutedByModerator ? ' · مكتوم' : ''}
                        </span>
                        {queueIdx >= 0 && (
                          <span className="inline-flex items-center gap-1 text-[#F5B82E] font-bold tabular-nums">
                            <span>·</span>
                            <Clock className="w-3 h-3" />
                            <span>{formatQueueWait(m)}</span>
                          </span>
                        )}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.handRaised && isModerator && firstOpenSeatIdx !== null ? (
                      <>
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
                        <button
                          type="button"
                          onClick={async () => {
                            await setHandRaised(room.id, m.userId, false);
                            showToast(`تم إنزال يد ${m.displayName}`, 'gold');
                          }}
                          aria-label="إنزال اليد"
                          title="إنزال اليد"
                          className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#9C98A8] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : m.handRaised && isModerator ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await setHandRaised(room.id, m.userId, false);
                          showToast(`تم إنزال يد ${m.displayName}`, 'gold');
                        }}
                        title="إنزال اليد"
                        className="px-2 py-1 rounded-full bg-[#F5B82E]/20 text-[#F5B82E] hover:bg-[#F5B82E]/30 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Hand className="w-3 h-3" />
                        <span>إنزال</span>
                      </button>
                    ) : (
                      m.handRaised && (
                        <span className="px-2 py-1 rounded-full bg-[#F5B82E]/20 text-[#F5B82E] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 tabular-nums">
                          <Hand className="w-3 h-3" />
                          {queueIdx >= 0 ? `#${queueIdx + 1}` : 'يطلب مايك'}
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

      {/* Pinned Message & Auto-Welcome Sheet */}
      <BottomSheetModal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="تثبيت رسالة والترحيب التلقائي"
        subtitle="إدارة الرسالة المثبتة أعلى الشات ورسالة استقبال الأعضاء الجدد"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setPinModalOpen(false)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-5">
          {/* Pinned Message Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-[#F6E3A1] inline-flex items-center gap-1.5">
                <Pin className="w-3.5 h-3.5" />
                الرسالة المثبتة أعلى الدردشة
              </span>
              {activePinnedMessage && (
                <button
                  type="button"
                  onClick={() => void handleClearPinnedMessage()}
                  className="text-[11px] font-bold text-[#FB7185] hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <PinOff className="w-3 h-3" />
                  إلغاء التثبيت
                </button>
              )}
            </div>

            <textarea
              rows={2}
              maxLength={260}
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value)}
              placeholder="اكتب رسالة مهمة تظهر مثبتة أعلى شات الغرفة للجميع..."
              className="w-full rounded-2xl bg-[#1C1C23] border border-white/10 focus:border-[#D4AF37]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-[#7A7A88] outline-none resize-none"
            />

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                'قوانين الغرفة: الاحترام للجميع والبعد عن الإساءة 🤍',
                'بعد قليل تحدي PK حماس — استعدوا! 🔥',
                'اضغط أي مقعد فارغ وشاركنا الحديث 🎙️',
              ].map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => setPinDraft(tpl)}
                  className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[#D7D4E0] cursor-pointer"
                >
                  {tpl.slice(0, 26)}...
                </button>
              ))}
            </div>

            <GoldButton
              size="md"
              className="w-full"
              disabled={pinSaving || !pinDraft.trim()}
              onClick={() => void handlePinRoomMessage(pinDraft)}
            >
              <Pin className="w-4 h-4" />
              <span>{pinSaving ? 'جاري التثبيت...' : 'تثبيت الرسالة للجميع'}</span>
            </GoldButton>
          </div>

          <div className="h-px bg-white/[0.08]" />

          {/* Auto-Welcome Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black text-white">الترحيب التلقائي بالأعضاء الجدد</p>
                <p className="text-[11px] text-[#9A9AA6]">
                  يُرسل تلقائياً في الدردشة عند دخول عضو جديد (استخدم {'{name}'} للاسم)
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoWelcomeEnabled}
                onClick={() => setAutoWelcomeEnabled((v) => !v)}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                  autoWelcomeEnabled ? 'bg-[#35D39A]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    autoWelcomeEnabled ? 'right-6' : 'right-1'
                  }`}
                />
              </button>
            </div>

            {autoWelcomeEnabled && (
              <input
                type="text"
                maxLength={160}
                value={autoWelcomeTemplate}
                onChange={(e) => setAutoWelcomeTemplate(e.target.value)}
                placeholder="يا هلا ومرحباً {name}، نوّرت الغرفة ✨"
                className="w-full min-h-[44px] rounded-2xl bg-[#1C1C23] border border-white/10 focus:border-[#35D39A]/60 px-3.5 text-sm text-white placeholder:text-[#7A7A88] outline-none"
              />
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
        seatsLockedAll={activeSeatIndices.every((idx) => (room.lockedSeats || []).includes(idx))}
        canMuteAll={canMuteMembers}
        canLockAllSeats={canLockSeats}
        canClearStage={canKickBan}
        onMuteAllSeats={async () => {
          try {
            if (globalMutedSeats.length > 0) {
              await syncRoomLiveState(room.id, profile.id, { mutedSeats: [] });
              showToast('تم فك كتم جميع المقاعد.', 'success');
            } else {
              const hostSeat = members.find(
                (m) => m.seatNumber !== null && (m.userId === room.ownerId || m.role === 'host')
              )?.seatNumber;
              const nextMuted = activeSeatIndices.filter((idx) => idx !== hostSeat);
              await syncRoomLiveState(room.id, profile.id, { mutedSeats: nextMuted });
              showToast('تم كتم جميع مايكات المقاعد (عدا المضيف).', 'success');
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر تحديث حالة الكتم.';
            showToast(msg, 'error');
          }
        }}
        onClearStage={async () => {
          const targets = members.filter(
            (m) =>
              m.seatNumber !== null &&
              m.userId !== room.ownerId &&
              m.role !== 'host' &&
              (isOwner || m.role !== 'moderator')
          );
          if (targets.length === 0) {
            showToast('لا يوجد أعضاء قابلون للإنزال حالياً.', 'gold');
            return;
          }
          const results = await Promise.allSettled(
            targets.map((m) =>
              moderateMember({
                roomId: room.id,
                targetUserId: m.userId,
                targetCurrentRole: m.role,
                targetSeatNumber: m.seatNumber,
                action: 'remove_from_seat',
                actorName: profile.displayName,
                targetDisplayName: m.displayName,
              })
            )
          );
          const okCount = results.filter((r) => r.status === 'fulfilled').length;
          if (okCount > 0) {
            showToast(`تم إنزال ${okCount} من المقاعد بنجاح.`, 'success');
          } else {
            showToast('تعذر إنزال المتحدثين من المقاعد.', 'error');
          }
        }}
        onToggleLockAllSeats={async () => {
          try {
            const allLocked = activeSeatIndices.every((idx) =>
              (room.lockedSeats || []).includes(idx)
            );
            const nextLocked = allLocked ? [] : activeSeatIndices;
            await setRoomLockedSeats(room.id, nextLocked, profile.displayName);
            showToast(allLocked ? 'تم فتح جميع المقاعد.' : 'تم قفل جميع المقاعد.', 'success');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر تحديث قفل المقاعد.';
            showToast(msg, 'error');
          }
        }}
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
    </div>
  );
};
