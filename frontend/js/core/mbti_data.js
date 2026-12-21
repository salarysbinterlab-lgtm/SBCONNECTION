// js/core/mbti_data.js — 🧠 คลังคำถาม SB MBTI 33 ข้อ (5 แกน: E/I · S/N · T/F · J/P · A/T) + ข้อมูล 16 ไทป์ & ความหายากโลก (#0216)

export const MBTI_GROUPS = {
  analysts:  { th: 'นักวิเคราะห์ (Analysts)',  en: 'Analysts',  color: '#8b5cf6', bg: 'linear-gradient(145deg,#1e1040,#5b21b6)' },
  diplomats: { th: 'นักการทูต (Diplomats)',   en: 'Diplomats', color: '#00c3b3', bg: 'linear-gradient(145deg,#062a28,#008f82)' },
  sentinels: { th: 'ผู้พิทักษ์ (Sentinels)',   en: 'Sentinels', color: '#0ea5e9', bg: 'linear-gradient(145deg,#0a223d,#0369a1)' },
  explorers: { th: 'นักสำรวจ (Explorers)',     en: 'Explorers', color: '#f59e0b', bg: 'linear-gradient(145deg,#331e05,#b45309)' },
};

export const MBTI_VARIANTS = {
  A: {
    code: 'A',
    th: 'สายมั่นใจ · ใจเย็น (Assertive)',
    en: 'Assertive',
    desc_th: 'รับมือแรงกดดันและงานด่วนได้นิ่ง เชื่อมั่นในแนวทางตัวเอง ไม่ค่อยกังวลกับคำวิจารณ์',
    desc_en: 'Calm under pressure, self-assured, and resilient against stress or criticism.',
  },
  T: {
    code: 'T',
    th: 'สายเป๊ะ · พัฒนาตัวเองตลอด (Turbulent)',
    en: 'Turbulent',
    desc_th: 'ใส่ใจรายละเอียด รักความสมบูรณ์แบบ มีแรงผลักดันสูงในการพัฒนาผลงานให้เก่งขึ้นเสมอ',
    desc_en: 'Detail-driven, perfectionistic, and strongly motivated to keep improving.',
  },
};

