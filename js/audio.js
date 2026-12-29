import { state } from "./state.js";

let audioCtx = null;

function getContext() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq, duration, type = "square", volume = 0.06, endFreq = null) {
  if (state.muted) return;

  const ctx = getContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + duration);
  }

  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start();
  osc.stop(ctx.currentTime + duration);
}

export const sfx = {
  key() {
    playTone(520, 0.025, "square", 0.02);
  },

  enter() {
    playTone(440, 0.04, "triangle", 0.04, 620);
  },

  ok() {
    playTone(620, 0.07, "sine", 0.06);
    setTimeout(() => playTone(880, 0.09, "sine", 0.05), 65);
  },

  error() {
    playTone(180, 0.14, "sawtooth", 0.06, 110);
  },

  buy() {
    playTone(523, 0.06, "triangle", 0.06);
    setTimeout(() => playTone(659, 0.06, "triangle", 0.06), 60);
    setTimeout(() => playTone(784, 0.12, "triangle", 0.06), 120);
  },

  alert() {
    playTone(260, 0.12, "sawtooth", 0.06, 150);
    setTimeout(() => playTone(210, 0.14, "sawtooth", 0.06, 120), 110);
  },

  missionComplete() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      setTimeout(() => playTone(n, 0.14, "triangle", 0.06), i * 95);
    });
  },

  gameOver() {
    playTone(300, 0.25, "sawtooth", 0.07, 80);
    setTimeout(() => playTone(160, 0.35, "sawtooth", 0.07, 55), 220);
  }
};