export type SoundboardFxId =
  | 'applause'
  | 'drumroll'
  | 'fanfare'
  | 'hype'
  | 'sparkle'
  | 'laugh';

export interface SoundboardFxDef {
  id: SoundboardFxId;
  label: string;
  emoji: string;
  accentHex: string;
  bannerText: string;
}

export const SOUNDBOARD_EFFECTS: SoundboardFxDef[] = [
  {
    id: 'applause',
    label: 'تصفيق حار',
    emoji: '👏',
    accentHex: '#2DD4BF',
    bannerText: '👏 تصفيق حار في الغرفة!',
  },
  {
    id: 'drumroll',
    label: 'قرع الطبول',
    emoji: '🥁',
    accentHex: '#F5B82E',
    bannerText: '🥁 دقات حماسية في الغرفة!',
  },
  {
    id: 'fanfare',
    label: 'احتفالية',
    emoji: '🎉',
    accentHex: '#F472B6',
    bannerText: '🎉 احتفالية فاخرة في الغرفة!',
  },
  {
    id: 'hype',
    label: 'حماس',
    emoji: '🔥',
    accentHex: '#FB7185',
    bannerText: '🔥 تفاعل ناري في المسرح!',
  },
  {
    id: 'sparkle',
    label: 'بريق ملكي',
    emoji: '✨',
    accentHex: '#A78BFA',
    bannerText: '✨ لمعة ملكية في الـ Room!',
  },
  {
    id: 'laugh',
    label: 'تفاعل مرح',
    emoji: '😂',
    accentHex: '#60A5FA',
    bannerText: '😂 لحظة مرحة في الغرفة!',
  },
];

export function resolveSoundboardFx(fxId?: string): SoundboardFxDef {
  return SOUNDBOARD_EFFECTS.find((e) => e.id === fxId) || SOUNDBOARD_EFFECTS[4];
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Synthesizes crisp soundboard audio inside an existing AudioContext and routes
 * it into one or more destination AudioNodes (local speakers and/or LiveKit bus).
 */
export function renderSoundboardEffectToNodes(
  ctx: AudioContext,
  fxId: SoundboardFxId,
  destinations: AudioNode[]
): void {
  if (destinations.length === 0) return;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85, ctx.currentTime);
  destinations.forEach((dest) => {
    master.connect(dest);
  });

  const now = ctx.currentTime;

  if (fxId === 'applause') {
    const noiseBuf = createNoiseBuffer(ctx, 1.45);
    // Layered burst claps
    for (let i = 0; i < 18; i++) {
      const start = now + i * 0.065 + Math.random() * 0.025;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100 + Math.random() * 1400, start);
      bp.Q.setValueAtTime(1.4, start);

      const g = ctx.createGain();
      const peak = i < 12 ? 0.14 : 0.14 * ((18 - i) / 6);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(peak, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(start);
      src.stop(start + 0.16);
    }
    return;
  }

  if (fxId === 'drumroll') {
    const noiseBuf = createNoiseBuffer(ctx, 0.25);
    const hits = [0, 0.14, 0.27, 0.39, 0.49, 0.58, 0.66, 0.73, 0.79, 0.85, 0.91, 0.97];
    hits.forEach((offset, idx) => {
      const t = now + offset;
      // Snare body
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(185 + idx * 6, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.065);
      og.gain.setValueAtTime(0.14, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(og);
      og.connect(master);
      osc.start(t);
      osc.stop(t + 0.08);

      // Snare rattle
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1500, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.08, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(master);
      n.start(t);
      n.stop(t + 0.07);
    });

    // Final crash hit
    const crashT = now + 1.06;
    const crashBuf = createNoiseBuffer(ctx, 0.75);
    const crashSrc = ctx.createBufferSource();
    crashSrc.buffer = crashBuf;
    const crashHp = ctx.createBiquadFilter();
    crashHp.type = 'highpass';
    crashHp.frequency.setValueAtTime(2800, crashT);
    const crashG = ctx.createGain();
    crashG.gain.setValueAtTime(0.22, crashT);
    crashG.gain.exponentialRampToValueAtTime(0.001, crashT + 0.68);
    crashSrc.connect(crashHp);
    crashHp.connect(crashG);
    crashG.connect(master);
    crashSrc.start(crashT);
    crashSrc.stop(crashT + 0.7);
    return;
  }

  if (fxId === 'fanfare') {
    const notes = [
      { freq: 523.25, t: 0, dur: 0.16 },
      { freq: 659.25, t: 0.11, dur: 0.16 },
      { freq: 783.99, t: 0.22, dur: 0.18 },
      { freq: 1046.5, t: 0.34, dur: 0.55 },
      { freq: 783.99, t: 0.34, dur: 0.5 },
    ];
    notes.forEach((n) => {
      const t = now + n.t;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + n.dur + 0.02);
    });
    return;
  }

  if (fxId === 'hype') {
    [0, 0.22].forEach((offset, idx) => {
      const t = now + offset;
      const dur = idx === 0 ? 0.16 : 0.42;
      [349.23, 440].forEach((freq) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1400, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.075, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(lp);
        lp.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    });
    return;
  }

  if (fxId === 'laugh') {
    const bounce = [440, 554.37, 659.25, 587.33, 739.99, 880];
    bounce.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.06);
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.1);
    });
    return;
  }

  // Default: 'sparkle'
  [587.33, 739.99, 880, 1174.66, 1479.98].forEach((freq, i) => {
    const t = now + i * 0.065;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + 0.36);
  });
}