export const MBTI_TYPES = {
  // ── กลุ่ม 1: นักวิเคราะห์ (Analysts) ──
  INTJ: {
    code: 'INTJ', group: 'analysts', color: '#8b5cf6', img: 'img/mbti/intj.jpg',
    th: 'จอมวางแผน', en: 'The Architect', rarity: 2.1, tier: '💎 Very Rare',
    summary_th: 'นักคิดเชิงกลยุทธ์ที่มองเห็นภาพรวมล่วงหน้า ชอบวางระบบให้ทุกอย่างเป๊ะและมีประสิทธิภาพสูงสุด',
    summary_en: 'Strategic visionary who designs efficient systems and thinks steps ahead.',
    pros_th: ['วางแผนระยะยาวแม่นยำ', 'แก้ปัญหาซับซ้อนได้นิ่ง', 'เรียนรู้สิ่งใหม่ไวด้วยตัวเอง'],
    cons_th: ['มาตรฐานสูงจนบางครั้งดูเข้มงวด', 'ไม่ถนัดงานคุยเล่นไร้เป้าหมาย'],
    match: ['ENFP', 'ENTP'],
  },
  INTP: {
    code: 'INTP', group: 'analysts', color: '#8b5cf6', img: 'img/mbti/intp.jpg',
    th: 'นักคิดค้น', en: 'The Logician', rarity: 3.3, tier: '💎 Very Rare',
    summary_th: 'สายวิเคราะห์ช่างสงสัย ชอบเจาะลึกตรรกะและคิดค้นวิธีแก้ปัญหาแบบนอกกรอบที่ไม่เหมือนใคร',
    summary_en: 'Curious analytical mind who loves logic, patterns, and inventive solutions.',
    pros_th: ['คิดวิเคราะห์เป็นเหตุเป็นผล', 'สร้างไอเดียใหม่ๆ ได้ล้ำ', 'ใจกว้างรับฟังข้อเท็จจริง'],
    cons_th: ['บางครั้งคิดเยอะจนเริ่มลงมือช้า', 'อาจลืมรายละเอียดงานจุกจิก'],
    match: ['ENTJ', 'ENFJ'],
  },
  ENTJ: {
    code: 'ENTJ', group: 'analysts', color: '#8b5cf6', img: 'img/mbti/entj.jpg',
    th: 'ผู้นำทัพ', en: 'The Commander', rarity: 1.8, tier: '🌟 Ultra Rare',
    summary_th: 'ผู้นำโดยธรรมชาติที่กล้าตัดสินใจ ชัดเจนเรื่องเป้าหมาย และพาทีมพุ่งชนความสำเร็จได้จริง',
    summary_en: 'Bold natural leader with sharp clarity who drives teams toward big goals.',
    pros_th: ['ตัดสินใจเด็ดขาดและไว', 'บริหารเวลาและคนเก่ง', 'สร้างแรงผลักดันให้ทีมได้ดี'],
    cons_th: ['พูดตรงมากจนบางคนอาจตกใจ', 'ใจร้อนเมื่อเจอความล่าช้า'],
    match: ['INFP', 'INTP'],
  },
  ENTP: {
    code: 'ENTP', group: 'analysts', color: '#8b5cf6', img: 'img/mbti/entp.jpg',
    th: 'นักจุดไอเดีย', en: 'The Debater', rarity: 3.2, tier: '💎 Very Rare',
    summary_th: 'สมองไว ปากไว เต็มไปด้วยไอเดียสร้างสรรค์ ชอบตั้งคำถามเพื่อปลุกมุมมองใหม่ให้ทีมเสมอ',
    summary_en: 'Quick-witted innovator who sparks bold ideas and loves lively brainstorming.',
    pros_th: ['ความคิดสร้างสรรค์พุ่งพล่าน', 'ปรับตัวแก้สถานการณ์เฉพาะหน้าเก่ง', 'สื่อสารสนุกมีเสน่ห์'],
    cons_th: ['เบื่องานรูทีนซ้ำเดิมง่าย', 'บางครั้งเปิดหลายโปรเจกต์พร้อมกัน'],
    match: ['INFJ', 'INTJ'],
  },

  // ── กลุ่ม 2: นักการทูต (Diplomats) ──
  INFJ: {
    code: 'INFJ', group: 'diplomats', color: '#00c3b3', img: 'img/mbti/infj.jpg',
    th: 'ผู้หยั่งรู้', en: 'The Advocate', rarity: 1.5, tier: '🌟 Ultra Rare',
    summary_th: 'ไทป์ที่หายากที่สุดในโลก! อบอุ่น ลึกซึ้ง เข้าใจความรู้สึกคนอื่นเก่ง และมีอุดมการณ์สร้างสิ่งดีๆ',
    summary_en: 'The rarest type—deeply empathetic, insightful, and driven by meaningful purpose.',
    pros_th: ['เข้าใจใจเพื่อนร่วมงานลึกซึ้ง', 'วางแผนงานละเอียดรอบคอบ', 'เป็นที่ปรึกษาที่ทุกคนไว้ใจ'],
    cons_th: ['แบกรับความรู้สึกคนอื่นจนเหนื่อยง่าย', 'มักเก็บความเครียดไว้คนเดียว'],
    match: ['ENFP', 'ENTP'],
  },
  INFP: {
    code: 'INFP', group: 'diplomats', color: '#00c3b3', img: 'img/mbti/infp.jpg',
    th: 'นักฝันสายละมุน', en: 'The Mediator', rarity: 4.4, tier: '✨ Uncommon',
    summary_th: 'จิตใจอ่อนโยน จริงใจ มีจินตนาการสูง ชอบทำงานที่มีคุณค่าและสร้างบรรยากาศอบอุ่นให้ทีม',
    summary_en: 'Gentle, authentic idealist with rich imagination and genuine care for others.',
    pros_th: ['จริงใจและเห็นอกเห็นใจสูง', 'มีมุมมองศิลปะและไอเดียละมุน', 'ทุ่มเทเต็มร้อยกับงานที่รัก'],
    cons_th: ['อ่อนไหวต่อคำตำหนิแรงๆ', 'บางครั้งลังเลเมื่อต้องขัดใจใคร'],
    match: ['ENFJ', 'ENTJ'],
  },
  ENFJ: {
    code: 'ENFJ', group: 'diplomats', color: '#00c3b3', img: 'img/mbti/enfj.jpg',
    th: 'ตัวเอกพลังบวก', en: 'The Protagonist', rarity: 2.5, tier: '💎 Very Rare',
    summary_th: 'ศูนย์รวมพลังบวกของออฟฟิศ เก่งเรื่องปลุกใจ ประสานงานเก่ง และคอยผลักดันให้ทุกคนเติบโต',
    summary_en: 'Charismatic motivator who brings people together and uplifts the whole team.',
    pros_th: ['สื่อสารและสร้างขวัญกำลังใจเก่ง', 'ประสานงานข้ามแผนกได้ลื่นไหล', 'มองเห็นศักยภาพของเพื่อนร่วมทีม'],
    cons_th: ['ห่วงคนอื่นมากจนลืมพักตัวเอง', 'แคร์ความรู้สึกทุกคนมากเกินไป'],
    match: ['INFP', 'ISFP'],
  },
  ENFP: {
    code: 'ENFP', group: 'diplomats', color: '#00c3b3', img: 'img/mbti/enfp.jpg',
    th: 'นักจุดประกาย', en: 'The Campaigner', rarity: 8.1, tier: '🏅 Balanced',
    summary_th: 'สดใส ร่าเริง พลังล้น เป็นมิตรกับทุกคน ชอบเชื่อมโยงไอเดียและทำให้บรรยากาศทำงานมีชีวิตชีวา',
    summary_en: 'Enthusiastic, creative free spirit who energizes every room they enter.',
    pros_th: ['สร้างสีสันและมิตรภาพไวมาก', 'ไอเดียสดใหม่มองโลกแง่ดี', 'กระตือรือร้นพร้อมลุยสิ่งใหม่'],
    cons_th: ['โฟกัสหลุดง่ายเวลาเจอเรื่องน่าสนใจกว่า', 'ไม่ค่อยชอบงานเอกสารซ้ำซาก'],
    match: ['INFJ', 'INTJ'],
  },

  // ── กลุ่ม 3: ผู้พิทักษ์ (Sentinels) ──
  ISTJ: {
    code: 'ISTJ', group: 'sentinels', color: '#0ea5e9', img: 'img/mbti/istj.jpg',
    th: 'นักจัดการเป๊ะเวอร์', en: 'The Logistician', rarity: 11.6, tier: '💙 Core Pillar',
    summary_th: 'เสาหลักที่พึ่งพาได้เสมอ รอบคอบ ตรงเวลา ยึดมั่นในความถูกต้องและทำงานเสร็จเป๊ะตามแผน',
    summary_en: 'Dependable, thorough, and methodical—gets the job done accurately every time.',
    pros_th: ['รับผิดชอบสูงมาก ส่งงานตรงเวลา', 'เก็บรายละเอียดเป๊ะไม่ตกหล่น', 'ซื่อสัตย์และมีระเบียบวินัย'],
    cons_th: ['ไม่ชอบการเปลี่ยนแปลงกะทันหัน', 'บางครั้งยึดกฎจนดูจริงจังเกินไป'],
    match: ['ESFP', 'ESTP'],
  },
  ISFJ: {
    code: 'ISFJ', group: 'sentinels', color: '#0ea5e9', img: 'img/mbti/isfj.jpg',
    th: 'ผู้ดูแลใจดี', en: 'The Defender', rarity: 13.8, tier: '💙 Core Pillar',
    summary_th: 'อบอุ่น ใส่ใจคนรอบข้างเก่งที่สุด จำรายละเอียดเล็กๆ ของเพื่อนได้หมดและพร้อมช่วยเหลือเสมอ',
    summary_en: 'Warm, attentive protector who remembers the little things and supports everyone.',
    pros_th: ['ใส่ใจและคอยซัพพอร์ตทีมไม่เคยขาด', 'อดทน ทำงานประณีตเรียบร้อย', 'รักษาความสามัคคีในทีมได้ดีเยี่ยม'],
    cons_th: ['ปฏิเสธคนไม่ค่อยเป็นจนงานล้นมือ', 'ไม่ชอบความขัดแย้งตรงๆ'],
    match: ['ESFP', 'ESTP'],
  },
  ESTJ: {
    code: 'ESTJ', group: 'sentinels', color: '#0ea5e9', img: 'img/mbti/estj.jpg',
    th: 'ผู้บริหารจอมลุย', en: 'The Executive', rarity: 8.7, tier: '🏅 Balanced',
    summary_th: 'จัดระเบียบเก่ง พูดจริงทำจริง ชัดเจนเรื่องมาตรฐาน และขับเคลื่อนงานใหญ่ให้เดินหน้าเป็นระบบ',
    summary_en: 'Organized, decisive doer who turns chaos into clear, structured action.',
    pros_th: ['จัดลำดับความสำคัญงานเก่งมาก', 'ลงมือทำจริงและติดตามผลเป๊ะ', 'ยุติธรรม ชัดเจน โปร่งใส'],
    cons_th: ['อาจดูดุหรือเข้มงวดเวลาเร่งงาน', 'ยึดติดวิธีที่เคยได้ผลมากเกินไป'],
    match: ['ISFP', 'ISTP'],
  },
  ESFJ: {
    code: 'ESFJ', group: 'sentinels', color: '#0ea5e9', img: 'img/mbti/esfj.jpg',
    th: 'พี่ใหญ่สายซัพพอร์ต', en: 'The Consul', rarity: 12.3, tier: '💙 Core Pillar',
    summary_th: 'เข้ากับคนง่าย ใจดี มีน้ำใจ เป็นกาวใจของออฟฟิศที่ทำให้ทุกคนรู้สึกอบอุ่นและเป็นส่วนหนึ่งของทีม',
    summary_en: 'Caring, sociable team-builder who makes everyone feel welcomed and valued.',
    pros_th: ['อัธยาศัยดี ดูแลเพื่อนร่วมงานเก่ง', 'ทำงานเป็นทีมได้ยอดเยี่ยม', 'สม่ำเสมอและรักษาสัญญา'],
    cons_th: ['กังวลว่าคนอื่นจะคิดยังไงกับตัวเอง', 'เสียใจง่ายเมื่อความหวังดีถูกมองข้าม'],
    match: ['ISFP', 'ISTP'],
  },

  // ── กลุ่ม 4: นักสำรวจ (Explorers) ──
  ISTP: {
    code: 'ISTP', group: 'explorers', color: '#f59e0b', img: 'img/mbti/istp.jpg',
    th: 'ช่างอัจฉริยะ', en: 'The Virtuoso', rarity: 5.4, tier: '✨ Uncommon',
    summary_th: 'นิ่ง เท่ มือโปรสายลงมือทำ ชอบแก้ปัญหาเชิงเทคนิคและจัดการสถานการณ์วิกฤตได้แบบใจเย็นสุดๆ',
    summary_en: 'Cool-headed, hands-on troubleshooter who masters tools and fixes crises fast.',
    pros_th: ['แก้ปัญหาเฉพาะหน้าได้ไวและแม่น', 'ใจเย็นไม่ตื่นตระหนกเวลาฉุกเฉิน', 'เรียนรู้เครื่องมือ/ระบบใหม่เร็วมาก'],
    cons_th: ['พูดน้อยจนคนอื่นเดาใจยาก', 'เบื่อการประชุมยาวๆ ที่ไม่ลงมือทำ'],
    match: ['ESFJ', 'ESTJ'],
  },
  ISFP: {
    code: 'ISFP', group: 'explorers', color: '#f59e0b', img: 'img/mbti/isfp.jpg',
    th: 'ศิลปินอิสระ', en: 'The Adventurer', rarity: 8.8, tier: '🏅 Balanced',
    summary_th: 'อ่อนโยน รักความสวยงามและอิสระ มีรสนิยมดี ชอบสร้างสรรค์ผลงานด้วยสไตล์เฉพาะตัวที่ไม่ซ้ำใคร',
    summary_en: 'Artistic, gentle soul with great aesthetic sense and a calm, authentic vibe.',
    pros_th: ['มีเซนส์ด้านดีไซน์และความสวยงามสูง', 'อยู่ด้วยแล้วสบายใจ ไม่ตัดสินใคร', 'ยืดหยุ่นปรับตัวเก่ง'],
    cons_th: ['ไม่ชอบถูกบังคับหรือวางกรอบแน่นเกินไป', 'บางครั้งวางแผนระยะยาวไม่ค่อยเป๊ะ'],
    match: ['ENFJ', 'ESFJ'],
  },
  ESTP: {
    code: 'ESTP', group: 'explorers', color: '#f59e0b', img: 'img/mbti/estp.jpg',
    th: 'สายลุยตัวจริง', en: 'The Entrepreneur', rarity: 4.3, tier: '✨ Uncommon',
    summary_th: 'พลังเหลือล้น กล้าได้กล้าเสีย ชอบความท้าทายและปิดจ๊อบไว เป็นตัวจี๊ดที่แก้หน้างานได้ทุกสถานการณ์',
    summary_en: 'Energetic, bold action-taker who thrives on challenges and fast results.',
    pros_th: ['กล้าตัดสินใจและลงมือทำทันที', 'เจรจาต่อรองและโน้มน้าวเก่ง', 'รับแรงกดดันหน้างานได้สบาย'],
    cons_th: ['ใจร้อน อยากเห็นผลเร็วทันใจ', 'อาจข้ามขั้นตอนรายละเอียดเล็กๆ'],
    match: ['ISFJ', 'ISTJ'],
  },
  ESFP: {
    code: 'ESFP', group: 'explorers', color: '#f59e0b', img: 'img/mbti/esfp.jpg',
    th: 'ดาวเด่นเอ็นเตอร์เทน', en: 'The Entertainer', rarity: 8.5, tier: '🏅 Balanced',
    summary_th: 'ตัวตึงสร้างเสียงหัวเราะประจำออฟฟิศ สดใส เข้ากับคนได้ทุกวัย และเติมพลังความสุขให้ทีมได้ทันที',
    summary_en: 'Spontaneous, joyful spark who turns ordinary workdays into memorable moments.',
    pros_th: ['สร้างบรรยากาศสนุกและพลังบวกทันที', 'เข้าถึงง่าย เป็นมิตรกับทุกคน', 'สังเกตอารมณ์คนรอบข้างไว'],
    cons_th: ['เบื่องานนั่งเงียบๆ คนเดียวนานๆ', 'บางครั้งโฟกัสความสนุกจนลืมเดดไลน์'],
    match: ['ISFJ', 'ISTJ'],
  },
};

