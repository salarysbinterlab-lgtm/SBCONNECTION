// #0147 · ติดดาวเพื่อน: เข้าทีมข้ามแผนก + ปักหมุดบนสุดแชท
import pg from '/tmp/mock/node_modules/pg/lib/index.js';
const c = new pg.Client({ host: '/tmp/pg', port: 5544, user: 'postgres', database: 't2' }); await c.connect();
// ต้องยิง query ครั้งเดียว ไม่งั้นฟังก์ชันที่เปลี่ยนข้อมูล (เช่น star_toggle) จะทำงานซ้ำสองรอบ
const one = async (s, a = []) => { const rs = (await c.query(s, a)).rows; return rs[0] ? Object.values(rs[0])[0] : null; };
let ok = 0, bad = 0;
const t = (n, cond, x = '') => { if (cond) ok++; else { bad++; console.log('FAIL:', n, x); } };
const tok = await one(`select api.auth_login('SB001','abc123x','t')`).then(r => r.data?.token);
await c.query(`delete from sbc.stars where emp_id = 'SB001'`);

// คนละแผนกกับ SB001
const other = await one(`select e.emp_id from sbc.employees e where e.status='active' and e.emp_id<>'SB001'
  and e.dept_id is distinct from (select dept_id from sbc.employees where emp_id='SB001') limit 1`);
t('หาคนละแผนกได้', !!other, String(other));

let r = await one(`select api.star_toggle($1,$2)`, [tok, other]);
t('ติดดาวได้', r.ok && r.data.starred === true, JSON.stringify(r));
r = await one(`select api.my_team($1)`, [tok]);
t('คนละแผนกเข้ามาในทีม', r.data.members.some(m => m.emp_id === other));
t('ขึ้นบนสุดของทีม', r.data.members.filter(m => !m.me)[0]?.emp_id === other,
  JSON.stringify(r.data.members.slice(0, 2).map(m => [m.emp_id, m.starred])));
r = await one(`select api.chat_rooms($1)`, [tok]);
t('ห้องแชทปักหมุดบนสุด', r.data.items[0]?.other === other && r.data.items[0]?.starred === true,
  JSON.stringify(r.data.items.slice(0, 2).map(x => [x.other, x.starred])));
t('โผล่แม้ยังไม่เคยคุยกัน', r.data.items[0]?.last_id == null, String(r.data.items[0]?.last_id));
r = await one(`select api.profile($1,$2)`, [tok, other]);
t('หน้าโปรไฟล์รู้ว่าติดดาวแล้ว', r.data.starred === true);

// ติดได้หลายคน
const more = await one(`select e.emp_id from sbc.employees e where e.status='active'
  and e.emp_id not in ('SB001',$1) limit 1`, [other]);
await one(`select api.star_toggle($1,$2)`, [tok, more]);
t('ติดดาวหลายคนได้ (ไม่จำกัด)', (await one(`select api.star_list($1)`, [tok])).data.items.length === 2);

// ปลดดาว
r = await one(`select api.star_toggle($1,$2)`, [tok, other]);
t('ปลดดาวได้', r.data.starred === false);
r = await one(`select api.my_team($1)`, [tok]);
t('ปลดแล้วหลุดจากทีม', !r.data.members.some(m => m.emp_id === other));

// กันพลาด
t('ติดดาวตัวเองไม่ได้', (await one(`select api.star_toggle($1,'SB001')`, [tok])).code === 'E_INVALID');
t('ติดดาวคนไม่มีตัวตนไม่ได้', (await one(`select api.star_toggle($1,'ไม่มีคนนี้')`, [tok])).code === 'E_NOT_FOUND');

await c.query(`delete from sbc.stars where emp_id = 'SB001'`);
await c.end();
console.log(bad ? `ผ่าน ${ok} · ไม่ผ่าน ${bad}` : `ALL PASS (${ok})`);
