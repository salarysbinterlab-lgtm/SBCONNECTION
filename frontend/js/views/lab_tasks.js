// js/views/lab_tasks.js — 🧪 5 มินิเกมภารกิจ 3D + Quick Meeting Cards 3D (ใช้จริงใน LM Phase 4 & 5)
import { L, esc, modal, toast } from '../core/ui.js';

export const QUICK_CARDS = () => [
  { ic: '🧪', th: 'ฉันทำภารกิจอยู่ห้อง R&D', en: 'I was doing tasks in R&D' },
  { ic: '🔬', th: 'เพิ่งออกมาจากห้อง QC', en: 'Just came from QC Lab' },
  { ic: '⚡', th: 'ไปซ่อมไฟที่ห้อง IT Server มา', en: 'I was fixing lights in IT Server' },
  { ic: '👀', th: 'เห็นคนมุดท่อแอร์ / เดินสวนทาง!', en: 'Saw someone near a Vent!' },
  { ic: '✅', th: 'ยืนยันว่าคนนี้ปลอดภัย (เห็นทำภารกิจ)', en: 'Vouch — saw them doing tasks' },
  { ic: '🚨', th: 'สงสัยคนนี้มาก โหวตออกเลย!', en: 'Super sus! Vote them out!' },
];

/** เปิดมินิเกมภารกิจ 3D ตามรหัส (mix | scan | wires | temp | sort) · คืน Promise<boolean> */
export function openLabTask(taskId) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (m, ok) => {
      if (done) return;
      done = true;
      if (ok) {
        toast('✅ ' + L('ทำภารกิจสำเร็จ!', 'Task Completed!'));
        import('../core/fx.js').then((f) => f.confetti({ count: 50 })).catch(() => {});
      }
      if (m) m.closest('.modal-bg')?.remove();
      resolve(ok);
    };

    if (taskId === 'mix') {
      const target = [0, 1, 2].map(() => 1 + Math.floor(Math.random() * 3));
      const cur = [0, 0, 0];
      const cols = [['#00c3b3', 'มิ้นต์'], ['#8b5cf6', 'ม่วง'], ['#f59e0b', 'ทอง']];
      modal({
        title: '🧪 ' + L('ผสมสารสูตรลับ (R&D Lab)', 'Mix Lab Formula'),
        body: `<div class="lm-task-box">
          <p class="small muted">${L('กดปุ่มเติมสารแต่ละสีให้ตรงกับสูตรเป้าหมาย!', 'Tap each flask to match the target formula!')}</p>
          <div class="lm-mix-grid">${cols.map(([c, nm], i) => `
            <div class="lm-flask-col">
              <small>${L('เป้า', 'Target')}: <b style="color:${c}">${target[i]}</b></small>
              <div class="lm-tube"><i id="mf${i}" style="height:0%;background:${c}"></i></div>
              <b id="mv${i}">0 / ${target[i]}</b>
              <button type="button" class="btn3d sm primary" data-mix="${i}" style="background:${c}">+ ${nm}</button>
            </div>`).join('')}</div>
        </div>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost', run: () => { finish(null, false); return true; } }],
        onOpen: (m) => {
          m.addEventListener('click', (e) => {
            const b = e.target.closest('[data-mix]'); if (!b) return;
            const i = Number(b.dataset.mix);
            cur[i] = (cur[i] + 1) % 4;
            m.querySelector(`#mf${i}`).style.height = Math.round((cur[i] / 3) * 100) + '%';
            m.querySelector(`#mv${i}`).textContent = `${cur[i]} / ${target[i]}`;
            if (cur.every((v, idx) => v === target[idx])) setTimeout(() => finish(m, true), 220);
          });
        },
      }).then(() => finish(null, false));
      return;
    }

    if (taskId === 'scan') {
      let pct = 0, tm = 0;
      modal({
        title: '🔬 ' + L('สแกนตัวอย่าง QC', 'QC Sample Scan'),
        body: `<div class="lm-task-box" style="text-align:center">
          <div class="lm-scan-pad" id="scanPad"><span class="lm-scan-beam" id="scanBeam"></span><b>🧬</b><small id="scanPct">0%</small></div>
          <p class="small muted" style="margin:10px 0">${L('กดค้างที่ปุ่มด้านล่างจนหลอดสแกนเต็ม 100%', 'Hold the scan button until it reaches 100%')}</p>
          <button type="button" class="btn3d emerald" id="scanHold">🔬 ${L('กดค้างเพื่อสแกนตัวอย่าง', 'HOLD TO SCAN')}</button>
        </div>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost', run: () => { clearInterval(tm); finish(null, false); return true; } }],
        onOpen: (m) => {
          const btn = m.querySelector('#scanHold'), beam = m.querySelector('#scanBeam'), txt = m.querySelector('#scanPct');
          const stop = () => { clearInterval(tm); beam.style.opacity = '0'; };
          const start = (ev) => {
            ev.preventDefault();
            clearInterval(tm);
            tm = setInterval(() => {
              pct = Math.min(100, pct + 5);
              txt.textContent = pct + '%';
              beam.style.top = (pct % 100) + '%';
              beam.style.opacity = '1';
              if (pct >= 100) { stop(); window.removeEventListener('pointerup', stop); finish(m, true); }
            }, 55);
          };
          btn.addEventListener('pointerdown', start);
          window.addEventListener('pointerup', stop);
        },
      }).then(() => { clearInterval(tm); finish(null, false); });
      return;
    }

    if (taskId === 'wires') {
      const colors = ['#00c3b3', '#f59e0b', '#8b5cf6', '#ef4444'];
      const rightOrder = [2, 0, 3, 1];
      let sel = -1;
      const matched = new Set();
      modal({
        title: '⚡ ' + L('ต่อสายไฟเซิร์ฟเวอร์ (IT Server)', 'Connect Server Wires'),
        body: `<div class="lm-task-box">
          <p class="small muted">${L('แตะสายไฟฝั่งซ้าย แล้วแตะขั้วสีเดียวกันฝั่งขวาให้ครบทั้ง 4 เส้น', 'Tap a left wire, then tap the matching color on the right')}</p>
          <div class="lm-wires">
            <div class="lm-wcol">${colors.map((c, i) => `<button type="button" class="lm-wbtn" data-wl="${i}" style="--wc:${c}">⚡ L${i + 1}</button>`).join('')}</div>
            <div class="lm-wcol">${rightOrder.map((ci) => `<button type="button" class="lm-wbtn" data-wr="${ci}" style="--wc:${colors[ci]}">R${ci + 1} ⚡</button>`).join('')}</div>
          </div>
        </div>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost', run: () => { finish(null, false); return true; } }],
        onOpen: (m) => {
          m.addEventListener('click', (e) => {
            const l = e.target.closest('[data-wl]');
            if (l && !l.disabled) {
              sel = Number(l.dataset.wl);
              m.querySelectorAll('[data-wl]').forEach((x) => x.classList.toggle('sel', x === l));
              return;
            }
            const r = e.target.closest('[data-wr]');
            if (r && !r.disabled && sel >= 0) {
              if (Number(r.dataset.wr) === sel) {
                matched.add(sel);
                m.querySelector(`[data-wl="${sel}"]`).classList.add('ok');
                m.querySelector(`[data-wl="${sel}"]`).disabled = true;
                r.classList.add('ok'); r.disabled = true;
                sel = -1;
                if (matched.size === colors.length) setTimeout(() => finish(m, true), 220);
              } else {
                toast(L('สีไม่ตรงกัน! ลองใหม่', 'Wrong color! Try again'), 'bad');
              }
            }
          });
        },
      }).then(() => finish(null, false));
      return;
    }

    if (taskId === 'temp') {
      const target = -18 - Math.floor(Math.random() * 5);
      let cur = -10;
      modal({
        title: '❄️ ' + L('ปรับอุณหภูมิห้องเย็น (Cold Room)', 'Calibrate Cold Storage'),
        body: `<div class="lm-task-box" style="text-align:center">
          <div class="row around" style="margin-bottom:14px">
            <div><small class="muted">${L('อุณหภูมิปัจจุบัน', 'Current')}</small><div class="lm-temp-num" id="tCur">${cur}°C</div></div>
            <div><small class="muted">${L('เป้าหมาย', 'Target')}</small><div class="lm-temp-num ok">${target}°C</div></div>
          </div>
          <div class="row center" style="gap:12px">
            <button type="button" class="btn3d primary" id="tDown">− 1°C</button>
            <button type="button" class="btn3d orange" id="tUp">+ 1°C</button>
          </div>
        </div>`,
        actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost', run: () => { finish(null, false); return true; } }],
        onOpen: (m) => {
          const sync = () => {
            m.querySelector('#tCur').textContent = cur + '°C';
            if (cur === target) setTimeout(() => finish(m, true), 220);
          };
          m.querySelector('#tDown').onclick = () => { cur = Math.max(-30, cur - 1); sync(); };
          m.querySelector('#tUp').onclick = () => { cur = Math.min(0, cur + 1); sync(); };
        },
      }).then(() => finish(null, false));
      return;
    }

    // sort: เรียงขวด 1 → 5
    const nums = [1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    let next = 1;
    modal({
      title: '📦 ' + L('เรียงขวดวัตถุดิบ 1 → 5 (Warehouse)', 'Sort Lab Vials 1 → 5'),
      body: `<div class="lm-task-box" style="text-align:center">
        <p class="small muted">${L('แตะขวดตามลำดับเลข 1 → 2 → 3 → 4 → 5 ให้ถูกต้อง', 'Tap vials in order from 1 to 5')}</p>
        <div class="lm-sort-row">${nums.map((n) => `<button type="button" class="btn3d primary lm-vial" data-vn="${n}">🧪 ${n}</button>`).join('')}</div>
      </div>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), kind: 'ghost', run: () => { finish(null, false); return true; } }],
      onOpen: (m) => {
        m.addEventListener('click', (e) => {
          const b = e.target.closest('[data-vn]'); if (!b || b.disabled) return;
          if (Number(b.dataset.vn) === next) {
            b.disabled = true; b.classList.add('done'); next++;
            if (next > 5) setTimeout(() => finish(m, true), 220);
          } else {
            toast(L(`ต้องแตะขวดหมายเลข ${next} ก่อน!`, `Tap vial #${next} first!`), 'bad');
          }
        });
      },
    }).then(() => finish(null, false));
  });
}

