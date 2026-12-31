import {
  AudioPresets,
  ConnectionState,
  DisconnectReason,
  LocalAudioTrack,
  LoggerNames,
  Participant,
  RemoteTrack,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
  createLocalAudioTrack,
  getLogger,
} from 'livekit-client';
import { SoundboardFxId, renderSoundboardEffectToNodes } from './roomSoundboard';

let signalLoggingConfigured = false;

function configureLiveKitSignalLogging() {
  if (signalLoggingConfigured) return;
  signalLoggingConfigured = true;
  const downgradeLogger = (loggerName: LoggerNames, patterns: string[]) => {
    try {
      const logger = getLogger(loggerName);
      const originalFactory = logger.methodFactory;
      logger.methodFactory = (methodName, configLevel, name) => {
        const rawMethod = originalFactory(methodName, configLevel, name);
        if (methodName !== 'error') return rawMethod;
        const warnMethod = originalFactory('warn', configLevel, name);
        return (...args: unknown[]) => {
          const text = typeof args[0] === 'string' ? args[0] : '';
          if (patterns.some((p) => text.includes(p))) {
            warnMethod(...args);
            return;
          }
          rawMethod(...args);
        };
      };
      logger.setLevel(logger.getLevel());
    } catch {
      // Ignore logger setup failures
    }
  };

  downgradeLogger(LoggerNames.Signal, [
    'error reading from signal stream',
    'websocket error',
    'error sending signal message',
    'cannot send signal request before connected',
    'Received leave request while trying to (re)connect',
  ]);
  downgradeLogger(LoggerNames.Engine, [
    'missing track resolver for',
    'Received leave request while trying to (re)connect',
  ]);
  downgradeLogger(LoggerNames.Room, ['leaving the room after a full reconnect']);
}

configureLiveKitSignalLogging();

export type LiveKitVoiceStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unconfigured'
  | 'error';

export interface LiveKitVoiceState {
  status: LiveKitVoiceStatus;
  errorMessage: string | null;
  remoteAudioCount: number;
  activeSpeakerIds: string[];
  micPublished: boolean;
  mediaBroadcastActive: boolean;
  remoteMediaActive: boolean;
  audioPlaybackBlocked: boolean;
}

export type RoomStageActivityPayload =
  | {
      kind: 'dice';
      actorId: string;
      actorName: string;
      value: number;
      nonce: number;
    }
  | {
      kind: 'lucky_num';
      actorId: string;
      actorName: string;
      value: number;
      nonce: number;
    }
  | {
      kind: 'draw';
      actorId: string;
      actorName: string;
      winnerName: string;
      candidates: string[];
      nonce: number;
    }
  | {
      kind: 'challenge';
      actorId: string;
      actorName: string;
      targetName: string;
      mode: 'truth' | 'dare';
      prompt: string;
      nonce: number;
    };

export type RoomLiveEvent =
  | {
      type: 'floating_reaction';
      id: string;
      emoji: string;
      senderId: string;
      senderName: string;
      count?: number;
    }
  | {
      type: 'seat_reaction';
      seatIdx: number;
      emoji: string;
      senderId: string;
      nonce: number;
    }
  | {
      type: 'stage_activity';
      activity: RoomStageActivityPayload;
    }
  | {
      type: 'pk_burst';
      team: 'A' | 'B';
      points: number;
      senderName: string;
      nonce: number;
    }
  | {
      type: 'music_now_playing';
      senderId: string;
      senderName: string;
      title: string;
      playing: boolean;
    };

interface TokenApiResponse {
  configured?: boolean;
  url?: string;
  token?: string;
  error?: string;
}

