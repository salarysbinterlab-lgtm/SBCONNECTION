# น้องกระต่าย SB ตัวจริง (ตัดจากสติกเกอร์) + ของประจำแผนก (วาดเวกเตอร์มีมิติ) → WebP
import base64, json
B64 = base64.b64encode(open('/tmp/dept/cut/bunny512.png','rb').read()).decode()
VB = '46 30 420 420'
def ell(cx,cy,rx,ry): return f'M{cx-rx} {cy}a{rx} {ry} 0 1 0 {2*rx} 0a{rx} {ry} 0 1 0 {-2*rx} 0Z'
TOP = 'M110 424V322L146 318Q178 295 257 298Q336 295 368 318L404 322V424Z'
TORSO = TOP + ell(257,212,104,92) + ell(176,381,19,15) + ell(336,381,19,15)
VEST = TOP + ell(257,212,104,92) + 'M150 300H199V424H150Z' + 'M315 300H364V424H315Z'
DEFS = f'''<defs>
<image id="bn" href="data:image/png;base64,{B64}" x="0" y="0" width="512" height="512"/>
<mask id="mb" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512" style="mask-type:alpha"><use href="#bn"/></mask>
<clipPath id="torso"><path clip-rule="evenodd" d="{TORSO}"/></clipPath>
<clipPath id="vest"><path clip-rule="evenodd" d="{VEST}"/></clipPath>
<filter id="fur" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="2.2"/></filter>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
<filter id="ds" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#0b1a24" flood-opacity=".22"/></filter>
<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
<radialGradient id="pawG" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".65" stop-color="#f5f1ed"/><stop offset="1" stop-color="#d9d1ca"/></radialGradient>
<linearGradient id="kraft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3b27a"/><stop offset="1" stop-color="#c48a4c"/></linearGradient>
<linearGradient id="kraftT" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f0c993"/><stop offset="1" stop-color="#e2b47c"/></linearGradient>
<linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef2f5"/><stop offset=".5" stop-color="#a9b4bd"/><stop offset="1" stop-color="#6d7a85"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a0"/><stop offset=".5" stop-color="#f2c94c"/><stop offset="1" stop-color="#c9921c"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".45" stop-color="#dff7f4" stop-opacity=".35"/><stop offset="1" stop-color="#9fe3dc" stop-opacity=".55"/></linearGradient>
<radialGradient id="shadeSide" cx=".5" cy=".35" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
</defs>'''
def paw(cx,cy,rx=17,ry=14,fill='url(#pawG)',fur=True,rot=0):
    f = ' filter="url(#fur)"' if fur else ''
    return (f'<g transform="rotate({rot} {cx} {cy})"><ellipse cx="{cx}" cy="{cy+2}" rx="{rx}" ry="{ry}" fill="#000" opacity=".12" filter="url(#soft)"/>'
            f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}"{f}/></g>')
def glove(cx,cy,c1,c2,rot=0,rx=17,ry=14):
    gid=f'gl{c1[1:]}'
    return (f'<defs><radialGradient id="{gid}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></radialGradient></defs>'
            + paw(cx,cy,rx,ry,f'url(#{gid})',False,rot) + f'<path d="M{cx-rx+5} {cy-ry+6}q{rx-5} -6 {2*rx-10} 0" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" fill="none" stroke-linecap="round" transform="rotate({rot} {cx} {cy})"/>')
def garment(inner, clip='torso'):
    return f'<g mask="url(#mb)"><g clip-path="url(#{clip})">{inner}<ellipse cx="257" cy="302" rx="86" ry="12" fill="#0b1a24" opacity=".28" filter="url(#soft)"/></g></g>'
def armlines(col, op=.35):
    return f'<path d="M197 316Q189 346 193 370M317 316Q325 346 321 370" stroke="{col}" stroke-opacity="{op}" stroke-width="3" fill="none" stroke-linecap="round"/>'
SH = '<ellipse cx="257" cy="442" rx="82" ry="9" fill="#0b1a24" opacity=".16" filter="url(#soft)"/>'
BN = '<use href="#bn"/>'
FLASK = lambda x,y,s,c='#fff': f'<g transform="translate({x} {y}) scale({s})" fill="none" stroke="{c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M-4 -9h8M-2.6 -9v6l-6 10.5q-1 2 1 2h15.2q2 0 1-2l-6-10.5v-6"/></g>'
D = {}

