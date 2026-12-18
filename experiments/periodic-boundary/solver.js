// Shared solver factory: Node CLI and a browser Web Worker use the same code.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../../nesting-lab/geometry'),require('node:perf_hooks').performance);
  else root.NestingSolverFactory=factory;
})(globalThis,function(G,performance){
'use strict';
const CLEARANCE = 1.00001;
const TOL = 1e-9;
const pieceArea = p => p.radius ? Math.PI * p.radius ** 2 : G.area(p.vertices);
const box = s => s.box || G.bounds(s);

function moved(s, x, y, set_id = s.set_id) {
  const [a,b,c,d] = box(s);
  return {
    piece_id: s.piece_id, set_id,
    ...(s.center ? {center: [s.center[0]+x,s.center[1]+y],radius:s.radius}
      : {vertices:s.vertices.map(([u,v])=>[u+x,v+y])}),
    box:[a+x,b+y,c+x,d+y],
  };
}
function orientations(p, step) {
  if (p.radius) return [{piece_id:p.id,center:[p.radius,p.radius],radius:p.radius,box:[0,0,2*p.radius,2*p.radius]}];
  const out = [];
  for(let deg=0;deg<360;deg+=step) {
    const s={piece_id:p.id,vertices:G.transform(p.vertices,deg*Math.PI/180,[0,0])};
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
  fits(s) {
    const seen=new Set();
    for(const k of this.keys(box(s),CLEARANCE)) for(const p of this.map.get(k)||[]) {
      if(seen.has(p))continue; seen.add(p);
      if(separation(box(s),box(p))<CLEARANCE-TOL && G.distance(s,p)<CLEARANCE-TOL)return false;
    }
    return true;
  }
}
function bboxAll(items) {
  return items.reduce((b,s)=>[Math.min(b[0],box(s)[0]),Math.min(b[1],box(s)[1]),Math.max(b[2],box(s)[2]),Math.max(b[3],box(s)[3])],[0,0,0,0]);
}

// AABB contacts + sampled vertex contacts, no expensive concavity model.
// Region is a conservative L outside a rectangular locked core.
function placeOne(type, index, L, W, core, deadline, compact, options) {
  const items=index.items, extent=bboxAll(items);
  const anchors=items.length<=80?items:items.slice(0,16).concat(items.slice(-64));
  const [rx,ry]=core;
  let best=null,bestScore=Infinity;
  for(const shape of type.orientations) {
    if(performance.now()>=deadline)break;
    const w=shape.box[2],h=shape.box[3];
    if(w>L+TOL||h>W+TOL)continue;
    const candidates=new Map();
    function add(x,y) {
      if(x< -TOL||y< -TOL||x+w>L+TOL||y+h>W+TOL)return;
      x=Math.max(0,Math.min(x,L-w)); y=Math.max(0,Math.min(y,W-h));
      if(x<rx-TOL&&y<ry-TOL)return;
      const key=x.toFixed(7)+','+y.toFixed(7);
      const X=Math.max(extent[2],x+w),Y=Math.max(extent[3],y+h);
      const score=compact?X*Y+1e-6*(X+Y)+1e-9*(y*L+x):y*(L+1)+x;
      if(score<bestScore)candidates.set(key,{x,y,score});
    }
    for(const x of [0,rx,L-w])for(const y of [0,ry,W-h])add(x,y);
    for(const p of anchors) {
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
    const sorted=[...candidates.values()].sort((a,b)=>a.score-b.score);
    for(const {x,y,score} of sorted.slice(0,options.candidates)) {
      if(performance.now()>=deadline)break;
      if(score>=bestScore)break;
      const s=moved(shape,x,y);
      if(index.fits(s)) {best=s;bestScore=score;break;}
    }
  }
  return best;
}
function appendSet(types,index,id,L,W,core,deadline,compact,options) {
  const start=index.items.length;
  for(const type of types) {
    if(performance.now()>=deadline)break;
    const p=placeOne(type,index,L,W,core,deadline,compact,options);
    if(!p)break;
    p.set_id=id;index.add(p);
  }
  if(index.items.length===start+types.length)return true;
  while(index.items.length>start)index.pop();
  return false;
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
function solve(input, userOptions={}) {
  const errors=G.inputErrors(input); if(errors.length)throw Error(errors.join('; '));
  const options={timeMs:5000,angleStep:90,maxLayers:2,maxReleaseFraction:0.5,candidates:256,maxPieces:20000,roiPatience:0,minRoi:0,...userOptions};
  if(!Number.isFinite(options.timeMs)||options.timeMs<1||options.timeMs>120000 ||
    !Number.isInteger(options.angleStep)||options.angleStep<1||options.angleStep>360||
    !Number.isInteger(options.maxLayers)||options.maxLayers<0||options.maxLayers>100||
    !Number.isFinite(options.maxReleaseFraction)||options.maxReleaseFraction<0||options.maxReleaseFraction>1||
    !Number.isInteger(options.candidates)||options.candidates<1||
    !Number.isInteger(options.maxPieces)||options.maxPieces<40||
    !Number.isInteger(options.roiPatience)||options.roiPatience<0||
    !Number.isFinite(options.minRoi)||options.minRoi<0)throw Error('Invalid solver options');
  const start=performance.now(),deadline=start+options.timeMs;
  const phase1Deadline=start+options.timeMs*.4;
  const {L,W}=input;
  const types=input.pieces.flatMap(p=>Array(p.quantity).fill({id:p.id,area:pieceArea(p),orientations:orientations(p,options.angleStep)}))
    .sort((a,b)=>b.area-a.area);
  const A=types.reduce((s,p)=>s+p.area,0), upper=Math.floor(L*W/A);
  const cap=Math.min(upper,Math.floor(options.maxPieces/types.length));
  const cellSize=Math.max(1,Math.sqrt(A/types.length),Math.max(L,W)/256);
  let pattern=null;
  const widths=[L,W,Math.sqrt(A),Math.sqrt(A)*1.25,Math.sqrt(A)*1.6,Math.sqrt(A)*2,Math.sqrt(A)*3]
    .filter(x=>x>0&&x<=L+TOL);
  let trials=0;
  for(const width of [...new Set(widths)]) {
    if(performance.now()>=phase1Deadline)break;
    const index=new SpatialIndex(cellSize);
    trials++;
    if(!appendSet(types,index,1,width,W,[0,0],phase1Deadline,true,options))continue;
    const [,,cw,ch]=bboxAll(index.items);
    const px=cw+CLEARANCE,py=ch+CLEARANCE;
    const cols=Math.floor((L+CLEARANCE)/px),rows=Math.floor((W+CLEARANCE)/py);
    const n=Math.min(cap,cols*rows);
    if(!pattern||n>pattern.n||n===pattern.n&&cw*ch<pattern.cw*pattern.ch)
      pattern={items:index.items,cw,ch,px,py,cols,rows,n};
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
  const result=output(best),report=G.validate(input,result);
  if(!report.valid)throw Error('Internal validation failed: '+JSON.stringify(report.errors.slice(0,3)));
  return {output:result,phase1Output:output(initial),metrics:{strategy:'C1 + bounded boundary repair',options,areaSet:A,areaUpperBound:upper,
    phase1:{sets:cells.length,trials,rectangle:[X,Y],S:s0,timeMs:phase1Ms,cell:pattern?{width:pattern.cw,height:pattern.ch,stepX:pattern.px,stepY:pattern.py,cols:pattern.cols,rows:pattern.rows}:null},
    phase2:{iterations,gain:report.n-cells.length,stopReason},final:{sets:report.n,waste:report.waste,utilization:report.utilization,valid:report.valid,timeMs:performance.now()-start}}};
}
return {solve,insideArea};
});
