// js/admin/games.js — เกม: วงล้อเสี่ยงโชค (เปิด/ปิด · โหมดวันละครั้ง/สะสม · 5 ช่องรางวัล + โอกาส) · ของที่ต้องมอบ · ควิซรายวัน (เปิด/ปิด · แต้ม · คลังคำถาม)
// ค่าเริ่มต้น: ปิดทั้งสองเกม — เปิดเมื่อพร้อม
// #0112: การ์ด 🥕 กระต่ายปาแครอท — เปิด/ปิด · เวลาต่อตา · คะแนน/แต้มบริษัท (-1 = ไม่จำกัด) · สถิติ · 10 อันดับ · ล้างอันดับ (ฤดูกาลใหม่)
import { rpc } from '../core/api.js';
import { L, esc, icon, num, date, ago, report, modal, toast, confirmBox, $, $$ } from '../core/ui.js';
import { head } from './common.js';

const KINDS = () => [['points', L('แต้ม', 'Points')], ['reward', L('ของรางวัลในร้าน (ตัดสต็อก)', 'Shop reward (uses stock)')], ['gift', L('ของจาก HR (มอบเอง)', 'HR gift (hand over)')], ['none', L('ไม่ได้อะไร (ลุ้นใหม่)', 'Nothing (try again)')]];
const opt = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}" ${String(v ?? '') === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('');