// ── คลังคำถาม 33 ข้อ (แกนละ 7 ข้อสำหรับ E/I, S/N, T/F, J/P + 5 ข้อสำหรับ A/T · เลขคี่ทุกแกนไม่มีทางเสมอ!) ──
// dir = +1 แปลว่า "เห็นด้วยมาก (+2)" จะเพิ่มคะแนนให้ตัวอักษรแรกของแกน (E, S, T, J, A)
// dir = -1 แปลว่า "เห็นด้วยมาก (+2)" จะเพิ่มคะแนนให้ตัวอักษรที่สองของแกน (I, N, F, P, T)
export const MBTI_QUESTIONS = [
  // E vs I (7 ข้อ)
  { id: 1,  axis: 'EI', dir:  1, th: 'หลังเลิกงานหรือพักเบรก คุณรู้สึกได้ชาร์จพลังเมื่อได้คุยแลกเปลี่ยนกับเพื่อนร่วมงาน', en: 'Chatting with colleagues during breaks recharges your energy.' },
  { id: 2,  axis: 'EI', dir: -1, th: 'เวลาต้องใช้สมาธิสูง คุณชอบทำงานเงียบๆ คนเดียวมากกว่านั่งระดมสมองกลุ่มใหญ่', en: 'You prefer quiet solo focus over large group brainstorming.' },
  { id: 3,  axis: 'EI', dir:  1, th: 'ในงานเลี้ยงหรือกิจกรรมบริษัท คุณมักเป็นฝ่ายเริ่มทักทายคนใหม่ๆ ก่อน', en: 'At company events, you easily start conversations with new people.' },
  { id: 4,  axis: 'EI', dir: -1, th: 'หลังเข้าประชุมหรือเจอผู้คนทั้งวัน คุณต้องการเวลาเงียบๆ อยู่กับตัวเองเพื่อฟื้นพลัง', en: 'After a social day of meetings, you need quiet alone time to recharge.' },
  { id: 5,  axis: 'EI', dir:  1, th: 'คุณชอบคิดไปพูดไปและโยนไอเดียคุยกับเพื่อนมากกว่านั่งคิดเงียบๆ ให้จบก่อน', en: 'You prefer thinking out loud with teammates rather than keeping ideas to yourself.' },
  { id: 6,  axis: 'EI', dir: -1, th: 'คุณมักสนิทกับเพื่อนกลุ่มเล็กๆ ไม่กี่คนมากกว่าการรู้จักคนเยอะๆ ทั่วทั้งบริษัท', en: 'You prefer a close-knit circle of friends over knowing everyone.' },
  { id: 7,  axis: 'EI', dir:  1, th: 'เมื่อมีโปรเจกต์ใหม่ คุณตื่นเต้นที่จะได้ร่วมงานกับคนหลากหลายแผนก', en: 'You get excited collaborating with many different teams on new projects.' },

  // S vs N (7 ข้อ)
  { id: 8,  axis: 'SN', dir:  1, th: 'เวลาแก้ปัญหา คุณเชื่อในข้อมูลตัวเลขและขั้นตอนที่พิสูจน์แล้วมากกว่าลางสังหรณ์', en: 'You trust proven facts and concrete data more than gut feelings.' },
  { id: 9,  axis: 'SN', dir: -1, th: 'คุณชอบคิดถึงภาพอนาคตและความเป็นไปได้ใหม่ๆ มากกว่าการทำตามวิธีเดิมที่เคยชิน', en: 'You love imagining future possibilities rather than sticking to routine methods.' },
  { id: 10, axis: 'SN', dir:  1, th: 'คุณสังเกตเห็นรายละเอียดเล็กๆ น้อยๆ ในเอกสารหรืองานที่คนอื่นมักมองข้าม', en: 'You notice small practical details in documents that others often miss.' },
  { id: 11, axis: 'SN', dir: -1, th: 'คุณมักเชื่อมโยงไอเดียจากหลายเรื่องเข้าด้วยกันจนเกิดแนวคิดใหม่แบบนอกกรอบ', en: 'You frequently connect unrelated ideas to spark original concepts.' },
  { id: 12, axis: 'SN', dir:  1, th: 'เวลาเรียนรู้งานใหม่ คุณชอบตัวอย่างจริงและวิธีทำทีละขั้นมากกว่าทฤษฎีภาพรวม', en: 'You prefer hands-on step-by-step examples over abstract theory.' },
  { id: 13, axis: 'SN', dir: -1, th: 'คุณสนุกกับการตั้งคำถามว่า "ถ้าเราลองเปลี่ยนวิธีทำทั้งหมดจะเป็นยังไงนะ?"', en: 'You enjoy asking "What if we reimagined this whole process?"' },
  { id: 14, axis: 'SN', dir:  1, th: 'คุณโฟกัสที่สิ่งที่จะทำได้จริงในวันนี้มากกว่าแผนฝันไกลที่ยังไม่แน่นอน', en: 'You focus on what is practical right now over uncertain long-term visions.' },

  // T vs F (7 ข้อ)
  { id: 15, axis: 'TF', dir:  1, th: 'เวลาตัดสินใจเรื่องงาน คุณยึดเหตุผลและความถูกต้องเป็นหลัก แม้คำพูดอาจฟังดูตรงไปบ้าง', en: 'You prioritize objective logic and fairness, even if feedback sounds blunt.' },
  { id: 16, axis: 'TF', dir: -1, th: 'ก่อนตัดสินใจเรื่องสำคัญ คุณจะคิดถึงผลกระทบต่อความรู้สึกของคนในทีมเสมอ', en: 'Before deciding, you carefully consider how it will affect teammates’ feelings.' },
  { id: 17, axis: 'TF', dir:  1, th: 'เมื่อเพื่อนมาปรึกษาปัญหา คุณมักรีบช่วยวิเคราะห์หาทางแก้มากกว่านั่งปลอบใจอย่างเดียว', en: 'When a teammate shares a problem, you jump straight to logical solutions.' },
  { id: 18, axis: 'TF', dir: -1, th: 'บรรยากาศที่อบอุ่นและสามัคคีในทีมสำคัญพอๆ กับตัวเลขผลงานที่ทำได้', en: 'Team harmony and warmth matter just as much to you as hitting metrics.' },
  { id: 19, axis: 'TF', dir:  1, th: 'คุณสามารถถกเถียงเรื่องงานอย่างจริงจังได้โดยไม่เก็บมาคิดส่วนตัว', en: 'You can debate work ideas intensely without taking it personally.' },
  { id: 20, axis: 'TF', dir: -1, th: 'คำชมเชยและความจริงใจจากเพื่อนร่วมงานช่วยเติมไฟทำงานให้คุณได้มหาศาล', en: 'Sincere appreciation from colleagues hugely boosts your motivation.' },
  { id: 21, axis: 'TF', dir:  1, th: 'คุณชอบกฎเกณฑ์ที่ชัดเจนเท่าเทียมกันทุกคนมากกว่าการยืดหยุ่นตามความเห็นใจ', en: 'You prefer clear, consistent rules over case-by-case emotional exceptions.' },

  // J vs P (7 ข้อ)
  { id: 22, axis: 'JP', dir:  1, th: 'คุณชอบวางแผนลิสต์งาน (To-Do) ล่วงหน้าและรู้สึกฟินทุกครั้งที่ติ๊กงานเสร็จตามกำหนด', en: 'You love planning checklists ahead and feel great ticking tasks off on schedule.' },
  { id: 23, axis: 'JP', dir: -1, th: 'คุณทำงานได้ดีแม้แผนเปลี่ยนกะทันหัน และชอบเปิดทางเลือกไว้ปรับตามหน้างาน', en: 'You thrive when plans change suddenly and like keeping options open.' },
  { id: 24, axis: 'JP', dir:  1, th: 'คุณมักรีบทำงานให้เสร็จก่อนเดดไลน์เสมอ ไม่ชอบปล่อยค้างไว้จนนาทีสุดท้าย', en: 'You finish work well before deadlines instead of waiting until the last minute.' },
  { id: 25, axis: 'JP', dir: -1, th: 'บางครั้งไอเดียที่ดีที่สุดของคุณมักพุ่งออกมาตอนใกล้เดดไลน์หรือตอนทำแบบอิสระ', en: 'Your best bursts of creativity often happen spontaneously or near deadlines.' },
  { id: 26, axis: 'JP', dir:  1, th: 'โต๊ะทำงานและไฟล์งานของคุณมักถูกจัดเป็นหมวดหมู่ชัดเจนหาเจอง่าย', en: 'Your workspace and digital files are neatly organized and easy to find.' },
  { id: 27, axis: 'JP', dir: -1, th: 'ตารางเวลาที่แน่นเป๊ะทุกชั่วโมงทำให้คุณรู้สึกอึดอัดมากกว่าสบายใจ', en: 'Strictly packed hourly schedules feel restrictive rather than comforting.' },
  { id: 28, axis: 'JP', dir:  1, th: 'ก่อนเริ่มลงมือทำโปรเจกต์ คุณต้องสรุปขอบเขตและเป้าหมายให้ชัดเจนก่อนเสมอ', en: 'You always want clear goals and structure locked in before starting.' },

  // A vs T — Identity (5 ข้อ)
  { id: 29, axis: 'AT', dir:  1, th: 'เมื่อเจองานด่วนหรือปัญหาไม่คาดคิด คุณยังคุมสติใจเย็นและไม่ค่อยตื่นตระหนก', en: 'When unexpected urgent issues hit, you stay calm and composed.' },
  { id: 30, axis: 'AT', dir: -1, th: 'หลังส่งงานเสร็จ คุณมักกังวลย้อนคิดว่า "เมื่อกี้เราทำดีกว่านี้ได้อีกไหมนะ?"', en: 'After finishing a task, you often wonder if you could have done it even better.' },
  { id: 31, axis: 'AT', dir:  1, th: 'คำวิจารณ์จากคนอื่นไม่ค่อยทำให้คุณเสียความมั่นใจ คุณแยกแยะและเดินหน้าต่อได้ไว', en: 'Criticism rarely shakes your confidence; you process it and move forward fast.' },
  { id: 32, axis: 'AT', dir: -1, th: 'คุณมักตั้งความคาดหวังกับตัวเองไว้สูงมาก และกดดันตัวเองเมื่อผลงานยังไม่สมบูรณ์แบบ', en: 'You set very high expectations for yourself and feel stressed if work isn’t perfect.' },
  { id: 33, axis: 'AT', dir:  1, th: 'โดยรวมแล้วคุณพอใจและมั่นใจในทิศทางการเติบโตของตัวเองในตอนนี้', en: 'Overall, you feel confident and satisfied with your current direction.' },
];

