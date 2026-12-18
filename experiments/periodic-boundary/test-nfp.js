'use strict';
const assert=require('node:assert/strict'),N=require('./nfp'),G=require('../../nesting-lab/geometry');
const gap=1.00001;
function shape(vertices){
 const p={vertices};p.box=G.bounds(p);return p;
}
const rect=(w,h,x=0,y=0)=>shape([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
const circle=r=>({center:[r,r],radius:r,box:[0,0,2*r,2*r]});
const big=rect(30,25,11,22),small=rect(4,2),u=shape([[0,0],[30,0],[30,30],[20,30],[20,5],[10,5],[10,30],[0,30]]);
const sum=N.pair(big,small,gap);
assert.equal(sum.rings.length,1);
assert(Math.abs(Math.max(...sum.rings[0].map(p=>p[0]))-30-gap-N.PAD)<1e-9);
assert.deepEqual(N.pair(circle(2),circle(3),gap),{center:[-1,-1],radius:5+gap});
function inside(rings,x,y){
 let hit=false;
 for(const r of rings)for(let i=0;i<r.length;i++){
   const [a,b]=r[i],[c,d]=r[(i+1)%r.length];
   if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))hit=!hit;
 }
 return hit;
}
assert(!inside(N.pair(u,small,gap).rings,13,7));
const scaled=p=>p.vertices.map(([x,y])=>({X:x*N.SCALE,Y:y*N.SCALE}));
const rings=N.offset([scaled(big),scaled(rect(10,10,15,25)).reverse(),scaled(rect(9,9,60,0))],gap);
assert.equal(rings.length,3);
assert(!inside(rings,20,30)&&inside(rings,61,2));
let checks=0;
for(const a of [big,u,circle(4)])for(const b of [small,u,circle(2),shape(G.transform(small.vertices,.37,[5,5]))]){
 if(a.radius&&b.radius)continue;
 const {rings}=N.pair(a,b,gap);
 for(let x=-32.234;x<35;x+=2.3)for(let y=-32.143;y<35;y+=2.1){
   const dx=x+a.box[0]-b.box[0],dy=y+a.box[1]-b.box[1];
   const moved=b.radius?{radius:b.radius,center:[b.radius+dx,b.radius+dy]}:
     {vertices:b.vertices.map(([i,j])=>[i+dx,j+dy])};
   const d=G.distance(a,moved);
   if(Math.abs(d-gap)<2*N.ARC)continue;
   assert.equal(inside(rings,x,y),d<gap,JSON.stringify({a,b,x,y,d}));checks++;
 }
}
console.log('PASS filled Minkowski sum, holes, components, circle anchors and',checks,'distance checks');
const {solve,allocation}=require('./solver');
assert.deepEqual(allocation({mode:'nfp',candidates:256,nfpFraction:.5}),[128,128]);
assert.deepEqual(allocation({mode:'nfp-global',candidates:80,nfpFraction:.25}),[60,20]);
assert.deepEqual(allocation({mode:'baseline',candidates:256}),[256,0]);
const contacts=[];
N.intersect({x:0,y:0,r:5},{x:6,y:0,r:5},(x,y)=>contacts.push([x,y]));
assert.deepEqual(contacts,[[3,4],[3,-4]]);
N.intersect({x:0,y:0,u:5,v:0},{x:2,y:-1,u:0,v:5},(x,y)=>contacts.push([x,y]));
assert.deepEqual(contacts.at(-1),[2,0]);
const i=require('../../nesting-lab/datasets/03-u-pockets.input.json');
const result=solve(i,{mode:'nfp-global'});
const {profile}=result.metrics;
for(const s of [profile.greedy,profile.nfp]){
 assert(s.generated>=s.unique&&s.unique>=s.evaluated&&s.evaluated>=s.valid&&s.valid>=s.selected&&s.selected>0);
}
assert(profile.geometry.hits>0&&profile.geometry.misses>0);
assert(G.validate(i,result.output).valid);
assert.throws(()=>solve(i,{mode:'nfp',candidates:1}));
assert.throws(()=>solve(i,{mode:'nfp',nfpFraction:0}));
const tight={L:21,W:10,pieces:[{id:'r',quantity:2,vertices:rect(10,10).vertices}]};
const exact={placements:[0,11].map(x=>({piece_id:'r',set_id:1,vertices:rect(10,10,x).vertices}))};
assert(G.validate(tight,exact).valid);
assert.equal(solve(tight,{mode:'nfp-global'}).output.placements.length,0);
assert.equal(solve({...tight,L:22},{mode:'nfp-global'}).output.placements.length,2);
console.log('PASS candidate allocations, intersections, cache, profile and conservative gap');
// A neck narrower than the moving square plus two gaps closes into a hole.
const keyhole=shape([[0,0],[40,0],[40,40],[22,40],[22,30],[30,30],[30,10],[10,10],[10,30],[18,30],[18,40],[0,40]]);
const lock=N.pair(keyhole,rect(5,5),gap);
assert.equal(lock.rings.length,2);
assert(!inside(lock.rings,16,16));
assert(inside(lock.rings,17.5,33));
const narrow=shape([[0,0],[20,0],[20,20],[12,20],[12,3],[8,3],[8,20],[0,20]]);
assert(!inside(N.pair(narrow,rect(1.99,3),gap).rings,9.005,5));
assert(inside(N.pair(narrow,rect(2,3),gap).rings,9,5));
assert.throws(()=>N.pair(rect(2e6,1),small,gap),/coordinate range/);
const short=shape([[0,0],[0.000001,0],[5,0],[5,8],[0,8]]);
const before=JSON.stringify(short);
assert(N.pair(short,small,gap).rings.length);
assert.equal(JSON.stringify(short),before);
console.log('PASS narrow pockets, enclosed feasible hole, integer range and original short edges');
