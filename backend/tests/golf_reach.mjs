// ไล่ระบายสีจากแท่นตี ดูว่าหลุมอยู่ในพื้นที่ที่ไปถึงได้ไหม (วิธีเดียวกับที่ใช้วาดพื้นที่เล่นได้)
export function reachCheck(h) {
  const CELL = 8, R = 12;
  const gw = Math.ceil(h.w / CELL), gh = Math.ceil(h.h / CELL);
  const blocked = new Uint8Array(gw * gh);
  for (const [ax, ay, bx, by] of h.walls || []) {
    const x0=Math.max(0,Math.floor((Math.min(ax,bx)-R)/CELL)), x1=Math.min(gw-1,Math.floor((Math.max(ax,bx)+R)/CELL));
    const y0=Math.max(0,Math.floor((Math.min(ay,by)-R)/CELL)), y1=Math.min(gh-1,Math.floor((Math.max(ay,by)+R)/CELL));
    const ex=bx-ax, ey=by-ay, dd=ex*ex+ey*ey;
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const cx=i*CELL+CELL/2, cy=j*CELL+CELL/2;
      let t=dd>0?((cx-ax)*ex+(cy-ay)*ey)/dd:0; t=t<0?0:t>1?1:t;
      if(Math.hypot(cx-(ax+ex*t), cy-(ay+ey*t))<R) blocked[i+j*gw]=1;
    }
  }
  for (const z of h.zones||[]) if(z.t==='water'){
    const [x,y,w,hh]=z.r;
    for(let j=Math.floor(y/CELL);j<=Math.min(gh-1,Math.floor((y+hh)/CELL));j++)
      for(let i=Math.floor(x/CELL);i<=Math.min(gw-1,Math.floor((x+w)/CELL));i++) blocked[i+j*gw]=1;
  }
  const reach=new Uint8Array(gw*gh);
  const si=Math.floor(h.tee[0]/CELL), sj=Math.floor(h.tee[1]/CELL);
  const q=[si+sj*gw]; reach[q[0]]=1;
  for(let p=0;p<q.length;p++){const c=q[p],i=c%gw,j=(c-i)/gw;
    for(const d of [[-1,0],[1,0],[0,-1],[0,1]]){const ni=i+d[0],nj=j+d[1];
      if(ni<0||nj<0||ni>=gw||nj>=gh) continue;
      const nc=ni+nj*gw; if(!reach[nc]&&!blocked[nc]){reach[nc]=1;q.push(nc);}}}
  const ci=Math.min(gw-1,Math.floor(h.cup[0]/CELL)), cj=Math.min(gh-1,Math.floor(h.cup[1]/CELL));
  const pct = reach.reduce((a,b)=>a+b,0)/(gw*gh)*100;
  return { cupReachable: !!reach[ci+cj*gw], areaPct: pct.toFixed(0) };
}
