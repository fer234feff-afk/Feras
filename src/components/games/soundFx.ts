let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function playTone(freq: number, durationMs = 90, type: OscillatorType = 'sine', volume = 0.08): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function playDiceFx(): void {
  playTone(320, 50, 'triangle', 0.07);
  setTimeout(() => playTone(460, 55, 'triangle', 0.07), 55);
  setTimeout(() => playTone(580, 70, 'triangle', 0.08), 110);
}

export function playMoveFx(): void {
  playTone(520, 75, 'sine', 0.07);
}

export function playCaptureFx(): void {
  playTone(680, 90, 'square', 0.06);
  setTimeout(() => playTone(920, 120, 'triangle', 0.08), 80);
}

export function playWinFx(): void {
  const notes = [523, 659, 784, 1046];
  notes.forEach((f, idx) => {
    setTimeout(() => playTone(f, 160, 'triangle', 0.09), idx * 100);
  });
}