/** หน้าต่าง Meeting Cards 3D + แชทสดแยกคนเป็น/วิญญาณ (ใช้ทั้ง Preview และ Live) */
export function openMeetingCards({ gameId = null, myAlive = true, isImpView = false, voice = null, players = [], onVote = null, onSay = null, preview = false } = {}) {
  const list = players.length ? players : [
    { id: 'p1', name: 'คุณ (Host)', color: '#00c3b3', alive: true },
    { id: 'p2', name: 'SB-Bot #1', color: '#0ea5e9', alive: true },
    { id: 'p3', name: 'SB-Bot #2', color: '#8b5cf6', alive: true },
    { id: 'p4', name: 'SB-Bot #3', color: '#f59e0b', alive: true },
    { id: 'p5', name: 'SB-Bot #4', color: '#f43f5e', alive: false },
  ];
  let voted = null, lastChatId = 0, chatPoll = null;
  const log = [preview
    ? L('🚨 ประชุมฉุกเฉิน! เลือกการ์ดพูดไว พิมพ์ข้อความ หรือโหวตผู้ต้องสงสัยได้เลย (โหมดพรีวิว 3D)', '🚨 Emergency Meeting! Tap Quick Cards, chat or vote (3D Preview)')
    : myAlive
      ? L('💬 ห้องประชุมสด (คนเป็น) — พิมพ์คุยหรือใช้การ์ดพูดไวแล้วโหวตสายลับ!', '💬 Live Meeting Chat (Alive) — Discuss & vote!')
      : L('👻 โหมดวิญญาณ (Ghost Chat) — ข้อความของคุณเห็นเฉพาะวิญญาณด้วยกัน คนเป็นมองไม่เห็น!', '👻 Ghost Chat — Only ghosts can see your messages!')];

  modal({
    title: '🔔 ' + L('ห้องประชุมฉุกเฉิน — Live Chat & โหวต 3D', 'Emergency Meeting — Live Chat & Vote'),
    wide: true,
    body: `<div class="lm-meet-stage">
      <div class="row between wrap" style="margin-bottom:8px;gap:6px">
        <span class="tag ${myAlive ? 'ok' : 'accent'}">${myAlive ? '🟢 ' + L('แชท+เสียงคนเป็น (Alive)', 'Alive Chat & Voice') : '👻 ' + L('แชท+เสียงวิญญาณเท่านั้น (คนเป็นไม่ได้ยิน)', 'Ghost Only Chat & Voice')}</span>
        ${voice ? `<div class="row" style="gap:6px">
          <button type="button" class="btn3d sm ${voice.getState().micOn ? (myAlive ? 'emerald' : 'purple') : 'glass'}" id="mMicBtn">${voice.getState().micOn ? '🎙️ ON' : '🎙️ ' + L('เปิดไมค์', 'Mic')}</button>
          <button type="button" class="btn3d sm ${voice.getState().speakerOn ? 'glass' : 'orange'}" id="mSpkBtn">${voice.getState().speakerOn ? '🔊' : '🔇'}</button>
        </div>` : `<small style="color:#94a3b8">${myAlive ? L('แตะการ์ดผู้เล่นเพื่อโหวต', 'Tap a player to vote') : L('วิญญาณไม่มีสิทธิ์โหวต', 'Ghosts cannot vote')}</small>`}
      </div>
      <div class="lm-meet-grid">${list.map((p) => {
        const isRed = isImpView && p.role === 'imp';
        return `<button type="button" class="lm-vote-card ${p.alive ? '' : 'dead'}" data-v="${esc(p.id)}" ${p.alive && myAlive ? '' : 'disabled'} style="${isRed ? 'border-color:#ff3b5c;background:rgba(255,59,92,.14)' : ''}">
          <span class="lm-vdot" style="background:${esc(p.color || '#00c3b3')}"></span>
          <b class="ellipsis" style="${isRed ? 'color:#ff3b5c' : ''}">${isRed ? '🕵️ ' : ''}${esc(p.name)}</b>
          <small style="${isRed ? 'color:#fda4af' : ''}">${p.alive ? (isRed ? L('สายลับ (ทีมเดียวกัน)', 'Saboteur Ally') : myAlive ? L('แตะเพื่อโหวต', 'Tap to vote') : '🟢 Alive') : '🧊 Frozen'}</small>
        </button>`;
      }).join('')}
        <button type="button" class="lm-vote-card skip" data-v="skip" ${myAlive ? '' : 'disabled'}><span class="lm-vdot" style="background:#64748b"></span><b>⏭️ Skip Vote</b><small>${L('ข้ามการโหวต', 'Skip')}</small></button>
      </div>
      <div class="lm-meet-log" id="mLog">${log.filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      <form class="row" id="mChatForm" style="gap:6px;margin:8px 0">
        <input class="input grow" id="mChatIn" maxlength="200" placeholder="${myAlive ? L('พิมพ์ข้อความคุยในห้องประชุม…', 'Type a message to discuss…') : L('พิมพ์แชทวิญญาณ (คนเป็นมองไม่เห็น)…', 'Ghost chat (hidden from alive)…')}" style="background:rgba(4,10,20,.72);color:#f8fafc;border-color:rgba(255,255,255,.2)">
        <button type="submit" class="btn3d sm ${myAlive ? 'primary' : 'purple'}">➤ ${L('ส่ง', 'Send')}</button>
      </form>
      <div class="lm-qcards">${QUICK_CARDS().map((c) => `
        <button type="button" class="lm-qcard" data-say="${esc(c.ic + ' ' + L(c.th, c.en))}">${c.ic} ${esc(L(c.th, c.en))}</button>`).join('')}</div>
    </div>`,
    actions: [{ label: L('ข้ามโหวต / ปิด', 'Skip / Close'), kind: 'primary' }],
    onOpen: (m) => {
      const mLog = m.querySelector('#mLog');
      const impIds = new Set(list.filter((p) => isImpView && p.role === 'imp').map((p) => p.id));
      const appendMsg = (who, text, isGhost = false, senderId = '') => {
        const red = impIds.has(senderId);
        mLog.insertAdjacentHTML('beforeend', `<div style="${isGhost ? 'color:#c084fc;font-style:italic' : ''}">${isGhost ? '👻 ' : ''}<b style="${red ? 'color:#ff3b5c' : ''}">${red ? '🕵️ ' : ''}${esc(who)}:</b> ${esc(text)}</div>`);
        mLog.scrollTop = mLog.scrollHeight;
      };
      const sendTxt = async (tx) => {
        const clean = String(tx || '').trim();
        if (!clean) return;
        if (gameId && !preview) {
          const { rpc } = await import('../core/api.js');
          const r = await rpc('lm_chat_send', { p_game: gameId, p_body: clean });
          if (!r.ok) { appendMsg(L('คุณ', 'You'), clean, !myAlive); }
          else pollChat();
        } else {
          appendMsg(L('คุณ', 'You'), clean, !myAlive);
        }
        onSay?.(clean);
      };
      const pollChat = async () => {
        if (!gameId || preview || !m.isConnected) return;
        const { rpc } = await import('../core/api.js');
        const r = await rpc('lm_chat_list', { p_game: gameId, p_after: lastChatId }, { fresh: true });
        if (!r.ok || !r.data?.items?.length) return;
        r.data.items.forEach((it) => {
          lastChatId = Math.max(lastChatId, Number(it.id || 0));
          appendMsg(it.name || it.emp_id, it.body, it.channel === 'ghost', it.emp_id);
        });
      };
      if (gameId && !preview) {
        pollChat();
        chatPoll = setInterval(pollChat, 1800);
      }

      if (voice) {
        const mb = m.querySelector('#mMicBtn'), sb = m.querySelector('#mSpkBtn');
        if (mb) mb.onclick = async () => { const on = await voice.toggleMic(); mb.textContent = on ? '🎙️ ON' : '🎙️ ' + L('เปิดไมค์', 'Mic'); mb.className = `btn3d sm ${on ? (myAlive ? 'emerald' : 'purple') : 'glass'}`; };
        if (sb) sb.onclick = () => { const on = voice.toggleSpeaker(); sb.textContent = on ? '🔊' : '🔇'; sb.className = `btn3d sm ${on ? 'glass' : 'orange'}`; };
      }
      m.querySelector('#mChatForm').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const inp = m.querySelector('#mChatIn');
        const v = inp.value; inp.value = '';
        sendTxt(v);
      });
      m.addEventListener('click', (e) => {
        const s = e.target.closest('[data-say]');
        if (s) { sendTxt(s.dataset.say); return; }
        const v = e.target.closest('[data-v]');
        if (v && !v.disabled && !voted) {
          voted = v.dataset.v;
          m.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b === v));
          const who = voted === 'skip' ? 'Skip Vote' : (list.find((x) => x.id === voted)?.name || voted);
          mLog.insertAdjacentHTML('beforeend', `<div style="color:#5eead4"><b>🗳️ ${L(`คุณโหวต: ${who}`, `You voted: ${who}`)}</b></div>`);
          mLog.scrollTop = mLog.scrollHeight;
          onVote?.(voted);
          toast(L(`ส่งโหวต ${who} แล้ว!`, `Voted for ${who}!`));
        }
      });
    },
  }).then(() => {
    if (chatPoll) clearInterval(chatPoll);
    if (!voted && !preview) onVote?.('skip');
  });
}
