import { useCallback, useRef, useState } from 'react';

export function useSound() {
  const [muted, setMuted] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);

  const getCtx = useCallback(() => {
    if (muted || typeof window === 'undefined') return null;
    if (!ctxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        ctxRef.current = new AudioCtx();
      }
    }
    if (ctxRef.current && ctxRef.current.state === 'suspended') {
      void ctxRef.current.resume();
    }
    return ctxRef.current;
  }, [muted]);

  const tone = useCallback(
    (freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.09, delay = 0) => {
      const ctx = getCtx();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = ctx.currentTime + delay;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(gainVal, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + duration);
    },
    [getCtx]
  );

  const playDice = useCallback(() => {
    tone(220, 0.05, 'triangle', 0.08, 0);
    tone(310, 0.05, 'triangle', 0.08, 0.06);
    tone(400, 0.07, 'triangle', 0.09, 0.12);
  }, [tone]);

  const playHop = useCallback(() => {
    tone(520, 0.065, 'sine', 0.07, 0);
  }, [tone]);

  const playCapture = useCallback(() => {
    tone(300, 0.12, 'sawtooth', 0.09, 0);
    tone(160, 0.2, 'sawtooth', 0.1, 0.09);
  }, [tone]);

  const playSafe = useCallback(() => {
    tone(660, 0.1, 'sine', 0.07, 0);
    tone(880, 0.14, 'sine', 0.07, 0.08);
  }, [tone]);

  const playWin = useCallback(() => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => tone(n, 0.22, 'triangle', 0.1, idx * 0.11));
  }, [tone]);

  const playChatPop = useCallback(() => {
    tone(580, 0.05, 'sine', 0.045, 0);
    tone(760, 0.07, 'sine', 0.045, 0.045);
  }, [tone]);

  return {
    muted,
    toggleMute: () => setMuted((m) => !m),
    playDice,
    playHop,
    playCapture,
    playSafe,
    playWin,
    playChatPop,
  };
}
