// js/admin/social.js — 📊 Social Engagement Dashboard & Executive Report (Facebook + IG + TikTok)
import { rpc, gas } from '../core/api.js';
import { L, esc, num, ago, report, toast, modal, empty, $ } from '../core/ui.js';
import { areaChart, dualTrendChart, hbarList, wireCharts } from './charts.js';

const PLATS = {
  facebook: { label: 'Facebook', ic: '📘', color: '#1877f2' },
  instagram: { label: 'Instagram', ic: '📸', color: '#e1306c' },
  tiktok: { label: 'TikTok', ic: '🎵', color: '#00c3b3' },
};

const pctDelta = (cur, prev) => {
  const c = Number(cur || 0), p = Number(prev || 0);
  if (!p) return c > 0 ? { txt: '+100%', cls: 'ok' } : { txt: '0%', cls: '' };
  const d = Math.round(((c - p) / p) * 100);
  return { txt: `${d >= 0 ? '+' : ''}${d}%`, cls: d > 0 ? 'ok' : d < 0 ? 'bad' : '' };
};

export default async function social(view) {
  let days = 30, platform = 'all', data = null, cfg = { facebook: false, instagram: false, tiktok: false };

  view.innerHTML = `<div class="page soc-page" style="max-width:1180px">
    <div class="page-head soc-no-print">
      <div>
        <h2 style="margin:0">📊 ${L('Social Engagement & Report', 'Social Engagement & Report')}</h2>
        <small class="muted">${L('ติดตามยอด Facebook / IG / TikTok เทียบกับกิจกรรมใน SB CARE เพื่อวัดผล Engagement จริง', 'Track Facebook / IG / TikTok metrics alongside SB CARE activity impact')}</small>
      </div>
      <span class="spacer"></span>
      <button type="button" class="btn sm primary" id="sSync">↻ ${L('ซิงก์ Facebook / IG', 'Sync Meta API')}</button>
      <button type="button" class="btn sm" id="sAdd">+ ${L('บันทึกยอดรายวัน', 'Log Daily')}</button>
      <button type="button" class="btn sm" id="sCsvIn">📥 ${L('นำเข้า CSV', 'Import CSV')}</button>
      <button type="button" class="btn sm ghost" id="sGuide">🔑 ${L('วิธีใส่ API Token', 'API Setup')}</button>
    </div>

    <div class="card pad soc-bar soc-no-print">
      <div class="row wrap between" style="gap:10px">
        <div class="row wrap" style="gap:6px" id="sPlats">
          <button class="chip on" data-pl="all">🌐 ${L('ทุกช่องทาง', 'All')}</button>
          <button class="chip" data-pl="facebook">📘 Facebook</button>
          <button class="chip" data-pl="instagram">📸 Instagram</button>
          <button class="chip" data-pl="tiktok">🎵 TikTok</button>
        </div>
        <div class="row wrap" style="gap:6px" id="sDays">
          ${[7, 14, 30, 90].map((d) => `<button class="chip ${d === days ? 'on' : ''}" data-dy="${d}">${d} ${L('วัน', 'd')}</button>`).join('')}
          <button type="button" class="btn sm ghost" id="sExport">📄 Export CSV</button>
          <button type="button" class="btn sm ghost" id="sPrint">🖨️ ${L('พิมพ์รายงานผู้บริหาร', 'Executive Report')}</button>
        </div>
      </div>
      <div class="row wrap between small muted" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line);gap:8px" id="sStatus"></div>
    </div>

    <div id="sBody"><div class="skel" style="height:320px"></div></div>
  </div>`;

  const paintStatus = () => {
    const el = $('#sStatus', view); if (!el) return;
    const last = data?.sync_log?.[0];
    el.innerHTML = `<div class="row wrap" style="gap:8px">
      <span>API:</span>
      <span class="tag ${cfg.facebook ? 'ok' : ''}">📘 Facebook: ${cfg.facebook ? L('เชื่อมต่อแล้ว', 'Connected') : L('รอใส่ Token', 'Not set')}</span>
      <span class="tag ${cfg.instagram ? 'ok' : ''}">📸 Instagram: ${cfg.instagram ? L('เชื่อมต่อแล้ว', 'Connected') : L('รอใส่ Token', 'Not set')}</span>
      <span class="tag">🎵 TikTok: ${L('Manual / CSV', 'Manual / CSV')}</span>
      ${last ? `<span>· ${L('ซิงก์ล่าสุด:', 'Last sync:')} <b>${esc(last.platform)}</b> (${ago(last.at)})</span>` : ''}
    </div>
    <div class="row" style="gap:6px">
      ${data?.has_demo
        ? `<button type="button" class="btn sm ghost" id="sDemoClear">🗑 ${L('ล้างข้อมูลตัวอย่าง', 'Clear demo data')}</button>`
        : `<button type="button" class="btn sm ghost" id="sDemoSeed">🧪 ${L('ใส่ข้อมูลตัวอย่างเพื่อพรีวิว', 'Load 28d demo data')}</button>`}
    </div>`;
  };

  const paint = () => {
    paintStatus();
    const box = $('#sBody', view);
    const cur = data.current || {}, prev = data.previous || {}, series = data.series || [];
    const engRate = cur.reach > 0 ? ((cur.engagements / cur.reach) * 100).toFixed(2) : '0.00';
    const sbTotal = series.reduce((a, x) => a + (x.sb_actions || 0), 0);
    const dReach = pctDelta(cur.reach, prev.reach);
    const dEng = pctDelta(cur.engagements, prev.engagements);
    const dFol = cur.new_followers >= 0 ? { txt: `+${num(cur.new_followers)}`, cls: cur.new_followers > 0 ? 'ok' : '' } : { txt: num(cur.new_followers), cls: 'bad' };

    // คำนวณ Before/After Impact Insight
    const hasSocial = series.some((x) => x.reach > 0 || x.engagements > 0);
    const avgSb = series.length ? sbTotal / series.length : 0;
    const hiDays = series.filter((x) => x.sb_actions >= Math.max(1, avgSb) && x.engagements > 0);
    const loDays = series.filter((x) => x.sb_actions < Math.max(1, avgSb) && x.engagements > 0);
    const avgHi = hiDays.length ? Math.round(hiDays.reduce((a, x) => a + x.engagements, 0) / hiDays.length) : 0;
    const avgLo = loDays.length ? Math.round(loDays.reduce((a, x) => a + x.engagements, 0) / loDays.length) : 0;
    const mult = avgHi && avgLo ? (avgHi / avgLo).toFixed(1) : null;

    box.innerHTML = `
      <div class="soc-print-head">
        <h2>📊 SB CARE · Executive Social Engagement Report</h2>
        <p>${L('ช่วงเวลา:', 'Period:')} ${esc(data.from)} – ${esc(data.to)} (${data.days} ${L('วัน', 'days')}) · ${L('ช่องทาง:', 'Platform:')} ${platform === 'all' ? 'All (Facebook / Instagram / TikTok)' : platform.toUpperCase()}</p>
      </div>

      ${data.has_demo ? `<div class="soc-demo-note soc-no-print">🧪 ${L('กำลังแสดงข้อมูลตัวอย่างร่วมอยู่ด้วย (source=demo) — เมื่อพร้อมใส่ API Token หรือกรอกข้อมูลจริง กด "ล้างข้อมูลตัวอย่าง" ด้านบนได้เลย', 'Demo preview data is active — click "Clear demo data" above before syncing live metrics')}</div>` : ''}

      <section class="soc-kpis">
        <div class="card pad soc-kpi">
          <small class="muted">👥 ${L('ผู้ติดตามล่าสุด', 'Followers')}</small>
          <b>${num(data.followers)}</b>
          <span class="tag ${dFol.cls}">${dFol.txt} ${L(`ใน ${days} วัน`, `in ${days}d`)}</span>
        </div>
        <div class="card pad soc-kpi">
          <small class="muted">👁️ ${L('การเข้าถึงรวม (Reach)', 'Total Reach')}</small>
          <b>${num(cur.reach)}</b>
          <span class="tag ${dReach.cls}">${dReach.txt} ${L('เทียบช่วงก่อน', 'vs prev')}</span>
        </div>
        <div class="card pad soc-kpi">
          <small class="muted">💬 ${L('การมีส่วนร่วม (Engagement)', 'Engagements')}</small>
          <b>${num(cur.engagements)}</b>
          <span class="tag ${dEng.cls}">${dEng.txt} · ER ${engRate}%</span>
        </div>
        <div class="card pad soc-kpi">
          <small class="muted">🎯 ${L('กิจกรรมใน SB CARE ช่วงเดียวกัน', 'SB CARE Activity')}</small>
          <b>${num(sbTotal)}</b>
          <span class="tag accent">${L(`เฉลี่ย ${num(Math.round(avgSb))}/วัน`, `avg ${num(Math.round(avgSb))}/day`)}</span>
        </div>
      </section>

      ${hasSocial ? `<section class="card pad soc-insight">
        <b>📈 ${L('สรุปผลลัพธ์ผู้บริหาร (Before / After & Impact Insight)', 'Executive Impact Summary')}</b>
        <p class="small" style="margin:6px 0 0">
          ${L(`ช่วง ${days} วันล่าสุด (${data.from} ถึง ${data.to}): ยอด Reach รวม <b>${num(cur.reach)}</b> (${dReach.txt} เทียบ ${days} วันก่อนหน้า) · ยอด Engagement รวม <b>${num(cur.engagements)}</b> (${dEng.txt}, อัตราการมีส่วนร่วม <b>${engRate}%</b>) · แบ่งเป็น ถูกใจ ${num(cur.likes)} / คอมเมนต์ ${num(cur.comments)} / แชร์ ${num(cur.shares)}`,
            `Last ${days}d (${data.from} to ${data.to}): Reach <b>${num(cur.reach)}</b> (${dReach.txt}) · Engagements <b>${num(cur.engagements)}</b> (${dEng.txt}, ER <b>${engRate}%</b>)`)}
          ${mult ? `<br>🔥 ${L(`วันที่พนักงานทำกิจกรรมใน SB CARE สูง มียอด Social Engagement เฉลี่ย <b>${num(avgHi)}</b>/วัน เทียบกับวันปกติ ${num(avgLo)}/วัน (<b>${mult}×</b>)`,
            `High SB CARE activity days averaged <b>${num(avgHi)}</b> engagements/day vs ${num(avgLo)}/day (<b>${mult}×</b>)`)}` : ''}
        </p>
      </section>` : ''}

      <section class="soc-charts">
        <div class="card pad">
          <p class="card-title">📈 ${L('เทียบยอด Social Engagement vs กิจกรรมใน SB CARE รายวัน', 'Social Engagement vs SB CARE Activity')}</p>
          ${dualTrendChart(series.map((x) => ({ t: x.label, a: x.engagements, b: x.sb_actions })), [L('Social Engagement', 'Social Engagement'), L('กิจกรรมใน SB CARE', 'SB CARE Activity')])}
        </div>
        <div class="card pad">
          <p class="card-title">👁️ ${L('แนวโน้มการเข้าถึงรายวัน (Daily Reach)', 'Daily Reach Trend')}</p>
          ${areaChart(series.map((x) => ({ t: x.label, v: x.reach })), 'Reach')}
        </div>
      </section>

      <section class="soc-charts">
        <div class="card pad">
          <p class="card-title">🌐 ${L('เปรียบเทียบตามแพลตฟอร์ม (Engagements)', 'Platform Breakdown (Engagements)')}</p>
          ${hbarList((data.by_platform || []).map((p) => ({
            k: `${PLATS[p.platform]?.ic || ''} ${PLATS[p.platform]?.label || p.platform}`,
            n: Number(p.engagements || 0),
            sub: `Reach ${num(p.reach)} · Followers ${num(p.followers)}`,
          })))}
        </div>
        <div class="card pad">
          <p class="card-title">💬 ${L('สัดส่วนการมีส่วนร่วม (Like / Comment / Share)', 'Engagement Breakdown')}</p>
          ${hbarList([
            { k: '👍 ' + L('ถูกใจ / รีแอค', 'Likes / Reactions'), n: Number(cur.likes || 0) },
            { k: '💬 ' + L('คอมเมนต์', 'Comments'), n: Number(cur.comments || 0) },
            { k: '🔁 ' + L('แชร์', 'Shares'), n: Number(cur.shares || 0) },
            { k: '▶️ ' + L('ยอดรับชม (Views)', 'Views'), n: Number(cur.views || 0) },
          ])}
        </div>
      </section>

      <section class="card pad" style="margin-top:14px">
        <p class="card-title">🏆 ${L('โพสต์ยอดนิยม (Top Posts)', 'Top Performing Posts')}<span class="muted small">${(data.posts || []).length} ${L('โพสต์', 'posts')}</span></p>
        ${(data.posts || []).length ? `<div class="table-wrap"><table class="tbl">
          <thead><tr><th>${L('ช่องทาง', 'Platform')}</th><th>${L('โพสต์', 'Post')}</th><th>Reach</th><th>👍</th><th>💬</th><th>🔁</th><th><b>Eng.</b></th></tr></thead>
          <tbody>${data.posts.map((p) => `<tr>
            <td><span class="tag">${PLATS[p.platform]?.ic || ''} ${esc(PLATS[p.platform]?.label || p.platform)}</span></td>
            <td><div class="row" style="gap:8px;max-width:360px">
              ${p.thumb ? `<img src="${esc(p.thumb)}" alt="" class="thumb">` : ''}
              <div class="grow" style="min-width:0">${p.permalink ? `<a href="${esc(p.permalink)}" target="_blank" rel="noopener" class="ellipsis" style="display:block;font-weight:600">${esc(p.title || '(โพสต์)')}</a>` : `<b class="ellipsis" style="display:block">${esc(p.title || '(โพสต์)')}</b>`}
                <small class="muted">${ago(p.published_at)}</small></div></div></td>
            <td>${num(p.reach)}</td><td>${num(p.likes)}</td><td>${num(p.comments)}</td><td>${num(p.shares)}</td>
            <td><b>${num(p.engagements)}</b></td>
          </tr>`).join('')}</tbody></table></div>`
        : empty(L('ยังไม่มีรายการโพสต์ — กดซิงก์ Facebook/IG หรือใส่ข้อมูลตัวอย่างเพื่อดูหน้าตาได้เลย', 'No posts yet — sync Meta API or load demo data'), 'news')}
      </section>`;
    wireCharts(box);
  };

  const load = async () => {
    const r = await rpc('adm_social_dashboard', { p_days: days, p_platform: platform });
    if (!report(r) || !view.isConnected) return;
    data = r.data;
    paint();
  };

  const openAddDay = () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    modal({
      title: '+ ' + L('บันทึกยอด Social รายวัน', 'Log Daily Social Metrics'),
      body: `<div class="form-grid">
        <label class="f"><span>${L('วันที่', 'Date')}</span><input class="input" type="date" id="sdDay" value="${today}"></label>
        <label class="f"><span>${L('แพลตฟอร์ม', 'Platform')}</span><select class="input" id="sdPlat">
          <option value="facebook">📘 Facebook</option><option value="instagram">📸 Instagram</option><option value="tiktok">🎵 TikTok</option></select></label>
        <label class="f"><span>👥 Followers (รวม)</span><input class="input" type="number" id="sdFol" value="0" min="0"></label>
        <label class="f"><span>➕ New Followers</span><input class="input" type="number" id="sdNew" value="0"></label>
        <label class="f"><span>👁️ Reach</span><input class="input" type="number" id="sdReach" value="0" min="0"></label>
        <label class="f"><span>💬 Engagements (รวม)</span><input class="input" type="number" id="sdEng" value="0" min="0"></label>
        <label class="f"><span>👍 Likes</span><input class="input" type="number" id="sdLikes" value="0" min="0"></label>
        <label class="f"><span>💬 Comments</span><input class="input" type="number" id="sdCom" value="0" min="0"></label>
        <label class="f"><span>🔁 Shares</span><input class="input" type="number" id="sdShr" value="0" min="0"></label>
        <label class="f"><span>▶️ Views</span><input class="input" type="number" id="sdViews" value="0" min="0"></label>
      </div>`,
      actions: [
        { label: L('บันทึก', 'Save'), kind: 'primary', run: async (m) => {
          const r = await rpc('adm_social_save_day', {
            p_day: m.querySelector('#sdDay').value,
            p_platform: m.querySelector('#sdPlat').value,
            p_followers: Number(m.querySelector('#sdFol').value || 0),
            p_new_followers: Number(m.querySelector('#sdNew').value || 0),
            p_reach: Number(m.querySelector('#sdReach').value || 0),
            p_engagements: Number(m.querySelector('#sdEng').value || 0),
            p_likes: Number(m.querySelector('#sdLikes').value || 0),
            p_comments: Number(m.querySelector('#sdCom').value || 0),
            p_shares: Number(m.querySelector('#sdShr').value || 0),
            p_views: Number(m.querySelector('#sdViews').value || 0),
          });
          if (!report(r, L('บันทึกยอดเรียบร้อย!', 'Saved!'))) return false;
          load();
          return true;
        } },
        { label: L('ยกเลิก', 'Cancel'), kind: 'ghost' },
      ],
    });
  };

  const openCsvImport = () => {
    modal({
      title: '📥 ' + L('นำเข้าข้อมูลจาก CSV (Facebook / IG / TikTok)', 'Import Social CSV'),
      wide: true,
      body: `<p class="small muted">${L('วางข้อมูล CSV คอลัมน์: <code>day,platform,followers,reach,engagements,likes,comments,shares,views</code> (บรรทัดแรกเป็นหัวตารางได้)', 'Paste CSV rows: day,platform,followers,reach,engagements,likes,comments,shares,views')}</p>
        <textarea class="input" id="csvTxt" rows="8" placeholder="day,platform,followers,reach,engagements,likes,comments,shares,views&#10;2026-12-18,facebook,4500,2400,210,150,32,28,1800&#10;2026-12-18,tiktok,3200,5800,420,340,45,35,6200"></textarea>`,
      actions: [
        { label: '📥 ' + L('นำเข้าเลย', 'Import'), kind: 'primary', run: async (m) => {
          const lines = m.querySelector('#csvTxt').value.trim().split(/\r?\n/).filter(Boolean);
          const rows = [];
          lines.forEach((ln) => {
            const c = ln.split(',').map((x) => x.trim());
            if (!/^\d{4}-\d{2}-\d{2}$/.test(c[0] || '')) return;
            rows.push({
              day: c[0], platform: (c[1] || 'facebook').toLowerCase(),
              followers: Number(c[2] || 0), reach: Number(c[3] || 0), engagements: Number(c[4] || 0),
              likes: Number(c[5] || 0), comments: Number(c[6] || 0), shares: Number(c[7] || 0), views: Number(c[8] || 0),
            });
          });
          if (!rows.length) { toast(L('ไม่พบแถววันที่รูปแบบ YYYY-MM-DD', 'No valid YYYY-MM-DD rows'), 'bad'); return false; }
          const r = await rpc('adm_social_import_bulk', { p_rows: rows });
          if (!report(r, L(`นำเข้าสำเร็จ ${r.data?.imported || 0} แถว!`, `Imported ${r.data?.imported || 0} rows!`))) return false;
          load();
          return true;
        } },
        { label: L('ปิด', 'Close'), kind: 'ghost' },
      ],
    });
  };

  const openGuide = () => {
    modal({
      title: '🔑 ' + L('คู่มือเชื่อมต่อ Facebook Page & Instagram API', 'Meta Graph API Setup Guide'),
      wide: true,
      body: `<div class="stack small">
        <p><b>${L('ปลอดภัย 100%:', '100% Secure:')}</b> ${L('Token ทั้งหมดเก็บใน Google Apps Script → Script Properties เท่านั้น ไม่เก็บบนหน้าเว็บหรือ GitHub', 'All tokens live exclusively in Google Apps Script Script Properties — never in frontend or GitHub.')}</p>
        <ol style="padding-left:20px;display:grid;gap:6px">
          <li>${L('เข้า <b>developers.facebook.com</b> → สร้าง App ประเภท Business (ฟรี)', 'Go to developers.facebook.com → Create a free Business App')}</li>
          <li>${L('เปิด Graph API Explorer → เลือกสิทธิ์ <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>read_insights</code> (และ <code>instagram_basic</code>, <code>instagram_manage_insights</code> ถ้าผูก IG)', 'Grant pages_show_list, pages_read_engagement, read_insights (+ instagram_basic, instagram_manage_insights)')}</li>
          <li>${L('แลกเป็น <b>Long-Lived Page Access Token</b> (ไม่หมดอายุ) แล้วจดเลข <b>Page ID</b>', 'Generate a Never-Expiring Page Access Token and copy your Page ID')}</li>
          <li>${L('เปิด <b>Google Apps Script</b> ของ SB CARE → <b>Project Settings → Script Properties</b> → เพิ่ม 2–3 ตัวแปร:', 'Open SB CARE Apps Script → Project Settings → Script Properties → add:')}
            <ul><li><code>FB_PAGE_ID</code> = เลข Page ID ของเพจบริษัท</li>
                <li><code>FB_PAGE_TOKEN</code> = Page Access Token ที่ได้มา</li>
                <li><code>IG_USER_ID</code> = (ถ้ามี) เลข IG Business Account ID</li></ul></li>
          <li>${L('กลับมาหน้านี้กดปุ่ม <b>↻ ซิงก์ Facebook / IG</b> ได้ทันที! และตั้ง Trigger รายวันเลือกฟังก์ชัน <code>SB_SYNC_SOCIAL</code> เพื่อดึงอัตโนมัติทุกเช้า', 'Return here and click Sync Meta API, or add a daily Trigger for SB_SYNC_SOCIAL.')}</li>
        </ol>
      </div>`,
      actions: [{ label: L('เข้าใจแล้ว', 'Got it'), kind: 'primary' }],
    });
  };

  const exportCsv = () => {
    if (!data?.series?.length) return toast(L('ยังไม่มีข้อมูลสำหรับส่งออก', 'No data to export'), 'bad');
    const head = ['day', 'reach', 'engagements', 'likes', 'comments', 'shares', 'views', 'followers', 'sb_care_actions', 'sb_care_missions'];
    const lines = [head.join(',')].concat(data.series.map((x) => [x.day, x.reach, x.engagements, x.likes, x.comments, x.shares, x.views, x.followers, x.sb_actions, x.sb_missions].join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sbcare-social-report-${platform}-${data.from}-to-${data.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  view.addEventListener('click', async (e) => {
    const pl = e.target.closest('[data-pl]');
    if (pl) {
      platform = pl.dataset.pl;
      view.querySelectorAll('[data-pl]').forEach((b) => b.classList.toggle('on', b === pl));
      return load();
    }
    const dy = e.target.closest('[data-dy]');
    if (dy) {
      days = Number(dy.dataset.dy);
      view.querySelectorAll('[data-dy]').forEach((b) => b.classList.toggle('on', b === dy));
      return load();
    }
    if (e.target.closest('#sAdd')) return openAddDay();
    if (e.target.closest('#sCsvIn')) return openCsvImport();
    if (e.target.closest('#sGuide')) return openGuide();
    if (e.target.closest('#sExport')) return exportCsv();
    if (e.target.closest('#sPrint')) return window.print();
    if (e.target.closest('#sDemoSeed')) {
      const r = await rpc('adm_social_demo', { p_clear: false });
      if (report(r, L('ใส่ข้อมูลตัวอย่าง 28 วันเรียบร้อย!', 'Demo data loaded!'))) load();
      return;
    }
    if (e.target.closest('#sDemoClear')) {
      const r = await rpc('adm_social_demo', { p_clear: true });
      if (report(r, L('ล้างข้อมูลตัวอย่างแล้ว', 'Demo data cleared'))) load();
      return;
    }
    if (e.target.closest('#sSync')) {
      const b = e.target.closest('#sSync'); b.disabled = true;
      const r = await gas('social_sync', { days });
      b.disabled = false;
      if (!r.ok) return toast(L(r.th, r.en) || L('ยังไม่ได้ตั้งค่า API Token', 'API not configured'), 'bad');
      if (r.data?.configured) cfg = r.data.configured;
      toast(L('ซิงก์ข้อมูลจาก Meta Graph API สำเร็จ!', 'Synced from Meta Graph API!'));
      load();
    }
  });

  // เช็กสถานะการตั้งค่า Token จาก Apps Script (ไม่ fail ถ้ายังไม่ตั้ง)
  gas('social_sync', { mode: 'status' }).then((r) => {
    if (r?.ok && r.data?.configured) { cfg = r.data.configured; paintStatus(); }
  }).catch(() => {});

  await load();
}