/** คำนวณผล MBTI 32 ไทป์ (-A/-T) จากคำตอบ answers = { [qId]: -2 | -1 | 0 | 1 | 2 } */
export function scoreMbti(answers = {}) {
  const sum = { EI: 0, SN: 0, TF: 0, JP: 0, AT: 0 };
  const max = { EI: 0, SN: 0, TF: 0, JP: 0, AT: 0 };
  MBTI_QUESTIONS.forEach((q) => {
    const v = Number(answers[q.id] ?? 0);
    sum[q.axis] += v * q.dir;
    max[q.axis] += 2;
  });
  const pct = (axis) => Math.max(1, Math.min(99, Math.round(50 + (sum[axis] / Math.max(1, max[axis])) * 48)));
  const e = pct('EI'), s = pct('SN'), t = pct('TF'), j = pct('JP'), a = pct('AT');
  const base_type = `${e >= 50 ? 'E' : 'I'}${s >= 50 ? 'S' : 'N'}${t >= 50 ? 'T' : 'F'}${j >= 50 ? 'J' : 'P'}`;
  const variant = a >= 50 ? 'A' : 'T';
  return {
    base_type,
    variant,
    full_type: `${base_type}-${variant}`,
    scores: { e, i: 100 - e, s, n: 100 - s, t, f: 100 - t, j, p: 100 - j, a, tb: 100 - a },
  };
}
