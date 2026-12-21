// js/core/fx4d.js — ⚡ SB 4D Sensory Engine กลาง (Web Audio SFX + Mobile Haptics + Screen Shake + Shockwave + Cinematic Callout)
// ใช้ร่วมกันทุกเกม: กระต่ายปาแครอท (Carrot), มินิกอล์ฟ (Golf), Lab Mystery, และ SB UNO (#0224)

const STORAGE_KEY = 'sb_4d_sfx';
let audioCtx = null;

export function is4DOn() {
  try { return localStorage.getItem(STORAGE_KEY) !== '0'; } catch { return true; }
}
export function set4DOn(on) {
  try { localStorage.setItem(STORAGE_KEY, on ? '1' : '0'); } catch { /* */ }
  return !!on;
}
export function toggle4D() {
  return set4DOn(!is4DOn());
}

function getAC() {
  if (!is4DOn()) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch { return null; }
}

function tone(ac, freq, dur, { type = 'sine', gain = 0.14, delay = 0, freqEnd = null } = {}) {
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(30, freq), t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
  g.gain.setValueAtTime(0.001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.025);
}

const HAPTICS = {
  throw: 16,
  putt: 14,
  bounce: 12,
  warp: [18, 22, 28],
  splash: [25, 20, 35],
  hit: [28, 20, 38],
  headshot: [55, 30, 85],
  item: [18, 18, 30],
  heal: [20, 25, 20],
  hole: [25, 25, 55],
  ace: [50, 30, 50, 30, 120],
  task: [20, 20, 45],
  vent: [22, 18, 22],
  kill: [70, 35, 110],
  alarm: [60, 40, 60, 40, 90],
  win: [45, 30, 45, 30, 110],
  lose: [70, 45, 90],
};

/** เล่นเสียงสังเคราะห์ 4D ตามชื่อเหตุการณ์ */
export function play4DSfx(kind) {
  const ac = getAC();
  if (!ac) return;
  switch (kind) {
    case 'throw':
      tone(ac, 260, 0.14, { type: 'sine', gain: 0.12, freqEnd: 640 });
      break;
    case 'putt':
      tone(ac, 320, 0.07, { type: 'triangle', gain: 0.14, freqEnd: 150 });
      break;
    case 'bounce':
      tone(ac, 420, 0.08, { type: 'sine', gain: 0.11, freqEnd: 620 });
      break;
    case 'warp':
      tone(ac, 280, 0.16, { type: 'sine', gain: 0.13, freqEnd: 920 });
      tone(ac, 920, 0.18, { type: 'triangle', gain: 0.1, delay: 0.12, freqEnd: 360 });
      break;
    case 'splash':
      tone(ac, 360, 0.18, { type: 'sawtooth', gain: 0.1, freqEnd: 95 });
      tone(ac, 220, 0.16, { type: 'sine', gain: 0.1, delay: 0.06, freqEnd: 70 });
      break;
    case 'hit':
      tone(ac, 180, 0.18, { type: 'sawtooth', gain: 0.16, freqEnd: 62 });
      break;
    case 'headshot':
      tone(ac, 140, 0.28, { type: 'sawtooth', gain: 0.2, freqEnd: 42 });
      tone(ac, 780, 0.14, { type: 'square', gain: 0.12, delay: 0.03, freqEnd: 240 });
      tone(ac, 1046, 0.2, { type: 'triangle', gain: 0.14, delay: 0.12 });
      break;
    case 'item':
      [440, 587, 880].forEach((f, i) => tone(ac, f, 0.13, { type: 'triangle', gain: 0.11, delay: i * 0.05 }));
      break;
    case 'heal':
      [523, 659, 784, 1046].forEach((f, i) => tone(ac, f, 0.18, { type: 'sine', gain: 0.11, delay: i * 0.06 }));
      break;
    case 'hole':
      tone(ac, 587, 0.1, { type: 'triangle', gain: 0.13 });
      tone(ac, 880, 0.22, { type: 'sine', gain: 0.15, delay: 0.09 });
      break;
    case 'ace':
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(ac, f, 0.22, { type: 'triangle', gain: 0.14, delay: i * 0.07 }));
      break;
    case 'task':
      tone(ac, 523, 0.1, { type: 'triangle', gain: 0.13 });
      tone(ac, 784, 0.18, { type: 'sine', gain: 0.15, delay: 0.08 });
      break;
    case 'vent':
      tone(ac, 240, 0.12, { type: 'square', gain: 0.1, freqEnd: 90 });
      tone(ac, 160, 0.1, { type: 'triangle', gain: 0.09, delay: 0.07, freqEnd: 70 });
      break;
    case 'kill':
      tone(ac, 110, 0.36, { type: 'sawtooth', gain: 0.22, freqEnd: 38 });
      tone(ac, 310, 0.22, { type: 'square', gain: 0.14, delay: 0.04, freqEnd: 85 });
      break;
    case 'alarm':
      tone(ac, 660, 0.18, { type: 'sawtooth', gain: 0.16, freqEnd: 880 });
      tone(ac, 660, 0.18, { type: 'sawtooth', gain: 0.16, delay: 0.22, freqEnd: 880 });
      tone(ac, 880, 0.26, { type: 'square', gain: 0.14, delay: 0.44, freqEnd: 520 });
      break;
    case 'win':
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(ac, f, 0.22, { type: 'triangle', gain: 0.14, delay: i * 0.08 }));
      break;
    case 'lose':
      [392, 349, 311, 261].forEach((f, i) => tone(ac, f, 0.22, { type: 'sawtooth', gain: 0.11, delay: i * 0.11 }));
      break;
    default:
      tone(ac, 440, 0.09, { type: 'triangle', gain: 0.11, freqEnd: 280 });
  }
}

/**
 * ยิงเอฟเฟกต์ 4D ครบชุด (เสียง + สั่นมือถือ + จอสั่น + คลื่นกระแทก + ป้าย Callout กลางจอ + พลุ)
 * @param {HTMLElement|null} host  คอนเทนเนอร์เกม (ใช้เขย่าจอและวางคลื่น/ป้าย)
 * @param {string} kind            ชนิดเสียง/สั่น
 * @param {object} opts            { banner, tone, color, shake, wave, confetti }
 */
export function trigger4D(host, kind, opts = {}) {
  play4DSfx(kind);
  try { if (HAPTICS[kind]) navigator.vibrate?.(HAPTICS[kind]); } catch { /* */ }
  const stage = host && host.isConnected ? host : document.body;
  if (!stage) return;

  if (opts.wave) {
    const w = document.createElement('div');
    w.className = 'uno-fx-wave';
    w.style.setProperty('--fxcol', opts.color || '#00c3b3');
    stage.appendChild(w);
    setTimeout(() => w.remove(), 680);
  }

  if (opts.shake) {
    const cls = opts.shake === 'lg' ? 'uno-shake-lg' : 'uno-shake-sm';
    stage.classList.remove('uno-shake-sm', 'uno-shake-lg');
    void stage.offsetWidth;
    stage.classList.add(cls);
    setTimeout(() => stage.classList.remove(cls), 460);
  }

  if (opts.banner) {
    const b = document.createElement('div');
    b.className = `uno-fx-banner ${opts.tone || 'fx-mint'}`;
    b.textContent = opts.banner;
    stage.appendChild(b);
    setTimeout(() => b.remove(), 980);
  }

  if (opts.confetti) {
    import('./fx.js').then((f) => f.confetti({ count: opts.confetti === true ? 48 : opts.confetti })).catch(() => {});
  }
}