# 1 ผลิต: หมวกคลุมผม (ตัวหมวกตีจีบ) + ถุงมือฟ้า + ถือกล่องลัง
D['production'] = ('ฝ่ายผลิต', SH + BN +
 '<defs><linearGradient id="capB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f9ff"/><stop offset="1" stop-color="#bcdcf5"/></linearGradient></defs>'
 '<g filter="url(#ds)"><path d="M163 186Q150 120 257 108Q364 120 351 186Q300 170 257 172Q214 170 163 186Z" fill="url(#capB)" opacity=".97"/>'
 '<g stroke="#9cc6e8" stroke-width="1.6" fill="none" opacity=".9"><path d="M200 176Q196 140 222 116M230 172Q232 136 245 110M284 172Q282 136 270 110M314 176Q318 140 292 116"/></g>'
 '<path d="M163 186Q210 168 257 172Q304 168 351 186" stroke="#8bbbe0" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="1 7"/>'
 '<ellipse cx="226" cy="128" rx="26" ry="8" fill="#fff" opacity=".55" transform="rotate(-16 226 128)"/></g>'
 '<g filter="url(#ds)"><path d="M182 334L198 316H318L334 334Z" fill="url(#kraftT)"/><rect x="182" y="334" width="152" height="88" rx="4" fill="url(#kraft)"/>'
 '<path d="M246 316h24l-2 18h-20z" fill="#d9c7a6" opacity=".9"/><rect x="246" y="334" width="24" height="30" fill="#e8d9bc" opacity=".9"/>'
 '<rect x="222" y="372" width="72" height="38" rx="6" fill="#fff"/><rect x="222" y="372" width="72" height="11" rx="5" fill="#00c3b3"/>'
 + FLASK(240,398,1.05,'#00a89a') + '<text x="276" y="403" text-anchor="middle" font-family="Arial" font-weight="800" font-size="12" fill="#1d2b3a">SB</text>'
 '<path d="M190 344v18M186 348l4-4 4 4M326 344v18M322 348l4-4 4 4" stroke="#8a5a2b" stroke-width="2" fill="none" opacity=".7"/></g>'
 + glove(186,382,'#bfe3ff','#5aa9e6') + glove(330,382,'#bfe3ff','#5aa9e6'))

# 2 คลัง/ขนส่ง: หมวกแก๊ปส้ม + รถเข็นลังซ้อน
BOX = lambda x,y,w,h: (f'<g filter="url(#ds)"><path d="M{x} {y}l10 -10h{w-20}l10 10z" fill="url(#kraftT)"/><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="url(#kraft)"/>'
    f'<rect x="{x+w/2-8}" y="{y}" width="16" height="{h*.45}" fill="#e8d9bc" opacity=".85"/></g>')
D['warehouse'] = ('คลังสินค้าและขนส่ง', SH +
 '<g filter="url(#ds)"><path d="M366 176Q356 176 358 190L372 428" stroke="url(#metal)" stroke-width="8" fill="none" stroke-linecap="round"/>'
 '<path d="M362 430H452" stroke="#55606a" stroke-width="7" stroke-linecap="round"/></g>'
 + BOX(374,362,76,64) + BOX(380,300,64,62) + BOX(388,250,50,50) +
 '<circle cx="380" cy="436" r="14" fill="#1f2a36"/><circle cx="380" cy="436" r="6" fill="url(#metal)"/>'
 + BN +
 '<defs><linearGradient id="capO" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb070"/><stop offset="1" stop-color="#f06a1a"/></linearGradient></defs>'
 '<g filter="url(#ds)"><path d="M178 176Q178 112 257 108Q336 112 336 176Z" fill="url(#capO)"/>'
 '<path d="M257 108V176M218 116Q206 140 206 176M296 116Q308 140 308 176" stroke="#d45a12" stroke-width="1.6" fill="none" opacity=".6"/>'
 '<circle cx="257" cy="110" r="5" fill="#d45a12"/><path d="M174 174Q257 160 340 174Q350 190 330 194Q257 182 184 194Q164 190 174 174Z" fill="#e2580e"/>'
 '<circle cx="257" cy="146" r="14" fill="#fff"/>' + FLASK(257,148,1,'#f06a1a') +
 '<ellipse cx="222" cy="128" rx="18" ry="6" fill="#fff" opacity=".35" transform="rotate(-20 222 128)"/></g>'
 + paw(358,372,17,14))

