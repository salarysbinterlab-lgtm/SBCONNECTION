# วิธีทำ: python cut_mascot.py → python compose.py → python render.py (ต้องมี playwright + chrome) → ได้ r-<กลุ่ม>.png แล้วย่อเป็น WebP 384px
import asyncio, json, sys
from playwright.async_api import async_playwright
D=json.load(open('/tmp/dept/comp.json'))
only=sys.argv[1:] or list(D)
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        p=await b.new_page(viewport={'width':1024,'height':1024})
        for k in only:
            await p.set_content(f'<html><body style="margin:0;background:transparent">{D[k][1]}</body></html>'); await p.wait_for_timeout(300)
            await p.screenshot(path=f'/tmp/dept/r-{k}.png', omit_background=True)
        await b.close()
asyncio.run(main())
from PIL import Image
names=list(D); W=300
out=Image.new('RGBA',(W*5,W*2),(234,242,245,255))
for i,k in enumerate(names):
    im=Image.open(f'/tmp/dept/r-{k}.png').resize((W,W),Image.LANCZOS); out.alpha_composite(im,((i%5)*W,(i//5)*W))
out.save('/tmp/dept/sheet2.png')
