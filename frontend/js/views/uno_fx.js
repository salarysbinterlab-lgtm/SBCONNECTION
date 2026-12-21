// js/views/uno_fx.js — ⚡ SB UNO 4D Sensory Engine (Procedural Web Audio SFX + Mobile Haptic + Screen Shake + Shockwave + Cinematic Callout)

const HAPTIC = {
  play: 15,
  draw: 12,
  sk: 35,
  rev: [20, 25, 20],
  wd: 25,
  sbw: [25, 25, 45],
  p2: [35, 25, 50],
  p4: [55, 30, 80],
  r7: [25, 30, 25],
  r0: [25, 25, 25, 25],
  uno: [35, 40, 95],
  catch: [45, 30, 65],
  chal_win: [30, 30, 70],
  chal_lose: [60, 35, 90],
  win: [50, 35, 50, 35, 130],
};

const BANNERS = {
  sk:        { txt: '🚫 SKIP!',         cls: 'fx-blue' },
  rev:       { txt: '🔄 REVERSE!',      cls: 'fx-mint' },
  p2:        { txt: '⚡ +2 DRAW!',       cls: 'fx-amber', shake: 'sm' },
  p4:        { txt: '💥 WILD +4!',      cls: 'fx-red',   shake: 'lg' },
  wd:        { txt: '🌈 COLOR SHIFT!',  cls: 'fx-mint' },
  sbw:       { txt: '🧪 SB LAB WILD!',  cls: 'fx-purple', shake: 'sm' },
  r7:        { txt: '🔄 HAND SWAP!',    cls: 'fx-purple', shake: 'sm' },
  r0:        { txt: '🌀 ALL ROTATE!',   cls: 'fx-blue',   shake: 'sm' },
  uno:       { txt: '🔥 SB UNO!!',      cls: 'fx-gold',   shake: 'sm', confetti: true },
  catch:     { txt: '🚨 CAUGHT! +2',    cls: 'fx-red',    shake: 'lg' },
  chal_win:  { txt: '🔍 BLUFF CAUGHT!', cls: 'fx-mint',   shake: 'sm' },
  chal_lose: { txt: '💥 +6 PENALTY!',   cls: 'fx-red',    shake: 'lg' },
  win:       { txt: '🏆 SB UNO WIN!',   cls: 'fx-gold',   confetti: true },
};

const COL_HEX = { r: '#ef4444', y: '#f59e0b', m: '#00c3b3', b: '#0ea5e9', p: '#a855f7', o: '#f97316' };

export function createUno4D() {
  let soundOn = true;
  let ctx = null;

  const ensureAudio = () => {
    if (!soundOn) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch { return null; }
  };

  const tone = (ac, freq, dur, { type = 'sine', gain = 0.14, delay = 0, freqEnd = null } = {}) => {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(ac.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  };

  const playSound = (kind) => {
    const ac = ensureAudio();
    if (!ac) return;
    if (kind === 'play') {
      tone(ac, 420, 0.09, { type: 'triangle', gain: 0.13, freqEnd: 240 });
    } else if (kind === 'draw') {
      tone(ac, 280, 0.08, { type: 'sine', gain: 0.1, freqEnd: 460 });
    } else if (kind === 'sk') {
      tone(ac, 220, 0.12, { type: 'sawtooth', gain: 0.11, freqEnd: 110 });
      tone(ac, 160, 0.14, { type: 'square', gain: 0.08, delay: 0.09, freqEnd: 90 });
    } else if (kind === 'rev') {
      tone(ac, 260, 0.16, { type: 'triangle', gain: 0.14, freqEnd: 680 });
      tone(ac, 680, 0.16, { type: 'triangle', gain: 0.12, delay: 0.12, freqEnd: 310 });
    } else if (kind === 'p2' || kind === 'p4' || kind === 'catch' || kind === 'chal_lose') {
      tone(ac, 140, 0.24, { type: 'sawtooth', gain: 0.18, freqEnd: 48 });
      tone(ac, 520, 0.12, { type: 'square', gain: 0.1, delay: 0.04, freqEnd: 180 });
      if (kind === 'p4' || kind === 'chal_lose') tone(ac, 95, 0.3, { type: 'triangle', gain: 0.2, delay: 0.08, freqEnd: 42 });
    } else if (kind === 'wd' || kind === 'sbw' || kind === 'r7' || kind === 'r0' || kind === 'chal_win') {
      [523, 659, 784, 1046].forEach((f, i) => tone(ac, f, 0.16, { type: 'triangle', gain: 0.11, delay: i * 0.055 }));
    } else if (kind === 'uno') {
      [523, 659, 784].forEach((f, i) => tone(ac, f, 0.2, { type: 'triangle', gain: 0.16, delay: i * 0.09 }));
      tone(ac, 1046, 0.36, { type: 'sine', gain: 0.18, delay: 0.27 });
    } else if (kind === 'win') {
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(ac, f, 0.22, { type: 'triangle', gain: 0.15, delay: i * 0.08 }));
    }
  };

  const trigger = (stageEl, ev) => {
    if (!ev) return;
    const kind = ev.kind || 'play';
    playSound(kind);
    try { if (HAPTIC[kind]) navigator.vibrate?.(HAPTIC[kind]); } catch { /* */ }
    if (!stageEl || !stageEl.isConnected) return;

    const cfg = BANNERS[kind];
    // 1. Shockwave Ring 3D กลางโต๊ะตามสีไพ่
    const wave = document.createElement('div');
    wave.className = 'uno-fx-wave';
    wave.style.setProperty('--fxcol', COL_HEX[ev.color] || '#00c3b3');
    stageEl.appendChild(wave);
    setTimeout(() => wave.remove(), 680);

    // 2. Camera Screen Shake
    if (cfg?.shake) {
      const cls = cfg.shake === 'lg' ? 'uno-shake-lg' : 'uno-shake-sm';
      stageEl.classList.remove('uno-shake-sm', 'uno-shake-lg');
      void stageEl.offsetWidth;
      stageEl.classList.add(cls);
      setTimeout(() => stageEl.classList.remove(cls), 460);
    }

    // 3. Cinematic 4D Callout Banner
    if (cfg) {
      const txt = (kind === 'p2' || kind === 'p4') && ev.stack > 2 ? `⚡ STACK +${ev.stack}!!` : cfg.txt;
      const b = document.createElement('div');
      b.className = `uno-fx-banner ${cfg.cls}`;
      b.textContent = txt;
      stageEl.appendChild(b);
      setTimeout(() => b.remove(), 980);
    }

    // 4. Confetti ตอนกด SB UNO! หรือชนะ
    if (cfg?.confetti) {
      import('../core/fx.js').then((f) => f.confetti({ count: kind === 'win' ? 90 : 48 })).catch(() => {});
    }
  };

  return {
    trigger,
    playSound,
    isSoundOn: () => soundOn,
    toggleSound: () => { soundOn = !soundOn; if (soundOn) playSound('play'); return soundOn; },
  };
}
