/**
 * 55_Social.gs — ซิงก์สถิติ Facebook Page + Instagram Business ผ่าน Meta Graph API
 *
 * ค่าลับที่ต้องตั้งใน Apps Script → Project Settings → Script Properties เท่านั้น (ไม่เก็บในโค้ด/GitHub):
 *   FB_PAGE_ID    = เลข Page ID ของเพจบริษัท
 *   FB_PAGE_TOKEN = Page Access Token (สิทธิ์ pages_read_engagement, read_insights, instagram_basic, instagram_manage_insights)
 *   IG_USER_ID    = (ไม่บังคับ) เลข Instagram Business Account ID ที่ผูกกับเพจ
 *
 * วิธีตั้งซิงก์อัตโนมัติทุกวัน: Apps Script → Triggers → Add Trigger → เลือก SB_SYNC_SOCIAL → Day timer (08:00–09:00)
 */

var META_GRAPH_VER_ = 'v21.0';

function socialConfigStatus_() {
  return {
    facebook: !!(prop_('FB_PAGE_ID') && prop_('FB_PAGE_TOKEN')),
    instagram: !!(prop_('IG_USER_ID') && prop_('FB_PAGE_TOKEN')),
    tiktok: false
  };
}

function metaGet_(path, token) {
  var sep = path.indexOf('?') >= 0 ? '&' : '?';
  var url = 'https://graph.facebook.com/' + META_GRAPH_VER_ + '/' + path + sep + 'access_token=' + encodeURIComponent(token);
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var code = res.getResponseCode();
  var data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (e) { data = {}; }
  if (code < 200 || code >= 300 || data.error) {
    var em = (data.error && data.error.message) || ('HTTP ' + code);
    throw new Error('Meta API: ' + em);
  }
  return data;
}

function isoDayTh_(d) {
  return Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd');
}

function syncFacebookPage_(days) {
  var pageId = prop_('FB_PAGE_ID');
  var token = prop_('FB_PAGE_TOKEN');
  if (!pageId || !token) return { skipped: true, reason: 'missing FB_PAGE_ID / FB_PAGE_TOKEN' };

  var n = Math.min(90, Math.max(7, Number(days) || 30));
  var untilTs = Math.floor(Date.now() / 1000);
  var sinceTs = untilTs - n * 86400;

  var info = metaGet_(pageId + '?fields=name,followers_count,fan_count', token);
  var curFollowers = Number(info.followers_count || info.fan_count || 0);

  var byDay = {};
  var put = function (day, k, val) {
    if (!day) return;
    if (!byDay[day]) byDay[day] = { day: day, followers: 0, new_followers: 0, reach: 0, impressions: 0, engagements: 0, views: 0 };
    byDay[day][k] = Number(val || 0);
  };

  // ดึง Insights รายวัน (ยืดหยุ่น: ถ้าบาง metric ถูก Meta deprecate จะข้ามไม่ให้พังทั้งชุด)
  var metrics = ['page_impressions_unique', 'page_post_engagements', 'page_fans', 'page_views_total', 'page_fan_adds_unique'];
  metrics.forEach(function (m) {
    try {
      var r = metaGet_(pageId + '/insights?metric=' + m + '&period=day&since=' + sinceTs + '&until=' + untilTs, token);
      var row = (r.data && r.data[0]) || null;
      if (!row || !row.values) return;
      row.values.forEach(function (v) {
        var day = String(v.end_time || '').slice(0, 10);
        var val = typeof v.value === 'number' ? v.value : 0;
        if (m === 'page_impressions_unique') put(day, 'reach', val);
        else if (m === 'page_post_engagements') put(day, 'engagements', val);
        else if (m === 'page_fans') put(day, 'followers', val);
        else if (m === 'page_views_total') put(day, 'views', val);
        else if (m === 'page_fan_adds_unique') put(day, 'new_followers', val);
      });
    } catch (err) {
      console.warn('FB metric skip:', m, err && err.message);
    }
  });

  var today = isoDayTh_(new Date());
  if (curFollowers > 0) put(today, 'followers', curFollowers);
  var metricRows = Object.keys(byDay).sort().map(function (k) { return byDay[k]; });

  // ดึงโพสต์ล่าสุด 20 โพสต์
  var postRows = [];
  try {
    var pr = metaGet_(pageId + '/posts?fields=id,message,created_time,permalink_url,full_picture,shares,likes.summary(true),comments.summary(true)&limit=20', token);
    (pr.data || []).forEach(function (p) {
      var likes = Number(p.likes && p.likes.summary && p.likes.summary.total_count || 0);
      var comments = Number(p.comments && p.comments.summary && p.comments.summary.total_count || 0);
      var shares = Number(p.shares && p.shares.count || 0);
      postRows.push({
        post_id: String(p.id || ''),
        title: String(p.message || '(โพสต์รูปภาพ/วิดีโอ)').slice(0, 220),
        permalink: p.permalink_url || null,
        thumb: p.full_picture || null,
        published_at: p.created_time || new Date().toISOString(),
        reach: 0,
        likes: likes,
        comments: comments,
        shares: shares,
        views: 0,
        engagements: likes + comments + shares
      });
    });
  } catch (err) {
    console.warn('FB posts skip:', err && err.message);
  }

  var saved = sb_('sys_social_upsert', {
    p_platform: 'facebook',
    p_metrics: metricRows,
    p_posts: postRows,
    p_status: 'ok',
    p_message: (info.name || 'FB Page') + ' · metrics=' + metricRows.length + ', posts=' + postRows.length
  });
  return { ok: true, page: info.name || pageId, followers: curFollowers, saved: saved };
}