# 3 วิจัย: เสื้อกาวน์ + แว่นกลม + ขวดรูปชมพู่เรืองแสง
LAB = ('<rect x="110" y="290" width="300" height="140" fill="#f6f9fc"/><rect x="110" y="290" width="300" height="140" fill="url(#shadeSide)" opacity=".7"/>'
 '<path d="M226 300L250 360L240 424H274L264 360L288 300Z" fill="#ffffff00"/>'
 '<path d="M249 300V424M265 300V424" stroke="#c3d2dc" stroke-width="2"/>'
 '<path d="M216 296L249 352L232 304ZM298 296L265 352L282 304Z" fill="#e6eef4" stroke="#c3d2dc" stroke-width="1.6"/>'
 '<rect x="206" y="352" width="30" height="24" rx="4" fill="none" stroke="#c3d2dc" stroke-width="2"/><path d="M214 352v-12M221 352v-9" stroke-width="3.5" stroke-linecap="round"/>'
 '<path d="M214 352v-12" stroke="#00c3b3" stroke-width="3.5" stroke-linecap="round"/><path d="M222 352v-9" stroke="#1d2b3a" stroke-width="3.5" stroke-linecap="round"/>'
 '<rect x="276" y="348" width="30" height="16" rx="3" fill="#00c3b3"/><text x="291" y="360" text-anchor="middle" font-family="Arial" font-weight="800" font-size="9" fill="#fff">R&amp;D</text>'
 '<circle cx="257" cy="384" r="2.6" fill="#c3d2dc"/><circle cx="257" cy="404" r="2.6" fill="#c3d2dc"/>'
 '<path d="M168 366h28M318 366h28" stroke="#c3d2dc" stroke-width="2.5"/>' + armlines('#8aa0ae', .45))
# ผ้าพันคอโผล่ช่องเสื้อ: วาดกาวน์เป็น 2 ฝั่ง เว้นช่องกลาง
LABMASK = '<clipPath id="labgap"><path clip-rule="evenodd" d="M110 290H410V430H110Z M236 296L257 360L278 296Z"/></clipPath>'
D['rd'] = ('วิจัยและพัฒนา', SH + BN + '<defs>' + LABMASK + '</defs>' +
 '<g mask="url(#mb)"><g clip-path="url(#torso)"><g clip-path="url(#labgap)">' + LAB + '<ellipse cx="257" cy="302" rx="86" ry="12" fill="#0b1a24" opacity=".2" filter="url(#soft)"/></g></g></g>'
 '<g filter="url(#ds)" transform="rotate(8 372 350)"><circle cx="372" cy="330" r="40" fill="#7fe3da" opacity=".35" filter="url(#glow)"/>'
 '<path d="M362 270h22M365 270v34L340 356q-5 12 9 12h48q14 0 9-12L381 304V270" fill="url(#glass)" stroke="#2b3a48" stroke-width="3" stroke-linejoin="round"/>'
 '<path d="M346 344h52l5 10q3 8-6 8h-50q-9 0-6-8z" fill="#19d3c2"/><circle cx="364" cy="336" r="4" fill="#bff7f1"/><circle cx="378" cy="326" r="3" fill="#bff7f1"/><circle cx="371" cy="312" r="2.2" fill="#bff7f1"/>'
 '<path d="M369 282v18" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>'
 '<circle cx="390" cy="250" r="4" fill="#7fe3da"/><circle cx="380" cy="236" r="3" fill="#7fe3da" opacity=".7"/></g>'
 + paw(346,370,17,14) +
 '<g fill="none" stroke="#1d2b3a" stroke-width="5"><circle cx="215" cy="231" r="29" fill="rgba(210,245,255,.18)"/><circle cx="297" cy="231" r="29" fill="rgba(210,245,255,.18)"/>'
 '<path d="M244 229q12-8 24 0M186 226L160 220M326 226L352 220"/></g>'
 '<path d="M198 214q8-8 18-8M280 214q8-8 18-8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>')