export class LiveKitVoiceController {
  private room: Room | null = null;
  private audioElements = new Map<
    string,
    { participantId: string; trackName: string; el: HTMLAudioElement }
  >();
  private speakerMuted = false;
  private musicMutedByListener = false;
  private mutedUserIds = new Set<string>();
  private currentRoomId: string | null = null;
  private currentCanPublish = false;
  private desiredMicEnabled = false;
  private disposed = false;
  private connectInFlight: Promise<void> | null = null;
  private connectSeq = 0;
  private reconnectTimer: number | null = null;
  private autoReconnectAttempts = 0;
  private trackOpQueue: Promise<void> = Promise.resolve();
  private lastConnectParams: {
    roomId: string;
    displayName: string;
    canPublish: boolean;
    getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  } | null = null;
  private onStateChange: (state: LiveKitVoiceState) => void;
  private onDataEvent?: (event: RoomLiveEvent) => void;
  private onParticipantJoined?: () => void;
  private textEncoder = new TextEncoder();
  private textDecoder = new TextDecoder();

  // Shared Room Audio Broadcast Bus (Music + Soundboard FX -> LiveKit)
  private busCtx: AudioContext | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private musicLocalGain: GainNode | null = null;
  private musicPublishGain: GainNode | null = null;
  private attachedAudioEl: HTMLAudioElement | null = null;
  private musicSourceNode: MediaElementAudioSourceNode | null = null;
  private publishedMediaTrack: LocalAudioTrack | null = null;
  private mediaPublishIdleTimer: number | null = null;
  private musicPlayingNow = false;

  private state: LiveKitVoiceState = {
    status: 'idle',
    errorMessage: null,
    remoteAudioCount: 0,
    activeSpeakerIds: [],
    micPublished: false,
    mediaBroadcastActive: false,
    remoteMediaActive: false,
    audioPlaybackBlocked: false,
  };

  constructor(
    onStateChange: (state: LiveKitVoiceState) => void,
    onDataEvent?: (event: RoomLiveEvent) => void,
    onParticipantJoined?: () => void
  ) {
    this.onStateChange = onStateChange;
    this.onDataEvent = onDataEvent;
    this.onParticipantJoined = onParticipantJoined;
  }

  setOnDataEvent(cb?: (event: RoomLiveEvent) => void) {
    this.onDataEvent = cb;
  }

  setOnParticipantJoined(cb?: () => void) {
    this.onParticipantJoined = cb;
  }

  async publishRoomEvent(event: RoomLiveEvent): Promise<boolean> {
    if (!this.room || this.room.state !== ConnectionState.Connected) {
      return false;
    }
    try {
      const bytes = this.textEncoder.encode(JSON.stringify(event));
      await this.room.localParticipant.publishData(bytes, {
        reliable: true,
        topic: 'fff_room_event',
      });
      return true;
    } catch {
      return false;
    }
  }

  private emit(patch: Partial<LiveKitVoiceState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.onStateChange(this.state);
  }

  private applyAudioMutes() {
    this.audioElements.forEach(({ participantId, trackName, el }) => {
      const isRoomMedia = trackName === 'room_media';
      el.muted =
        this.speakerMuted ||
        (isRoomMedia ? this.musicMutedByListener : this.mutedUserIds.has(participantId));
    });
  }

  private updateRemoteAudioCount() {
    let remoteMediaActive = false;
    this.audioElements.forEach(({ trackName }) => {
      if (trackName === 'room_media') remoteMediaActive = true;
    });
    this.emit({ remoteAudioCount: this.audioElements.size, remoteMediaActive });
  }

  private attachAudioTrack(
    track: RemoteTrack,
    publication: RemoteTrackPublication,
    participant: Participant
  ) {
    if (track.kind !== Track.Kind.Audio) return;
    const key = `${participant.identity}:${publication.trackSid}`;
    if (this.audioElements.has(key)) return;

    const trackName = publication.trackName || '';
    const isRoomMedia = trackName === 'room_media';
    const el = track.attach() as HTMLAudioElement;
    el.autoplay = true;
    el.setAttribute('playsinline', 'true');
    el.muted =
      this.speakerMuted ||
      (isRoomMedia ? this.musicMutedByListener : this.mutedUserIds.has(participant.identity));
    el.style.display = 'none';
    document.body.appendChild(el);

    this.audioElements.set(key, { participantId: participant.identity, trackName, el });
    this.updateRemoteAudioCount();
    void el.play().catch(() => {
      if (!el.muted && !this.disposed) {
        this.emit({ audioPlaybackBlocked: true });
      }
    });
  }