function syncInstagram_(days) {
  var igId = prop_('IG_USER_ID');
  var token = prop_('FB_PAGE_TOKEN');
  if (!igId || !token) return { skipped: true, reason: 'missing IG_USER_ID / FB_PAGE_TOKEN' };

  var n = Math.min(30, Math.max(7, Number(days) || 30));
  var untilTs = Math.floor(Date.now() / 1000);
  var sinceTs = untilTs - n * 86400;

  var info = metaGet_(igId + '?fields=username,followers_count', token);
  var curFollowers = Number(info.followers_count || 0);
  var byDay = {};
  var put = function (day, k, val) {
    if (!day) return;
    if (!byDay[day]) byDay[day] = { day: day, followers: 0, reach: 0, engagements: 0, views: 0 };
    byDay[day][k] = Number(val || 0);
  };

  ['reach', 'profile_views'].forEach(function (m) {
    try {
      var r = metaGet_(igId + '/insights?metric=' + m + '&period=day&since=' + sinceTs + '&until=' + untilTs, token);
      var row = (r.data && r.data[0]) || null;
      if (!row || !row.values) return;
      row.values.forEach(function (v) {
        var day = String(v.end_time || '').slice(0, 10);
        put(day, m === 'reach' ? 'reach' : 'views', Number(v.value || 0));
      });
    } catch (err) { console.warn('IG metric skip:', m, err && err.message); }
  });
  if (curFollowers > 0) put(isoDayTh_(new Date()), 'followers', curFollowers);
  var metricRows = Object.keys(byDay).sort().map(function (k) { return byDay[k]; });

  var postRows = [];
  try {
    var mr = metaGet_(igId + '/media?fields=id,caption,timestamp,permalink,media_url,thumbnail_url,like_count,comments_count&limit=20', token);
    (mr.data || []).forEach(function (p) {
      var likes = Number(p.like_count || 0), comments = Number(p.comments_count || 0);
      postRows.push({
        post_id: String(p.id || ''),
        title: String(p.caption || '(Instagram Post)').slice(0, 220),
        permalink: p.permalink || null,
        thumb: p.thumbnail_url || p.media_url || null,
        published_at: p.timestamp || new Date().toISOString(),
        reach: 0, likes: likes, comments: comments, shares: 0, views: 0, engagements: likes + comments
      });
    });
  } catch (err) { console.warn('IG media skip:', err && err.message); }

  var saved = sb_('sys_social_upsert', {
    p_platform: 'instagram',
    p_metrics: metricRows,
    p_posts: postRows,
    p_status: 'ok',
    p_message: '@' + (info.username || igId) + ' · metrics=' + metricRows.length + ', posts=' + postRows.length
  });
  return { ok: true, username: info.username || igId, followers: curFollowers, saved: saved };
}

function handleSocialSync_(body) {
  var who = sb_('sys_check_session', { p_token: String(body.token || '') });
  if (!who || !who.emp_id) return fail_('E_AUTH', 'กรุณาเข้าสู่ระบบใหม่', 'Please sign in again');
  var cfg = socialConfigStatus_();
  if (body.mode === 'status') return ok_({ configured: cfg });
  if (!cfg.facebook && !cfg.instagram) {
    return fail_('E_NOT_CONFIGURED', 'ยังไม่ได้ตั้งค่า FB_PAGE_ID / FB_PAGE_TOKEN ใน Apps Script Script Properties (ดูคู่มือในปุ่ม วิธีใส่ API Token)', 'Meta Graph API credentials not configured yet');
  }
  var days = Number(body.days || 30);
  var res = { configured: cfg, facebook: null, instagram: null };
  if (cfg.facebook) res.facebook = syncFacebookPage_(days);
  if (cfg.instagram) res.instagram = syncInstagram_(days);
  return ok_(res);
}

/** ฟังก์ชันสำหรับตั้ง Time-driven Trigger รายวันใน Apps Script */
function SB_SYNC_SOCIAL() {
  var cfg = socialConfigStatus_();
  var out = {};
  if (cfg.facebook) out.facebook = syncFacebookPage_(14);
  if (cfg.instagram) out.instagram = syncInstagram_(14);
  console.log('SB_SYNC_SOCIAL:', JSON.stringify(out));
  return out;
}
