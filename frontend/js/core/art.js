// js/core/art.js — ลายเริ่มต้นของแอป (ใช้แทนรูปเมื่อไม่ได้อัปโหลด/เจนภาพ)
// SVG เล็กมาก สร้างในเครื่อง ไม่ต้องโหลดไฟล์ · สีตามโลโก้ SB (เขียวน้ำทะเล / กรมท่า / ครีม)
// ใช้: style="background-image:${artUrl('flask','brand')}"

// ภาพตกแต่งในแอป (WebP เล็ก อยู่ในเว็บถาวร img/ui — ไม่ใช้ Supabase/Drive) + ลาย SVG สร้างในเครื่อง
export const IMG_ARTS = {
  bunny: { th: 'น้องกระต่าย 3D', en: '3D Bunny', src: 'img/ui/home-3d-mascot-hero.jpg' },
  mint: { th: 'คลื่นมิ้นต์', en: 'Mint wave', src: 'img/ui/hero-mint.webp' },
  cyber: { th: 'แล็บกลางคืน', en: 'Night lab', src: 'img/ui/hero-cyber.webp' },
  aurora: { th: 'แสงออโรร่า', en: 'Aurora', src: 'img/ui/hero-aurora.webp' },
  celebrate: { th: 'ฉลอง', en: 'Celebrate', src: 'img/ui/hero-celebrate.webp' },
  botanical: { th: 'ใบไม้สดชื่น', en: 'Botanical', src: 'img/ui/hero-botanical.webp' },
  cream: { th: 'ลายครีม', en: 'Cream pattern', src: 'img/ui/hero-cream.webp' },
  mission: { th: 'ภารกิจ', en: 'Mission', src: 'img/ui/feat-mission.webp' },
  news: { th: 'ข่าว', en: 'News', src: 'img/ui/feat-news.webp' },
  reward: { th: 'รางวัล', en: 'Reward', src: 'img/ui/feat-reward.webp' },
  gift: { th: 'กล่องของขวัญ', en: 'Gift', src: 'img/ui/card-gift.webp' },
  calendar: { th: 'ปฏิทิน', en: 'Calendar', src: 'img/ui/card-calendar.webp' },
};
export const ARTS = [
  ...Object.entries(IMG_ARTS).map(([id, a]) => ({ id, th: a.th, en: a.en, img: true })),
  { id: 'waves', th: 'คลื่น', en: 'Waves' },
  { id: 'flask', th: 'ขวดทดลอง', en: 'Lab flask' },
  { id: 'dots', th: 'จุด', en: 'Dots' },
  { id: 'rings', th: 'วงแหวน', en: 'Rings' },
  { id: 'leaf', th: 'ใบไม้', en: 'Leaf' },
];

// โทน: พื้น / สีลายหลัก / สีลายรอง
const TONES = {
  brand: ['#00c3b3', '#111821', '#ffffff'],
  navy: ['#111821', '#00c3b3', '#ffffff'],
  cream: ['#f8f4f0', '#00c3b3', '#111821'],
  light: ['#eef8f8', '#00c3b3', '#111821'],
};

function shapes(kind, a, b) {
  switch (kind) {
    case 'waves':
      return `<path d="M0 210 C120 160 220 260 340 210 S560 150 600 190 V300 H0Z" fill="${a}" opacity=".35"/>
        <path d="M0 250 C140 200 260 300 380 250 S560 210 600 240 V300 H0Z" fill="${a}" opacity=".55"/>
        <path d="M330 0 C420 60 470 40 600 90 V0Z" fill="${b}" opacity=".18"/>`;
    case 'flask':
      return `<g fill="none" stroke="${a}" stroke-width="10" stroke-linejoin="round" opacity=".55">
          <path d="M430 40 h70 M450 40 v70 L395 230 q-8 20 14 20 h112 q22 0 14 -20 L480 110 V40"/></g>
        <path d="M408 205 h114 l12 25 q4 14 -12 14 H408 q-16 0 -12 -14Z" fill="${a}" opacity=".45"/>
        <circle cx="455" cy="175" r="9" fill="${b}" opacity=".35"/><circle cx="485" cy="150" r="6" fill="${b}" opacity=".3"/>
        <circle cx="120" cy="70" r="90" fill="${b}" opacity=".08"/><circle cx="560" cy="270" r="60" fill="${b}" opacity=".1"/>`;
    case 'dots': {
      let d = '';
      for (let y = 20; y < 300; y += 34) for (let x = 20 + ((y / 34) % 2) * 17; x < 600; x += 34) {
        const r = 2 + ((x * 7 + y * 3) % 5);
        d += `<circle cx="${x}" cy="${y}" r="${r}" fill="${(x + y) % 3 ? a : b}" opacity="${(x + y) % 3 ? '.35' : '.18'}"/>`;
      }
      return d;
    }
    case 'rings':
      return `<g fill="none" stroke="${a}" opacity=".45"><circle cx="480" cy="80" r="70" stroke-width="18"/><circle cx="480" cy="80" r="130" stroke-width="6"/>
        <circle cx="80" cy="260" r="90" stroke-width="12"/></g><circle cx="480" cy="80" r="26" fill="${a}" opacity=".3"/>`;
    case 'leaf':
    default:
      return `<path d="M380 280 C380 140 470 60 600 40 C600 170 520 260 380 280Z" fill="${a}" opacity=".45"/>
        <path d="M380 280 C450 200 520 130 600 40" stroke="${b}" stroke-width="4" fill="none" opacity=".3"/>
        <path d="M0 0 C90 20 150 80 160 160 C80 150 20 90 0 0Z" fill="${a}" opacity=".3"/>`;
  }
}

export function artSvg(kind = 'waves', tone = 'brand') {
  const [bg, a, b] = TONES[tone] || TONES.brand;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice">`
    + `<rect width="600" height="300" fill="${bg}"/>${shapes(kind, a, b)}</svg>`;
}

/** ค่าสำหรับ CSS background-image (ภาพในแอป หรือ ลาย SVG) */
export const artUrl = (kind, tone) => IMG_ARTS[kind] ? `url('${IMG_ARTS[kind].src}')` : svgUrl(kind, tone);
const svgUrl = (kind, tone) => `url('data:image/svg+xml;charset=utf-8,${encodeURIComponent(artSvg(kind, tone))}')`;
