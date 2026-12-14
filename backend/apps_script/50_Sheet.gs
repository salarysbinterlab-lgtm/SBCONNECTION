/**
 * 50_Sheet.gs — Google Sheet: โครงแท็บ + ซิงก์ 2 ทาง
 *
 * กติกา: ข้อมูลแต่ละอย่างมีเจ้าของเดียว ไหลทางเดียว
 *   Sheet → Supabase : EMPLOYEES  DEPARTMENTS  POSITIONS  EVENT_TYPES   (แก้ได้ใน Sheet)
 *   Supabase → Sheet : EMPLOYEES  DEPARTMENTS  POSITIONS เฉพาะแถวที่แอดมินแก้ในแอป (ข้อมูลหลักอยู่ Supabase · ชนกันในรอบเดียว = แอปชนะ)
 *   Supabase → Sheet : LOG_YYYY_MM  CHAT_YYYY_MM  POINTS_SUMMARY  SYNC_RUNS  (อ่านอย่างเดียว)
 *   แชท: คัดลอกลง Sheet ก่อน แล้วฐานจึงลบข้อความที่เก่ากว่า 3 วัน (ย้อนหลังทั้งหมดอยู่ใน Sheet)
 *   PUSH → Sheet     : CHANGELOG  DEPLOY
 *
 * แท็บข้อมูลหลัก: แถว 1 = ชื่อคอลัมน์ (อังกฤษ ห้ามแก้) · แถว 2 = คำอธิบายไทย · ข้อมูลเริ่มแถว 3
 * 4 คอลัมน์ท้าย (สคริปต์เขียนเอง): sync_status · sync_note · row_hash · synced_at
 * ไม่ใช้ onEdit (ยิงทุกครั้งที่พิมพ์ ไม่เสถียร) → ใช้เมนู + ตั้งเวลาทุก 10 นาที
 */

var STATUS_COLS = ['sync_status', 'sync_note', 'row_hash', 'synced_at'];
var STATUS_TH = ['ผลซิงก์', 'หมายเหตุ', '(ระบบ)', 'ซิงก์ล่าสุด'];

var MASTER_TABS = {
  DEPARTMENTS: { cols: ['code', 'name_th', 'name_en', 'sort', 'active'],
                 th:   ['รหัสแผนก', 'ชื่อแผนก (ไทย)', 'Department (EN)', 'ลำดับ', 'ใช้งาน TRUE/FALSE'] },
  POSITIONS:   { cols: ['code', 'name_th', 'name_en', 'sort', 'active'],
                 th:   ['รหัสตำแหน่ง', 'ชื่อตำแหน่ง (ไทย)', 'Position (EN)', 'ลำดับ', 'ใช้งาน TRUE/FALSE'] },
  EVENT_TYPES: { cols: ['code', 'category', 'label_th', 'label_en', 'to_sheet'],
                 th:   ['รหัสเหตุการณ์ (ห้ามแก้)', 'หมวด', 'ชื่อไทย', 'Name (EN)', 'ลง log Sheet TRUE/FALSE'] },
  EMPLOYEES:   { cols: ['emp_id', 'first_th', 'last_th', 'nick_th', 'first_en', 'last_en', 'nick_en',
                        'dept_code', 'position_code', 'email', 'phone', 'start_date', 'status', 'birth_date'],
                 th:   ['รหัสพนักงาน', 'ชื่อ', 'นามสกุล', 'ชื่อเล่น', 'First name', 'Last name', 'Nickname',
                        'รหัสแผนก', 'รหัสตำแหน่ง', 'อีเมล', 'โทร', 'วันเริ่มงาน (ปปปป-ดด-วว)', 'สถานะ active/inactive',
                        'วันเกิด (ปปปป-ดด-วว หรือ วว/ดด/ปปปป · แอปโชว์แค่วัน/เดือน)'] }
};
var MASTER_ORDER = ['DEPARTMENTS', 'POSITIONS', 'EVENT_TYPES', 'EMPLOYEES'];

var LOG_COLS = ['log_id', 'วันเวลา / Time', 'รหัสพนักงาน / Emp ID', 'ชื่อ / Name', 'แผนก / Dept',
                'รหัสเหตุการณ์ / Code', 'เหตุการณ์ (ไทย)', 'Event (EN)', 'รายละเอียด (ไทย)', 'Detail (EN)',
                'แต้ม / Points', 'อ้างอิง / Ref', 'ผู้ทำ / Actor', 'ช่องทาง / Source'];
