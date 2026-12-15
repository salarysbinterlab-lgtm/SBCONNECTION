import { HOLES } from './golf_testholes.mjs';
import { grid, sim } from '../../frontend/js/views/golf_sim.js';
import { writeFileSync } from 'fs';
// เพิ่มหลุมหนาแน่น (กรณีแย่สุด) เข้าไปในชุดทดสอบด้วย
const walls=[[0,0,900,0],[900,0,900,1500],[900,1500,0,1500],[0,1500,0,0]];
for(let r=0;r<10;r++){const y=140+r*130; if(r%2===0) walls.push([0,y,620,y],[760,y,900,y]); else walls.push([140,y,900,y],[0,y,60,y]);}
const dense={n:'หนาแน่น',w:900,h:1500,par:6,tee:[450,1420],cup:[450,70],walls,
  zones:[{t:'sand',r:[300,700,200,100]},{t:'ice',r:[0,1000,900,120]}],bumps:[[450,900,30]]};
const ALL=[...HOLES, dense];
const grids=ALL.map(grid);
const cases=[];
const DIRS=[[0,-1],[0.2,-1],[-0.2,-1],[0.35,-1],[-0.35,-1],[0.6,-1],[-0.6,-1],[1,-0.4],[-1,-0.4],
            [0.7,-0.7],[-0.7,-0.7],[1,0.2],[-1,0.2],[0,1],[1,0],[-1,0]];
const MAGS=[25,60,95,130,165,200,240,300];
for(let hi=0;hi<ALL.length;hi++){
  const g=grids[hi];
  for(const [ux,uy] of DIRS) for(const m of MAGS)
    cases.push({hi,x:g.tee[0],y:g.tee[1],dx:ux*m,dy:uy*m});
  // ยิงตรงเข้าหลุมหลายแรง ให้ได้เคสลงหลุมเยอะ ๆ
  const vx=g.cup[0]-g.tee[0], vy=g.cup[1]-g.tee[1], L=Math.hypot(vx,vy);
  for(const m of [90,110,130,150,170,190,210,230,250]) cases.push({hi,x:g.tee[0],y:g.tee[1],dx:vx/L*m,dy:vy/L*m});
  // ตีต่อจากกลางสนาม
  for(const m of [70,140,210]) for(const [ux,uy] of [[0,-1],[0.5,-0.9],[-0.5,-0.9]])
    cases.push({hi,x:g.cup[0],y:(g.cup[1]+g.tee[1])/2,dx:ux*m,dy:uy*m});
}
writeFileSync('./grids.json',JSON.stringify(grids));
writeFileSync('./cases.json',JSON.stringify(cases));
writeFileSync('./g.tsv',grids.map((h,i)=>i+'\t'+JSON.stringify(h)).join('\n')+'\n');
writeFileSync('./c.tsv',cases.map((o,i)=>[i,o.hi,o.x,o.y,o.dx,o.dy].join('\t')).join('\n')+'\n');
console.log('cases='+cases.length+' holes='+ALL.length);