# 4 QC: คลิปบอร์ดเช็คผ่าน + แว่นขยาย
D['qc'] = ('ควบคุมคุณภาพ', SH + BN +
 '<g filter="url(#ds)" transform="rotate(-9 210 376)"><rect x="166" y="320" width="88" height="110" rx="8" fill="#3a4c5e"/><rect x="174" y="330" width="72" height="92" rx="4" fill="#fff"/>'
 '<rect x="192" y="312" width="36" height="16" rx="5" fill="url(#metal)"/>'
 '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M182 348l5 5 9-10M182 372l5 5 9-10M182 396l5 5 9-10" stroke="#00c3b3" stroke-width="3.5"/>'
 '<path d="M204 349h32M204 373h28M204 397h32" stroke="#cdd8df" stroke-width="4"/></g>'
 '<g transform="rotate(-12 226 410)"><rect x="200" y="398" width="52" height="22" rx="5" fill="none" stroke="#1fb36b" stroke-width="3"/><text x="226" y="414" text-anchor="middle" font-family="Arial" font-weight="900" font-size="13" fill="#1fb36b">PASS</text></g></g>'
 + paw(176,388,17,14) +
 '<g filter="url(#ds)"><path d="M346 370L372 326" stroke="#1d2b3a" stroke-width="13" stroke-linecap="round"/><path d="M366 336L376 320" stroke="url(#metal)" stroke-width="15" stroke-linecap="round"/>'
 '<circle cx="398" cy="286" r="40" fill="url(#glass)" stroke="#1d2b3a" stroke-width="9"/><circle cx="398" cy="286" r="40" fill="none" stroke="#f2c94c" stroke-width="3"/>'
 '<path d="M376 270q8-14 24-16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>'
 '<path d="M385 288l9 9 17-19" stroke="#00a89a" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'
 + paw(340,374,17,14))

# 5 ขาย/การตลาด: โทรโข่ง + การ์ดกราฟพุ่ง
D['sales'] = ('ขายและการตลาด', SH +
 '<g filter="url(#ds)" transform="rotate(-8 112 196)"><rect x="66" y="156" width="92" height="76" rx="12" fill="#fff"/>'
 '<rect x="80" y="200" width="12" height="20" rx="3" fill="#bff0ea"/><rect x="98" y="188" width="12" height="32" rx="3" fill="#7fe3da"/><rect x="116" y="176" width="12" height="44" rx="3" fill="#00c3b3"/>'
 '<path d="M78 192l22-16 14 8 24-20" stroke="#f2a20c" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M128 162h12v12" stroke="#f2a20c" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'
 '<circle cx="96" cy="270" r="12" fill="url(#gold)" filter="url(#ds)"/><text x="96" y="275" text-anchor="middle" font-family="Arial" font-weight="900" font-size="13" fill="#a87512">฿</text>'
 + BN +
 '<defs><linearGradient id="mega" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ff0e2"/><stop offset="1" stop-color="#00968a"/></linearGradient></defs>'
 '<g filter="url(#ds)" transform="rotate(-24 360 340)"><rect x="342" y="346" width="16" height="30" rx="5" fill="#1d2b3a"/>'
 '<path d="M346 326L420 292V384L346 352Z" fill="url(#mega)"/><ellipse cx="420" cy="338" rx="12" ry="46" fill="#e9fffc" stroke="#00968a" stroke-width="3"/>'
 '<rect x="330" y="322" width="20" height="34" rx="6" fill="#fff" stroke="#00968a" stroke-width="3"/><path d="M362 318L410 298" stroke="#fff" stroke-width="4" opacity=".6" stroke-linecap="round"/></g>'
 '<g fill="none" stroke="#f2c94c" stroke-width="5" stroke-linecap="round"><path d="M432 216q18 10 22 30"/><path d="M444 194q30 16 36 50" opacity=".7"/></g>'
 + paw(344,376,17,14))

