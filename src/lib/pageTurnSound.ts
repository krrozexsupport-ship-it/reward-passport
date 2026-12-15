let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    // Slight pinking for warmer natural paper/leather texture
    data[i] = (lastOut + 0.08 * white) / 1.08;
    lastOut = data[i];
  }
  return buffer;
}

/**
 * Realistic paper page-flip swoosh for inner passport spreads (1 <-> 4).
 */
export function playPageTurnSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const duration = 0.28;

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, duration);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.Q.setValueAtTime(1.4, now);
    bandpass.frequency.setValueAtTime(950, now);
    bandpass.frequency.exponentialRampToValueAtTime(2400, now + 0.11);
    bandpass.frequency.exponentialRampToValueAtTime(720, now + duration);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(420, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(bandpass);
    bandpass.connect(highpass);
    highpass.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + duration);
  } catch {
    // Ignore audio context errors on restricted devices
  }
}

/**
 * Deeper leather hardcover open/close thud and suede slide for cover turns (0 <-> 1, 4 <-> 5).
 */
export function playCoverTurnSound(opening = true): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 1. Soft leather friction whoosh
    const slideDur = 0.34;
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, slideDur);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(opening ? 760 : 620, now);
    lowpass.frequency.exponentialRampToValueAtTime(320, now + slideDur);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.07);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + slideDur);

    noise.connect(lowpass);
    lowpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + slideDur);

    // 2. Hardcover desk thud
    const thudStart = opening ? now + 0.16 : now + 0.19;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 102 : 122, thudStart);
    osc.frequency.exponentialRampToValueAtTime(42, thudStart + 0.14);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, thudStart);
    thudGain.gain.linearRampToValueAtTime(opening ? 0.18 : 0.24, thudStart + 0.014);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, thudStart + 0.15);

    osc.connect(thudGain);
    thudGain.connect(ctx.destination);
    osc.start(thudStart);
    osc.stop(thudStart + 0.16);
  } catch {
    // Ignore audio context errors
  }
}
