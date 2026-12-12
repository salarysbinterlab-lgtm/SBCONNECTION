// js/core/petlines.js — คำพูดน้องกระต่ายประจำคู่แชท (รอบ 7C) · ประมาณ 230 ประโยค ไทย/อังกฤษ
//   เลือกตามสถานการณ์จริงก่อน (ไข่ · รอกู้ · ไฟวันนี้ · เช็คอิน · กิจกรรม/วันหยุด · วันเกิด · ข่าว · ภารกิจ · เทศกาล · เวลา)
//   แล้วสุ่มปนคำให้กำลังใจ / พักผ่อน / เล่นๆ · ไม่ซ้ำ 6 ประโยคล่าสุด · แตะรัวๆ = จั๊กจี้
//   ตัวแปรในประโยค: {p} ชื่อเพื่อนในคู่ · {n} ชื่อน้อง · {c} ไฟ · {left} วันที่เหลือ · {x} ข้อความเสริม
import { L } from './ui.js';

const T = {
  egg: [
    ['ข้างในไข่อบอุ่นมาก แต่หนูอยากออกไปแล้ว', 'It\'s cosy in here, but I want out'],
    ['ฟักแล้วตั้งชื่อให้หนูด้วยนะ สัญญา?', 'Name me once I hatch — promise?'],
    ['ก๊อกๆ… หนูยังอยู่ในไข่นะ 🥚', 'Knock knock… still in my egg 🥚'],
    ['คุยกันอีก {left} วัน หนูจะได้ออกมาแล้ว!', '{left} more days of chatting and I hatch!'],
    ['ไข่อุ่นขึ้นทุกครั้งที่สองคนคุยกันเลย 🔥', 'The egg warms up every time you two chat 🔥'],
    ['อยากเห็นหน้า {p} จังเลย คุยกันบ่อยๆ นะ', 'Can\'t wait to meet you and {p} — keep chatting!'],
    ['ได้ยินเสียงคุยกันข้างนอก หนูตื่นเต้นมาก!', 'I can hear you chatting out there — so exciting!'],
    ['ไข่ขยับนิดนึงแล้วนะ รู้สึกไหม?', 'The egg just wiggled — did you feel it?'],
    ['ส่งข้อความหากันทั้งสองคน วันละครั้งพอ', 'Just one message each a day is enough'],
    ['วันอาทิตย์ไข่พักผ่อน ไม่นับ ไม่เป็นไร', 'Sundays the egg rests — no worries'],
    ['หนูจะเป็นกระต่ายแบบไหนน้า… ตื่นเต้นๆ', 'I wonder what kind of bunny I\'ll be…'],
    ['อย่าลืมหนูนะ คุยกันพรุ่งนี้ด้วย 🥚💚', 'Don\'t forget me — chat again tomorrow 🥚💚'],
  ],
  restart: [
    ['ไฟดับไปแล้ว… แต่เริ่มใหม่ได้เสมอนะ 🥚', 'The fire went out… but we can always start again 🥚'],
    ['ไข่ใบใหม่มาแล้ว! คุยกันครบ 3 วันหนูก็ฟัก', 'A new egg! Three days of chatting and I hatch'],
  ],
  pending: [
    ['เมื่อวานไฟไม่ครบ! กดกู้ไฟให้หนูหน่อย 🛟', 'We missed yesterday! Tap restore for me 🛟'],
    ['หนูง่วงมาก… ถ้าไม่กู้ไฟ หนูจะกลับเป็นไข่นะ 😢', 'So sleepy… without a restore I turn back into an egg 😢'],
    ['ยังกู้ไฟได้นะ! เดือนนี้เหลืออีก {x} ครั้ง', 'You can still restore! {x} left this month'],
    ['กู้ไฟก่อนเที่ยงคืนนะ ไม่งั้นต้องเริ่มใหม่หมด', 'Restore before midnight or we start all over'],
    ['ช่วยหนูด้วย 🥺 กดปุ่มกู้ไฟข้างล่างได้เลย', 'Help me 🥺 the restore button is right below'],
    ['ไฟ {c} วันของเรายังรออยู่ อย่าปล่อยให้ดับนะ', 'Our {c}-day fire is waiting — don\'t let it go out'],
  ],
  tickle: [
    ['จั๊กจี้! ฮ่าๆๆ หยุดก่อน 🤭', 'That tickles! Haha stop 🤭'],
    ['อย่าจิ้มบ่อยสิ หนูเวียนหัวแล้ว 😵‍💫', 'Stop poking, I\'m getting dizzy 😵‍💫'],
    ['ฮึ่ย! เดี๋ยวกัดนะ (ไม่กัดจริงหรอก) 🐰', 'Hey! I\'ll bite (not really) 🐰'],
    ['จิ้มอีกทีหนูจะหนีไปอยู่ขอบจอแล้วนะ', 'One more poke and I\'m hiding at the edge'],
    ['ว้ายยย หูกระต่ายพันกันแล้ว!', 'Eek, my ears are tangled!'],
    ['ใจเย็นๆ หนูไม่ได้หนีไปไหน 😆', 'Easy there, I\'m not going anywhere 😆'],
    ['หนูไม่ใช่ปุ่มกดนะ… แต่ก็ชอบอยู่ดี 💚', 'I\'m not a button… but I kinda like it 💚'],
    ['ถ้าว่างจิ้มหนู ไปคุยกับ {p} ดีกว่า!', 'If you have time to poke me, chat with {p} instead!'],
  ],
  checkin: [
    ['เช็คอินวันนี้ยังน้า? ได้แต้มด้วยนะ', 'Checked in today? It earns points!'],
    ['อย่าลืมเช็คอินนะ หนูเตือนแล้ว ⏰', 'Don\'t forget to check in — consider yourself reminded ⏰'],
    ['เช็คอินก่อน แล้วค่อยมาเล่นกับหนู', 'Check in first, then come play with me'],
    ['วันนี้ยังไม่เห็นเช็คอินเลย ไปกดด่วนๆ', 'No check-in yet today — go tap it!'],
    ['เช็คอินต่อเนื่องได้เหรียญด้วยนะรู้ยัง', 'Check-in streaks earn medals, did you know?'],
    ['ตื่นมาเช็คอิน แต้มก็เพิ่ม ใจก็ฟู ☀️', 'Check in, earn points, feel good ☀️'],
  ],
  fire_none: [
    ['วันนี้ยังไม่เติมไฟเลย ทักไปหา {p} สิ 🔥', 'No fire yet today — say hi to {p} 🔥'],
    ['หนูง่วง… ส่งข้อความกันคนละนิด หนูจะตื่น', 'I\'m sleepy… one message each and I\'ll wake up'],
    ['แค่ "สวัสดี" ก็เติมไฟได้แล้วนะ', 'Even a "hi" keeps the fire going'],
    ['ไฟ {c} วันของเรา อย่าให้วันนี้หลุดนะ', 'Our {c}-day fire — don\'t let today slip'],
    ['ทัก {p} ไปถามว่ากินข้าวยัง ก็ได้นะ', 'Ask {p} if they\'ve eaten — that works too'],
    ['วันนี้ใครจะทักก่อนน้า 👀', 'Who\'s going to message first today? 👀'],
    ['เติมไฟก่อนเที่ยงคืน หนูจะได้ไม่หลับยาว', 'Fill the fire before midnight so I don\'t sleep forever'],
  ],
  fire_wait_me: [
    ['{p} ส่งมาแล้ว! ตาเราตอบกลับนะ 💬', '{p} already sent one — your turn 💬'],
    ['เพื่อนรออยู่น้า ตอบ {p} หน่อย', '{p} is waiting for your reply'],
    ['อีกนิดเดียวไฟก็ติด ตอบสักคำเลย!', 'One reply and the fire is lit!'],
    ['ตอบ {p} แล้วหนูจะตื่นมาเต้นให้ดู 💃', 'Reply to {p} and I\'ll wake up and dance 💃'],
  ],
  fire_wait_other: [
    ['เราส่งแล้ว รอ {p} ตอบกลับนะ ⏳', 'You sent yours — waiting for {p} ⏳'],
    ['รอ {p} อยู่~ ใจเย็นๆ เดี๋ยวก็มา', 'Waiting for {p}~ they\'ll be here soon'],
    ['เดี๋ยวหนูไปสะกิด {p} ให้นะ (ในใจ)', 'I\'ll nudge {p} for you (in spirit)'],
    ['ครึ่งทางแล้ว! อีกฝั่งเดียวไฟติด', 'Halfway there! One more side and it\'s lit'],
  ],
  fire_done: [
    ['พรุ่งนี้มาเติมไฟกันใหม่นะ 🔥', 'Come back tomorrow for more fire 🔥'],
    ['หนูตื่นแล้ว พร้อมลุยงานกับทั้งสองคน!', 'I\'m awake and ready to work with you both!'],
    ['ไฟวันนี้ติดแล้ว! หนูตื่นเต็มตา 🔥😊', 'Today\'s fire is lit! I\'m wide awake 🔥😊'],
    ['เย้! {c} วันแล้วนะเรา', 'Yay! {c} days and counting'],
    ['คุยกันทุกวันแบบนี้ หนูมีความสุขที่สุด', 'Chatting every day like this makes me the happiest'],
    ['ไฟติดแล้ว วันนี้ไปทำงานต่อได้เลย สู้ๆ!', 'Fire\'s lit — back to work, you got this!'],
    ['{p} กับเรานี่คู่หูตัวจริงเลยนะ 🤝', 'You and {p} are a real duo 🤝'],
    ['แชร์ข่าวให้ {p} อ่าน ได้ไฟโบนัสด้วยนะ', 'Share news with {p} for a bonus fire'],
  ],
  sunday: [
    ['วันอาทิตย์ ไฟพัก หนูก็พัก 😴🌿', 'Sunday — the fire rests, so do I 😴🌿'],
    ['วันนี้ไม่ต้องเติมไฟ พักผ่อนเยอะๆ นะ', 'No fire needed today — rest up'],
    ['อาทิตย์นี้ไปเที่ยวไหนกันบ้าง?', 'Going anywhere fun this Sunday?'],
    ['พรุ่งนี้วันจันทร์ ชาร์จแบตให้เต็มนะ 🔋', 'Monday tomorrow — charge your batteries 🔋'],
  ],
  event: [
    ['วันนี้มีกิจกรรม: {x} อย่าลืมนะ 📅', 'Event today: {x} — don\'t miss it 📅'],
    ['รู้ยัง? วันนี้ {x} ไปร่วมกันนะ', 'Did you know? {x} today — join in!'],
    ['{x} วันนี้! ชวน {p} ไปด้วยสิ', '{x} today! Bring {p} along'],
  ],
  holiday: [
    ['วันนี้ {x} พักผ่อนให้เต็มที่เลย 🏖️', 'It\'s {x} today — enjoy your rest 🏖️'],
    ['{x} วันนี้ ไฟยังนับนะ ทักกันหน่อย', '{x} today — the fire still counts, say hi'],
  ],
  birthday: [
    ['วันนี้วันเกิด {x}! ไปอวยพรกันหน่อย 🎂', 'It\'s {x}\'s birthday! Go send wishes 🎂'],
    ['🎉 HBD {x}! ส่งการ์ดอวยพรในแอปได้นะ', '🎉 HBD {x}! You can send a wish in the app'],
  ],
  my_birthday: [
    ['สุขสันต์วันเกิดนะ! หนูขอให้มีความสุขมากๆ 🎂💚', 'Happy birthday! Wishing you the best 🎂💚'],
    ['วันเกิดวันนี้! หนูขอเป่าเทียนด้วยคน 🕯️', 'Birthday today! Can I blow a candle too? 🕯️'],
  ],
  news: [
    ['ข่าวบริษัทวันนี้มีอะไรน้า ไปส่องกัน 👀', 'What\'s in the company news today? Let\'s peek 👀'],
    ['มีข่าวบริษัทยังไม่อ่าน {x} เรื่องนะ 📰', '{x} unread company news 📰'],
    ['อ่านข่าวแล้วได้แต้มด้วย ไปอ่านกัน', 'Reading news earns points — go read'],
    ['แชร์ข่าวให้ {p} → {p} เปิดอ่าน = ไฟ +2', 'Share news → {p} reads it = +2 fire'],
    ['ข่าวใหม่มา! ไปดูก่อนใครเลย', 'Fresh news! Be the first to read it'],
  ],
  missions: [
    ['มีภารกิจรอให้ทำ {x} อย่าง 🎯', '{x} missions waiting for you 🎯'],
    ['ทำภารกิจได้แต้ม แลกของรางวัลได้นะ', 'Missions earn points you can redeem'],
    ['ชวน {p} ทำภารกิจด้วยกัน ได้ไฟโบนัส!', 'Do a mission with {p} for a bonus fire!'],
  ],
  festival: [
    ['{x}', '{x}'],
    ['เทศกาลมาแล้ว! หนูแต่งตัวรอเลย ✨', 'Festival season! I\'m dressed up already ✨'],
  ],
  morning: [
    ['วันใหม่ เริ่มต้นใหม่ ทำให้เต็มที่นะ 🌅', 'New day, fresh start — give it your all 🌅'],
    ['เช้านี้หนูวิ่งรอบสวนมาแล้ว 🏃', 'I already ran around the garden this morning 🏃'],
    ['อย่าลืมเติมน้ำก่อนเริ่มงานนะ 💧', 'Grab some water before you start 💧'],
    ['อรุณสวัสดิ์~ วันนี้สู้ๆ นะ ☀️', 'Good morning~ you got this today ☀️'],
    ['กินข้าวเช้ายัง? หนูกินแครอทแล้ว 🥕', 'Had breakfast? I had a carrot 🥕'],
    ['เช้านี้สดใส เริ่มวันด้วยรอยยิ้มนะ 😊', 'Bright morning — start with a smile 😊'],
    ['กาแฟแก้วแรกหรือยัง? ☕', 'First coffee yet? ☕'],
    ['ทัก {p} ว่าอรุณสวัสดิ์ ได้ไฟด้วย!', 'Say good morning to {p} — that\'s a fire too!'],
    ['เช้าแล้ว ยืดเส้นยืดสายหน่อย 🙆', 'Morning stretch time 🙆'],
  ],
  noon: [
    ['กินเสร็จแล้วพักสายตาสักแป๊บนะ', 'After lunch, rest your eyes a moment'],
    ['ข้าวเที่ยงวันนี้อร่อยไหม? 😋', 'Was lunch tasty today? 😋'],
    ['เที่ยงแล้ว! กินข้าวกันเถอะ 🍱', 'Lunchtime! Let\'s eat 🍱'],
    ['ถาม {p} ว่ากินอะไรดี~', 'Ask {p} what to eat~'],
    ['อย่าลืมกินข้าวให้ตรงเวลานะ', 'Don\'t skip lunch'],
    ['พักเที่ยงแล้ว เดินยืดขาหน่อยก็ดี', 'Lunch break — a short walk is nice'],
  ],
  afternoon: [
    ['บ่ายนี้ขอเป็นบ่ายที่งานลื่นไหลนะ', 'Wishing you a smooth afternoon'],
    ['ขนมบ่ายสักชิ้นไหม? 🍰', 'Afternoon snack? 🍰'],
    ['ใกล้เลิกงานแล้ว เก็บงานให้เรียบร้อยนะ', 'Almost home time — wrap things up nicely'],
    ['บ่ายแล้ว พักสายตาสักนิดนะ 👀', 'Afternoon — rest your eyes a bit 👀'],
    ['ง่วงบ่ายไหม? ลุกเดินไปเติมน้ำหน่อย 💧', 'Afternoon slump? Go refill your water 💧'],
    ['อีกนิดเดียวก็เลิกงานแล้ว สู้ๆ!', 'Almost done for the day — keep going!'],
    ['บ่ายนี้หนูเอาใจช่วยเต็มที่ 💪', 'Cheering you on this afternoon 💪'],
    ['ยิ้มหน่อย งานจะได้เบาลง 😄', 'Smile — the work feels lighter 😄'],
  ],
  evening: [
    ['วันนี้มีเรื่องดีๆ อะไรบ้าง เล่าให้ {p} ฟังสิ', 'Any good news today? Tell {p}'],
    ['ขับรถกลับบ้านระวังด้วยนะ 🚗', 'Drive home safely 🚗'],
    ['เลิกงานแล้ว กลับบ้านปลอดภัยนะ 🏠', 'Work\'s done — get home safe 🏠'],
    ['เย็นนี้กินอะไรดีน้า~', 'What\'s for dinner~?'],
    ['วันนี้เหนื่อยไหม? เก่งมากแล้วนะ', 'Tired today? You did great'],
    ['ก่อนนอนทัก {p} สักนิด ไฟจะได้ติด', 'Message {p} before bed to keep the fire'],
    ['พักผ่อนเยอะๆ พรุ่งนี้เจอกันใหม่ 🌙', 'Rest well, see you tomorrow 🌙'],
  ],
  night: [
    ['ปิดจอแล้วไปนอนเถอะ หนูก็จะนอนแล้ว', 'Put the screen down and sleep — I\'m going to bed too'],
    ['ดึกแล้ว นอนได้แล้วนะ 😴', 'It\'s late — time for bed 😴'],
    ['หนูง่วงแล้ว… ฝันดีนะ 🌙', 'I\'m sleepy… sweet dreams 🌙'],
    ['อย่านอนดึกนะ พรุ่งนี้ต้องสดใส', 'Don\'t stay up too late'],
    ['เที่ยงคืนเป็นเส้นตายไฟนะ รู้ยัง?', 'Midnight is the fire deadline, remember?'],
  ],
  count: [
    ['ไฟของเรา {c} วันแล้ว! 🔥', 'Our fire is {c} days strong! 🔥'],
    ['อีก {x} วันจะขึ้นระดับใหม่ สู้ๆ', '{x} days to the next level — keep going'],
    ['{c} วันติดกัน เก่งมากเลยสองคนนี้', '{c} days in a row — you two are amazing'],
    ['ไฟยิ่งเยอะ ชุดสวยยิ่งเยอะนะ 👗', 'More fire, more outfits 👗'],
    ['รู้ไหม คู่ที่ไฟถึง 800 ได้ไฟ Legend SB!', 'Pairs who reach 800 get the Legend SB fire!'],
  ],
  sets: [
    ['อีก {x} ไฟจะปลดชุดใหม่ให้หนูแล้ว!', '{x} more fires to unlock new outfits!'],
    ['หนูมีชุดให้เลือก {x} ชุดแล้วนะ ลองแต่งดูสิ', 'I have {x} outfit sets now — try them on'],
    ['ระวังนะ ถ้าไฟดับ ชุดพิเศษจะล็อกคืน', 'Careful — if the fire goes out, special sets lock again'],
  ],
  noname: [
    ['หนูยังไม่มีชื่อเลย ตั้งให้หน่อยสิ 🏷️', 'I don\'t have a name yet — give me one 🏷️'],
    ['เรียกหนูว่าอะไรดีน้า? กดตั้งชื่อได้เลย', 'What should you call me? Tap Name'],
  ],
  named: [
    ['หนูชื่อ {n} นะ จำได้ไหม 🐰', 'I\'m {n}, remember? 🐰'],
    ['{n} อยู่นี่~ คิดถึงหนูไหม', '{n} is here~ did you miss me?'],
    ['{n} รักทั้งสองคนเลย 💚', '{n} loves you both 💚'],
  ],
  nooutfit: [
    ['หนูอยากใส่ชุดสวยๆ แต่งตัวให้หน่อยนะ 👗', 'I want a cute outfit — dress me up 👗'],
    ['หมวกสักใบก็ยังดี~ หนาวหู 🥶', 'Even just a hat~ my ears are cold 🥶'],
  ],
  outfit: [
    ['ชุดนี้สวยไหม? {p} เลือกหรือเราเลือกน้า', 'Like this outfit? Did you or {p} pick it?'],
    ['หนูหมุนตัวให้ดูหน่อย 💫', 'Let me twirl for you 💫'],
    ['อยากลองชุดใหม่แล้ว แต่งตัวให้อีกได้นะ', 'Feel like a new look — dress me again'],
  ],
  cheer: [
    ['พักบ้างก็ได้ คนเก่งก็เหนื่อยเป็น', 'Even superstars need breaks'],
    ['วันนี้ช่วยเพื่อนไปกี่คนแล้ว? ใจดีจัง', 'How many colleagues did you help today? So kind'],
    ['ผิดพลาดได้ แล้วค่อยแก้ เราทำได้', 'Mistakes happen — we fix them and move on'],
    ['ทีมเราจะดีขึ้นทุกวัน เพราะมีคุณ', 'Our team gets better every day because of you'],
    ['ขอให้วันนี้มีแต่เรื่องดีๆ 🌈', 'Wishing you only good things today 🌈'],
    ['หนูส่งพลังบวกให้เต็มๆ เลย ⚡', 'Sending you a full charge of good vibes ⚡'],
    ['สู้ๆ นะ หนูเป็นกำลังใจให้ 💪', 'You got this — I\'m cheering for you 💪'],
    ['วันนี้ทำได้ดีมากเลยนะ', 'You\'re doing great today'],
    ['ไม่เป็นไรนะ ค่อยๆ ทำไปทีละอย่าง', 'It\'s okay, one thing at a time'],
    ['เก่งที่สุดเลย! หนูภูมิใจ ✨', 'You\'re the best! So proud ✨'],
    ['งานยากแค่ไหน เราผ่านมาได้ทุกครั้ง', 'However hard it gets, we always make it through'],
    ['ยิ้มหน่อย หนูชอบเห็นยิ้ม 😊', 'Smile — I love seeing it 😊'],
    ['เหนื่อยก็พัก แต่อย่าเลิกนะ', 'Rest if you\'re tired, but don\'t give up'],
    ['ทุกความพยายามมีคนเห็นเสมอ 👀💚', 'Every effort gets noticed 👀💚'],
    ['ขอบคุณที่ตั้งใจทำงานทุกวันนะ', 'Thanks for working so hard every day'],
    ['ปัญหาวันนี้ พรุ่งนี้จะกลายเป็นเรื่องเล่า', 'Today\'s problem is tomorrow\'s story'],
    ['หนูเชื่อในตัวคุณนะ!', 'I believe in you!'],
    ['ทำดีที่สุดแล้ว ที่เหลือปล่อยไป', 'You did your best — let the rest go'],
    ['ค่อยๆ หายใจ เข้า… ออก… ดีขึ้นไหม', 'Breathe in… out… better?'],
    ['ให้กำลังใจ {p} ด้วยนะ เขาก็เหนื่อยเหมือนกัน', 'Cheer {p} on too — they work hard as well'],
    ['ส่งคำชมให้เพื่อนในแอปได้นะ ได้แต้มทั้งคู่', 'Send a kudos to a friend — you both get points'],
    ['เป้าหมายใหญ่ เริ่มจากก้าวเล็กๆ 👣', 'Big goals start with small steps 👣'],
    ['วันนี้เป็นวันที่ดีแน่นอน 🍀', 'Today is going to be a good day 🍀'],
    ['มีอะไรให้หนูช่วยไหม? (หนูช่วยได้แค่เชียร์นะ)', 'Need help? (I can only cheer though)'],
  ],
  rest: [
    ['ยืดคอซ้ายขวาเบาๆ สักหน่อย', 'Gently stretch your neck left and right'],
    ['ถ้าปวดตา ลองกะพริบตาช้าๆ 10 ครั้ง', 'Eyes tired? Blink slowly ten times'],
    ['ลมเย็นๆ ข้างนอกช่วยให้หัวโล่งนะ', 'A bit of fresh air clears the head'],
    ['อย่าลืมพักครึ่งชั่วโมงลุกเดินนะ', 'Stand up and walk every half hour'],
    ['พักผ่อนด้วยนะ อย่าหักโหม 🌿', 'Take a break, don\'t overdo it 🌿'],
    ['ดื่มน้ำแก้วนึงก่อน 💧', 'Have a glass of water 💧'],
    ['นั่งนานแล้ว ลุกยืดเส้นหน่อย 🙆', 'You\'ve been sitting a while — stretch 🙆'],
    ['พักสายตาจากจอ 20 วินาที มองไกลๆ', 'Rest your eyes — look far away for 20 seconds'],
    ['หายใจลึกๆ ผ่อนคลายไหล่หน่อย', 'Deep breath, relax your shoulders'],
    ['นอนให้พอนะ หนูเป็นห่วง', 'Get enough sleep — I worry about you'],
    ['กินผักผลไม้ด้วยนะ แบบหนูกินแครอท 🥕', 'Eat your veggies — like my carrots 🥕'],
    ['เดินขึ้นบันไดแทนลิฟต์บ้างก็ดีนะ', 'Take the stairs sometimes'],
    ['ใส่หน้ากากถ้าอยู่ในไลน์ผลิตนะ ปลอดภัยไว้ก่อน', 'Wear your PPE on the line — safety first'],
    ['ทำงานปลอดภัย กลับบ้านปลอดภัย 🦺', 'Work safe, go home safe 🦺'],
    ['พักกินขนมบ้างก็ได้ ไม่ว่ากัน 🍪', 'A little snack break is fine 🍪'],
    ['ฟังเพลงเบาๆ ช่วยให้ใจสงบนะ 🎵', 'Soft music helps calm the mind 🎵'],
    ['ถ้าเครียด ลองคุยกับ {p} ดูสิ', 'Stressed? Try talking to {p}'],
    ['อย่าลืมกินข้าวให้ครบมื้อนะ', 'Don\'t skip meals'],
    ['หลังตรง ไหล่ผ่อน ท่านั่งดีไม่ปวดหลัง', 'Sit straight, shoulders down — your back will thank you'],
    ['ล้างมือก่อนกินข้าวนะ 🧼', 'Wash your hands before eating 🧼'],
  ],
  fun: [
    ['หนูนอนวันละหลายงีบ แต่ไม่เคยพลาดข้อความ 😎', 'I nap a lot but never miss a message 😎'],
    ['หูยาวๆ นี่ไว้ฟังเรื่องดีๆ ของทั้งสองคน', 'These long ears are for your good news'],
    ['ถ้ามีเกมวงล้อวันนี้ อย่าลืมไปหมุนนะ 🎡', 'If there\'s a wheel spin today, go spin it 🎡'],
    ['หนูอยากมีเพื่อนกระต่ายอีกตัว ชวนคนอื่นมาแชทสิ', 'I want a bunny friend — chat with others too'],
    ['ถ้าไฟถึง 800 หนูจะได้ไฟ Legend ไปอวดเพื่อน!', 'At 800 fires I get to show off a Legend flame!'],
    ['แครอทหนึ่งหัว = พลังหนึ่งวัน 🥕', 'One carrot = one day of energy 🥕'],
    ['รู้ไหม กระต่ายกระโดดได้ไกลเกือบ 3 เมตร!', 'Fun fact: rabbits can leap almost 3 metres!'],
    ['หนูชอบแครอท แต่ชอบ {p} กับเรามากกว่า 🥕💚', 'I love carrots, but I love you two more 🥕💚'],
    ['หูหนูไวมาก ได้ยินทุกข้อความเลยนะ 👂', 'My ears are sharp — I hear every message 👂'],
    ['วันนี้หนูฝึกกระโดดสูง ดูสิ! 🐰⤴️', 'Practising high jumps today — watch! 🐰⤴️'],
    ['ถ้าหนูมีเงินเดือน จะซื้อแครอททั้งไร่เลย', 'If I had a salary I\'d buy a whole carrot farm'],
    ['หนูนับไฟได้ถึง {c} แล้วนะ เก่งไหม', 'I can count our fire all the way to {c}!'],
    ['ทายสิ หนูซ่อนแครอทไว้ที่ไหน 🤫', 'Guess where I hid my carrot 🤫'],
    ['ลากหนูไปขอบไหนก็ได้ หนูชอบนั่งริมจอ', 'Drag me to any edge — I like sitting by the side'],
    ['กดกากบาทเมื่อไหร่ หนูจะหดตัวเป็นไอคอนจิ๋ว', 'Tap ✕ and I shrink into a tiny icon'],
    ['หนูเป็นกระต่ายประจำคู่นี้คนเดียวเลยนะ', 'I\'m this pair\'s one and only bunny'],
    ['ถ้าเหงา จิ้มหนูได้ตลอด (แต่อย่าบ่อยนะ)', 'Lonely? Poke me anytime (just not too often)'],
    ['หนูฝันว่าได้ใส่มงกุฎด้วยแหละ 👑', 'I dreamt I wore a crown 👑'],
    ['วันนี้ใครพิมพ์เยอะกว่ากันน้า 🤔', 'Who typed more today? 🤔'],
    ['หนูชอบเสียงแจ้งเตือนจาก {p} ที่สุด', '{p}\'s messages are my favourite sound'],
    ['อยากไปเที่ยวทะเลกับทั้งสองคนจัง 🏖️', 'I wish we could all go to the beach 🏖️'],
    ['หนูหัดพูดภาษาอังกฤษด้วยนะ Hello! 👋', 'I\'m learning Thai too! สวัสดี 👋'],
  ],
  sb: [
    ['ทำงานปลอดภัยแบบ SB ไม่มีอุบัติเหตุ 🦺', 'Safe work, the SB way — zero accidents 🦺'],
    ['ส่งคำชมให้เพื่อนร่วมงานวันละคนดีไหม? 👏', 'How about one kudos a day? 👏'],
    ['มีปัญหาคอมฯ แจ้ง IT ในแอปได้เลยนะ 💻', 'Computer trouble? Report it to IT in the app 💻'],
    ['หนูเป็นกระต่ายประจำ SB Interlab นะ 💚', 'I\'m the official SB Interlab bunny 💚'],
    ['ผ้าพันคอมิ้นต์นี่สีประจำ SB เลย', 'This mint scarf is SB\'s colour'],
    ['SB CARE เพราะเราใส่ใจ 💚', 'SB CARE — because we care 💚'],
    ['ทีม SB สู้ๆ! เราทำได้ 🙌', 'Go team SB! We can do it 🙌'],
    ['ไปดูอันดับแต้มบริษัทกันไหม? 🏆', 'Want to check the points ranking? 🏆'],
    ['เหรียญมีถึง 10 ระดับแล้วนะ สะสมกัน 🏅', 'Medals have 10 tiers now — collect them 🏅'],
  ],
};