# 6 บัญชี/จัดซื้อ: เครื่องคิดเลข + เหรียญทอง
KEYS = ''.join(f'<rect x="{210+c*24}" y="{366+r*14}" width="19" height="10" rx="3" fill="{"#00c3b3" if (c==3 and r>=1) else ("#f2c94c" if (c==3 and r==0) else "#e7edf1")}"/>' for r in range(4) for c in range(4))
COIN = lambda x,y: f'<ellipse cx="{x}" cy="{y+5}" rx="24" ry="8" fill="#b9851a"/><rect x="{x-24}" y="{y-4}" width="48" height="9" fill="url(#gold)"/><ellipse cx="{x}" cy="{y-4}" rx="24" ry="8" fill="#ffe08a" stroke="#c9921c" stroke-width="1.5"/>'
D['finance'] = ('บัญชีและจัดซื้อ', SH +
 '<g filter="url(#ds)">' + ''.join(COIN(392, 430-i*13) for i in range(6)) + '<text x="392" y="369" text-anchor="middle" font-family="Arial" font-weight="900" font-size="12" fill="#a87512">฿</text></g>'
 '<g filter="url(#ds)"><circle cx="430" cy="300" r="15" fill="url(#gold)"/><circle cx="430" cy="300" r="11" fill="none" stroke="#c9921c" stroke-width="1.5"/><text x="430" y="306" text-anchor="middle" font-family="Arial" font-weight="900" font-size="14" fill="#a87512">฿</text></g>'
 + BN +
 '<defs><linearGradient id="calc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34475a"/><stop offset="1" stop-color="#16212c"/></linearGradient></defs>'
 '<g filter="url(#ds)" transform="rotate(-5 257 372)"><rect x="200" y="318" width="114" height="112" rx="12" fill="url(#calc)"/>'
 '<rect x="210" y="328" width="94" height="30" rx="5" fill="#cdf7f1"/><text x="298" y="350" text-anchor="end" font-family="Courier New, monospace" font-weight="700" font-size="17" fill="#0f5c55">฿1,250</text>'
 + KEYS + '<path d="M206 324q20-4 40-2" stroke="#fff" stroke-width="2" opacity=".25" fill="none"/></g>'
 + paw(196,384,17,14) + paw(318,380,17,14))

# 7 บุคคล/สำนักงาน: กอดหัวใจใหญ่ + หัวใจลอย
D['hr'] = ('บุคคลและสำนักงาน', SH + BN +
 '<defs><radialGradient id="heart" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ffc2d1"/><stop offset=".55" stop-color="#ff7a9c"/><stop offset="1" stop-color="#e2456e"/></radialGradient></defs>'
 '<g filter="url(#ds)"><path d="M257 428C226 410 186 384 186 350C186 326 204 312 222 312C238 312 250 322 257 334C264 322 276 312 292 312C310 312 328 326 328 350C328 384 288 410 257 428Z" fill="url(#heart)"/>'
 '<path d="M206 336q6-12 20-12" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".75"/><ellipse cx="232" cy="352" rx="6" ry="4" fill="#fff" opacity=".5"/>'
 '<g transform="translate(257 372)"><circle cx="-11" cy="-8" r="7" fill="#fff"/><circle cx="11" cy="-8" r="7" fill="#fff"/><path d="M-22 12q0-12 11-12t11 12zM0 12q0-12 11-12t11 12z" fill="#fff"/></g></g>'
 + paw(190,362,17,14,rot=-25) + paw(324,362,17,14,rot=25) +
 '<g filter="url(#ds)"><path d="M398 236c-8-6-16-11-16-19 0-5 4-8 8-8 3 0 6 2 8 5 2-3 5-5 8-5 4 0 8 3 8 8 0 8-8 13-16 19z" fill="#ff7a9c"/>'
 '<path d="M118 280c-6-4-12-8-12-14 0-4 3-6 6-6 2 0 4 1 6 4 2-3 4-4 6-4 3 0 6 2 6 6 0 6-6 10-12 14z" fill="#00c3b3"/>'
 '<path d="M420 300c-5-3-9-6-9-11 0-3 2-5 5-5 2 0 3 1 4 3 1-2 2-3 4-3 3 0 5 2 5 5 0 5-4 8-9 11z" fill="#f2c94c"/></g>')