var CHAT_COLS = ['msg_id', 'วันเวลา / Time', 'ห้อง / Room', 'รหัสผู้ส่ง / Sender ID', 'ชื่อ / Name', 'ข้อความ / Message'];
var OTHER_TABS = {
  POINTS_SUMMARY: ['รหัสพนักงาน / Emp ID', 'ชื่อ / Name', 'แผนก / Dept', 'สถานะ / Status', 'แต้มคงเหลือ / Balance',
                   'แต้มสะสมทั้งหมด / Earned', 'เช็คอิน (ครั้ง) / Check-ins', 'เช็คอินล่าสุด / Last check-in', 'อัปเดต / Updated'],
  SYNC_RUNS:      ['เวลา / Time', 'ทิศทาง / Direction', 'แท็บ / Tab', 'ส่ง / Rows', 'สำเร็จ / OK', 'ผิด / Errors', 'ข้าม / Skipped', 'หมายเหตุ / Note'],
  CHANGELOG:      ['เลขที่ / No', 'วันเวลา / Time', 'ประเภท / Kind', 'ส่วน / Area', 'เรื่อง / Title', 'รายละเอียด / Detail'],
  DEPLOY:         ['เวลา / Time', 'เวอร์ชัน / Version', 'git', 'ผล / Result', 'ขั้นที่ทำ / Steps', 'หมายเหตุ / Note']
};

// ── สร้างแท็บ ───────────────────────────────────────────────────────────────
function ensureTab_(name, headerRows) {
  var ss = ss_();
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  headerRows.forEach(function (row, i) {
    sh.getRange(i + 1, 1, 1, row.length).setValues([row]).setFontWeight('bold')
      .setBackground(i === 0 ? '#0f766e' : '#e6f4f1').setFontColor(i === 0 ? '#ffffff' : '#134e4a');
  });
  sh.setFrozenRows(headerRows.length);
  return sh;
}

// คอลัมน์ใหม่ที่เพิ่มภายหลัง (ต่อท้ายคอลัมน์ข้อมูล) → แทรกก่อน sync_status ให้แท็บที่มีข้อมูลอยู่แล้ว
// ต้องทำก่อนเขียนหัวตารางใหม่ ไม่งั้นหัวจะเลื่อนไม่ตรงข้อมูล
function addMissingCols_(name, t) {
  var sh = ss_().getSheetByName(name);
  if (!sh || sh.getLastColumn() < 1) return [];
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  if (head.indexOf('sync_status') < 0) return [];
  var added = [];
  t.cols.forEach(function (c, i) {
    if (head.indexOf(c) >= 0) return;
    var at = head.indexOf('sync_status') + 1;
    sh.insertColumnBefore(at);
    sh.getRange(1, at).setValue(c);
    sh.getRange(2, at).setValue(t.th[i]);
    added.push(c);
    head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  });
  return added;
}

