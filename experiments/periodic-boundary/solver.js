// Shared solver factory: Node CLI and a browser Web Worker use the same code.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../../nesting-lab/geometry'),require('node:perf_hooks').performance,require('./nfp'));
  else root.NestingSolverFactory=factory;
})(globalThis,function(G,performance,N){
'use strict';
const CLEARANCE = 1.00001;
const TOL = 1e-9;
const pieceArea = p => p.radius ? Math.PI * p.radius ** 2 : G.area(p.vertices);
const box = s => s.box || G.bounds(s);

function moved(s, x, y, set_id = s.set_id) {
  const [a,b,c,d] = box(s);
  return {
    piece_id: s.piece_id, angle:s.angle, set_id,
    ...(s.center ? {center: [s.center[0]+x,s.center[1]+y],radius:s.radius}
      : {vertices:s.vertices.map(([u,v])=>[u+x,v+y])}),
    box:[a+x,b+y,c+x,d+y],
  };
}
function orientations(p, step) {
  if (p.radius) return [{piece_id:p.id,center:[p.radius,p.radius],radius:p.radius,box:[0,0,2*p.radius,2*p.radius]}];
  const out = [];
  for(let deg=0;deg<360;deg+=step) {
    const s={piece_id:p.id,angle:deg,vertices:G.transform(p.vertices,deg*Math.PI/180,[0,0])};
    const [x,y]=G.bounds(s);
    out.push(moved(s,-x,-y));
  }
  return out;
}
function separation(a,b) {
  return Math.hypot(Math.max(0,a[0]-b[2],b[0]-a[2]),Math.max(0,a[1]-b[3],b[1]-a[3]));
}
// Broad phase: index actual piece AABBs, never approximate collision geometry.
class SpatialIndex {
  constructor(size, initial=[]) {
    this.size=Math.max(1,size); this.map=new Map(); this.items=[];
    for(const s of initial) this.add(s);
  }
  *keys(b,pad=0) {
    for(let x=Math.floor((b[0]-pad)/this.size);x<=Math.floor((b[2]+pad)/this.size);x++)
      for(let y=Math.floor((b[1]-pad)/this.size);y<=Math.floor((b[3]+pad)/this.size);y++) yield x+','+y;
  }
  add(s) {
    this.items.push(s);
    for(const k of this.keys(box(s))) {
      if(!this.map.has(k)) this.map.set(k,[]);
      this.map.get(k).push(s);
    }
  }
  pop() {
    const s=this.items.pop();
    for(const k of this.keys(box(s))) {
      const a=this.map.get(k); a.pop(); if(!a.length)this.map.delete(k);
    }
  }
  fits(s,profile) {
    const seen=new Set();
    for(const k of this.keys(box(s),CLEARANCE)) for(const p of this.map.get(k)||[]) {
      if(seen.has(p))continue; seen.add(p);
      if(separation(box(s),box(p))<CLEARANCE-TOL){
        profile.collisionChecks++;
        if(G.distance(s,p)<CLEARANCE-TOL)return false;
      }
    }
    return true;
  }
}
function bboxAll(items) {
  return items.reduce((b,s)=>[Math.min(b[0],box(s)[0]),Math.min(b[1],box(s)[1]),Math.max(b[2],box(s)[2]),Math.max(b[3],box(s)[3])],[0,0,0,0]);
}

// Greedy anchors and optional NFP candidates share scoring and validation.
// Region is a conservative L outside a rectangular locked core.
function allocation(options){
  const total=options.candidates;
  const nfp=options.mode.startsWith('nfp')?
    Math.max(1,Math.min(total-1,Math.round(total*options.nfpFraction))):0;
  return [total-nfp,nfp];
}
function placeOne(type, index, L, W, core, deadline, compact, options, keep=1) {
  const items=index.items, extent=bboxAll(items);
  const anchors=items.length<=80?items:items.slice(0,16).concat(items.slice(-64));
  const [rx,ry]=core;
  let best=null,bestScore=Infinity,winner=null;
  const top=[];
  const profile=options.profile;
  for(const shape of type.orientations) {
    if(performance.now()>=deadline)break;
    const w=shape.box[2],h=shape.box[3];
    if(w>L+TOL||h>W+TOL)continue;
    const started=performance.now();
    let source=profile.greedy,candidates=new Map();
    function add(x,y) {
      source.generated++;
      if(x< -TOL||y< -TOL||x+w>L+TOL||y+h>W+TOL)return;
      x=Math.max(0,Math.min(x,L-w)); y=Math.max(0,Math.min(y,W-h));
      if(x<rx-TOL&&y<ry-TOL)return;
      const key=x.toFixed(7)+','+y.toFixed(7);
      const X=Math.max(extent[2],x+w),Y=Math.max(extent[3],y+h);
      const areaScore=X*Y+1e-6*(X+Y)+1e-9*(y*L+x);
      const repeat=compact&&options.cellScore==='repeat'?
        Math.floor((options.sheetL+CLEARANCE)/(X+CLEARANCE))*Math.floor((options.sheetW+CLEARANCE)/(Y+CLEARANCE)):0;
      const score=compact?areaScore-(options.cellScore==='repeat'?repeat*(options.sheetL*options.sheetW+1):0):y*(L+1)+x;
      if(score<bestScore){
        if(!candidates.has(key))source.unique++;
        candidates.set(key,{x,y,score,key});
      }
    }
    for(const x of [0,rx,L-w])for(const y of [0,ry,W-h])add(x,y);
    for(const p of anchors) {
      if(performance.now()>=deadline)break;
      const [a,b,c,d]=box(p);
      for(const x of [a,c+CLEARANCE,a-w-CLEARANCE,c-w])
        for(const y of [b,d+ CLEARANCE,b-h-CLEARANCE,d-h,0,ry])add(x,y);
      for(const x of [0,rx,L-w])for(const y of [b,d+CLEARANCE])add(x,y);
      // Candidate inside a concavity: align a bounding corner near a polygon vertex.
      if(p.vertices)for(let i=0;i<p.vertices.length;i+=Math.max(1,Math.ceil(p.vertices.length/16))) {
        const [x,y]=p.vertices[i];
        for(const dx of [CLEARANCE,-w-CLEARANCE])for(const dy of [CLEARANCE,-h-CLEARANCE])add(x+dx,y+dy);
      }
    }
    // Sparse lattice fallback, bounded even with very small parts.
    const dx=Math.max(w/2,L/24,0.5),dy=Math.max(h/2,W/12,0.5);
    for(let y=0;y<=W-h+TOL;y+=dy)for(let x=0;x<=L-w+TOL;x+=dx)add(x,y);
    const greedy=profile.greedy,nfp=profile.nfp;
    greedy.generationMs+=performance.now()-started;
    const original=candidates;
    if(options.mode.startsWith('nfp')){
      const t=performance.now();
      source=nfp;candidates=new Map();
      // Leave evaluation time even when a cache miss is expensive.
      const generationEnd=t+Math.max(0,deadline-t)*.5;
      N.candidates(anchors,shape,L-w,W-h,core,add,options.cache,options.candidates,
        ()=>performance.now()>=generationEnd,profile.geometry);
      nfp.generationMs+=performance.now()-t;
    }
    const extra=source===nfp?candidates:new Map();
    for(const key of extra.keys())if(original.has(key))profile.shared++;
    const queues=[original,extra].map(map=>[...map.values()].sort((a,b)=>a.score-b.score));
    const budgets=profile.allocation,cursor=[0,0],seen=new Set();
    // Sorted queues: after the first fit, no later entry from that source can win.
    function evaluate(i,count){
      const stats=i?nfp:greedy,t=performance.now(),q=queues[i];
      while(count>0&&cursor[i]<q.length&&performance.now()<deadline){
        const pos=q[cursor[i]++];
        if(pos.score>=bestScore){cursor[i]=q.length;break;}
        if(seen.has(pos.key))continue;
        seen.add(pos.key);count--;stats.evaluated++;
        const s=moved(shape,pos.x,pos.y);
        if(index.fits(s,profile)){
          stats.valid++;
          if(keep===1){
            best=s;bestScore=pos.score;winner=stats;cursor[i]=q.length;break;
          }
          top.push({piece:s,score:pos.score,source:stats});
          top.sort((a,b)=>a.score-b.score);
          if(top.length>keep)top.pop();
          if(top.length===keep)bestScore=top[top.length-1].score;
        }
      }
      stats.evaluationMs+=performance.now()-t;
      return count;
    }
    const left=evaluate(0,budgets[0]);
    const spare=evaluate(1,budgets[1]+left);
    if(spare&&cursor[0]<queues[0].length)evaluate(0,spare);
  }
  if(keep>1){
    for(const choice of top)choice.source.selected++;
    return top;
  }
  if(winner)winner.selected++;
  return best;

}
function appendSet(types,index,id,L,W,core,deadline,compact,options,onFailure) {
  const start=index.items.length;
  for(const type of types) {
    if(performance.now()>=deadline){if(onFailure)onFailure(type.id,'deadline');break;}
    const p=placeOne(type,index,L,W,core,deadline,compact,options);
    if(!p){if(onFailure)onFailure(type.id,'no_candidate');break;}
    p.set_id=id;index.add(p);
  }
  if(index.items.length===start+types.length)return true;
  while(index.items.length>start)index.pop();
  return false;
}
// Bounded breadth-first search for exactly one complete periodic cell.
function beamCell(types,cellSize,width,W,deadline,options){
  const K=options.beamWidth,stats={expanded:0,children:0,pruned:0,duplicates:0,deadEnds:0,maxFrontier:1,depth:0};
  let states=[{items:[],score:0,repetitions:0}];
  const key=items=>JSON.stringify(items.map(s=>[s.piece_id,s.angle??0,
    ...s.box.slice(0,2).map(x=>x.toFixed(7))]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
  for(let depth=0;depth<types.length;depth++){
    const type=types[depth],next=[],seen=new Set();
    for(const state of states){
      if(performance.now()>=deadline)break;
      stats.expanded++;
      const index=new SpatialIndex(cellSize,state.items);
      const fits=placeOne(type,index,width,W,[0,0],deadline,true,options,K);
      const choices=K===1?(fits?[{piece:fits,score:0}]:[]):fits;
      if(!choices.length)stats.deadEnds++;
      for(const choice of choices){
        const piece={...choice.piece,set_id:1},items=state.items.concat(piece),id=key(items);
        if(seen.has(id)){stats.duplicates++;continue;}
        seen.add(id);stats.children++;
        const [,,x,y]=bboxAll(items);
        const repetitions=Math.floor((options.sheetL+CLEARANCE)/(x+CLEARANCE))*
          Math.floor((options.sheetW+CLEARANCE)/(y+CLEARANCE));
        next.push({items,score:choice.score,repetitions});
      }
    }
    if(!next.length)return {items:null,stats,failure:{piece:type.id,reason:performance.now()>=deadline?'deadline':'no_candidate'}};
    const last=depth===types.length-1;
    next.sort((a,b)=>(last?b.repetitions-a.repetitions:0)||a.score-b.score);
    stats.pruned+=Math.max(0,next.length-K);
    states=next.slice(0,K);
    stats.depth=depth+1;stats.maxFrontier=Math.max(stats.maxFrontier,states.length);
  }
  return {items:states[0].items,stats,failure:null};
}
// Pair templates are two real pieces, not a filled bounding rectangle. A is
// anchored at zero during NFP construction; negative offsets of B are allowed.
// Normalize both together, then independently check the actual clearance.
function pairTemplates(types,L,W,deadline,options){
  const stats={orientationPairs:0,generated:0,checked:0,valid:0,templates:0,truncated:false};
  const unique=[...new Map(types.map(t=>[t.id,t])).values()];
  const counts=new Map();
  for(const t of types)counts.set(t.id,(counts.get(t.id)||0)+1);
  const pairs=[];
  for(let i=0;i<unique.length;i++)for(let j=i;j<unique.length;j++){
    const a=unique[i],b=unique[j];
    if(i===j&&counts.get(a.id)<2)continue;
    pairs.push([a,b]);
  }
  pairs.sort((a,b)=>b[0].area+b[1].area-a[0].area-a[1].area);
  const templates=[],seen=new Set();
  const setArea=types.reduce((s,t)=>s+t.area,0);
  outer:for(const [a,b] of pairs.slice(0,12)){
    for(const A of a.orientations)for(const B of b.orientations){
      if(performance.now()>=deadline||stats.orientationPairs>=256){stats.truncated=true;break outer;}
      if(a===b&&(A.angle??0)>(B.angle??0))continue;
      stats.orientationPairs++;
      const n=options.cache(A,B),candidates=new Map(),aw=A.box[2],ah=A.box[3],bw=B.box[2],bh=B.box[3];
      function add(x,y){
        stats.generated++;
        const w=Math.max(aw,x+bw)-Math.min(0,x),h=Math.max(ah,y+bh)-Math.min(0,y);
        if(w>L+TOL||h>W+TOL)return;
        const area=w*h,base=aw*ah+bw*bh;
        // Only seek interlocking pairs: combined envelope must beat the
        // sum of the individual bounding-box areas.
        if(area>=base-TOL)return;
        const gain=(base-area)/base,coverage=(a.area+b.area)/setArea;
        const score=gain*(.5+.5*coverage);
        candidates.set(x.toFixed(7)+','+y.toFixed(7),{x,y,w,h,score});
      }
      if(n?.rings)for(const ring of n.rings){
        for(let i=0;i<ring.length;i++){
          if(!(i%128)&&performance.now()>=deadline){stats.truncated=true;break outer;}
          const [x,y]=ring[i],[u,v]=ring[(i+1)%ring.length];
          add(x,y);
          // Envelope minima can lie at edge crossings with aligned AABBs.
          for(const k of [0,aw-bw])if((k-x)*(k-u)<0)add(k,y+(v-y)*(k-x)/(u-x));
          for(const k of [0,ah-bh])if((k-y)*(k-v)<0)add(x+(u-x)*(k-y)/(v-y),k);
        }
      }else if(n?.radius){
        for(let i=0;i<64;i++){
          const t=i*Math.PI/32;
          add(n.center[0]+n.radius*Math.cos(t),n.center[1]+n.radius*Math.sin(t));
        }
      }
      let accepted=0;
      for(const c of [...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,48)){
        if(performance.now()>=deadline){stats.truncated=true;break outer;}
        stats.checked++;options.profile.collisionChecks++;
        const x=-Math.min(0,c.x),y=-Math.min(0,c.y),first=moved(A,x,y,1),second=moved(B,x+c.x,y+c.y,1);
        if(G.distance(first,second)<CLEARANCE-TOL)continue;
        stats.valid++;
        const key=JSON.stringify([first,second].map(p=>[p.piece_id,p.angle??0,...p.box.slice(0,2).map(v=>v.toFixed(7))]));
        if(seen.has(key))continue;
        seen.add(key);templates.push({...c,items:[first,second],ids:[a.id,b.id]});
        if(++accepted>=2)break;
      }
    }
  }
  templates.sort((a,b)=>b.score-a.score);
  stats.templates=templates.length;
  return {templates,stats};
}
// Insert a second rigid pair into an existing partial cell. Each member
// contributes feasible anchor candidates; both members must fit at the same
// translation. This retains internal concavities and avoids fake polygons.
function appendPairGroups(types,templates,index,L,W,deadline,options){
  const remaining=types.slice();
  let groups=0;
  while(remaining.length&&performance.now()<deadline){
    const first=remaining[0],counts=new Map();
    for(const t of remaining)counts.set(t.id,(counts.get(t.id)||0)+1);
    const seen=new Set();let best=null,bestScore=Infinity,attempts=0;
    for(const t of templates){
      if(performance.now()>=deadline||attempts>=4)break;
      if(!t.ids.includes(first.id)||t.w>L+TOL||t.h>W+TOL)continue;
      if(!counts.get(t.ids[0])||!counts.get(t.ids[1])||
        t.ids[0]===t.ids[1]&&counts.get(t.ids[0])<2)continue;
      const key=JSON.stringify([t.ids,t.items.map(p=>p.angle??0)]);
      if(seen.has(key))continue;
      seen.add(key);attempts++;
      for(const member of t.items){
        if(performance.now()>=deadline)break;
        const oriented=moved(member,-member.box[0],-member.box[1]);
        const choices=placeOne({orientations:[oriented]},index,L,W,[0,0],deadline,true,options,4);
        for(const choice of choices){
          const dx=choice.piece.box[0]-member.box[0],dy=choice.piece.box[1]-member.box[1];
          if(dx< -TOL||dy< -TOL||dx+t.w>L+TOL||dy+t.h>W+TOL)continue;
          const items=t.items.map(p=>moved(p,Math.max(0,dx),Math.max(0,dy),1));
          if(!items.every(p=>index.fits(p,options.profile)))continue;
          const [,,X,Y]=bboxAll(index.items.concat(items)),score=X*Y+1e-6*(X+Y);
          if(score<bestScore){best={items,ids:t.ids};bestScore=score;}
        }
      }
    }
    if(best){
      groups++;
      for(const p of best.items)index.add(p);
      for(const id of best.ids)remaining.splice(remaining.findIndex(t=>t.id===id),1);
    }else{
      const p=placeOne(first,index,L,W,[0,0],deadline,true,options);
      if(!p)return {complete:false,groups};
      p.set_id=1;index.add(p);remaining.shift();
    }
  }
  return {complete:remaining.length===0,groups};
}
function pairCell(types,templates,cellSize,width,W,deadline,options){
  // Diversify across type-pairs and orientations. A seed consumes exactly
  // two required instances; the old Greedy+NFP fills the rest of that set.
  const eligible=templates.filter(t=>t.w<=width+TOL&&t.h<=W+TOL);
  const seeds=[],keys=new Set();
  for(const t of eligible){
    const key=JSON.stringify([t.ids,t.items.map(s=>s.angle??0)]);
    if(keys.has(key))continue;
    keys.add(key);seeds.push(t);
    if(seeds.length===4)break;
  }
  let best=null,bestN=-1,bestArea=Infinity,attempted=0,completed=0,winner=null,groups=0;
  for(const seed of seeds){
    if(performance.now()>=deadline)break;
    attempted++;
    const remaining=types.slice();
    for(const id of seed.ids)remaining.splice(remaining.findIndex(t=>t.id===id),1);
    const index=new SpatialIndex(cellSize,seed.items);
    const t=performance.now(),end=t+(deadline-t)/(seeds.length-attempted+1);
    // Some layouts regress under NFP scoring. Evaluate both contact
    // generators when completing the rigid seed, without changing Phase 2.
    const fill=attempted===2||attempted===3?Object.assign(Object.create(options),{mode:'baseline'}):options;
    const grouped=attempted%2===1?appendPairGroups(remaining,eligible,index,width,W,end,fill):null;
    if(grouped?!grouped.complete:!appendSet(remaining,index,1,width,W,[0,0],end,true,fill))continue;
    completed++;
    const [,,w,h]=bboxAll(index.items),n=Math.floor((options.sheetL+CLEARANCE)/(w+CLEARANCE))*
      Math.floor((options.sheetW+CLEARANCE)/(h+CLEARANCE));
    if(n>bestN||n===bestN&&w*h<bestArea){best=index.items;bestN=n;bestArea=w*h;winner=seed.ids;groups=1+(grouped?.groups||0);}
  }
  return {items:best,stats:{eligible:eligible.length,attempted,completed,winner,groups},failure:best?null:{reason:'no_pair_cell'}};
}
function clipPolygon(v,axis,limit,less) {
  if(!v.length)return [];
  const res=[],inside=p=>less?p[axis]<=limit:p[axis]>=limit;
  for(let i=0;i<v.length;i++){
    const a=v[i],b=v[(i+1)%v.length],ai=inside(a),bi=inside(b);
    if(ai)res.push(a);
    if(ai!==bi) {
      const t=(limit-a[axis])/(b[axis]-a[axis]);
      res.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
    }
  }
  return res;
}
// Exact circular segment integration (up to floating point), rectangle is [0,X]x[0,Y].
function circleInRectangle(s,X,Y) {
  const [cx,cy]=s.center,r=s.radius;
  const lo=Math.max(-r,-cx),hi=Math.min(r,X-cx);
  if(lo>=hi)return 0;
  const low=-cy,high=Y-cy;
  const cuts=[lo,hi];
  for(const z of [low,high]) if(Math.abs(z)<r) {
    const a=Math.sqrt(r*r-z*z);
    for(const x of [-a,a])if(x>lo&&x<hi)cuts.push(x);
  }
  cuts.sort((a,b)=>a-b);
  function primitive(x){return (x*Math.sqrt(Math.max(0,r*r-x*x))+r*r*Math.asin(Math.max(-1,Math.min(1,x/r))))/2;}
  let area=0;
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i],m=(a+b)/2,h=Math.sqrt(Math.max(0,r*r-m*m));
    const t=Math.min(high,h),u=Math.max(low,-h);
    if(t<=u)continue;
    const integ=primitive(b)-primitive(a);
    area+=(high<h?high*(b-a):integ)-(low> -h?low*(b-a):-integ);
  }
  return Math.max(0,Math.min(Math.PI*r*r,area));
}
function insideArea(s,X,Y) {
  const [x,y,a,b]=box(s);
  if(x>=X||y>=Y||a<=0||b<=0)return 0;
  if(x>=0&&y>=0&&a<=X&&b<=Y)return pieceArea(s);
  if(s.center)return circleInRectangle(s,X,Y);
  let v=s.vertices;
  for(const [axis,limit,less] of [[0,0,false],[1,0,false],[0,X,true],[1,Y,true]])v=clipPolygon(v,axis,limit,less);
  return v.length>=3?Math.abs(G.area(v)):0;
}
function output(items) {
  return {placements:items.map(p=>({piece_id:p.piece_id,set_id:p.set_id,...(p.center?{center:p.center}:{vertices:p.vertices})}))};
}
function prepare(input, userOptions={}) {
  input=G.normalizeInput(input);
  const report=G.validate(input,{placements:[]});
  if(!report.valid)throw Error(report.errors.map(e=>e.message).join('; '));
  const options={mode:'baseline',globalFraction:0.2,nfpFraction:0.5,beamWidth:['nfp-portfolio-beam','nfp-portfolio-pair'].includes(userOptions.mode)?8:4,timeMs:5000,angleStep:90,maxLayers:2,maxReleaseFraction:0.5,candidates:256,maxPieces:20000,roiPatience:0,minRoi:0,...userOptions};
  if(!['baseline','baseline-global','nfp','nfp-global','nfp-portfolio','nfp-beam','nfp-portfolio-beam','nfp-pair','nfp-portfolio-pair'].includes(options.mode)||
    ![options.globalFraction,options.nfpFraction].every(f=>Number.isFinite(f)&&f>0&&f<1)||
    !Number.isInteger(options.beamWidth)||options.beamWidth<1||options.beamWidth>8||
    !Number.isFinite(options.timeMs)||options.timeMs<1||options.timeMs>120000 ||
    !Number.isInteger(options.angleStep)||options.angleStep<1||options.angleStep>360||
    !Number.isInteger(options.maxLayers)||options.maxLayers<0||options.maxLayers>100||
    !Number.isFinite(options.maxReleaseFraction)||options.maxReleaseFraction<0||options.maxReleaseFraction>1||
    !Number.isInteger(options.candidates)||options.candidates<(options.mode.startsWith('nfp')?2:1)||
    !Number.isInteger(options.maxPieces)||options.maxPieces<40||
    !Number.isInteger(options.roiPatience)||options.roiPatience<0||
    !Number.isFinite(options.minRoi)||options.minRoi<0)throw Error('Invalid solver options');
  const empty={output:{placements:[]},phase1Output:{placements:[]},metrics:{
    options,areaSet:report.areaSet,areaUpperBound:report.upperBound,
    phase1:{sets:0,trials:0,rectangle:[0,0],S:0,timeMs:0,cell:null},
    phase2:{iterations:[],gain:0,stopReason:'time_budget'},
    final:{sets:0,waste:report.waste,utilization:0,valid:true,timeMs:0}}};
  return {input,options,empty};
}
function solveCore(raw,userOptions={},publish,elapsed=0,experiment={}){
  const start=performance.now()-elapsed;
  const {input,options}=prepare(raw,userOptions);
  const counters=()=>({generated:0,unique:0,evaluated:0,valid:0,selected:0,generationMs:0,evaluationMs:0});
  const profile={allocation:allocation(options),greedy:counters(),nfp:counters(),shared:0,collisionChecks:0,
    geometry:{hits:0,misses:0,computeMs:0,failures:{},fallbacks:0,evictions:0,truncated:0}};
  Object.defineProperties(options,{
    profile:{value:profile},
    cellScore:{value:experiment.score||'area'},
    sheetL:{value:input.L},sheetW:{value:input.W},
    cache:{value:options.mode.startsWith('nfp')?N.createCache(CLEARANCE,profile.geometry,performance):null}
  });
  const globalEnabled=options.mode.endsWith('-global');
  // Leave 5% for validation, serialization and the supervising thread.
  const searchMs=options.timeMs*.95,searchEnd=start+searchMs;
  const deadline=searchEnd-(globalEnabled?options.globalFraction*searchMs:0);
  const phase1Deadline=Math.min(deadline,start+searchMs*.4);
  const {L,W}=input;
  const types=input.pieces.flatMap(p=>Array(p.quantity).fill({id:p.id,area:pieceArea(p),orientations:orientations(p,options.angleStep)}))
    .sort((a,b)=>b.area-a.area);
  const cellTypes=experiment.order==='span'?types.slice().sort((a,b)=>{
    const span=t=>Math.max(t.orientations[0].box[2],t.orientations[0].box[3]);
    return span(b)-span(a)||b.area-a.area;
  }):types;
  const A=types.reduce((s,p)=>s+p.area,0), upper=Math.floor(L*W/A);
  const cap=Math.min(upper,Math.floor(options.maxPieces/types.length));
  const cellSize=Math.max(1,Math.sqrt(A/types.length),Math.max(L,W)/256);
  let pattern=null;
  const widths=[L,W,Math.sqrt(A),Math.sqrt(A)*1.25,Math.sqrt(A)*1.6,Math.sqrt(A)*2,Math.sqrt(A)*3]
    .filter(x=>x>0&&x<=L+TOL);
  let trials=0;const cellTrials=[];
  const beamEnabled=options.mode==='nfp-beam';
  const uniqueWidths=[...new Set(widths)];
  const pairEnabled=options.mode==='nfp-pair';
  const pairs=pairEnabled?pairTemplates(cellTypes,L,W,Math.min(phase1Deadline,start+searchMs*.16),options):null;
  for(const width of uniqueWidths) {
    if(performance.now()>=phase1Deadline)break;
    const index=new SpatialIndex(cellSize);
    trials++;
    let failure=null,cellItems,beamStats,pairStats;
    if(pairEnabled){
      const t=performance.now(),trialEnd=t+(phase1Deadline-t)/(uniqueWidths.length-trials+1);
      const r=pairCell(cellTypes,pairs.templates,cellSize,width,W,trialEnd,options);
      cellItems=r.items;failure=r.failure;pairStats=r.stats;
    }else if(beamEnabled){
      // Share the remaining phase-1 time across widths; do not let a single
      // difficult beam consume all opportunities to construct a pattern.
      const t=performance.now(),trialEnd=t+(phase1Deadline-t)/(uniqueWidths.length-trials+1);
      const r=beamCell(cellTypes,cellSize,width,W,trialEnd,options);
      cellItems=r.items;failure=r.failure;beamStats=r.stats;
    }else if(appendSet(cellTypes,index,1,width,W,[0,0],phase1Deadline,true,options,(piece,reason)=>{failure={piece,reason};})){
      cellItems=index.items;
    }
    if(!cellItems){
      cellTrials.push({width,complete:false,failure,...(beamStats?{beam:beamStats}:{}),...(pairStats?{pair:pairStats}:{})});continue;
    }
    const [,,cw,ch]=bboxAll(cellItems);
    const px=cw+CLEARANCE,py=ch+CLEARANCE;
    const cols=Math.floor((L+CLEARANCE)/px),rows=Math.floor((W+CLEARANCE)/py);
    const n=Math.min(cap,cols*rows);
    cellTrials.push({width,complete:true,sets:n,cell:[cw,ch],...(beamStats?{beam:beamStats}:{}),...(pairStats?{pair:pairStats}:{})});
    if(!pattern||n>pattern.n||n===pattern.n&&cw*ch<pattern.cw*pattern.ch)
      pattern={items:cellItems,cw,ch,px,py,cols,rows,n};
    if(n===cap)break;
  }
  const initial=[],cells=[];
  if(pattern)for(let i=0;i<pattern.n;i++) {
    const col=i%pattern.cols,row=Math.floor(i/pattern.cols);
    const parts=pattern.items.map(s=>moved(s,col*pattern.px,row*pattern.py,i+1));
    initial.push(...parts); cells.push({col,row,parts});
  }
  const [,,X,Y]=bboxAll(initial);
  const phase1Ms=performance.now()-start;
  let best=initial, bestN=cells.length;
  const s0=Math.max(0,X*Y-initial.reduce((s,p)=>s+insideArea(p,X,Y),0));
  let prevS=s0, stagnant=0,stopReason='max_layers';
  const iterations=[];
  const insertion={enabled:globalEnabled,before:bestN,added:0,after:bestN,timeMs:0};
  function snapshot(items,reason){
    const result=output(items),report=G.validate(input,result);
    if(!report.valid)throw Error('Internal validation failed: '+JSON.stringify(report.errors.slice(0,3)));
    return {output:result,phase1Output:output(initial),metrics:{profile,insertion,cellTrials,...(pairs?{pairPacking:pairs.stats}:{}),strategy:'C1 + bounded boundary repair',options,areaSet:A,areaUpperBound:upper,
      phase1:{sets:cells.length,trials,rectangle:[X,Y],S:s0,timeMs:phase1Ms,cell:pattern?{width:pattern.cw,height:pattern.ch,stepX:pattern.px,stepY:pattern.py,cols:pattern.cols,rows:pattern.rows}:null},
      phase2:{iterations,gain:report.n-cells.length,stopReason:reason},
      final:{sets:report.n,waste:report.waste,utilization:report.utilization,valid:true,timeMs:performance.now()-start}}};
  }
  // Never send a partial set. The supervisor retains the last completed clone.
  let sent=0;
  function checkpoint(items,n){
    if(!publish||n<=sent)return;
    publish(snapshot(items,'time_budget'));
    sent=n;
  }
  checkpoint(initial,bestN);
  let cols=pattern?pattern.cols:0,rows=pattern?pattern.rows:0;
  // Each layer starts from the same phase-1 incumbent. Releasing whole cells
  // avoids partially valid set IDs. Failed repairs never overwrite incumbent.
  for(let layer=0;layer<=options.maxLayers;layer++){
    if(bestN===cap){stopReason=cap===upper?'area_bound':'piece_cap';break;}
    if(performance.now()>=deadline){stopReason='time_budget';break;}
    const t=performance.now();
    if(layer>0){
      const choices=[[cols-1,rows-1],[cols-1,rows],[cols,rows-1]]
        .filter(([c,r])=>c>=0&&r>=0)
        .map(([c,r])=>({c,r,count:cells.filter(z=>z.col<c&&z.row<r).length}))
        .filter(z=>cells.length-z.count<=Math.floor(cells.length*options.maxReleaseFraction) && z.count<cells.filter(c=>c.col<cols&&c.row<rows).length)
        .sort((a,b)=>a.count-b.count);
      if(!choices.length){stopReason='release_cap';break;}
      cols=choices[0].c;rows=choices[0].r;
    }
    const frozen=cells.filter(c=>c.col<cols&&c.row<rows);
    const locked=frozen.flatMap((c,i)=>c.parts.map(p=>({...p,set_id:i+1})));
    const core=bboxAll(locked).slice(2);
    const index=new SpatialIndex(cellSize,locked);
    let n=frozen.length;
    // Attempt to restore released sets and then increase total set count.
    const layerDeadline=Math.min(deadline,t+(deadline-t)/(options.maxLayers-layer+1));
    while(n<cap&&performance.now()<layerDeadline) {
      if(!appendSet(types,index,n+1,L,W,core,layerDeadline,false,options))break;
      n++;
      if(n>bestN){insertion.before=insertion.after=n;checkpoint(index.items,n);}
    }
    const improved=n>bestN;
    if(improved){best=index.items.slice();bestN=n;}
    // Fixed reference R from phase 1. Compute actual occupied area inside R,
    // including partial pieces crossing its boundary. Report attempted layout
    // separately from retained incumbent, as each layer is an independent restart.
    const S=Math.max(0,X*Y-index.items.reduce((s,p)=>s+insideArea(p,X,Y),0));
    const bestS=Math.max(0,X*Y-best.reduce((s,p)=>s+insideArea(p,X,Y),0));
    const dt=performance.now()-t,delta=prevS-S,roi=delta/Math.max(dt,1e-9);
    iterations.push({layer,core,lockedSets:frozen.length,releasedSets:cells.length-frozen.length,
      attemptedSets:n,incumbentSets:bestN,improved,S,deltaS:delta,roiMm2PerMs:roi,incumbentS:bestS,timeMs:dt});
    prevS=S;
    stagnant=!improved&&roi<=options.minRoi?stagnant+1:0;
    if(options.roiPatience&&stagnant>=options.roiPatience){stopReason='experimental_roi';break;}
    if(!frozen.length){stopReason='full_region';break;}
  }
  if(bestN===cap)stopReason=cap===upper?'area_bound':'piece_cap';
  else if(performance.now()>=deadline)stopReason='time_budget';
  insertion.before=bestN;
  if(globalEnabled && bestN<cap && performance.now()<searchEnd){
    const t=performance.now();
    // All retained placements are immutable obstacles, even inside the old core.
    const index=new SpatialIndex(cellSize,best);
    while(bestN<cap && performance.now()<searchEnd){
      if(!appendSet(types,index,bestN+1,L,W,[0,0],searchEnd,false,options))break;
      bestN++;
      insertion.after=bestN;insertion.added++;insertion.timeMs=performance.now()-t;
      checkpoint(index.items,bestN);
    }
    best=index.items;
    insertion.timeMs=performance.now()-t;
  }
  insertion.after=bestN;
  insertion.added=bestN-insertion.before;
  insertion.stopReason=!globalEnabled?'disabled':bestN===cap?'cap':
    performance.now()>=searchEnd?'time_budget':'no_complete_set';
  return snapshot(best,stopReason);
}
// A bounded sequential portfolio. Each attempt uses the same geometry engine
// and candidate cap. Keep the best independently validated full layout.
function solve(raw,userOptions={},publish,elapsed=0){
  if(!['nfp-portfolio','nfp-portfolio-beam','nfp-portfolio-pair'].includes(userOptions.mode))return solveCore(raw,userOptions,publish,elapsed);
  const start=performance.now()-elapsed;
  const {input,options,empty}=prepare(raw,userOptions);
  // Core attempts reserve their own finalization; leave an outer reserve too.
  const end=start+options.timeMs*.95;
  const variants=[
    {name:'greedy',mode:'baseline',fraction:.35},
    {name:'nfp',mode:'nfp',fraction:.45},
    ...(['nfp-portfolio-beam','nfp-portfolio-pair'].includes(options.mode)?
      [...new Set([2,4,options.beamWidth].filter(k=>k<=options.beamWidth))]
        .sort((a,b)=>a-b).map(k=>({name:'nfp-beam-'+k,mode:'nfp-beam',beamWidth:k,fraction:.60})):[]),
    {name:'nfp-repeat-score',mode:'nfp',score:'repeat',fraction:.35},
    {name:'nfp-span-order',mode:'nfp',order:'span',fraction:.35},
    {name:'nfp-greedy-heavy',mode:'nfp',nfpFraction:options.nfpFraction/2,fraction:1},
    ...(options.mode==='nfp-portfolio-pair'?[{name:'nfp-pair',mode:'nfp-pair',fraction:1}]:[]),
  ];
  let best=empty,winner='empty';
  const attempts=[];
  function decorate(result){
    return {...result,metrics:{...result.metrics,options,
      portfolio:{winner,attempts:attempts.slice()},
      final:{...result.metrics.final,timeMs:performance.now()-start}}};
  }
  function consider(result,name,final=false){
    const n=result.metrics.final.sets,old=best.metrics.final.sets;
    if(n>old||(final&&n===old&&winner===name)){
      best=result;winner=name;
      if(publish&&n>old)publish(decorate(best));
    }
  }
  for(const v of variants){
    const reserve=options.mode==='nfp-portfolio-pair'&&v.name!=='nfp-pair'?options.timeMs*.15:0;
    const remaining=end-performance.now()-reserve;
    if(best.metrics.final.sets>=empty.metrics.areaUpperBound)break;
    if(remaining<1){if(options.mode==='nfp-portfolio-pair')continue;break;}
    const budget=Math.min(remaining,options.timeMs*v.fraction);
    const t=performance.now();
    const attempt=solveCore(input,{...options,mode:v.mode,timeMs:budget,
      nfpFraction:v.nfpFraction??options.nfpFraction,beamWidth:v.beamWidth??options.beamWidth},
      result=>consider(result,v.name),0,v);
    attempts.push({name:v.name,budgetMs:budget,timeMs:performance.now()-t,
      sets:attempt.metrics.final.sets,phase1:attempt.metrics.phase1.sets,
      cellTrials:attempt.metrics.cellTrials,pairPacking:attempt.metrics.pairPacking});
    consider(attempt,v.name,true);
  }
  return decorate(best);
}
return {solve,insideArea,prepare,allocation};
});
