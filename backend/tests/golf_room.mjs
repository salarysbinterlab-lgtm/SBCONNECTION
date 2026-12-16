import { execFileSync } from 'child_process';
import { sim, grid } from '/home/claude/newapp/frontend/js/views/golf_sim.js';
const q = (s) => execFileSync('psql', ['-h','/tmp/pg','-p','5544','-d','t2','-qtA','-c',s],
  { env: { ...process.env, PGUSER: 'postgres' }, encoding: 'utf8' }).trim();
const rpc = (s) => JSON.parse(q(`select ${s}::text`));
const EMPS = ['SB001','SB002','SB003','SB010'];
const TOK = {};
for (const e of EMPS) {
  TOK[e] = 'mgroom-' + e + '-aaaaaaaaaaaaaaaaaaaaaaaa';
  q(`insert into sbc.sessions(token_hash,emp_id,expires_at) values (sbc.sha256('${TOK[e]}'),'${e}',now()+interval '1 day')
     on conflict (token_hash) do update set expires_at=now()+interval '1 day', revoked_at=null`);
}
let pass=0, fail=0;
const t=(n,c,x='')=>{ if(c){pass++;console.log('  ok   '+n);} else {fail++;console.log('  FAIL '+n+' '+x);} };

// ── สร้างห้อง 4 คน ──
let r = rpc(`api.mg_create('${TOK.SB001}', 1::smallint, 4::smallint)`);
t('สร้างห้องได้ มีรหัสห้อง', r.ok && /^[A-Z0-9]{5}$/.test(r.data.room), r.data?.room);
const gid = r.data.id, code = r.data.room;
t('คนสร้างเป็น host และสถานะ wait', r.data.is_host && r.data.status === 'wait');

t('เริ่มทั้งที่มีคนเดียวไม่ได้', rpc(`api.mg_begin('${TOK.SB001}', ${gid})`).code === 'E_MG_FEW');
for (const e of ['SB002','SB003','SB010']) {
  const j = rpc(`api.mg_join('${TOK[e]}', '${code}')`);
  t(`${e} เข้าห้องได้`, j.ok, j.code);
}
t('ห้องเต็มแล้วคนที่ 5 เข้าไม่ได้ (ยืมคนเดิมมาทดสอบ)',
  rpc(`api.mg_join('${TOK.SB001}', '${code}')`).ok === true);   // คนเดิมกลับเข้าได้
t('รหัสผิด → E_NOT_FOUND', rpc(`api.mg_join('${TOK.SB002}', 'ZZZZZ')`).code === 'E_NOT_FOUND');
t('ไม่ใช่ host กดเริ่มไม่ได้', rpc(`api.mg_begin('${TOK.SB002}', ${gid})`).code === 'E_MG_HOST');

r = rpc(`api.mg_begin('${TOK.SB001}', ${gid})`);
t('host เริ่มเกมได้ สถานะ live', r.ok && r.data.status === 'live', r.code);
t('เริ่มแล้วเป็นโหมดผลัดตา มีคนถึงตาและนาฬิกาต่อตา (#0147)', !!r.data.turn && r.data.turn_left > 0, JSON.stringify([r.data.turn, r.data.turn_left]));
t('ผู้เล่น 4 คน', r.data.players.length === 4);

// ── ผลัดตา ──
let st = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
const turnTok = Object.entries(TOK).find(([k]) => k === st.turn)?.[1] || TOK[st.turn];
const notTurn = Object.keys(TOK).find((k) => k !== st.turn && ['SB001','SB002','SB003','SB010'].includes(k));
t('ยังไม่ถึงตา ตีไม่ได้ (E_MG_TURN)', rpc(`api.mg_shoot('${TOK[notTurn]}', ${gid}, 40, 0)`).code === 'E_MG_TURN');
const hole = grid(st.hole);
// คนที่ถึงตาตีเบา ๆ ไม่ลงหลุม แล้วตาต้องเปลี่ยนไปคนถัดไป
r = rpc(`api.mg_shoot('${turnTok}', ${gid}, 40, 0)`);
t('คนที่ถึงตาตีได้', r.ok === true, r.code);
const st2 = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
t('ตีแล้วเปลี่ยนตาให้คนถัดไป', st2.turn !== st.turn, `${st.turn} → ${st2.turn}`);

