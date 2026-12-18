// js/views/season.js — SB Season Pass (Lv.1-100 · โทนสี SB Interlab + Mascot + Animation) + SB Wrapped รายเดือน
import { rpc, requestId } from '../core/api.js';
import { S, emit } from '../core/state.js';
import { L, esc, num, date, report, toast, modal, empty, $ } from '../core/ui.js';

export default async function season(view) {
  view.innerHTML = `<div class="page" style="max-width:1040px">
    <div class="page-head">
      <div class="row" style="gap:10px;align-items:center">
        <img src="img/brand/sb-icon-en.png" alt="" class="sp-head-logo">
        <div>
          <h2 style="margin:0">${L('SB Season Pass', 'SB Season Pass')}</h2>
          <small class="muted">${L('สะสมกิจกรรมประจำวัน อัปเลเวลปลดล็อกแต้มและของแต่งลิมิเต็ด', 'Complete daily activities to unlock points & limited cosmetics')}</small>
        </div>
      </div>
      <span class="spacer"></span>
      <button type="button" class="btn primary sm sp-wrap-btn" id="openWrap">✨ ${L('SB Wrapped ประจำเดือน', 'Monthly Wrapped')}</button>
    </div>
    <div id="spBody"><div class="skel" style="height:280px"></div></div></div>`;

  let data = null;
  const load = async () => {
    const r = await rpc('season_pass');
    if (!report(r) || !view.isConnected) return;
    data = r.data;
    paint();
  };

  const paint = () => {
    const box = $('#spBody', view);
    if (!data.enabled) {
      box.innerHTML = `<div class="card pad">${empty(L('ขณะนี้ยังไม่มี SB Season Pass ที่เปิดอยู่', 'No active SB Season Pass right now'), 'gift')}</div>${paintLocker()}`;
      return;
    }
    const s = data.season, act = data.actions, lv = data.level, claimed = new Set(data.claimed || []);
    const unclaimed = [];
    for (let i = 1; i <= lv; i++) if (!claimed.has(i)) unclaimed.push(i);
    const miles = data.milestones || [];
    const mileMap = Object.fromEntries(miles.map((m) => [m.level, m]));
    const pct = Math.round((100 * data.in_level) / Math.max(1, s.actions_per_level));
    const nextMile = miles.find((m) => m.level > lv);
    const kindNm = { title: L('ฉายา', 'Title'), name_fx: L('ชื่อสี', 'Name FX'), frame: L('กรอบ', 'Frame') };

    box.innerHTML = `
      <section class="sp-hero-banner">
        <div class="sp-aurora" aria-hidden="true"></div>
        <div class="sp-sheen" aria-hidden="true"></div>
        <div class="sp-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>

        <div class="sp-hero-grid">
          <div class="sp-hero-main">
            <div class="sp-live-row">
              <span class="sp-live-pill"><i class="sp-live-dot"></i> ${esc(s.code || 'SEASON 1')} · LIVE</span>
              <span class="sp-date-pill">📅 ${date(s.start_at)} – ${date(s.end_at)}</span>
            </div>

            <div class="sp-title-row">
              <div class="sp-lvl-badge">
                <small>LVL</small>
                <b>${lv}</b>
                <span>/${s.max_level}</span>
              </div>
              <div class="grow" style="min-width:190px">
                <h3 class="sp-hero-title">${esc(L(s.name_th, s.name_en || s.name_th))}</h3>
                <p class="sp-hero-sub">${L(`ทุก ${s.actions_per_level} กิจกรรม = 1 เลเวล · เวลปกติ +${s.pts_per_level} แต้ม · ทุกเวล 10 = ไอเทมลิมิเต็ด`, `${s.actions_per_level} activities = 1 lvl · +${s.pts_per_level} pt/lvl · Every 10th = Limited item`)}</p>
              </div>
            </div>

            <div class="sp-xp-box">
              <div class="row between small" style="margin-bottom:6px">
                <span>⚡ ${L(`กิจกรรมสะสม ${num(act.total)} ครั้ง`, `${num(act.total)} activities`)}</span>
                <b>${lv >= s.max_level ? '🏆 MAX LEVEL!' : L(`อีก ${s.actions_per_level - data.in_level} กิจกรรม → LVL ${lv + 1}`, `${s.actions_per_level - data.in_level} more → LVL ${lv + 1}`)}</b>
              </div>
              <div class="sp-bar"><i class="sp-bar-fill" style="width:${lv >= s.max_level ? 100 : pct}%"></i></div>
              <div class="row between wrap" style="margin-top:10px;gap:8px">
                ${nextMile ? `<span class="sp-next-mile">🎯 ${L(`เป้าหมายถัดไป Lv.${nextMile.level}:`, `Next milestone Lv.${nextMile.level}:`)} <b>${esc(nextMile.icon)} ${esc(L(nextMile.label_th, nextMile.label_en))}</b></span>`
                  : `<span class="sp-next-mile">👑 ${L('ปลดล็อกเป้าหมายครบทุกเลเวลแล้ว!', 'All milestones reached!')}</span>`}
                ${unclaimed.length
                  ? `<button type="button" class="btn primary sp-claim-btn" id="claimAll">🎁 ${L(`รับรางวัลทั้งหมด (${unclaimed.length} เวล)`, `Claim all (${unclaimed.length})`)}</button>`
                  : `<span class="sp-caught-pill">${lv > 0 ? '✅ ' + L('รับรางวัลครบแล้ว', 'All claimed') : '🚀 ' + L('เริ่มสะสมวันนี้!', 'Start today!')}</span>`}
              </div>
            </div>
          </div>

          <div class="sp-mascot-col">
            <div class="sp-mascot-stage">
              <span class="sp-orbit" aria-hidden="true"></span>
              <span class="sp-orbit sp-orbit-2" aria-hidden="true"></span>
              <img src="img/ui/st-champion.webp" alt="SB Season Pass Mascot" class="sp-mascot-img">
              <span class="sp-mascot-tag">✨ LV.${s.max_level} PASS</span>
            </div>
          </div>
        </div>

        <div class="sp-acts-bar">
          <span>✅ ${L('เช็คอิน', 'Check-in')} <b>${act.checkins}</b></span>
          <span>📰 ${L('อ่านข่าว', 'News')} <b>${act.news}</b></span>
          <span>🎯 ${L('ภารกิจ', 'Missions')} <b>${act.missions}</b></span>
          <span>👏 ${L('ชื่นชม', 'Kudos')} <b>${act.kudos}</b></span>
          <span>📷 QR <b>${act.qr}</b></span>
          <span>🧠 ${L('ควิซ', 'Quiz')} <b>${act.quiz}</b></span>
          <span>🎡 ${L('วงล้อ', 'Wheel')} <b>${act.wheel}</b></span>
        </div>
      </section>

      ${miles.length ? `<section class="card pad" style="margin-top:14px">
        <p class="card-title">🌟 ${L('ของรางวัลลิมิเต็ดประจำซีซัน (ทุกเลเวล 10)', 'Season Limited Rewards (Every 10th Level)')}</p>
        <div class="sp-mile-strip">${miles.map((m) => {
          const ok = m.level <= lv, got = claimed.has(m.level);
          return `<div class="sp-mile-card ${ok ? 'ok' : ''} ${got ? 'got' : ''}">
            <div class="row between"><span class="sp-mile-lv">Lv.${m.level}</span><span class="sp-mile-kind">${esc(kindNm[m.kind] || m.kind)}</span></div>
            <div class="sp-mile-ic">${esc(m.icon)}</div>
            <b class="ellipsis" title="${esc(L(m.label_th, m.label_en))}">${esc(L(m.label_th, m.label_en))}</b>
            <small>${got ? '✅ ' + L('รับแล้ว', 'Owned') : ok ? '🎁 ' + L('พร้อมรับ!', 'Ready!') : L(`อีก ${m.level - lv} เวล`, `${m.level - lv} lvls left`)}</small>
          </div>`;
        }).join('')}</div>
      </section>` : ''}

      <section class="card pad" style="margin-top:14px">
        <p class="card-title">🏆 ${L('เส้นทางรางวัล LVL 1 – ' + s.max_level, 'Reward Track LVL 1 – ' + s.max_level)}<span class="muted small">${L('แตะช่องที่สว่างเพื่อรับรางวัลทีละเลเวล หรือกดรับทั้งหมดด้านบน', 'Tap glowing tiles to claim')}</span></p>
        <div class="sp-track">${Array.from({ length: s.max_level }, (_, idx) => {
          const i = idx + 1, mi = mileMap[i], ok = i <= lv, got = claimed.has(i);
          return `<button type="button" class="sp-node ${mi ? 'mile' : ''} ${ok ? 'reach' : ''} ${got ? 'got' : ''}" data-lv="${i}" ${!ok || got ? 'disabled' : ''}>
            <span class="sp-n">Lv.${i}</span>
            <span class="sp-ic">${mi ? esc(mi.icon) : '🪙'}</span>
            <small class="ellipsis">${mi ? esc(L(mi.label_th, mi.label_en)) : `+${s.pts_per_level}`}</small>
            <em class="sp-st">${got ? '✓' : ok ? L('รับ!', 'Claim') : '🔒'}</em>
          </button>`;
        }).join('')}</div>
      </section>
      ${paintLocker()}`;
  };

  const paintLocker = () => {
    const items = data.unlocked || [], eq = data.equipped || {};
    const kindNm = { title: L('ฉายาใต้ชื่อ', 'Title'), name_fx: L('ชื่อสีไล่เฉด', 'Name FX'), frame: L('กรอบโปรไฟล์', 'Frame') };
    return `<section class="card pad" style="margin-top:14px">
      <p class="card-title">✨ ${L('ตู้ของแต่งโปรไฟล์ของฉัน (ปลดล็อกจาก Season Pass)', 'My Unlocked Cosmetics')}</p>
      ${items.length ? `<div class="sp-locker">${items.map((it) => {
        const on = eq[it.kind] === it.code;
        return `<div class="sp-item ${on ? 'on' : ''}">
          <span class="sp-item-ic">${esc(it.icon)}</span>
          <div class="grow"><b>${esc(L(it.label_th, it.label_en))}</b><br><small class="muted">${esc(kindNm[it.kind] || it.kind)} · Lv.${it.level}</small></div>
          <button type="button" class="btn sm ${on ? 'ghost' : 'primary'}" data-eq-k="${esc(it.kind)}" data-eq-c="${on ? '' : esc(it.code)}">${on ? L('ถอดออก', 'Unequip') : L('สวมใส่', 'Equip')}</button>
        </div>`;
      }).join('')}</div>`
      : `<p class="muted small">${L('อัปเลเวลถึง Lv.10, 20, 30... เพื่อปลดล็อกฉายาใต้ชื่อ ชื่อสีไล่เฉด และกรอบโปรไฟล์ลิมิเต็ด โชว์ได้ทั้งหน้าแรก โปรไฟล์ อันดับ และแชท!', 'Reach Lv.10, 20, 30... to unlock exclusive titles, gradient names & frames!')}</p>`}
    </section>`;
  };

  const openWrapped = async () => {
    const r = await rpc('my_wrapped');
    if (!report(r)) return;
    const w = r.data, a = w.actions || {};
    const slides = [
      { bg: 'nb-bg-cyber', mascot: true, ic: '✨', big: w.month, title: L('SB CARE Monthly Wrapped', 'SB CARE Monthly Wrapped'),
        sub: L(`สรุปผลงานประจำเดือนของ ${S.me?.name || ''}`, `Monthly recap for ${S.me?.name || ''}`) },
      { bg: 'nb-bg-mint', ic: '🪙', big: `+${num(w.points_earned)}`, title: L('แต้มที่คุณเก็บได้เดือนนี้', 'Points earned this month'),
        sub: L(`ติด Top ${w.top_pct}% ของบริษัท (อันดับ #${w.rank} จาก ${w.total_emps} คน)`, `Top ${w.top_pct}% of company (Rank #${w.rank} of ${w.total_emps})`) },
      { bg: 'nb-bg-sunset', ic: '🔥', big: `${num(a.total || 0)}`, title: L('กิจกรรมที่ทำสำเร็จเดือนนี้', 'Activities completed'),
        sub: L(`เช็คอิน ${a.checkins || 0} วัน · อ่านข่าว ${a.news || 0} · ภารกิจ ${a.missions || 0} · Season LVL ${w.season_level}`, `Check-ins ${a.checkins || 0} · News ${a.news || 0} · Missions ${a.missions || 0} · LVL ${w.season_level}`) },
      { bg: 'nb-bg-berry', ic: '💬', big: w.best_friend ? w.best_friend.name : '👏 ' + num(w.kudos_received),
        title: w.best_friend ? L('เพื่อนซี้ในแชทเดือนนี้', 'Top chat buddy this month') : L('คำชื่นชมที่ได้รับเดือนนี้', 'Kudos received this month'),
        sub: w.best_friend ? L(`คุยกันทั้งหมด ${num(w.best_friend.msgs)} ข้อความ · ได้รับคำชื่นชม ${w.kudos_received} ครั้ง`, `${num(w.best_friend.msgs)} messages · ${w.kudos_received} kudos received`)
          : L(`ส่งคำชื่นชมให้เพื่อน ${a.kudos || 0} ครั้ง`, `Sent ${a.kudos || 0} kudos to teammates`) },
    ];
    let idx = 0;
    const shareText = `✨ SB CARE Wrapped (${w.month})\n🪙 แต้มเดือนนี้: +${num(w.points_earned)} (Top ${w.top_pct}%)\n🔥 กิจกรรมรวม: ${num(a.total || 0)} ครั้ง (Season LVL ${w.season_level})\n✅ เช็คอิน ${a.checkins || 0} วัน · 📰 ข่าว ${a.news || 0} · 🎯 ภารกิจ ${a.missions || 0}\n#SBCARE #Wrapped`;
    modal({
      title: '✨ ' + L('SB Wrapped ประจำเดือน', 'Monthly SB Wrapped'),
      body: `<div id="wrCard"></div>
        <div class="row" style="justify-content:space-between;margin-top:12px">
          <button type="button" class="btn sm ghost" id="wrPrev">← ${L('ก่อนหน้า', 'Prev')}</button>
          <small class="muted" id="wrIdx">1 / ${slides.length}</small>
          <button type="button" class="btn sm primary" id="wrNext">${L('ถัดไป', 'Next')} →</button>
        </div>`,
      actions: [
        { label: '💬 ' + L('แชร์ลงแชททีม', 'Share to team chat'), kind: 'primary', run: async () => {
          const t = await rpc('my_team');
          if (!t.ok || !t.data.room) { toast(L('ยังไม่มีแชทกลุ่มทีม', 'No team chat'), 'bad'); return false; }
          const sr = await rpc('chat_send', { p_room: t.data.room, p_body: shareText, p_request_id: requestId() });
          return !!report(sr, L('แชร์ SB Wrapped ลงแชททีมแล้ว!', 'Shared to team chat!'));
        } },
        { label: L('ปิด', 'Close'), kind: 'ghost' },
      ],
      onOpen: (mm) => {
        const renderSlide = () => {
          const sl = slides[idx];
          mm.querySelector('#wrCard').innerHTML = `<div class="wr-slide ${sl.bg}">
            <span class="sp-sheen" aria-hidden="true"></span>
            ${sl.mascot ? `<img src="img/ui/st-champion.webp" alt="" class="wr-mascot">` : `<div class="wr-ic">${sl.ic}</div>`}
            <div class="wr-big">${esc(sl.big)}</div>
            <h3>${esc(sl.title)}</h3>
            <p>${esc(sl.sub)}</p></div>`;
          mm.querySelector('#wrIdx').textContent = `${idx + 1} / ${slides.length}`;
        };
        mm.querySelector('#wrPrev').onclick = () => { idx = (idx - 1 + slides.length) % slides.length; renderSlide(); };
        mm.querySelector('#wrNext').onclick = () => { idx = (idx + 1) % slides.length; renderSlide(); };
        renderSlide();
      },
    });
  };

  view.addEventListener('click', async (e) => {
    if (e.target.closest('#openWrap')) return openWrapped();
    if (e.target.closest('#claimAll') || e.target.closest('[data-lv]')) {
      const b = e.target.closest('#claimAll') || e.target.closest('[data-lv]');
      const lv = b.dataset.lv ? Number(b.dataset.lv) : 0;
      b.disabled = true;
      const r = await rpc('season_claim', { p_level: lv });
      if (!report(r)) { b.disabled = false; return; }
      if (r.data.balance != null) { S.balance = r.data.balance; emit('balance'); }
      toast(L(`รับรางวัลสำเร็จ ${r.data.claimed} เลเวล${r.data.points ? ` (+${r.data.points} แต้ม)` : ''}${r.data.items?.length ? ` · ปลดล็อก ${r.data.items.length} ของแต่ง!` : ''}`, `Claimed ${r.data.claimed} level(s)!`));
      import('../core/fx.js').then((f) => f.confetti({ count: 80 })).catch(() => {});
      load();
      return;
    }
    const eq = e.target.closest('[data-eq-k]');
    if (eq) {
      eq.disabled = true;
      const r = await rpc('cosmetic_equip', { p_kind: eq.dataset.eqK, p_code: eq.dataset.eqC || null });
      if (report(r, eq.dataset.eqC ? L('สวมใส่ของแต่งแล้ว!', 'Cosmetic equipped!') : L('ถอดของแต่งแล้ว', 'Unequipped'))) load();
      else eq.disabled = false;
    }
  });

  load();
}
