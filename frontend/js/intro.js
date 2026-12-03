// หน้าเข้าโหลด SB CARE (แบบแอปเดิม): วิดีโอโลโก้ SB CARE "เพราะเราใส่ใจ"
// · เฉพาะจอมือถือ (≤ 640px) · ครั้งแรกที่เปิดแอปในแต่ละแท็บ/การเปิด PWA
// · จบวิดีโอ หรือครบ 7 วินาที หรือแตะจอ = ปิด · วิดีโอเล่นไม่ได้ → ใช้ GIF แทน
// ไฟล์นี้โหลดแบบปกติ (ไม่ใช่ module) เป็นอย่างแรกใน <body> เพื่อให้ขึ้นก่อนตัวแอป
(function () {
  try {
    if (!window.matchMedia('(max-width: 640px)').matches) return;
    if (sessionStorage.getItem('sbc_intro')) return;
    sessionStorage.setItem('sbc_intro', '1');
  } catch (e) { return; }

  var box = document.createElement('div');
  box.className = 'intro';
  box.setAttribute('role', 'presentation');
  box.innerHTML = '<div class="intro-media"><video class="intro-asset" src="img/brand/sbcare-logo-anim.mp4" autoplay muted playsinline preload="auto"></video></div>';
  document.body.appendChild(box);

  var done = false;
  function close() {
    if (done) return;
    done = true;
    box.classList.add('out');
    setTimeout(function () { box.remove(); }, 400);
  }
  var v = box.querySelector('video');
  v.muted = true;
  v.addEventListener('ended', close);
  v.addEventListener('error', function () {
    var g = document.createElement('img');
    g.className = 'intro-asset'; g.alt = 'SB CARE'; g.src = 'img/brand/sbcare-logo-anim.gif';
    v.replaceWith(g);
  });
  var p = v.play && v.play();
  if (p && p.catch) p.catch(function () { v.dispatchEvent(new Event('error')); });
  box.addEventListener('click', close);
  setTimeout(close, 7000);
})();