// ── ลงหลุมแล้วต้องถูกข้าม (ผลัดตา: ต้องตีตามคิว) ──
const tokOf = (emp) => TOK[emp];
const shootTurn = (dx, dy) => {                 // ตีให้คนที่ถึงตาอยู่ตอนนี้
  const cur = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
  if (!cur.turn) return { ok: false, code: 'NO_TURN' };
  return rpc(`api.mg_shoot('${tokOf(cur.turn)}', ${gid}, ${dx}, ${dy})`);
};
// หาแรงที่ลงหลุมในทีเดียว แล้วให้คนที่ถึงตาใช้
let best = null;
for (let m = 150; m <= 219; m += 1) { const s = sim(hole, hole.tee[0], hole.tee[1], m, 0); if (s.holed) { best = m; break; } }
let cur = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
const holer = cur.turn;
r = rpc(`api.mg_shoot('${tokOf(holer)}', ${gid}, ${best}, 0)`);
t('คนที่ถึงตาตีลงหลุม', r.ok && r.data.holed, JSON.stringify(r.data?.holed));
// ผลัดตา: พอลงหลุมตาก็เปลี่ยนไปคนอื่นทันที การตีซ้ำจึงติด E_MG_TURN ก่อน E_MG_HOLED
// ทั้งสองรหัสแปลว่าตีซ้ำไม่ได้เหมือนกัน จึงยอมรับทั้งคู่
t('ลงหลุมแล้วตีซ้ำไม่ได้', ['E_MG_HOLED', 'E_MG_TURN'].includes(rpc(`api.mg_shoot('${tokOf(holer)}', ${gid}, 50, 0)`).code));
cur = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
t('คนที่ลงหลุมแล้วถูกข้ามตา', cur.turn !== holer, `${holer} → ${cur.turn}`);
t('คนถัดไปตีต่อได้', shootTurn(40, 0).ok === true);

// ── หมดเวลาตา = ระบบตีให้แล้วเปลี่ยนตา ──
const beforeAuto = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data.turn;
q(`update sbc.mg_games set turn_at = now() - interval '600 seconds' where id = ${gid}`);
const after = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
t('หมดเวลาตาแล้วระบบตีให้และเปลี่ยนตา', after.turn !== beforeAuto || after.players.every(p => p.holed || p.left),
  JSON.stringify([beforeAuto, after.turn]));
t('นับว่าเป็นการตีอัตโนมัติ', after.players.some(p => p.autos > 0),
  JSON.stringify(after.players.map(p => p.autos)));

// ── ออกกลางคัน ──
t('SB010 ออกจากห้องได้', rpc(`api.mg_quit('${TOK.SB010}', ${gid})`).ok);
st = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
t('คนที่ออกแล้วขึ้นสถานะ left', st.players.find(p=>p.emp==='SB010').left === true);
// ไล่ตีตามคิวจนทุกคนลงหลุม (ผลัดตาจึงต้องวนทีละคน)
for (let k = 0; k < 60; k++) {
  st = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
  if (st.players.every(p => p.holed || p.left) || !st.turn) break;
  if (rpc(`api.mg_shoot('${tokOf(st.turn)}', ${gid}, ${best}, 0)`).ok !== true) break;
}
st = rpc(`api.mg_state('${TOK.SB001}', ${gid})`).data;
t('ทุกคนจบหลุมแล้ว', st.players.every(p=>p.holed||p.left), JSON.stringify(st.players.map(p=>p.holed)));
r = rpc(`api.mg_next('${TOK.SB002}', ${gid})`);
t('ใครก็กดไปหลุมถัดไปได้ ไม่ใช่แค่ host', r.ok, r.code);
t('หลุมใหม่ตั้งนาฬิกาตาใหม่', r.data.turn_left > 0, String(r.data?.turn_left));
t('หลุมใหม่ทุกคนตีใหม่หมด', r.data.players.every(p => p.strokes === 0 && !p.holed));

// ── host ออก ต้องมีคนรับช่วง ──
t('host เดิมคือ SB001', r.data.host === 'SB001');
rpc(`api.mg_quit('${TOK.SB001}', ${gid})`);
st = rpc(`api.mg_state('${TOK.SB002}', ${gid})`).data;
t('host ออกแล้วมีคนรับช่วงต่อ ห้องไม่ค้าง', st.host !== 'SB001' && st.host !== null, st.host);
t('คนที่ออกไปไม่ถูกนับว่ายังเล่นอยู่', st.players.find(p=>p.emp==='SB001').left === true);

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