export default async function gamesAdmin(view) {
  let D = null;
  view.innerHTML = head('star', L('เกม', 'Games'))
    + `<p class="muted small" style="margin:-6px 2px 12px">${L('ตั้งค่าเรทธนบัตรกระต่ายของทุกเกม · วงล้อเสี่ยงโชค · ควิซรายวัน · และเกมกระต่ายปาแครอท', 'Configure Bunny Bucks rates for all games · lucky wheel · daily quiz · carrot toss')}</p>
    <div id="bucks" style="margin-bottom:var(--gap)"><div class="card pad"><div class="skel"></div></div></div>
    <div id="carrot" style="margin-bottom:var(--gap)"><div class="card pad"><div class="skel"></div></div></div>
    <div id="wheel"><div class="card pad"><div class="skel"></div></div></div>
    <div id="gifts" style="margin-top:var(--gap)"></div>
    <div id="quiz" style="margin-top:var(--gap)"></div>`;

  const load = async () => {
    const r = await rpc('adm_games'); if (!report(r) || !view.isConnected) return;
    D = r.data; paintWheel(); paintGifts(); paintQuiz();
  };

  // ── 💵 เศรษฐกิจเกม & ธนบัตรกระต่าย (My Room Phase 1 · #0254) ──────────────────────
  let BK = null;
  const loadBucks = async () => {
    const r = await rpc('adm_bucks_rates_get'); if (!view.isConnected) return;
    if (!r.ok) { $('#bucks', view).innerHTML = ''; return; }
    BK = r.data; paintBucks();
  };
  const paintBucks = () => {
    const st = BK.stats || {}, rates = BK.rates || [];
    const tile = (v, t) => `<div class="cg-at"><b>${v}</b><small>${t}</small></div>`;
    $('#bucks', view).innerHTML = `<div class="card pad">
      <div class="row wrap between" style="gap:8px;margin-bottom:10px">
        <div class="row" style="gap:10px;align-items:center">
          <img src="img/room/bunny-bill.svg" alt="" style="width:46px;height:28px;object-fit:contain">
          <div>
            <p class="card-title" style="margin:0">💵 ${L('เศรษฐกิจเกม & ธนบัตรกระต่าย (SB Bunny Bucks)', 'Game Economy & SB Bunny Bucks')}</p>
            <small class="muted">${L('แยกขาดจากแต้มบริษัท 100% — ใช้ซื้อเฟอร์นิเจอร์ & แฟชั่นใน My House เท่านั้น', 'Completely separate from company points — used exclusively in My House Shop')}</small>
          </div>
        </div>
        <button type="button" class="btn sm" id="bkGrantBtn">🎁 ${L('แจก/ปรับธนบัตรกระต่าย', 'Grant / Adjust Bucks')}</button>
      </div>
      <div class="cg-atiles" style="margin-bottom:12px">
        ${tile(num(st.wallets || 0), L('พนักงานที่มีกระเป๋า', 'Active Wallets'))}
        ${tile(num(st.circulation || 0), L('ธนบัตรกระต่ายในระบบ', 'Total in Circulation'))}
        ${tile(num(st.earned_today || 0), L('แจกจากเกมวันนี้', 'Earned Today'))}
      </div>
      <div class="table-wrap"><table class="t" id="bkTbl">
        <thead><tr>
          <th>${L('เกม', 'Game')}</th>
          <th>${L('เปิดแจก', 'On')}</th>
          <th>🏆 ${L('ชนะได้ (💵)', 'Win')}</th>
          <th>🎮 ${L('ร่วมเล่นได้ (💵)', 'Play')}</th>
          <th>🔥 ${L('แชมป์ติดกัน +%/ตา', 'Streak +%/win')}</th>
          <th>⚡ ${L('ตัวคูณสูงสุด', 'Max Mult')}</th>
          <th>🛡️ ${L('เพดาน/วัน (-1=ไม่จำกัด)', 'Daily Cap')}</th>
        </tr></thead>
        <tbody>${rates.map((r) => `<tr data-gk="${esc(r.game_kind)}">
          <td><b>${esc(L(r.label_th, r.label_en))}</b></td>
          <td><label class="switch"><input type="checkbox" data-f="enabled" ${r.enabled ? 'checked' : ''}><span></span></label></td>
          <td><input class="input sm" type="number" min="0" max="10000" data-f="win_bucks" value="${r.win_bucks}" style="width:82px"></td>
          <td><input class="input sm" type="number" min="0" max="10000" data-f="play_bucks" value="${r.play_bucks}" style="width:82px"></td>
          <td><input class="input sm" type="number" min="0" max="200" data-f="streak_step_pct" value="${r.streak_step_pct}" style="width:76px"></td>
          <td><input class="input sm" type="number" min="1" max="5" step="0.25" data-f="streak_max_mult" value="${Number(r.streak_max_mult).toFixed(2)}" style="width:78px"></td>
          <td><input class="input sm" type="number" min="-1" max="100000" data-f="daily_cap" value="${r.daily_cap}" style="width:94px"></td>
        </tr>`).join('')}</tbody>
      </table></div>
      <div class="row" style="margin-top:10px;gap:8px">
        <button type="button" class="btn primary" id="bkSave">${icon('check', 16)} ${L('บันทึกเรทธนบัตรกระต่ายทุกเกม', 'Save All Game Rates')}</button>
        <small class="muted">${L('ตัวอย่าง: ชนะ 100 · แชมป์ติดกัน +25%/ตา สูงสุด ×2.0 → ตาที่ 2 ได้ 125 · ตาที่ 3 ได้ 150 · ตาที่ 5+ ได้ 200', 'Example: Win 100 · +25%/streak max ×2.0 → 2nd win 125, 3rd win 150, 5th+ win 200')}</small>
      </div>
    </div>`;
  };
  const saveBucks = async () => {
    const rows = [...$$('#bkTbl tbody tr', view)].map((tr) => ({
      game_kind: tr.dataset.gk,
      enabled: tr.querySelector('[data-f="enabled"]').checked,
      win_bucks: Number(tr.querySelector('[data-f="win_bucks"]').value) || 0,
      play_bucks: Number(tr.querySelector('[data-f="play_bucks"]').value) || 0,
      streak_step_pct: Number(tr.querySelector('[data-f="streak_step_pct"]').value) || 0,
      streak_max_mult: Number(tr.querySelector('[data-f="streak_max_mult"]').value) || 1,
      daily_cap: Number(tr.querySelector('[data-f="daily_cap"]').value),
    }));
    const r = await rpc('adm_bucks_rates_save', { p_rates: rows });
    if (report(r, L('บันทึกเรทธนบัตรกระต่ายทั้ง 4 เกมแล้ว!', 'Saved Bunny Bucks rates for all 4 games!'))) loadBucks();
  };
  const grantBucks = () => {
    modal({
      title: '🎁 ' + L('แจก / ปรับธนบัตรกระต่ายให้พนักงาน', 'Grant / Adjust Bunny Bucks'),
      body: `<div class="stack" style="gap:10px">
        <label class="f"><span>${L('รหัสพนักงาน (เช่น SB001)', 'Employee ID')}</span><input class="input" id="bgEmp" placeholder="EMP_ID"></label>
        <label class="f"><span>${L('จำนวนธนบัตรกระต่าย (ใส่ค่าลบเพื่อหักออก)', 'Amount (negative to deduct)')}</span><input class="input" type="number" id="bgAmt" value="500"></label>
        <label class="f"><span>${L('หมายเหตุ', 'Note')}</span><input class="input" id="bgNote" placeholder="${L('เช่น โบนัสกิจกรรมพิเศษ', 'e.g. Special event bonus')}"></label>
      </div>`,
      actions: [{ label: L('ยกเลิก', 'Cancel'), value: false }, { label: L('ยืนยัน', 'Confirm'), kind: 'primary', run: async (m) => {
        const emp = m.querySelector('#bgEmp').value.trim();
        const amt = Number(m.querySelector('#bgAmt').value);
        const note = m.querySelector('#bgNote').value.trim();
        if (!emp || !amt) { toast(L('กรอกรหัสพนักงานและจำนวนให้ครบ', 'Enter employee ID and amount'), 'bad'); return false; }
        const r = await rpc('adm_bucks_grant', { p_emp: emp, p_amount: amt, p_note: note || null });
        if (!report(r, L('ปรับยอดธนบัตรกระต่ายเรียบร้อย!', 'Bunny Bucks updated!'))) return false;
        loadBucks(); return true;
      } }],
    });
  };

  // ── กระต่ายปาแครอท ─────────────────────────────────────────────────────────────
  let CG = null;
  const loadCarrot = async () => {
    const r = await rpc('adm_cg'); if (!view.isConnected) return;
    if (!r.ok) { $('#carrot', view).innerHTML = ''; return; }
    CG = r.data; paintCarrot();
  };
  const paintCarrot = () => {
    const c = CG, w = c.reward || {}, unl = (n) => Number(n) < 0;
    const tile = (v, t) => `<div class="cg-at"><b>${v}</b><small>${t}</small></div>`;
    $('#carrot', view).innerHTML = `<div class="card pad"><p class="card-title">🥕 ${L('กระต่ายปาแครอท', 'Bunny carrot toss')}<span class="spacer"></span>
        <a class="btn sm ghost" href="/#/carrot" target="_blank" rel="noopener">${L('เปิดหน้าเกม', 'Open game')} ↗</a></p>
      <div class="cg-atiles">${tile(num(c.games_today), L('เกมวันนี้', 'Games today'))}${tile(num(c.live_now), L('กำลังเล่น', 'Live now'))}${tile(num(c.players), L('คนเคยเล่น', 'Players'))}
        ${tile(num(c.games_total), L('เกมทั้งหมด', 'Total games'))}${tile(num(c.points_total), L('แต้มที่แจกจากเกม', 'Points given'))}${tile(num(c.points_today), L('แต้มวันนี้', 'Points today'))}</div>
      <div class="row wrap" style="gap:16px;align-items:end;margin:12px 0">
        <label class="row" style="gap:8px"><label class="switch"><input type="checkbox" id="cgOn" ${c.enabled ? 'checked' : ''}><span></span></label><b>${L('เปิดให้เล่น', 'Open to play')}</b></label>
        <label class="f" style="width:150px"><span>${L('เวลาต่อตา (วิ · 8–60)', 'Turn time (s · 8–60)')}</span><input class="input" type="number" min="8" max="60" id="cgSec" value="${c.turn_sec}"></label></div>
      <p class="card-title" style="margin:6px 0">${L('คะแนน', 'Scoring')}</p>
      <div class="seg" id="cgMode" style="margin-bottom:10px"><button type="button" data-gm="0" class="${w.give_points ? '' : 'on'}">🏆 ${L('แข่งอันดับอย่างเดียว (ไม่ให้แต้ม)', 'Ranking only (no points)')}</button>
        <button type="button" data-gm="1" class="${w.give_points ? 'on' : ''}">🪙 ${L('ให้แต้มบริษัท', 'Give company points')}</button></div>
      <div class="row wrap cg-rw" id="cgRw" style="gap:12px;align-items:end" ${w.give_points ? '' : 'hidden'}>
        <label class="f" style="width:150px"><span>${L('ชนะครบทุกกี่ครั้ง', 'Every N wins')}</span><input class="input" type="number" min="1" max="1000" id="cgEvery" value="${w.every}"></label>
        <label class="f" style="width:150px"><span>${L('ได้กี่แต้ม', 'Points')}</span><input class="input" type="number" min="0" max="1000" id="cgPts" value="${w.points}"></label>
        <label class="f" style="width:170px"><span>${L('แต้มสูงสุดต่อวัน (-1 = ไม่จำกัด)', 'Max points/day (-1 = no limit)')}</span><input class="input" type="number" min="-1" max="100000" id="cgCap" value="${w.daily_cap}"></label>
        <label class="f" style="width:190px"><span>${L('ชนะคนเดิมนับได้/วัน (-1 = ไม่จำกัด)', 'Wins vs same player/day (-1 = no limit)')}</span><input class="input" type="number" min="-1" max="100" id="cgSame" value="${w.same_opp}"></label>
        <label class="f" style="width:170px"><span>${L('ยอมแพ้ก่อนกี่วิ ไม่นับ', 'Early forfeit not counted (s)')}</span><input class="input" type="number" min="0" max="300" id="cgMin" value="${w.min_sec}"></label></div>
      <p class="muted small" style="margin:8px 2px">${L('อันดับในเกม (คะแนน / ชนะรวม) นับทุกเกมเสมอ ชนะใครก็นับ · แต้มบริษัทนับเฉพาะชนะ KO หรือคู่แข่งยอมแพ้หลังเวลาที่ตั้ง · -1 = ไม่จำกัด · 0 = ไม่นับเลย · ปิดให้แต้มแล้ว แต้มที่ให้ไปแล้วไม่ถูกดึงคืน',
        'In-game boards always count every win · company points count KO wins or late forfeits only · -1 = no limit · 0 = none · turning points off never takes back points already given')}</p>
      <div class="row" style="gap:8px"><button class="btn primary" id="cgSave">${icon('check', 16)} ${L('บันทึกเกมปาแครอท', 'Save carrot game')}</button>
        <span class="spacer"></span><button class="btn danger" id="cgReset">${L('ล้างอันดับ (เริ่มฤดูกาลใหม่)', 'Reset board (new season)')}</button></div>
      <details style="margin-top:12px"><summary class="card-title">${L('10 อันดับแรก (คะแนน)', 'Top 10 (score)')}</summary>
        <div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>${L('ชื่อ', 'Name')}</th><th>${L('คะแนน', 'Score')}</th><th>${L('ชนะ', 'W')}</th><th>${L('แพ้', 'L')}</th><th>${L('แต้มที่ได้', 'Points earned')}</th></tr></thead>
        <tbody>${c.top.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td><b>${num(p.score)}</b></td><td>${num(p.wins)}</td><td>${num(p.losses)}</td><td>${num(p.reward_pts)}</td></tr>`).join('')
          || `<tr><td colspan="6" class="muted">${L('ยังไม่มีใครเล่น', 'No games yet')}</td></tr>`}</tbody></table></div>
        ${c.seasons.length ? `<p class="muted small">${L('ฤดูกาลก่อน', 'Past seasons')}: ${c.seasons.map((x) => `${date(x.ended_at)}${x.top ? ` — 🥇 ${esc(x.top.name || '')} (${num(x.top.score)})` : ''}`).join(' · ')}</p>` : ''}</details></div>`;
  };
  const saveCarrot = async () => {
    const n = (id) => Number($('#' + id, view).value);
    const give = $('#cgMode [data-gm="1"]', view).classList.contains('on');
    const r = await rpc('adm_cg_save', { p_data: { enabled: $('#cgOn', view).checked, turn_sec: n('cgSec'),
      reward: { give_points: give, every: n('cgEvery'), points: n('cgPts'), daily_cap: n('cgCap'), same_opp: n('cgSame'), min_sec: n('cgMin') } } });
    if (report(r, L('บันทึกเกมปาแครอทแล้ว', 'Carrot game saved'))) loadCarrot();
  };

  // ── วงล้อ ───────────────────────────────────────────────────────────────────
  const pct = () => {
    const rows = $$('[data-slot]', view).map((tr) => Number($('[name=weight]', tr).value) || 0);
    const t = rows.reduce((a, b) => a + b, 0) || 1;
    $$('[data-slot]', view).forEach((tr, i) => { $('.w-pct', tr).textContent = `${(100 * rows[i] / t).toFixed(1)}%`; });
  };
  const kindUi = (tr) => {
    const k = $('[name=kind]', tr).value;
    $('[name=points]', tr).hidden = k !== 'points'; $('[name=reward_id]', tr).hidden = k !== 'reward';
  };
  const paintWheel = () => {
    const w = D.wheel || {};
    $('#wheel', view).innerHTML = `<div class="card pad"><p class="card-title">🎡 ${L('วงล้อเสี่ยงโชค', 'Lucky wheel')}<span class="spacer"></span>
        <span class="muted small" style="font-weight:500">${L('หมุนวันนี้', 'Spins today')} ${num(D.spins_today)}</span></p>
      <div class="row wrap" style="gap:16px;align-items:end;margin-bottom:12px">
        <label class="row" style="gap:8px"><label class="switch"><input type="checkbox" id="wOn" ${w.enabled ? 'checked' : ''}><span></span></label><b>${L('เปิดให้เล่น', 'Open to play')}</b></label>
        <label class="f"><span>${L('สิทธิ์หมุน', 'Spins')}</span><select class="input" id="wMode">${opt([['daily', L('วันละครั้ง (ไม่สะสม)', 'Once a day (no banking)')], ['accumulate', L('วันละครั้ง สะสมได้', 'Once a day, can bank')]], w.mode || 'daily')}</select></label>
        <label class="f" style="width:150px" id="wMaxBox"><span>${L('สะสมสูงสุด (ครั้ง)', 'Max banked')}</span><input class="input" type="number" min="1" max="30" id="wMax" value="${w.max_bank ?? 7}"></label></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>${L('ชื่อช่อง (ไทย)', 'Label (Thai)')}</th><th>${L('อังกฤษ', 'English')}</th><th>${L('ประเภท', 'Type')}</th><th>${L('รางวัล', 'Prize')}</th>
        <th>${L('น้ำหนักโอกาส', 'Weight')}</th><th>${L('โอกาส', 'Chance')}</th><th>${L('สี', 'Colour')}</th></tr></thead><tbody>
        ${D.slots.map((s) => `<tr data-slot="${s.slot}"><td><b>${s.slot}</b></td>
          <td><input class="input" name="label_th" maxlength="40" value="${esc(s.label_th)}" style="min-width:130px"></td>
          <td><input class="input" name="label_en" maxlength="40" value="${esc(s.label_en || '')}" style="min-width:100px"></td>
          <td><select class="input" name="kind">${opt(KINDS(), s.kind)}</select></td>
          <td><input class="input" type="number" name="points" min="0" max="10000" value="${s.points}" style="width:100px" title="${L('แต้ม', 'Points')}">
            <select class="input" name="reward_id" style="min-width:150px"><option value="">${L('— เลือกของ —', '— pick —')}</option>${D.rewards.map((r) => `<option value="${r.id}" ${r.id === s.reward_id ? 'selected' : ''}>${esc(r.name)} (${L('เหลือ', 'stock')} ${r.stock})</option>`).join('')}</select></td>
          <td><input class="input" type="number" name="weight" min="0" max="1000" value="${s.weight}" style="width:90px"></td>
          <td class="w-pct small"></td>
          <td><input class="input" type="color" name="color" value="${esc(s.color)}" style="padding:2px;height:38px;width:56px"></td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted small" style="margin:8px 2px">${L('โอกาส = น้ำหนักช่อง ÷ น้ำหนักรวม · ใส่ 0 = ไม่มีวันออก · ของในร้านที่สต็อกหมดจะไม่ถูกสุ่มอัตโนมัติ · ของในร้าน = สร้างรายการแลก (0 แต้ม) ให้ HR ดำเนินการเหมือนแลกปกติ · ของจาก HR = แจ้งเตือนผู้ดูแลของรางวัล แล้วกด "มอบแล้ว" ด้านล่าง',
        'Chance = weight ÷ total · 0 = never · out-of-stock shop items are skipped · shop reward creates a 0-point redemption for HR · HR gift notifies reward admins; mark it handed over below')}</p>
      <button class="btn primary" id="wSave">${icon('check', 16)} ${L('บันทึกวงล้อ', 'Save wheel')}</button></div>`;
    $$('[data-slot]', view).forEach(kindUi); pct();
    $('#wMaxBox', view).hidden = $('#wMode', view).value !== 'accumulate';
  };
  const saveWheel = async () => {
    const slots = $$('[data-slot]', view).map((tr) => ({ slot: Number(tr.dataset.slot), label_th: $('[name=label_th]', tr).value, label_en: $('[name=label_en]', tr).value,
      kind: $('[name=kind]', tr).value, points: Number($('[name=points]', tr).value) || 0, reward_id: $('[name=reward_id]', tr).value, weight: Number($('[name=weight]', tr).value) || 0, color: $('[name=color]', tr).value }));
    const on = $('#wOn', view).checked;
    if (on && !slots.some((s) => s.weight > 0)) return toast(L('ต้องมีอย่างน้อย 1 ช่องที่น้ำหนักมากกว่า 0', 'At least one slot needs weight > 0'), 'err');
    const r = await rpc('adm_wheel_save', { p_data: { enabled: on, mode: $('#wMode', view).value, max_bank: Number($('#wMax', view).value) || 7, slots } });
    if (report(r, on ? L('บันทึกแล้ว — วงล้อเปิดให้เล่น', 'Saved — wheel is open') : L('บันทึกแล้ว (วงล้อปิดอยู่)', 'Saved (wheel is off)'))) load();
  };

  // ── ของจาก HR ที่ต้องมอบ ─────────────────────────────────────────────────────────
  const paintGifts = () => {
    const g = D.gifts, wait = g.filter((x) => !x.fulfilled_at);
    $('#gifts', view).innerHTML = g.length ? `<div class="card pad"><p class="card-title">🎁 ${L('ของจาก HR ที่ได้จากวงล้อ', 'HR gifts won on the wheel')}
        ${wait.length ? `<span class="tag warn">${L('รอมอบ', 'To hand over')} ${wait.length}</span>` : ''}</p>
      <div class="table-wrap"><table class="t"><thead><tr><th>${L('พนักงาน', 'Employee')}</th><th>${L('ได้', 'Prize')}</th><th>${L('เมื่อ', 'When')}</th><th></th></tr></thead><tbody>
      ${g.map((x) => `<tr class="${x.fulfilled_at ? 'muted' : ''}"><td><b>${esc(x.name)}</b> <small class="muted">${esc(x.emp_id)} · ${esc(x.dept || '')}</small></td><td>${esc(x.label)}</td><td class="small">${ago(x.at)}</td>
        <td>${x.fulfilled_at ? `<span class="tag ok">${L('มอบแล้ว', 'Handed over')} ${date(x.fulfilled_at)}</span>` : `<button class="btn sm" data-ful="${x.id}">${icon('check', 14)} ${L('มอบแล้ว', 'Mark handed over')}</button>`}</td></tr>`).join('')}
      </tbody></table></div></div>` : '';
  };

  // ── ควิซ V2 (ตั้งเวลาเปิด-ปิดล่วงหน้า · แต้มรายข้อ · เปิด/ปิดรายข้อ · ตอบได้ครั้งเดียว) ──
  const toLocalInput = (iso) => {
    if (!iso) return '';
    const d = new Date(new Date(iso).getTime() + 7 * 3600e3);
    return d.toISOString().slice(0, 16);
  };
  const fromLocalInput = (v) => (v ? `${v}:00+07:00` : '');
  const fmtDt = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleString(L('th-TH', 'en-GB'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  const qStatusTag = (x) => {
    if (x.enabled === false) return `<span class="tag">⏸️ ${L('ปิดอยู่', 'Off')}</span>`;
    if (x.is_live) return `<span class="tag ok">🟢 ${L('กำลังทำงาน', 'Live now')}</span>`;
    const now = Date.now();
    if (x.starts_at && new Date(x.starts_at).getTime() > now) return `<span class="tag warn">⏰ ${L('รอถึงเวลา', 'Scheduled')}</span>`;
    if (x.ends_at && new Date(x.ends_at).getTime() < now) return `<span class="tag">⌛ ${L('จบแล้ว', 'Ended')}</span>`;
    return `<span class="tag accent">🎲 ${L('คลังสุ่ม', 'Pool')}</span>`;
  };
  const paintQuiz = () => {
    const q = D.quiz || {};
    const liveCnt = (D.questions || []).filter((x) => x.is_live).length;
    $('#quiz', view).innerHTML = `<div class="card pad"><p class="card-title">🧠 ${L('ควิซรายวัน V2 (ตั้งเวลาทำงานล่วงหน้า & แต้มรายข้อ)', 'Daily Quiz V2 (Scheduler & Per-Question Points)')}
        <span class="tag accent" style="margin-left:8px">🟢 ${L(`กำลังเปิดอยู่ ${liveCnt} ข้อ`, `${liveCnt} live now`)}</span></p>
      <div class="row wrap" style="gap:16px;align-items:end;margin-bottom:12px">
        <label class="row" style="gap:8px"><label class="switch"><input type="checkbox" id="qOn" ${q.enabled ? 'checked' : ''}><span></span></label><b>${L('เปิดระบบควิซ', 'Enable quiz system')}</b></label>
        <label class="f" style="width:170px"><span>${L('แต้มเริ่มต้นต่อข้อ', 'Default pts/question')}</span><input class="input" type="number" min="0" max="1000" id="qPts" value="${q.points ?? 5}"></label>
        <button class="btn primary" id="qSave">${icon('check', 16)} ${L('บันทึก', 'Save')}</button><span class="spacer"></span>
        <button class="btn primary" id="qAdd">${icon('plus', 16)} ${L('เพิ่มคำถามใหม่', 'Add question')}</button></div>
      <p class="muted small" style="margin:0 2px 10px">${L('ตั้ง ว/ด/ป + เวลาเปิด-ปิดล่วงหน้าได้หลายคำถามพร้อมกัน (เช่น ตั้งชุดวันจันทร์ 5 ข้อ 09:00–18:00) · แต่ละข้อกำหนดแต้มและเปิด/ปิดแยกได้ · พนักงานตอบได้ข้อละ 1 ครั้งแล้วเฉลยสีเขียว/แดงตอนตอบครบทุกข้อ',
        'Schedule multiple questions ahead with start/end date & time, custom points, and per-question toggle · One-time answer per question with green/red review at completion')}</p>
      ${D.questions.length ? `<div class="table-wrap"><table class="t"><thead><tr>
        <th>${L('เปิด/ปิด', 'On')}</th><th>${L('สถานะ', 'Status')}</th><th>${L('คำถาม & ข้อที่ถูก', 'Question & Answer')}</th>
        <th>${L('แต้ม', 'Pts')}</th><th>${L('กำหนดเวลาทำงาน', 'Schedule')}</th><th>${L('ตอบ/ถูก', 'Ans/OK')}</th><th></th></tr></thead><tbody>
        ${D.questions.map((x) => `<tr class="${x.enabled === false ? 'muted' : ''}">
          <td><label class="switch"><input type="checkbox" data-qtog="${x.id}" ${x.enabled !== false ? 'checked' : ''}><span></span></label></td>
          <td style="white-space:nowrap">${qStatusTag(x)}</td>
          <td><b>${esc(x.question)}</b><br><small style="color:#10b981;font-weight:700">✓ ${'ABCD'[x.answer]}: ${esc(x.choices?.[x.answer] || '')}</small></td>
          <td><span class="tag accent">+${num(x.points ?? q.points ?? 5)}</span></td>
          <td class="small" style="white-space:nowrap">${x.starts_at || x.ends_at
            ? `${x.starts_at ? `▶ ${esc(fmtDt(x.starts_at))}` : L('เปิดทันที', 'Now')}<br>${x.ends_at ? `⏹ ${esc(fmtDt(x.ends_at))}` : L('ไม่กำหนดปิด', 'No end')}`
            : x.day ? `📅 ${date(x.day)}` : `<span class="muted">${L('คลังสุ่มรายวัน', 'Daily pool')}</span>`}</td>
          <td class="small">${num(x.answers)} / ${num(x.correct)}</td>
          <td style="white-space:nowrap"><button class="btn sm" data-qe="${x.id}">${icon('edit', 14)}</button> <button class="btn sm ghost" data-qx="${x.id}" title="${L('เก็บเข้าคลัง', 'Archive')}">${icon('archive', 14)}</button></td></tr>`).join('')}
      </tbody></table></div>` : `<p class="muted small">${L('ยังไม่มีคำถาม — เพิ่มอย่างน้อย 1 ข้อก่อนเปิด', 'No questions yet — add at least one before opening')}</p>`}</div>`;
  };
  const saveQ = (x) => rpc('adm_quiz_question_save', { p_data: x });
  const editQ = (x) => modal({ title: x ? L('แก้ไขคำถามควิซ', 'Edit quiz question') : L('เพิ่มคำถามควิซใหม่', 'Add quiz question'), wide: true,
    body: `<form id="qf" class="stack">
      <label class="f"><span>${L('คำถาม (ไทย)', 'Question (Thai)')} *</span><textarea class="input" name="question" rows="2" maxlength="300">${esc(x?.question || '')}</textarea></label>
      <label class="f"><span>${L('คำถาม (อังกฤษ · ไม่บังคับ)', 'Question (English · optional)')}</span><input class="input" name="question_en" maxlength="300" value="${esc(x?.question_en || '')}"></label>
      <div><p class="card-title" style="margin:4px 0 6px">${L('ตัวเลือก (2–4 ข้อ) · ติ๊กวงกลมหน้าข้อที่ถูกต้องเพื่อคำนวณคะแนน', 'Choices (2–4) · tick the correct answer')}</p>
      ${[0, 1, 2, 3].map((i) => `<div class="row" style="gap:8px;margin-bottom:6px"><input type="radio" name="answer" value="${i}" ${(x?.answer ?? 0) === i ? 'checked' : ''} aria-label="${L('ข้อถูก', 'Correct')} ${'ABCD'[i]}">
        <b>${'ABCD'[i]}</b><input class="input grow" name="c${i}" maxlength="120" value="${esc(x?.choices?.[i] || '')}" placeholder="${i < 2 ? L('จำเป็น', 'Required') : L('ไม่ใส่ก็ได้', 'Optional')}"></div>`).join('')}</div>
      <div class="form-grid">
        <label class="f"><span>🪙 ${L('คะแนนเมื่อตอบถูก (รายข้อ)', 'Points for correct answer')}</span><input class="input" type="number" name="points" min="0" max="1000" value="${x?.points ?? D?.quiz?.points ?? 5}"></label>
        <label class="f"><span>🔢 ${L('ลำดับข้อ (น้อยขึ้นก่อน)', 'Sort order')}</span><input class="input" type="number" name="sort_order" min="0" max="999" value="${x?.sort_order ?? 0}"></label>
      </div>
      <div class="f" style="padding:10px 12px;border-radius:12px;background:rgba(0,195,179,.08);border:1px solid rgba(0,195,179,.28)">
        <div class="row wrap between" style="gap:6px;margin-bottom:8px">
          <b class="small">⏰ ${L('ตั้งวัน-เวลาทำงานอัตโนมัติล่วงหน้า (ว่าง = คลังสุ่ม)', 'Schedule Auto Start/End Date & Time (blank = pool)')}</b>
          <div class="row wrap" style="gap:5px">
            <button type="button" class="btn sm ghost" id="qPreMon">📅 ${L('วันจันทร์หน้า 09:00–18:00', 'Next Mon 09–18')}</button>
            <button type="button" class="btn sm ghost" id="qPreNow">⚡ ${L('เปิดวันนี้ทั้งวัน', 'Today all day')}</button>
            <button type="button" class="btn sm ghost" id="qPreClr">${L('ล้างเวลา', 'Clear')}</button>
          </div>
        </div>
        <div class="form-grid">
          <label class="f"><span>▶ ${L('เริ่มเปิดให้ตอบ (ว/ด/ป เวลา)', 'Starts at')}</span><input class="input" type="datetime-local" name="starts_at" value="${esc(toLocalInput(x?.starts_at))}"></label>
          <label class="f"><span>⏹ ${L('ปิดรับคำตอบ (ว/ด/ป เวลา)', 'Ends at')}</span><input class="input" type="datetime-local" name="ends_at" value="${esc(toLocalInput(x?.ends_at))}"></label>
        </div>
        <label class="check" style="margin-top:8px"><input type="checkbox" name="enabled" ${x?.enabled !== false ? 'checked' : ''}><span class="small">${L('เปิดใช้งานคำถามข้อนี้ (ปิดพักไว้ชั่วคราวได้)', 'Question enabled (uncheck to pause)')}</span></label>
      </div>
      <label class="f"><span>💡 ${L('คำอธิบายเฉลยสั้นๆ (แสดงตอนเฉลยท้ายสุด)', 'Explanation (shown in final review)')}</span><input class="input" name="reason" maxlength="300" value="${esc(x?.reason || '')}"></label></form>`,
    onOpen: (m) => {
      const f = $('#qf', m);
      const pad = (n) => String(n).padStart(2, '0');
      const fmtYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      m.querySelector('#qPreMon')?.addEventListener('click', () => {
        const d = new Date();
        const add = ((8 - d.getDay()) % 7) || 7;
        d.setDate(d.getDate() + add);
        const ymd = fmtYmd(d);
        f.starts_at.value = `${ymd}T09:00`;
        f.ends_at.value = `${ymd}T18:00`;
      });
      m.querySelector('#qPreNow')?.addEventListener('click', () => {
        const ymd = fmtYmd(new Date());
        f.starts_at.value = `${ymd}T00:00`;
        f.ends_at.value = `${ymd}T23:59`;
      });
      m.querySelector('#qPreClr')?.addEventListener('click', () => { f.starts_at.value = ''; f.ends_at.value = ''; });
    },
    actions: [{ label: L('ยกเลิก', 'Cancel') }, { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
      const f = $('#qf', m);
      const ch = [0, 1, 2, 3].map((i) => f[`c${i}`].value.trim());
      let ans = Number(f.querySelector('[name=answer]:checked')?.value ?? 0);
      if (!ch[ans]) return toast(L('ข้อที่ติ๊กว่าถูกต้องมีข้อความ', 'The ticked choice needs text'), 'err'), false;
      const kept = ch.map((c, i) => [c, i]).filter(([c]) => c);
      ans = kept.findIndex(([, i]) => i === ans);
      const r = await saveQ({
        id: x?.id, question: f.question.value, question_en: f.question_en.value,
        choices: kept.map(([c]) => c), answer: ans, reason: f.reason.value,
        points: Number(f.points.value) || 0, sort_order: Number(f.sort_order.value) || 0,
        starts_at: fromLocalInput(f.starts_at.value), ends_at: fromLocalInput(f.ends_at.value),
        enabled: !!f.enabled.checked, day: '',
      });
      if (!report(r, L('บันทึกคำถามเรียบร้อยแล้ว', 'Saved'))) return false; load();
    } }] });

  view.addEventListener('input', (e) => { if (e.target.name === 'weight') pct(); });
  view.addEventListener('change', async (e) => {
    if (e.target.name === 'kind') kindUi(e.target.closest('tr'));
    if (e.target.id === 'wMode') $('#wMaxBox', view).hidden = e.target.value !== 'accumulate';
    const qt = e.target.closest('[data-qtog]');
    if (qt) {
      const r = await rpc('adm_quiz_question_toggle', { p_id: Number(qt.dataset.qtog), p_enabled: qt.checked });
      if (report(r, qt.checked ? L('เปิดใช้งานคำถามแล้ว', 'Question enabled') : L('ปิดพักคำถามแล้ว', 'Question paused'))) load();
    }
  });
  view.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('#bkSave')) return saveBucks();
    if (t.closest('#bkGrantBtn')) return grantBucks();
    if (t.closest('#wSave')) return saveWheel();
    if (t.closest('#cgSave')) return saveCarrot();
    const gm = t.closest('[data-gm]');
    if (gm) { $$('#cgMode [data-gm]', view).forEach((b) => b.classList.toggle('on', b === gm)); $('#cgRw', view).hidden = gm.dataset.gm !== '1'; return; }
    if (t.closest('#cgReset')) {
      if (!(await confirmBox(L('ล้างอันดับเกมปาแครอท?', 'Reset the carrot game board?'), L('คะแนน ชนะ แพ้ ของทุกคนจะเริ่มที่ 0 · อันดับเดิมถูกเก็บไว้ในประวัติฤดูกาล · ประวัติเกม ชุดลงสนาม และความคืบหน้าแต้มไม่หาย',
        'Everyone\'s score/wins/losses go back to 0 · the old board is archived · game history, outfits and points progress stay'), L('ล้างอันดับ', 'Reset'), 'danger'))) return;
      if (report(await rpc('adm_cg_reset'), L('เริ่มฤดูกาลใหม่แล้ว', 'New season started'))) loadCarrot();
      return;
    }
    const f = t.closest('[data-ful]');
    if (f) { const r = await rpc('adm_wheel_fulfill', { p_id: Number(f.dataset.ful) }); if (report(r, L('บันทึกว่ามอบแล้ว', 'Marked as handed over'))) load(); return; }
    if (t.closest('#qSave')) {
      const on = $('#qOn', view).checked;
      if (on && !D.questions.length) return toast(L('เพิ่มคำถามก่อนเปิดควิซ', 'Add a question before opening the quiz'), 'err');
      const r = await rpc('adm_quiz_save', { p_data: { enabled: on, points: Number($('#qPts', view).value) || 0 } });
      if (report(r, on ? L('บันทึกแล้ว — ควิซเปิดให้เล่น', 'Saved — quiz is open') : L('บันทึกแล้ว (ควิซปิดอยู่)', 'Saved (quiz is off)'))) load();
      return;
    }
    if (t.closest('#qAdd')) return editQ(null);
    const qe = t.closest('[data-qe]'); if (qe) return editQ(D.questions.find((x) => x.id === Number(qe.dataset.qe)));
    const qx = t.closest('[data-qx]');
    if (qx) {
      const x = D.questions.find((q) => q.id === Number(qx.dataset.qx));
      if (!(await confirmBox(L('เก็บคำถามนี้?', 'Archive this question?'), L('คำถามจะไม่ถูกสุ่มอีก ประวัติคำตอบยังอยู่', 'It will no longer be picked; past answers stay')))) return;
      const r = await saveQ({ ...x, status: 'archived' }); if (report(r, L('เก็บแล้ว', 'Archived'))) load();
    }
  });
  load(); loadCarrot(); loadBucks();
}