function setupTabs_() {
  var out = {};
  MASTER_ORDER.forEach(function (name) {
    var t = MASTER_TABS[name];
    var added = addMissingCols_(name, t);
    if (added.length) out[name + '_new_cols'] = added.join(', ');
    var sh = ensureTab_(name, [t.cols.concat(STATUS_COLS), t.th.concat(STATUS_TH)]);
    var n = t.cols.length;
    sh.getRange(1, n + 1, sh.getMaxRows(), STATUS_COLS.length).setBackground('#f3f4f6');
    sh.getRange(1, n + 1, 2, STATUS_COLS.length).setBackground('#6b7280').setFontColor('#ffffff');
    sh.hideColumns(n + 3); // row_hash
    // ข้อมูลเป็นข้อความล้วน: กันรหัสพนักงาน/เบอร์โทรที่ขึ้นต้นด้วย 0 หาย และวันที่ถูกแปลงรูปแบบ
    sh.getRange(3, 1, Math.max(sh.getMaxRows() - 2, 1), n).setNumberFormat('@');
    protectWarn_(sh.getRange(1, 1, 2, n + STATUS_COLS.length), 'หัวตาราง — ห้ามแก้');
    if (lastDataRow_(sh) < 3) {
      out[name] = exportMaster_(name, sh);
    } else {
      out[name] = 'มีข้อมูลแล้ว ' + (lastDataRow_(sh) - 2) + ' แถว';
    }
  });
  // dropdown
  var emp = ss_().getSheetByName('EMPLOYEES');
  var cols = MASTER_TABS.EMPLOYEES.cols;
  dropdownFrom_(emp, cols.indexOf('dept_code') + 1, ss_().getSheetByName('DEPARTMENTS').getRange('A3:A'));
  dropdownFrom_(emp, cols.indexOf('position_code') + 1, ss_().getSheetByName('POSITIONS').getRange('A3:A'));
  emp.getRange(3, cols.indexOf('status') + 1, emp.getMaxRows() - 2, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['active', 'inactive'], true).setAllowInvalid(false).build());

  Object.keys(OTHER_TABS).forEach(function (name) {
    var sh = ensureTab_(name, [OTHER_TABS[name]]);
    protectWarn_(sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()), 'ระบบเขียนเอง — อ่านอย่างเดียว');
    out[name] = 'พร้อม';
  });
  // แท็บว่างตั้งต้นของ Google (Sheet1 / ชีต1)
  ss_().getSheets().forEach(function (s) {
    if (/^(Sheet1|ชีต1|แผ่นงาน1)$/.test(s.getName()) && s.getLastRow() === 0 && ss_().getSheets().length > 1) ss_().deleteSheet(s);
  });
  return out;
}

function protectWarn_(range, desc) {
  var sh = range.getSheet();
  var exists = sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).some(function (p) { return p.getDescription() === desc; });
  if (!exists) range.protect().setDescription(desc).setWarningOnly(true);
}

function dropdownFrom_(sh, col, sourceRange) {
  sh.getRange(3, col, sh.getMaxRows() - 2, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(sourceRange, true).setAllowInvalid(true).build());
}

function lastDataRow_(sh) {
  var last = sh.getLastRow();
  if (last < 3) return last;
  var colA = sh.getRange(3, 1, last - 2, 1).getValues();
  for (var i = colA.length - 1; i >= 0; i--) if (String(colA[i][0]).trim() !== '') return i + 3;
  return 2;
}

// ── ฐาน → Sheet ครั้งแรก (แท็บว่าง) ─────────────────────────────────────────────
function exportMaster_(name, sh) {
  var r = sb_('sys_master_export', { p_tab: name });
  if (!r.ok || !r.data.rows.length) return 'ว่าง (ฐานยังไม่มีข้อมูล)';
  var cols = MASTER_TABS[name].cols;
  var stamp = nowText_();
  var values = r.data.rows.map(function (row) {
    var vals = cols.map(function (c) { return cellText_(row[c]); });
    return vals.concat(['✅', 'นำเข้าจากฐาน', rowHash_(vals), stamp]);
  });
  sh.getRange(3, 1, values.length, values[0].length).setValues(values);
  return 'นำเข้าจากฐาน ' + values.length + ' แถว';
}

// ── Sheet → ฐาน ─────────────────────────────────────────────────────────────
function cellText_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, CFG.TIMEZONE, 'yyyy-MM-dd');
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  return String(v === null || v === undefined ? '' : v).trim();
}

function rowHash_(vals) {
  return sha256Hex_(vals.map(cellText_).join('␟')).slice(0, 20);
}