# 8 IT: ฮู้ดแฮกเกอร์ (หูโผล่ทะลุฮู้ด) + แล็ปท็อปโค้ดเรืองแสง
HOODG = '<defs><linearGradient id="hood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b4a5c"/><stop offset="1" stop-color="#1b2530"/></linearGradient></defs>'
D['it'] = ('ไอที', SH + HOODG +
 f'<path d="{ell(257,214,114,106)}" fill="url(#hood)"/>' + BN +
 garment('<rect x="110" y="290" width="300" height="140" fill="url(#hood)"/><rect x="110" y="290" width="300" height="140" fill="url(#shadeSide)"/>'
   '<path d="M168 366h28M318 366h28" stroke="#0f161d" stroke-width="5"/>' + armlines('#0b1117', .7) +
   '<path d="M214 392Q257 380 300 392V424H214Z" fill="#2c3946" stroke="#0f161d" stroke-width="2"/>') +
 f'<path fill-rule="evenodd" d="{ell(257,214,113,105)}{ell(257,238,87,74)}" fill="url(#hood)"/>'
 f'<path d="{ell(257,238,87,74)}" fill="none" stroke="#0b1117" stroke-width="7" opacity=".35" filter="url(#soft)"/>'
 '<path d="M172 236Q174 166 257 163Q340 166 342 236" stroke="#6b7f94" stroke-width="3" fill="none" opacity=".8"/>'
 '<path d="M231 312v40M283 312v40" stroke="#e9eef2" stroke-width="3.5" stroke-linecap="round"/><rect x="227" y="350" width="8" height="12" rx="2" fill="#9aa5b1"/><rect x="279" y="350" width="8" height="12" rx="2" fill="#9aa5b1"/>'
 '<g filter="url(#ds)"><rect x="194" y="330" width="126" height="80" rx="8" fill="#0d1620" stroke="#5b6670" stroke-width="3"/>'
 '<rect x="194" y="330" width="126" height="80" rx="8" fill="#3dff9a" opacity=".07"/>'
 '<g fill="none" stroke="#3dff9a" stroke-width="3" stroke-linecap="round"><path d="M206 346l8 6-8 6M220 358h14"/><path d="M206 372h36M248 372h22" opacity=".65"/><path d="M206 386h20M232 386h38" opacity=".45"/><path d="M206 398h46" opacity=".3"/></g>'
 '<text x="300" y="352" text-anchor="end" font-family="Courier New, monospace" font-weight="700" font-size="13" fill="#3dff9a">&lt;/&gt;</text>'
 '<path d="M186 410h142l-8 12H194z" fill="url(#metal)"/></g>'
 '<ellipse cx="257" cy="340" rx="70" ry="30" fill="#3dff9a" opacity=".10" filter="url(#glow)"/>'
 + paw(190,390,17,14) + paw(324,390,17,14))

# 9 ซ่อมบำรุง/Safety: หมวกนิรภัย + เสื้อกั๊กสะท้อนแสง + ประแจ + ถุงมือเหลือง
D['maintenance'] = ('ซ่อมบำรุงและความปลอดภัย', SH + BN +
 garment('<defs><linearGradient id="vestO" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffa050"/><stop offset="1" stop-color="#f26a12"/></linearGradient>'
   '<linearGradient id="refl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9c6cf"/></linearGradient></defs>'
   '<path d="M190 296H324V430H190Z" fill="url(#vestO)"/><rect x="110" y="290" width="300" height="140" fill="url(#shadeSide)" opacity=".5"/>'
   '<path d="M236 296L257 334L278 296" fill="none" stroke="#d6550a" stroke-width="3"/><path d="M257 334V430" stroke="#d6550a" stroke-width="3"/>'
   '<rect x="190" y="360" width="134" height="11" fill="url(#refl)"/><rect x="190" y="390" width="134" height="11" fill="url(#refl)"/>'
   '<rect x="206" y="300" width="11" height="60" fill="url(#refl)"/><rect x="297" y="300" width="11" height="60" fill="url(#refl)"/>', clip='vest') +
 '<defs><radialGradient id="hat" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff3a8"/><stop offset=".5" stop-color="#ffd23f"/><stop offset="1" stop-color="#e0a000"/></radialGradient></defs>'
 '<g filter="url(#ds)"><path d="M178 178Q174 104 257 100Q340 104 336 178Z" fill="url(#hat)"/><path d="M245 103Q238 140 240 178H274Q276 140 269 103Z" fill="#f2bf12"/>'
 '<path d="M160 180Q257 160 354 180Q360 192 344 196Q257 182 170 196Q154 192 160 180Z" fill="#f0b400"/>'
 '<circle cx="212" cy="150" r="13" fill="#fff"/>' + FLASK(212,152,.95,'#00a89a') +
 '<ellipse cx="216" cy="122" rx="18" ry="7" fill="#fff" opacity=".5" transform="rotate(-24 216 122)"/></g>'
 '<g filter="url(#ds)" transform="rotate(38 380 320)"><rect x="374" y="300" width="14" height="88" rx="6" fill="url(#metal)"/>'
 '<path d="M366 262a22 22 0 1 0 30 0l-5 16h-20z" fill="url(#metal)" stroke="#5b6670" stroke-width="2"/><circle cx="381" cy="372" r="4" fill="#5b6670"/></g>'
 + glove(176,382,'#fff2a6','#f2b705') + glove(342,376,'#fff2a6','#f2b705'))

