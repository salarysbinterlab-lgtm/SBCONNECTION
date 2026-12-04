# ตัดน้องกระต่ายออกจาก logo/sticker-bunny-wave-hello.png (GrabCut) → bunny512.png (ภาพจัดตำแหน่งเดิม 512x512) · เปลี่ยน path ตามเครื่อง
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
src="/mnt/user-data/uploads/Appsbinterlab/NEW APP/logo/sticker-bunny-wave-hello.png"
S=2
pil=Image.open(src).convert('RGBA').resize((512*S,512*S),Image.LANCZOS)
im=np.array(pil).astype(float); rgb=im[...,:3]; A=im[...,3]
d_in=np.sqrt(((rgb-[241,249,249])**2).sum(-1))
mn=rgb.min(-1); mx=rgb.max(-1)
mask=np.full(A.shape,cv2.GC_PR_FGD,np.uint8)
mask[A<200]=cv2.GC_BGD
mask[d_in<5]=cv2.GC_BGD
teal=(rgb[...,1]-rgb[...,0]>25)&(rgb[...,2]-rgb[...,0]>20)
yy,xx=np.mgrid[:512*S,:512*S]
# bandana is teal too: protect central region
central=(xx>170*S)&(xx<340*S)&(yy>290*S)&(yy<360*S)
mask[teal&~central]=cv2.GC_BGD
purewhite=(mn>=252)
mask[purewhite]=cv2.GC_PR_BGD
# sure fg: face/body core
mask[(xx>190*S)&(xx<320*S)&(yy>170*S)&(yy<420*S)]=cv2.GC_FGD
mask[(xx>170*S)&(xx<200*S)&(yy>90*S)&(yy<150*S)]=cv2.GC_FGD
mask[(xx>300*S)&(xx<330*S)&(yy>90*S)&(yy<150*S)]=cv2.GC_FGD
# sparkles/heart: everything outside bunny box bg
mask[(xx<130*S)|(xx>370*S)|(yy<50*S)|(yy>445*S)]=cv2.GC_BGD
img=np.ascontiguousarray(rgb[...,::-1].astype(np.uint8))
bgm=np.zeros((1,65)); fgm=np.zeros((1,65))
cv2.grabCut(img,mask,None,bgm,fgm,8,cv2.GC_INIT_WITH_MASK)
fg=((mask==cv2.GC_FGD)|(mask==cv2.GC_PR_FGD)).astype(np.uint8)
lab,n=ndimage.label(fg); fg=(lab==lab[330*S,256*S])
fg=ndimage.binary_fill_holes(fg)
a=cv2.GaussianBlur(fg.astype(np.float32),(0,0),1.2*S)
a=np.clip((a-0.15)/0.7,0,1)
# decontaminate: pull edge colours toward nearby fur colour
out=np.dstack([rgb,a*255]).astype(np.uint8)
o=Image.fromarray(out).resize((512,512),Image.LANCZOS); o=o.crop(o.getbbox())
o.save('/tmp/dept/cut/bunny.png'); print(o.size)
prev=Image.new('RGBA',(o.width*3+40,o.height+20),(255,255,255,255))
for i,col in enumerate([(20,30,40),(255,120,200),(0,195,179)]):
  c=Image.new('RGBA',o.size,col+(255,)); c.alpha_composite(o); prev.paste(c,(i*(o.width+20),10))
prev.save('/tmp/dept/cut/prev.png')
full=Image.fromarray(out).resize((512,512),Image.LANCZOS); full.save('/tmp/dept/cut/bunny512.png')
from PIL import ImageDraw
g=Image.new('RGBA',(512,512),(40,50,60,255)); g.alpha_composite(full); dr=ImageDraw.Draw(g)
for v in range(0,512,20):
  c=(255,80,80,255) if v%100==0 else (255,255,0,90)
  dr.line([(v,0),(v,511)],fill=c); dr.line([(0,v),(511,v)],fill=c)
g=g.crop((120,40,400,460)).resize((560,840)); g.save('/tmp/dept/cut/grid.png')