  private detachAudioTrack(
    track: RemoteTrack,
    publication: RemoteTrackPublication,
    participant: Participant
  ) {
    const key = `${participant.identity}:${publication.trackSid}`;
    const entry = this.audioElements.get(key);
    if (entry) {
      try {
        track.detach(entry.el);
      } catch {
        // Ignore detach errors
      }
      entry.el.remove();
      this.audioElements.delete(key);
      this.updateRemoteAudioCount();
    }
  }

  private clearAllAudioElements() {
    this.audioElements.forEach(({ el }) => {
      el.pause();
      el.remove();
    });
    this.audioElements.clear();
  }

  private ensureAudioBus(): AudioContext | null {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!this.busCtx) {
        const ctx = new Ctx();
        this.busCtx = ctx;
        this.mediaDest = ctx.createMediaStreamDestination();
        this.musicLocalGain = ctx.createGain();
        this.musicPublishGain = ctx.createGain();
        this.musicLocalGain.connect(ctx.destination);
        this.musicPublishGain.connect(this.mediaDest);
      }
      if (this.busCtx.state === 'suspended') {
        void this.busCtx.resume();
      }
      return this.busCtx;
    } catch {
      return null;
    }
  }

  private enqueueTrackOp<T>(task: () => Promise<T>): Promise<T> {
    const queued = this.trackOpQueue.then(task, task);
    this.trackOpQueue = queued.then(
      () => undefined,
      () => undefined
    );
    return queued;
  }

  private async ensureMediaTrackPublished(): Promise<boolean> {
    return this.enqueueTrackOp(async () => {
      if (
        this.disposed ||
        !this.room ||
        this.room.state !== ConnectionState.Connected ||
        !this.currentCanPublish
      ) {
        return false;
      }
      if (this.publishedMediaTrack) return true;

      // Avoid double-publishing if LiveKit already has an active room_media publication
      const existingMediaPub = Array.from(
        this.room.localParticipant.audioTrackPublications.values()
      ).find((pub) => pub.trackName === 'room_media' && pub.track);
      if (existingMediaPub?.track) {
        this.publishedMediaTrack = existingMediaPub.track as LocalAudioTrack;
        this.emit({ mediaBroadcastActive: true });
        return true;
      }

      const ctx = this.ensureAudioBus();
      const rawTrack = this.mediaDest?.stream.getAudioTracks()[0];
      if (!ctx || !rawTrack || rawTrack.readyState !== 'live') return false;

      const activeRoom = this.room;
      try {
        const localAudio = new LocalAudioTrack(rawTrack, undefined, false);
        await activeRoom.localParticipant.publishTrack(localAudio, {
          name: 'room_media',
          source: Track.Source.ScreenShareAudio,
          audioPreset: AudioPresets.musicHighQualityStereo,
          dtx: false,
          forceStereo: true,
        });
        if (this.disposed || this.room !== activeRoom) {
          return false;
        }
        this.publishedMediaTrack = localAudio;
        this.emit({ mediaBroadcastActive: true });
        return true;
      } catch {
        return false;
      }
    });
  }

  private async unpublishMediaTrack(): Promise<void> {
    if (this.mediaPublishIdleTimer !== null) {
      window.clearTimeout(this.mediaPublishIdleTimer);
      this.mediaPublishIdleTimer = null;
    }
    return this.enqueueTrackOp(async () => {
      const track = this.publishedMediaTrack;
      this.publishedMediaTrack = null;
      if (track && this.room && this.room.state === ConnectionState.Connected) {
        try {
          await this.room.localParticipant.unpublishTrack(track, false);
        } catch {
          // Ignore unpublish errors
        }
      }
      this.emit({ mediaBroadcastActive: false });
    });
  }

  private scheduleMediaUnpublishIfIdle() {
    if (this.mediaPublishIdleTimer !== null) {
      window.clearTimeout(this.mediaPublishIdleTimer);
    }
    this.mediaPublishIdleTimer = window.setTimeout(() => {
      this.mediaPublishIdleTimer = null;
      if (!this.musicPlayingNow) {
        void this.unpublishMediaTrack();
      }
    }, 10000);
  }

  attachMusicElement(audioEl: HTMLAudioElement): boolean {
    if (this.attachedAudioEl === audioEl) {
      this.ensureAudioBus();
      return true;
    }
    const ctx = this.ensureAudioBus();
    if (!ctx || !this.musicLocalGain || !this.musicPublishGain) return false;
    try {
      const source = ctx.createMediaElementSource(audioEl);
      source.connect(this.musicLocalGain);
      source.connect(this.musicPublishGain);
      audioEl.volume = 1;
      audioEl.muted = false;
      this.attachedAudioEl = audioEl;
      this.musicSourceNode = source;
      return true;
    } catch {
      return false;
    }
  }

  prepareMusicBroadcast(audioEl?: HTMLAudioElement | null): boolean {
    const ctx = this.ensureAudioBus();
    if (!ctx) return false;
    if (audioEl) {
      return this.attachMusicElement(audioEl);
    }
    return true;
  }

  async unlockAudio(): Promise<void> {
    this.ensureAudioBus();
    if (this.room && this.room.state === ConnectionState.Connected) {
      try {
        await this.room.startAudio();
      } catch {
        // Ignore if still blocked
      }
    }
    this.audioElements.forEach(({ el }) => {
      if (el.paused && !el.muted) {
        void el.play().catch(() => {});
      }
    });
    if (!this.disposed) {
      this.emit({
        audioPlaybackBlocked: this.room ? !this.room.canPlaybackAudio : false,
      });
    }
  }

  async syncMusicOutput(params: {
    volume: number;
    speakerMuted: boolean;
    playing: boolean;
  }): Promise<void> {
    this.musicPlayingNow = params.playing;
    const gainVal = Math.max(0, Math.min(1, params.volume / 100));

    if (params.playing) {
      this.ensureAudioBus();
    }

    if (this.musicLocalGain) {
      this.musicLocalGain.gain.value = params.speakerMuted ? 0 : gainVal;
    }
    if (this.musicPublishGain) {
      this.musicPublishGain.gain.value =
        params.playing && this.currentCanPublish ? gainVal : 0;
    }

    if (params.playing && this.currentCanPublish && this.room?.state === ConnectionState.Connected) {
      if (this.mediaPublishIdleTimer !== null) {
        window.clearTimeout(this.mediaPublishIdleTimer);
        this.mediaPublishIdleTimer = null;
      }
      await this.ensureMediaTrackPublished();
    } else if (!params.playing && this.publishedMediaTrack) {
      this.scheduleMediaUnpublishIfIdle();
    }
  }

  async playSoundboardEffect(
    fxId: SoundboardFxId,
    speakerMuted: boolean
  ): Promise<boolean> {
    const ctx = this.ensureAudioBus();
    if (!ctx) return false;

    let streamedLive = false;
    const destinations: AudioNode[] = [];

    if (!speakerMuted) {
      destinations.push(ctx.destination);
    }

    if (this.currentCanPublish && this.room?.state === ConnectionState.Connected && this.mediaDest) {
      const ok = await this.ensureMediaTrackPublished();
      if (ok) {
        destinations.push(this.mediaDest);
        streamedLive = true;
        if (!this.musicPlayingNow) {
          this.scheduleMediaUnpublishIfIdle();
        }
      }
    }

    renderSoundboardEffectToNodes(ctx, fxId, destinations);
    return streamedLive;
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private isTerminalDisconnectReason(reason?: DisconnectReason): boolean {
    return (
      reason === DisconnectReason.CLIENT_INITIATED ||
      reason === DisconnectReason.PARTICIPANT_REMOVED ||
      reason === DisconnectReason.ROOM_DELETED ||
      reason === DisconnectReason.ROOM_CLOSED ||
      reason === DisconnectReason.DUPLICATE_IDENTITY
    );
  }

  async connect(params: {
    roomId: string;
    displayName: string;
    canPublish: boolean;
    getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  }): Promise<void> {
    if (this.disposed) return;
    configureLiveKitSignalLogging();
    this.clearReconnectTimer();
    this.lastConnectParams = params;
    const seq = ++this.connectSeq;

    if (this.connectInFlight) {
      try {
        await this.connectInFlight;
      } catch {
        // Ignore prior attempt failure
      }
    }
    if (this.disposed || seq !== this.connectSeq) return;

    const run = async () => {
      const { roomId, displayName, canPublish, getIdToken } = params;
      if (
        this.room &&
        this.room.state === ConnectionState.Connected &&
        this.currentRoomId === roomId &&
        this.currentCanPublish === canPublish
      ) {
        return;
      }

      const hadActiveRoom = Boolean(this.room);
      this.currentRoomId = roomId;
      this.currentCanPublish = canPublish;

      await this.disconnectInternal(false, true);
      if (this.disposed || seq !== this.connectSeq) return;

      if (hadActiveRoom) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
        if (this.disposed || seq !== this.connectSeq) return;
      }

      this.emit({
        status: 'connecting',
        errorMessage: null,
        micPublished: false,
        mediaBroadcastActive: false,
      });

      let idToken = await getIdToken(false);
      if (this.disposed || seq !== this.connectSeq) return;
      if (!idToken) {
        this.emit({
          status: 'error',
          errorMessage: 'يتطلب التحقق من الحساب قبل الاتصال الصوتي.',
        });
        return;
      }

      const fetchTokenWith = async (bearer: string) => {
        const resp = await fetch('/api/livekit-token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${bearer}`,
          },
          body: JSON.stringify({ roomId, displayName, canPublish }),
        });
        const parsed = (await resp.json().catch(() => ({}))) as TokenApiResponse;
        return { resp, parsed };
      };

      let res: globalThis.Response;
      let data: TokenApiResponse = {};
      try {
        ({ resp: res, parsed: data } = await fetchTokenWith(idToken));
        if (res.status === 401 && !this.disposed && seq === this.connectSeq) {
          const refreshed = await getIdToken(true);
          if (refreshed && refreshed !== idToken) {
            idToken = refreshed;
            ({ resp: res, parsed: data } = await fetchTokenWith(idToken));
          }
        }
      } catch {
        if (this.disposed || seq !== this.connectSeq) return;
        this.emit({
          status: 'error',
          errorMessage: 'تعذر الوصول إلى خادم الصوت المباشر.',
        });
        return;
      }

      if (this.disposed || seq !== this.connectSeq || this.currentRoomId !== roomId) return;

      if (res.status === 503 && data.configured === false) {
        this.emit({
          status: 'unconfigured',
          errorMessage: data.error || 'خادم الصوت LiveKit بانتظار ضبط مفاتيح الربط.',
        });
        return;
      }

      if (!res.ok || !data.url || !data.token) {
        this.emit({
          status: 'error',
          errorMessage:
            data.error ||
            (res.status === 403
              ? 'ليست لديك صلاحية الوصول الصوتي لهذه الغرفة.'
              : 'تعذر إصدار رمز الدخول الصوتي.'),
        });
        return;
      }

      const room = new Room({
        adaptiveStream: false,
        dynacast: true,
        disconnectOnPageLeave: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.room = room;

      room.on(RoomEvent.TrackSubscribed, (track, pub, participant) => {
        if (this.disposed || this.room !== room) return;
        this.attachAudioTrack(track, pub, participant);
      });

      room.on(RoomEvent.TrackUnsubscribed, (track, pub, participant) => {
        if (this.disposed || this.room !== room) return;
        this.detachAudioTrack(track, pub, participant);
      });

      room.on(RoomEvent.ParticipantConnected, () => {
        if (this.disposed || this.room !== room) return;
        this.onParticipantJoined?.();
      });

      room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        if (this.disposed || this.room !== room) return;
        this.emit({ audioPlaybackBlocked: !room.canPlaybackAudio });
      });

      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (this.disposed || this.room !== room) return;
        this.emit({ activeSpeakerIds: speakers.map((s) => s.identity) });
      });

      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (this.disposed || this.room !== room) return;
        if (topic && topic !== 'fff_room_event') return;
        try {
          const raw = this.textDecoder.decode(payload);
          const parsed = JSON.parse(raw) as RoomLiveEvent;
          if (parsed && typeof parsed.type === 'string') {
            this.onDataEvent?.(parsed);
          }
        } catch {
          // Ignore malformed data packets
        }
      });

      room.on(RoomEvent.ConnectionStateChanged, (connState) => {
        if (this.disposed || this.room !== room) return;
        if (connState === ConnectionState.Connected) {
          this.autoReconnectAttempts = 0;
          this.emit({
            status: 'connected',
            errorMessage: null,
            audioPlaybackBlocked: !room.canPlaybackAudio,
          });
          if (this.currentCanPublish && !this.connectInFlight) {
            void this.setMicEnabled(this.desiredMicEnabled);
            if (this.musicPlayingNow) {
              void this.ensureMediaTrackPublished();
            }
          }
        } else if (
          connState === ConnectionState.Reconnecting ||
          connState === ConnectionState.SignalReconnecting
        ) {
          this.emit({ status: 'reconnecting' });
        } else if (connState === ConnectionState.Connecting) {
          this.emit({ status: 'connecting' });
        }
      });

      room.on(RoomEvent.Disconnected, (reason) => {
        if (this.disposed || this.room !== room) return;
        room.removeAllListeners();
        this.room = null;
        this.publishedMediaTrack = null;
        this.clearAllAudioElements();

        const shouldAutoRecover =
          !this.isTerminalDisconnectReason(reason) &&
          this.lastConnectParams !== null &&
          this.autoReconnectAttempts < 3;

        if (shouldAutoRecover && this.lastConnectParams) {
          const attempt = this.autoReconnectAttempts;
          this.autoReconnectAttempts += 1;
          const retryParams = this.lastConnectParams;
          this.emit({
            status: 'reconnecting',
            remoteAudioCount: 0,
            activeSpeakerIds: [],
            micPublished: false,
            mediaBroadcastActive: false,
            remoteMediaActive: false,
          });
          this.clearReconnectTimer();
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.disposed) {
              void this.connect(retryParams);
            }
          }, 1500 * (attempt + 1));
          return;
        }

        this.emit({
          status: 'idle',
          remoteAudioCount: 0,
          activeSpeakerIds: [],
          micPublished: false,
          mediaBroadcastActive: false,
          remoteMediaActive: false,
          audioPlaybackBlocked: false,
        });
      });

      try {
        await room.connect(data.url, data.token, {
          maxRetries: 2,
          websocketTimeout: 15000,
        });
        if (this.disposed || seq !== this.connectSeq || this.room !== room) {
          room.removeAllListeners();
          await room.disconnect().catch(() => {});
          return;
        }

        // Attach already-published tracks if any
        room.remoteParticipants.forEach((participant) => {
          participant.trackPublications.forEach((pub) => {
            if (pub.track && pub.kind === Track.Kind.Audio && pub.isSubscribed) {
              this.attachAudioTrack(pub.track as RemoteTrack, pub, participant);
            }
          });
        });

        this.autoReconnectAttempts = 0;
        this.emit({
          status: 'connected',
          errorMessage: null,
          audioPlaybackBlocked: !room.canPlaybackAudio,
        });

        if (canPublish) {
          await this.setMicEnabled(this.desiredMicEnabled);
          if (this.musicPlayingNow) {
            await this.ensureMediaTrackPublished();
          }
        }
      } catch (err) {
        room.removeAllListeners();
        if (this.room === room) {
          this.room = null;
        }
        await room.disconnect().catch(() => {});

        if (this.disposed || seq !== this.connectSeq) {
          return;
        }

        const raw = err instanceof Error ? err.message : '';
        const lower = raw.toLowerCase();
        const isLeaveRequest =
          lower.includes('leave request') ||
          (typeof (err as { reasonName?: unknown })?.reasonName === 'string' &&
            (err as { reasonName?: string }).reasonName === 'LeaveRequest');

        if (isLeaveRequest && this.autoReconnectAttempts < 2 && this.lastConnectParams) {
          const attempt = this.autoReconnectAttempts;
          this.autoReconnectAttempts += 1;
          const retryParams = this.lastConnectParams;
          this.emit({
            status: 'reconnecting',
            errorMessage: null,
            micPublished: false,
            mediaBroadcastActive: false,
          });
          this.clearReconnectTimer();
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.disposed) {
              void this.connect(retryParams);
            }
          }, 700 * (attempt + 1));
          return;
        }

        const msg =
          lower.includes('401') || lower.includes('invalid token')
            ? 'مفتاح أو سر LiveKit (LIVEKIT_API_KEY / LIVEKIT_API_SECRET) غير متطابق مع رابط الخادم.'
            : isLeaveRequest
              ? 'انتهت جلسة الاتصال الصوتي المؤقتة، حاول الدخول مجدداً.'
              : raw || 'فشل الاتصال بغرفة LiveKit الصوتية.';
        this.emit({
          status: 'error',
          errorMessage: msg,
          micPublished: false,
          mediaBroadcastActive: false,
        });
      }
    };

    const inFlight = run().finally(() => {
      if (this.connectInFlight === inFlight) {
        this.connectInFlight = null;
      }
    });
    this.connectInFlight = inFlight;
    await inFlight;
  }

  async syncPublishCapabilityAndMic(params: {
    roomId: string;
    displayName: string;
    canPublish: boolean;
    micEnabled: boolean;
    getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  }): Promise<void> {
    if (this.disposed) return;

    this.desiredMicEnabled = params.canPublish && params.micEnabled;

    // If unconfigured, don't loop token fetches on mute toggles
    if (this.state.status === 'unconfigured') return;

    const alreadyConnectingSame =
      Boolean(this.connectInFlight) &&
      this.currentRoomId === params.roomId &&
      this.currentCanPublish === params.canPublish;

    if (alreadyConnectingSame && this.connectInFlight) {
      await this.connectInFlight;
      if (!this.disposed && this.room && this.room.state === ConnectionState.Connected) {
        await this.setMicEnabled(this.desiredMicEnabled);
      }
      return;
    }

    let connectedNow = false;
    if (
      !this.room ||
      this.room.state === ConnectionState.Disconnected ||
      this.currentRoomId !== params.roomId ||
      this.currentCanPublish !== params.canPublish
    ) {
      connectedNow = true;
      await this.connect({
        roomId: params.roomId,
        displayName: params.displayName,
        canPublish: params.canPublish,
        getIdToken: params.getIdToken,
      });
    }

    if (!connectedNow && this.room && this.room.state === ConnectionState.Connected) {
      await this.setMicEnabled(this.desiredMicEnabled);
    }
  }

  async setMicEnabled(enabled: boolean): Promise<boolean> {
    return this.enqueueTrackOp(async () => {
      if (this.disposed || !this.room || this.room.state !== ConnectionState.Connected) {
        this.emit({ micPublished: false });
        return false;
      }

      const activeRoom = this.room;
      const targetEnabled = Boolean(enabled && this.currentCanPublish);
      const existingPub = activeRoom.localParticipant.getTrackPublication(Track.Source.Microphone);
      const hasTrack = Boolean(existingPub?.track);
      const isCurrentlyActive = Boolean(existingPub && existingPub.track && !existingPub.isMuted);

      if (targetEnabled === isCurrentlyActive || (!targetEnabled && !existingPub)) {
        this.emit({ micPublished: isCurrentlyActive });
        return true;
      }

      try {
        if (!targetEnabled) {
          if (existingPub && hasTrack && !existingPub.isMuted) {
            await existingPub.mute();
          }
          if (!this.disposed && this.room === activeRoom && activeRoom.state === ConnectionState.Connected) {
            this.emit({ micPublished: false });
            return true;
          }
          return false;
        }

        if (existingPub && hasTrack) {
          if (existingPub.isMuted) {
            await existingPub.unmute();
          }
        } else {
          const micTrack = await createLocalAudioTrack({
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          });
          if (
            this.disposed ||
            this.room !== activeRoom ||
            activeRoom.state !== ConnectionState.Connected ||
            !this.currentCanPublish ||
            !this.desiredMicEnabled
          ) {
            try {
              micTrack.stop();
            } catch {
              // Ignore stop errors
            }
            this.emit({ micPublished: false });
            return false;
          }
          try {
            await activeRoom.localParticipant.publishTrack(micTrack, {
              source: Track.Source.Microphone,
            });
          } catch (pubErr) {
            try {
              micTrack.stop();
            } catch {
              // Ignore stop errors
            }
            throw pubErr;
          }
        }

        if (!this.disposed && this.room === activeRoom && activeRoom.state === ConnectionState.Connected) {
          const updatedPub = activeRoom.localParticipant.getTrackPublication(Track.Source.Microphone);
          const nowPublished = Boolean(updatedPub && updatedPub.track && !updatedPub.isMuted);
          this.emit({ micPublished: nowPublished });
          return true;
        }
        return false;
      } catch {
        this.emit({ micPublished: false });
        return false;
      }
    });
  }

  updateOutputSettings(params: {
    speakerMuted: boolean;
    mutedUserIds: string[];
    musicMutedByListener?: boolean;
  }) {
    this.speakerMuted = params.speakerMuted;
    this.mutedUserIds = new Set(params.mutedUserIds);
    if (typeof params.musicMutedByListener === 'boolean') {
      this.musicMutedByListener = params.musicMutedByListener;
    }
    this.applyAudioMutes();
  }

  getLocalAudioTrack(): MediaStreamTrack | null {
    if (!this.room || this.room.state !== ConnectionState.Connected) return null;
    const pub = this.room.localParticipant.getTrackPublication(Track.Source.Microphone);
    const track = pub?.track?.mediaStreamTrack ?? null;
    return track && track.readyState === 'live' ? track : null;
  }

  private async disconnectInternal(emitIdle: boolean, preserveTargetMeta = false) {
    await this.unpublishMediaTrack();
    const prev = this.room;
    this.room = null;
    if (!preserveTargetMeta) {
      this.currentRoomId = null;
      this.currentCanPublish = false;
    }
    this.clearAllAudioElements();
    if (prev) {
      prev.removeAllListeners();
      try {
        await prev.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    if (emitIdle) {
      this.emit({
        status: 'idle',
        remoteAudioCount: 0,
        activeSpeakerIds: [],
        micPublished: false,
        mediaBroadcastActive: false,
        remoteMediaActive: false,
        audioPlaybackBlocked: false,
      });
    }
  }

  async disconnect(): Promise<void> {
    this.disposed = true;
    this.connectSeq += 1;
    this.clearReconnectTimer();
    const activeBeforeAwait = this.room;
    if (activeBeforeAwait) {
      this.room = null;
      activeBeforeAwait.removeAllListeners();
      try {
        await activeBeforeAwait.disconnect();
      } catch {
        // Ignore teardown disconnect errors
      }
    }
    if (this.connectInFlight) {
      try {
        await this.connectInFlight;
      } catch {
        // Ignore in-flight errors during teardown
      }
    }
    await this.disconnectInternal(false);
    if (this.musicSourceNode) {
      try {
        this.musicSourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.musicSourceNode = null;
    }
    this.attachedAudioEl = null;
    if (this.busCtx) {
      try {
        await this.busCtx.close();
      } catch {
        // Ignore
      }
      this.busCtx = null;
      this.mediaDest = null;
      this.musicLocalGain = null;
      this.musicPublishGain = null;
    }
  }
}