function syncInTab_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) return { tab: name, note: 'ไม่มีแท็บ' };
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var cols = MASTER_TABS[name].cols;
  var idx = {};
  cols.concat(STATUS_COLS).forEach(function (c) {
    idx[c] = head.indexOf(c);
    if (idx[c] < 0) throw new Error('E_SHEET แท็บ ' + name + ' ไม่มีคอลัมน์ ' + c + ' (อย่าแก้แถว 1)');
  });
  var last = lastDataRow_(sh);
  if (last < 3) return { tab: name, sent: 0 };
  var data = sh.getRange(3, 1, last - 2, head.length).getValues();

  var changed = [];
  data.forEach(function (row, i) {
    var vals = cols.map(function (c) { return row[idx[c]]; });
    if (vals.every(function (v) { return cellText_(v) === ''; })) return;
    var h = rowHash_(vals);
    if (h === String(row[idx.row_hash])) return;
    var obj = { row: i + 3, hash: h };
    cols.forEach(function (c, k) { obj[c] = cellText_(vals[k]); });
    changed.push(obj);
  });
  var result = { tab: name, sent: changed.length, ok: 0, err: 0 };
  for (var start = 0; start < changed.length; start += 200) {
    var batch = changed.slice(start, start + 200);
    var r = sb_('sys_sync_master', { p_tab: name, p_rows: batch });
    if (!r.ok) throw new Error('E_SYNC ' + name + ': ' + (r.th || r.code));
    var stamp = nowText_();
    r.data.rows.forEach(function (res, k) {
      var rowNo = Number(res.row);
      var src = batch[k];
      sh.getRange(rowNo, idx.sync_status + 1, 1, 4).setValues([[
        res.ok ? '✅' : '❌',
        res.ok ? (res.code === 'SKIP' ? 'ไม่มีการเปลี่ยนแปลง' : res.code === 'APP_NEWER' ? res.note : 'บันทึกแล้ว') : (res.note || res.code),
        res.ok ? src.hash : '',
        stamp
      ]]);
      if (res.ok) result.ok++; else result.err++;
    });
  }
  return result;
}

// ── ฐาน → Sheet: แถวที่แอดมินเพิ่ม/แก้ในแอป → เขียนทับแถวเดิม (หาตามคอลัมน์แรก) หรือต่อท้าย ──────
function syncOutMaster_(name) {
  var r = sb_('sys_master_pending', { p_tab: name });
  if (!r.ok) throw new Error('E_SYNC pending ' + name + ': ' + (r.th || r.code));
  var rows = r.data.rows;
  if (!rows.length) return { tab: name, rows: 0 };
  var sh = ss_().getSheetByName(name);
  if (!sh) return { tab: name, rows: 0, note: 'ไม่มีแท็บ' };
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var cols = MASTER_TABS[name].cols;
  var idx = {};
  cols.concat(STATUS_COLS).forEach(function (c) {
    idx[c] = head.indexOf(c);
    if (idx[c] < 0) throw new Error('E_SHEET แท็บ ' + name + ' ไม่มีคอลัมน์ ' + c + ' (อย่าแก้แถว 1)');
  });
  var keyCol = idx[cols[0]];
  var last = lastDataRow_(sh);
  var data = last >= 3 ? sh.getRange(3, 1, last - 2, head.length).getValues() : [];
  var at = {};
  data.forEach(function (row, i) {
    var k = cellText_(row[keyCol]).toLowerCase();
    if (k && !(k in at)) at[k] = i;
  });
  var stamp = nowText_();
  var acks = [], appended = 0, touched = {};
  rows.forEach(function (x) {
    var vals = cols.map(function (c) { return cellText_(x[c]); });
    var h = rowHash_(vals);
    var i = at[String(x._key).toLowerCase()];
    var row;
    if (i === undefined) {
      row = head.map(function () { return ''; });
      i = data.length; data.push(row); at[String(x._key).toLowerCase()] = i; appended++;
    } else row = data[i];
    cols.forEach(function (c, k) { row[idx[c]] = vals[k]; });
    row[idx.sync_status] = '✅'; row[idx.sync_note] = 'อัปเดตจากแอป'; row[idx.row_hash] = h; row[idx.synced_at] = stamp;
    touched[i] = true;
    acks.push({ key: x._key, ver: x._ver, hash: h });
  });
  var need = 2 + data.length;
  if (need > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows());
  // เขียนเฉพาะแถวที่เปลี่ยน (แถวอื่นไม่แตะ กันทับสิ่งที่คนกำลังพิมพ์ใน Sheet)
  Object.keys(touched).forEach(function (k) {
    var i = Number(k);
    sh.getRange(3 + i, 1, 1, cols.length).setNumberFormat('@');
    sh.getRange(3 + i, 1, 1, head.length).setValues([data[i]]);
  });
  var a = sb_('sys_master_ack', { p_tab: name, p_items: acks });
  return { tab: name, rows: rows.length, appended: appended, acked: a.ok ? a.data.acked : null };
}

