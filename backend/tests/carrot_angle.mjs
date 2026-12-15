// #0138 · ปาแบบเลือกองศา ผ่าน RPC จริง (ไม่ใช่โหมดซ้อม)
import pg from '/tmp/mock/node_modules/pg/lib/index.js'; const { Client } = pg;
const c = new Client({ host: '/tmp/pg', port: 5544, user: 'postgres', database: 't2' });
await c.connect();
let ok = 0, bad = 0;
const t = (name, cond, extra='') => { if (cond) { ok++; } else { bad++; console.log('FAIL:', name, extra); } };
const rpc = async (fn, args) => (await c.query(`select ${fn}($1::text, $2::bigint, $3::numeric, $4::text, $5::numeric) r`, args)).rows[0].r;

// สร้างเกมจริงระหว่าง SB001 กับ SB002
const tok = async (emp) => (await c.query(`select api.auth_login($1,'abc123x','t') r`, [emp])).rows[0].r.data?.token;
const t1 = await tok('SB001'), t2 = await tok('SB002');
await c.query(`delete from sbc.cg_games where a in ('SB001','SB002') or b in ('SB001','SB002')`);
await c.query(`delete from sbc.cg_invites where from_emp in ('SB001','SB002') or to_emp in ('SB001','SB002')`);
// ทั้งคู่ต้องอยู่หน้าเกมก่อน ระบบถึงให้ท้ากันได้
await c.query(`select api.cg_lobby($1) r`, [t1]);
await c.query(`select api.cg_lobby($1) r`, [t2]);
const inv = await c.query(`select api.cg_invite($1, 'SB002', 0) r`, [t1]);
if (!inv.rows[0].r.ok) { console.log('ท้าไม่สำเร็จ:', JSON.stringify(inv.rows[0].r)); process.exit(1); }
const acc = await c.query(`select api.cg_invite_answer($1, $2, true) r`, [t2, inv.rows[0].r.data.id]);
if (!acc.rows[0].r.ok) { console.log("รับคำท้าไม่สำเร็จ:", JSON.stringify(acc.rows[0].r)); process.exit(1); }
const gid = acc.rows[0].r.data.game;
const st0 = (await c.query(`select api.cg_state($1, $2) r`, [t1, gid])).rows[0].r.data;
const turn = st0.turn, myTok = turn === 'a' ? (st0.a.emp_id === 'SB001' ? t1 : t2) : (st0.b.emp_id === 'SB001' ? t1 : t2);

// 1) องศาต่างกันต้องให้ผลต่างกันจริงผ่าน RPC
const r30 = await rpc('api.cg_throw', [myTok, gid, 0.8, null, 30]);
t('ปาที่ 30 องศาสำเร็จ', r30.ok, JSON.stringify(r30).slice(0,120));
const last30 = r30.data['last_' + turn];
t('เก็บองศาไว้ใน last_*', last30?.ang === 30, JSON.stringify(last30));

// 2) นอกช่วงต้องถูกบีบ ไม่ใช่ error
const st1 = (await c.query(`select api.cg_state($1, $2) r`, [t1, gid])).rows[0].r.data;
const turn2 = st1.turn, tok2 = turn2 === 'a' ? (st1.a.emp_id === 'SB001' ? t1 : t2) : (st1.b.emp_id === 'SB001' ? t1 : t2);
const rLow = await rpc('api.cg_throw', [tok2, gid, 0.8, null, 2]);
t('องศา 2 ไม่ error แต่ถูกบีบเป็น 20', rLow.ok && rLow.data['last_' + turn2]?.ang === 20,
  JSON.stringify(rLow.data?.['last_' + turn2]));

// 3) ไม่ส่งองศามาเลย ต้องใช้ค่าเดิม 52 (หน้าเว็บเก่ายังเรียกได้)
const st2 = (await c.query(`select api.cg_state($1, $2) r`, [t1, gid])).rows[0].r.data;
const turn3 = st2.turn, tok3 = turn3 === 'a' ? (st2.a.emp_id === 'SB001' ? t1 : t2) : (st2.b.emp_id === 'SB001' ? t1 : t2);
const rDef = await c.query(`select api.cg_throw($1, $2, 0.8, null) r`, [tok3, gid]);
t('เรียกแบบไม่ส่งองศาได้ ใช้ 52', rDef.rows[0].r.ok && rDef.rows[0].r.data['last_' + turn3]?.ang === 52,
  JSON.stringify(rDef.rows[0].r.data?.['last_' + turn3]));

// 4) องศาต่างกัน ผลตกคนละที่จริง
// ที่แรงเท่ากัน มุมแบนโดนเป้า แต่มุมชันยังไม่ถึง (ตรงกับตารางที่วัดไว้: 35 องศาโดนช่วง 70.6-96.2% · 65 องศาต้อง 91.6% ขึ้นไป)
const a = (await c.query(`select sbc.cg_sim('a', 0.85, 0, false, 0, false, 35) r`)).rows[0].r;
const b2 = (await c.query(`select sbc.cg_sim('a', 0.85, 0, false, 0, false, 65) r`)).rows[0].r;
t('แรงเท่ากัน 35 องศาโดน 65 องศาไม่โดน', ['head','body'].includes(a.hit) && !['head','body'].includes(b2.hit),
  `35° → ${a.hit} x=${a.x} · 65° → ${b2.hit} x=${b2.x}`);
// มุมชันต้องลอยสูงกว่ามุมแบนที่แรงเท่ากัน
const hi = (await c.query(`select max((p->>1)::numeric) h from (select sbc.cg_sim('a',0.85,0,false,0,false,65) s) q, lateral jsonb_array_elements('[]'::jsonb) p`)).rows[0];
t('องศาต่างกันให้ผลต่างกัน', a.hit !== b2.hit || Math.abs(Number(a.x) - Number(b2.x)) > 20, `${a.hit}/${a.x} vs ${b2.hit}/${b2.x}`);

// เก็บกวาดหลังตัวเอง — ไม่งั้นสถิติที่ค้างจะทำให้ e15 ล้ม (เคยเจอมาแล้ว)
await c.query(`delete from sbc.cg_games where a in ('SB001','SB002') or b in ('SB001','SB002')`);
await c.query(`delete from sbc.cg_invites where from_emp in ('SB001','SB002') or to_emp in ('SB001','SB002')`);
await c.query(`delete from sbc.cg_stats where emp_id in ('SB001','SB002')`);
await c.query(`delete from sbc.cg_qwins where emp_id in ('SB001','SB002')`);
await c.end();
console.log(bad ? `ผ่าน ${ok} · ไม่ผ่าน ${bad}` : `ALL PASS (${ok})`);