const recent = [];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

/** เลือกประโยคให้น้องพูด */
export function petSay({ fire = {}, pet = {}, partner = '', tickle = false, ctx = {} } = {}) {
  const pool = [];   // [หมวด, น้ำหนัก, ค่าเสริม]
  const add = (cat, w, x) => { if (T[cat]?.length) pool.push([cat, w, x]); };
  const hour = ctx.hour ?? new Date().getHours(), c = fire.count || 0;
  const v = { p: partner || L('เพื่อน', 'your friend'), n: pet.name || L('น้อง', 'Bunny'), c };

  if (tickle) add('tickle', 100);
  else if (pet.stage === 'egg') {
    v.left = Math.max(1, (pet.hatch_at || 3) - c);
    add(c === 0 && (fire.best || 0) >= (pet.hatch_at || 3) ? 'restart' : 'egg', 10);
    if (c === 0) add('egg', 6);
  } else if (fire.restore?.pending) {
    v.x = `${fire.restore.left}/${fire.restore.max}`;
    add('pending', 30); add('rest', 2);
  } else {
    // ไฟวันนี้
    const td = fire.today;
    if (td === 'sunday' || ctx.weekday === 7) add('sunday', 6);
    else if (td === 'none') add('fire_none', 9);
    else if (td === 'wait_me') add('fire_wait_me', 12);
    else if (td === 'wait_other') add('fire_wait_other', 7);
    else if (td === 'done') add('fire_done', 4);
    // ข้อมูลจริงของวันนี้
    if (ctx.checked_in === false && ctx.weekday !== 7 && hour >= 6 && hour < 18) add('checkin', 7);
    const ev = (ctx.events || []).find((e) => e.kind === 'event'), hol = (ctx.events || []).find((e) => e.kind === 'holiday');
    if (ev) add('event', 6, L(ev.th, ev.en || ev.th));
    if (hol) add('holiday', 4, L(hol.th, hol.en || hol.th));
    if (ctx.my_birthday) add('my_birthday', 20);
    if (ctx.birthdays?.length) add('birthday', 6, ctx.birthdays.slice(0, 2).join(', '));
    if (ctx.news_unread > 0) add('news', 4, ctx.news_unread);
    if (ctx.missions_open > 0) add('missions', 3, ctx.missions_open);
    if (ctx.festival && !ctx.festival.solemn) { add('festival', 3, L(ctx.festival.text_th || ctx.festival.name_th, ctx.festival.text_en || ctx.festival.name_en || '')); }
    // เวลา
    add(hour < 11 ? 'morning' : hour < 13 ? 'noon' : hour < 17 ? 'afternoon' : hour < 22 ? 'evening' : 'night', 5);
    // ตัวน้อง / ไฟ
    if (!pet.name) add('noname', 5); else add('named', 2);
    if (!Object.keys(pet.outfit || {}).length) add('nooutfit', 4); else add('outfit', 2);
    if (fire.next) add('count', 3, Math.max(0, fire.next.min - c)); else add('count', 2, 0);
    if (pet.sets < pet.max_sets) add('sets', 2, pet.sets * (pet.step || 100) - c); else add('sets', 1, pet.sets);
    add('cheer', 6); add('rest', 5); add('fun', 5); add('sb', 2);
  }
  if (!pool.length) add('cheer', 1);
  // สุ่มตามน้ำหนัก → สุ่มประโยคในหมวด (เลี่ยง 6 ประโยคล่าสุด)
  let total = pool.reduce((a, x) => a + x[1], 0), r = Math.random() * total, pick = pool[0];
  for (const x of pool) { r -= x[1]; if (r <= 0) { pick = x; break; } }
  const [cat, , x] = pick, list = T[cat];
  if (x !== undefined) v.x = x;
  let i = Math.floor(Math.random() * list.length);
  for (let k = 0; k < list.length && recent.includes(cat + i); k++) i = (i + 1) % list.length;
  recent.push(cat + i); if (recent.length > 6) recent.shift();
  const [th, en] = list[i];
  return fill(L(th, en), v);
}

/** จำนวนประโยคทั้งหมด (ใช้ทดสอบ) */
export const lineCount = () => Object.values(T).reduce((a, l) => a + l.length, 0);