// ── ฐาน → Sheet: log รายเดือน + สรุปแต้ม ───────────────────────────────────────
function syncOutLogs_() {
  var lastId = Number(prop_('LOG_LAST_ID') || 0);
  var total = 0;
  for (var loop = 0; loop < 5; loop++) {
    var r = sb_('sys_logs_since', { p_last_id: lastId, p_limit: 2000 });
    if (!r.ok) throw new Error('E_SYNC logs: ' + r.code);
    var rows = r.data.rows;
    if (!rows.length) {
      lastId = Math.max(lastId, Number(r.data.max_id || 0));
      break;
    }
    var byMonth = {};
    rows.forEach(function (x) {
      (byMonth[x.month] = byMonth[x.month] || []).push([x.id, x.at, x.emp_id || '', x.name, x.dept, x.code, x.label_th, x.label_en,
        x.detail_th, x.detail_en, x.points === null ? '' : x.points, x.ref, x.actor, x.source]);
      lastId = Math.max(lastId, Number(x.id));
    });
    Object.keys(byMonth).sort().forEach(function (m) {
      var sh = ensureLogTab_('LOG_' + m);
      sh.getRange(sh.getLastRow() + 1, 1, byMonth[m].length, LOG_COLS.length).setValues(byMonth[m]);
    });
    total += rows.length;
    setProp_('LOG_LAST_ID', lastId);
    if (rows.length < 2000) break;
  }
  setProp_('LOG_LAST_ID', lastId);
  return { rows: total, last_id: lastId };
}

function ensureLogTab_(name) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ensureTab_(name, [LOG_COLS]);
  sh.hideColumns(1);
  protectWarn_(sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()), 'ระบบเขียนเอง — อ่านอย่างเดียว');
  // ให้แท็บเดือนล่าสุดอยู่ถัดจากแท็บหลัก
  ss.setActiveSheet(sh);
  ss.moveActiveSheet(MASTER_ORDER.length + 1);
  return sh;
}

// แชท → แท็บ CHAT_YYYY_MM แล้วแจ้งฐานว่าเก็บถึง id ไหน (ฐานลบเฉพาะที่เก็บแล้วและเก่ากว่า 3 วัน)
function syncOutChat_() {
  var lastId = Number(prop_('CHAT_LAST_ID') || 0);
  var total = 0;
  for (var loop = 0; loop < 5; loop++) {
    var r = sb_('sys_chat_since', { p_last_id: lastId, p_limit: 2000 });
    if (!r.ok) throw new Error('E_SYNC chat: ' + r.code);
    var rows = r.data.rows;
    if (!rows.length) break;
    var byMonth = {};
    rows.forEach(function (x) {
      (byMonth[x.month] = byMonth[x.month] || []).push([x.id, x.at, x.room_name, x.sender, x.name, x.body]);
      lastId = Math.max(lastId, Number(x.id));
    });
    Object.keys(byMonth).sort().forEach(function (m) {
      var name = 'CHAT_' + m;
      var sh = ss_().getSheetByName(name);
      if (!sh) {
        sh = ensureTab_(name, [CHAT_COLS]);
        sh.hideColumns(1);
        sh.setColumnWidth(6, 520);
        protectWarn_(sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()), 'ระบบเขียนเอง — อ่านอย่างเดียว');
      }
      sh.getRange(sh.getLastRow() + 1, 1, byMonth[m].length, CHAT_COLS.length).setValues(byMonth[m]);
    });
    total += rows.length;
    setProp_('CHAT_LAST_ID', lastId);
    if (rows.length < 2000) break;
  }
  var ack = sb_('sys_chat_ack', { p_last_id: lastId });
  return { rows: total, last_id: lastId, deleted_in_db: ack.ok ? ack.data.deleted : null };
}

function syncOutPoints_() {
  var r = sb_('sys_points_summary', {});
  if (!r.ok) throw new Error('E_SYNC points');
  var sh = ss_().getSheetByName('POINTS_SUMMARY') || ensureTab_('POINTS_SUMMARY', [OTHER_TABS.POINTS_SUMMARY]);
  var stamp = nowText_();
  var rows = r.data.rows.map(function (x) {
    return [x.emp_id, x.name, x.dept || '', x.status, x.balance, x.earned_total, x.checkins, x.last_checkin || '', stamp];
  });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, OTHER_TABS.POINTS_SUMMARY.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  return { rows: rows.length };
}