# 10 บริหาร: สูทกรมท่า เชิ้ตขาว เนคไทเขียว SB + กระเป๋าเอกสาร
D['exec'] = ('บริหาร', SH +
 '<defs><linearGradient id="leather" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a5f35"/><stop offset="1" stop-color="#5e3418"/></linearGradient>'
 '<linearGradient id="suit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d3f60"/><stop offset="1" stop-color="#15203a"/></linearGradient>'
 '<linearGradient id="tie" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#19d3c2"/><stop offset="1" stop-color="#00968a"/></linearGradient></defs>'
 '<g filter="url(#ds)"><path d="M156 384v-8q0-8 8-8h20q8 0 8 8v8" fill="none" stroke="#4a2810" stroke-width="5"/>'
 '<rect x="122" y="384" width="104" height="58" rx="8" fill="url(#leather)"/><path d="M122 404h104" stroke="#4a2810" stroke-width="2.5"/>'
 '<rect x="166" y="398" width="16" height="12" rx="2" fill="url(#gold)"/><path d="M130 392q20-4 40-3" stroke="#fff" stroke-width="2" opacity=".25" fill="none"/></g>'
 + BN +
 garment('<rect x="110" y="290" width="300" height="140" fill="url(#suit)"/><rect x="110" y="290" width="300" height="140" fill="url(#shadeSide)" opacity=".6"/>'
   '<path d="M228 296L257 396L286 296Z" fill="#fbfdff"/>'
   '<path d="M246 302h22l-4 9h-14z" fill="#00968a"/><path d="M250 311L244 372L257 388L270 372L264 311Z" fill="url(#tie)"/><path d="M252 330l12 12M249 352l14 14" stroke="#0a7f75" stroke-width="2"/>'
   '<path d="M228 296L248 306L236 316ZM286 296L266 306L278 316Z" fill="#fff" stroke="#d4dde4" stroke-width="1.5"/>'
   '<path d="M222 298L257 398L234 340L212 334L226 318Z" fill="#22324f" stroke="#0f1830" stroke-width="2"/><path d="M292 298L257 398L280 340L302 334L288 318Z" fill="#22324f" stroke="#0f1830" stroke-width="2"/>'
   '<path d="M286 344l18-4 2 10-18 4z" fill="#19d3c2"/><circle cx="257" cy="404" r="3.5" fill="url(#gold)"/><circle cx="257" cy="418" r="3.5" fill="url(#gold)"/>'
   '<circle cx="224" cy="330" r="3" fill="url(#gold)"/>'
   '<path d="M168 366h28M318 366h28" stroke="#0f1830" stroke-width="4"/>' + armlines('#0a1226', .8)) +
 paw(174,382,17,14) + paw(338,382,17,14))

open('/tmp/dept/comp.json','w').write(json.dumps({k:[v[0], f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VB}" width="1024" height="1024">{DEFS}{v[1]}</svg>'] for k,v in D.items()}))
print('ok', len(D))
