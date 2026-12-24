/**
 * @file audio-chime.ts
 * @description Provides the SOS siren and the "done" chime
 * on the caregiver's screens, using the browser Web Audio API.
 * Requires zero external audio files and works offline.
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Primes the audio context on first user touch/click to comply with browser autoplay policies.
 */
export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
}

/**
 * Plays an uplifting, affirmative 2-tone chime when a medicine is marked as taken.
 */
export function playSuccessChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [
    { freq: 587.33, timeOffset: 0.0, duration: 0.35 }, // D5
    { freq: 880.0, timeOffset: 0.12, duration: 0.6 },  // A5
  ];

  notes.forEach(({ freq, timeOffset, duration }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + timeOffset);

    gain.gain.setValueAtTime(0.0001, now + timeOffset);
    gain.gain.linearRampToValueAtTime(0.25, now + timeOffset + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + timeOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + timeOffset);
    osc.stop(now + timeOffset + duration);
  });
}

let sirenInterval: NodeJS.Timeout | null = null;
let activeSirenOscs: OscillatorNode[] = [];

/**
 * Starts a continuous loud two-tone siren on the caregiver's device for emergency SOS requests.
 * Continues until stopCaregiverEmergencySiren() is called.
 */
export function playCaregiverEmergencySiren(): void {
  stopCaregiverEmergencySiren();
  const ctx = getAudioContext();
  if (!ctx) return;

  const playSirenBurst = () => {
    if (!ctx) return;
    const now = ctx.currentTime;
    const tones = [
      { freq: 650, offset: 0.0, dur: 0.28 },
      { freq: 950, offset: 0.28, dur: 0.35 },
    ];

    tones.forEach(({ freq, offset, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now + offset);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.35, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + offset);
      osc.stop(now + offset + dur);

      activeSirenOscs.push(osc);
      osc.onended = () => {
        activeSirenOscs = activeSirenOscs.filter((o) => o !== osc);
      };
    });
  };

  playSirenBurst();
  sirenInterval = setInterval(playSirenBurst, 1200);
}

/**
 * Stops the continuous emergency siren on the caregiver's device.
 */
export function stopCaregiverEmergencySiren(): void {
  if (sirenInterval) {
    clearInterval(sirenInterval);
    sirenInterval = null;
  }
  activeSirenOscs.forEach((osc) => {
    try {
      osc.stop();
    } catch {}
  });
  activeSirenOscs = [];
}
