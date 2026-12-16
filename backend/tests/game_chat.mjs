// #0151 · แชทในเกม: real-time เฉพาะคนในเกม และหายเมื่อเกมจบ
import pg from '/tmp/mock/node_modules/pg/lib/index.js';
const c = new pg.Client({ host: '/tmp/pg', port: 5544, user: 'postgres', database: 't2' }); await c.connect();
const one = async (s, a = []) => { const rs = (await c.query(s, a)).rows; return rs[0] ? Object.values(rs[0])[0] : null; };
let ok = 0, bad = 0;
const t = (n, cond, x = '') => { if (cond) ok++; else { bad++; console.log('FAIL:', n, x); } };

await c.query(`delete from sbc.login_attempts`);
const tok = {};
for (const e of ['SB001', 'SB002', 'SB003']) tok[e] = (await one(`select api.auth_login($1,'abc123x','t')`, [e])).data?.token;

// ── ห้องกอล์ฟ 2 คน ──
await c.query(`delete from sbc.mg_games where host in ('SB001','SB002')`);
const g = (await one(`select api.mg_create($1, 1::smallint, 2::smallint, 25::smallint)`, [tok.SB001])).data;
await one(`select api.mg_join($1, $2)`, [tok.SB002, g.room]);
await one(`select api.mg_begin($1, $2)`, [tok.SB001, g.id]);

t('ส่งข้อความได้', (await one(`select api.gc_send($1,'mg',$2,'สวัสดี')`, [tok.SB001, g.id])).ok === true);
t('ส่งสติ๊กเกอร์ได้', (await one(`select api.gc_send($1,'mg',$2,'👏','sticker')`, [tok.SB002, g.id])).ok === true);
t('ส่งคำแซวได้', (await one(`select api.gc_send($1,'mg',$2,'ง่ายจัง~','taunt')`, [tok.SB002, g.id])).ok === true);

let r = (await one(`select api.gc_read($1,'mg',$2,0)`, [tok.SB001, g.id])).data.items;
t('อ่านได้ครบ 3 ข้อความ', r.length === 3, String(r.length));
t('รู้ว่าข้อความไหนของเรา', r[0].me === true && r[1].me === false);
t('มีชื่อคนส่ง', !!r[0].name, JSON.stringify(r[0].name));
t('แยกชนิดได้', r.map((x) => x.kind).join(',') === 'text,sticker,taunt', r.map((x) => x.kind).join(','));

// อ่านต่อจาก id ล่าสุด = ไม่ได้ของเดิมซ้ำ (real-time แบบ polling)
t('อ่านต่อแล้วไม่ซ้ำ', (await one(`select api.gc_read($1,'mg',$2,$3)`, [tok.SB001, g.id, r[2].id])).data.items.length === 0);

// ── คนนอกเกมห้ามยุ่ง ──
t('คนนอกเกมส่งไม่ได้', (await one(`select api.gc_send($1,'mg',$2,'แอบ')`, [tok.SB003, g.id])).code === 'E_NOT_FOUND');
t('คนนอกเกมอ่านไม่ได้', (await one(`select api.gc_read($1,'mg',$2,0)`, [tok.SB003, g.id])).code === 'E_NOT_FOUND');

// ── กันสแปม ──
for (let i = 0; i < 6; i++) await one(`select api.gc_send($1,'mg',$2,$3)`, [tok.SB001, g.id, 'x' + i]);
t('ส่งรัวเกินโดนเบรก', (await one(`select api.gc_send($1,'mg',$2,'อีกที')`, [tok.SB001, g.id])).code === 'E_RATE');

// ── ข้อความว่าง/ชนิดมั่วไม่ผ่าน ──
t('ข้อความว่างไม่ผ่าน', (await one(`select api.gc_send($1,'mg',$2,'   ')`, [tok.SB002, g.id])).code === 'E_INVALID');
t('ชนิดมั่วไม่ผ่าน', (await one(`select api.gc_send($1,'mg',$2,'hi','ระเบิด')`, [tok.SB002, g.id])).code === 'E_INVALID');

// ── เกมจบ = แชทหาย ──
const before = Number(await one(`select count(*) from sbc.game_chat where gkind='mg' and gid=$1`, [g.id]));
t('ก่อนจบมีข้อความค้างอยู่', before > 0, String(before));
await c.query(`select sbc.mg_finish_stats($1)`, [g.id]);
t('เกมจบแล้วแชทหายหมด',
  Number(await one(`select count(*) from sbc.game_chat where gkind='mg' and gid=$1`, [g.id])) === 0);

// ── ตารางไม่เขียน WAL (ไม่ติดไปกับการสำรองข้อมูล) ──
t('ตารางเป็น unlogged', (await one(`select relpersistence from pg_class where oid='sbc.game_chat'::regclass`)) === 'u');

await c.query(`delete from sbc.mg_games where host in ('SB001','SB002')`);
await c.end();
console.log(bad ? `ผ่าน ${ok} · ไม่ผ่าน ${bad}` : `ALL PASS (${ok})`);
