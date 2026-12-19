export interface SoundPlayer {
  playMove(): void;
  playCapture(): void;
  playEnd(): void;
  setEnabled(enabled: boolean): void;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  gainPeak: number,
  delaySec = 0,
): void {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.6), start + durationSec);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

function resolveContext(state: { enabled: boolean; ctx: AudioContext | null }): AudioContext | null {
  if (!state.enabled || typeof window === 'undefined' || !window.AudioContext) {
    return null;
  }
  if (!state.ctx) {
    state.ctx = new window.AudioContext();
  }
  if (state.ctx.state === 'suspended') {
    void state.ctx.resume();
  }
  return state.ctx;
}

export function createSoundPlayer(): SoundPlayer {
  const state: { enabled: boolean; ctx: AudioContext | null } = { enabled: false, ctx: null };
  return {
    setEnabled(next: boolean): void {
      state.enabled = next;
    },
    playMove(): void {
      const ctx = resolveContext(state);
      if (ctx) playTone(ctx, 290, 0.055, 0.14);
    },
    playCapture(): void {
      const ctx = resolveContext(state);
      if (ctx) playTone(ctx, 195, 0.085, 0.2);
    },
    playEnd(): void {
      const ctx = resolveContext(state);
      if (ctx) {
        playTone(ctx, 392, 0.14, 0.12, 0);
        playTone(ctx, 523.25, 0.18, 0.12, 0.11);
      }
    },
  };
}