function appendRows_(tab, rows) {
  if (!rows.length) return 0;
  var sh = ss_().getSheetByName(tab) || ensureTab_(tab, [OTHER_TABS[tab]]);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  return rows.length;
}

// ── รวมทุกขั้น (trigger ทุก 10 นาที + เมนู + PUSH) ─────────────────────────────
function syncAll_() {
  var out = { in: [], out: {} };
  MASTER_ORDER.forEach(function (name) { out.in.push(syncInTab_(name)); });
  // ค่าที่แอดมินแก้ในแอป → Sheet (หลังส่งเข้า เพื่อเขียนทับแถวที่ถูกข้ามเพราะแอปแก้ล่าสุด)
  out.out.master = ['DEPARTMENTS', 'POSITIONS', 'EMPLOYEES'].map(function (name) {
    try { return syncOutMaster_(name); } catch (err) { console.error('master out', name, err && err.stack || err); return { tab: name, rows: 0, error: String(err) }; }
  });
  out.out.logs = syncOutLogs_();
  out.out.chat = syncOutChat_();
  out.out.points = syncOutPoints_();
  out.housekeeping = housekeepingHourly_();
  var stamp = nowText_();
  appendRows_('SYNC_RUNS', out.in.filter(function (x) { return x.sent; }).map(function (x) {
    return [stamp, 'Sheet → DB', x.tab, x.sent, x.ok, x.err, 0, ''];
  }).concat(out.out.master.filter(function (x) { return x.rows; }).map(function (x) {
    return [stamp, 'DB → Sheet', x.tab, x.rows, x.acked === null ? 0 : x.acked, x.error ? 1 : 0, 0, 'ค่าที่แก้ในแอป · เพิ่มแถวใหม่ ' + (x.appended || 0)];
  })).concat(out.out.logs.rows ? [[stamp, 'DB → Sheet', 'LOG', out.out.logs.rows, out.out.logs.rows, 0, 0, 'ถึง id ' + out.out.logs.last_id]] : [])
    .concat(out.out.chat.rows || out.out.chat.deleted_in_db ? [[stamp, 'DB → Sheet', 'CHAT', out.out.chat.rows, out.out.chat.rows, 0, 0,
      'ถึง id ' + out.out.chat.last_id + ' · ลบในฐาน (เกิน 3 วัน) ' + (out.out.chat.deleted_in_db || 0)]] : []));
  return out;
}

/** เก็บกวาดฐานข้อมูล ชั่วโมงละครั้ง (session/คำขอเก่า, แชทที่ส่งลง Sheet แล้วเกิน 3 วัน, โน้ตหมดอายุ) */
function housekeepingHourly_() {
  var p = PropertiesService.getScriptProperties();
  var last = Number(p.getProperty('HK_LAST') || 0);
  if (Date.now() - last < 55 * 60 * 1000) return null;
  try {
    var r = sb_('sys_housekeeping', {});
    p.setProperty('HK_LAST', String(Date.now()));
    // เหรียญที่ถึงเกณฑ์จากงานเบื้องหลัง (เช่น อนุมัติภารกิจ / ครบรอบงาน) — มอบให้แม้ยังไม่ได้เปิดแอป
    var m = sb_('sys_medals_run', {});
    var out = r && r.data || r || {};
    if (m && m.ok) out.medals = m.data;
    return out;
  } catch (err) { console.error('housekeeping', err && err.stack || err); return null; }
}

function appendChangelog_(rows) {
  var sh = ss_().getSheetByName('CHANGELOG') || ensureTab_('CHANGELOG', [OTHER_TABS.CHANGELOG]);
  var have = {};
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { have[String(r[0])] = true; });
  var add = rows.filter(function (r) { return !have[String(r.no)]; })
                .map(function (r) { return [r.no, r.at, r.kind, r.area, r.title, String(r.body || '').slice(0, 3000)]; });
  return { added: appendRows_('CHANGELOG', add) };
}

function appendDeploy_(row) {
  return { added: appendRows_('DEPLOY', [[nowText_(), row.version || '', row.git || '', row.result || '', row.steps || '', row.note || '']]) };
}
