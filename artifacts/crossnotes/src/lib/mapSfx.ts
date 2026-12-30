let ctx: AudioContext | null = null;
const TUNES = { tap: [440], ok: [660, 990], bad: [220, 150], win: [523, 659, 784, 1047], lose: [392, 330, 262] };
export function sfx(kind: keyof typeof TUNES, muted: boolean) {
  navigator.vibrate?.(kind === 'bad' ? [60, 40, 60] : 15);
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    TUNES[kind].forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.11;
      o.type = kind === 'bad' ? 'sawtooth' : 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(ctx!.destination);
      o.start(t);
      o.stop(t + 0.2);
    });
  } catch { /* sound is optional */ }
}
