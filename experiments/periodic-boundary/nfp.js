// Pair geometry in the moving AABB's lower-left anchor coordinates, in mm.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./vendor/clipper')());
  else root.NestingNfpFactory=factory;
})(globalThis,function(C){
'use strict';
C.Error=message=>{throw Error(message);};
const SCALE=1e6,ARC=.002,PAD=5/SCALE;
function integer(v){
  const n=Math.round(v*SCALE);
  if(!Number.isSafeInteger(n)||Math.abs(n)>1e12)throw Error('coordinate range');
  return n;
}
function path(shape,sign){
  const [x,y]=shape.box;
  const p=shape.vertices.map(([u,v])=>({X:integer(sign*(u-x)),Y:integer(sign*(v-y))}));
  if(C.Clipper.Area(p)<=0)throw Error('collapsed polygon');
  return p;
}
// Boundary sweeps alone miss full containment (no crossing edges).
function filledSum(a,b){
  const c=new C.Clipper(),out=[],fill=C.PolyFillType.pftNonZero;
  const parts=C.Clipper.Minkowski(b,a,true,true);
  parts.push(C.Clipper.TranslatePath(a,b[0]),C.Clipper.TranslatePath(b,a[0]));
  c.AddPaths(parts,C.PolyType.ptSubject,true);
  if(!c.Execute(C.ClipType.ctUnion,out,fill,fill)||!out.length)throw Error('sum');
  return out;
}
function offset(paths,r){
  const co=new C.ClipperOffset(2,ARC*SCALE),out=[];
  co.AddPaths(paths,C.JoinType.jtRound,C.EndType.etClosedPolygon);
  co.Execute(out,integer(r+PAD));
  if(!out.length)throw Error('offset');
  // Keep signed outer and hole contours. Only the original geometry decides fit.
  return out.map(ring=>ring.map(p=>[p.X/SCALE,p.Y/SCALE]));
}
function pair(a,b,gap){
  const ra=a.radius||0,rb=b.radius||0;
  if(ra&&rb)return {center:[ra-rb,ra-rb],radius:ra+rb+gap};
  let paths;
  if(ra||rb){
    const d=integer(ra-rb);
    paths=[C.Clipper.TranslatePath(ra?path(b,-1):path(a,1),{X:d,Y:d})];
  }else paths=filledSum(path(a,1),path(b,-1));
  return {rings:offset(paths,ra+rb+gap)};
}
function createCache(gap,stats,clock){
  // Type IDs are unique within one solve. No geometry escapes this solve.
  const map=new Map();
  let vertices=0;
  return (a,b)=>{
    const key=JSON.stringify([a.piece_id,a.angle,b.piece_id,b.angle,gap]);
    if(map.has(key)){stats.hits++;return map.get(key).value;}
    stats.misses++;
    const start=clock.now();
    let value=null;
    try{value=pair(a,b,gap);}
    catch(error){
      const reason=error.message;
      stats.failures[reason]=(stats.failures[reason]||0)+1;
    }
    stats.computeMs+=clock.now()-start;
    const size=value?.rings?.reduce((s,r)=>s+r.length,0)||1;
    if(size<=100000){
      while(map.size>=512||vertices+size>100000){
        const first=map.keys().next().value;
        vertices-=map.get(first).size;map.delete(first);stats.evictions++;
      }
      map.set(key,{value,size});vertices+=size;
    }
    return value;
  };
}
// Segment/segment, circle/segment and circle/circle intersections. Collinear
// overlap endpoints are already emitted as vertices.
function intersect(a,b,add){
  if(b.r&&!a.r)return intersect(b,a,add);
  const x=b.x-a.x,y=b.y-a.y;
  if(a.r&&b.r){
    const d=Math.hypot(x,y);
    if(!d||d>a.r+b.r||d<Math.abs(a.r-b.r))return;
    const t=(a.r*a.r-b.r*b.r+d*d)/(2*d*d),h=Math.sqrt(Math.max(0,a.r*a.r/d/d-t*t));
    for(const k of [h,-h])add(a.x+t*x-k*y,a.y+t*y+k*x);
  }else if(a.r){
    const l=b.u*b.u+b.v*b.v;
    if(!l)return;
    const t=-(x*b.u+y*b.v)/l,h=(a.r*a.r-x*x-y*y)/l+t*t;
    if(h< -1e-12)return;
    const q=Math.sqrt(Math.max(0,h));
    for(const k of [t-q,t+q])if(k>=0&&k<=1)add(b.x+k*b.u,b.y+k*b.v);
  }else{
    const det=a.u*b.v-a.v*b.u;
    if(!det)return;
    const t=(x*b.v-y*b.u)/det,k=(x*a.v-y*a.u)/det;
    if(t>=0&&t<=1&&k>=0&&k<=1)add(a.x+t*a.u,a.y+t*a.v);
  }
}
function candidates(anchors,shape,maxX,maxY,core,add,cache,limit,expired,stats){
  const edges=[],[rx,ry]=core;
  function segment(x,y,X,Y,id){
    const left=Math.min(x,X),right=Math.max(x,X),low=Math.min(y,Y),high=Math.max(y,Y);
    if(right<0||high<0||left>maxX||low>maxY||(right<rx&&high<ry))return;
    edges.push({x,y,u:X-x,v:Y-y,left,right,low,high,id});
  }
  for(const x of [0,maxX])segment(x,0,x,maxY,-1);
  for(const y of [0,maxY])segment(0,y,maxX,y,-1);
  if(rx&&ry){segment(rx,0,rx,ry,-1);segment(0,ry,rx,ry,-1);}
  const edgeCap=Math.max(512,32*limit),pairCap=edgeCap*16;
  outer:for(let id=0;id<anchors.length;id++){
    if(expired()||edges.length>=edgeCap){stats.truncated++;break;}
    const a=anchors[id],[ox,oy,X,Y]=a.box;
    if(X+2<rx&&Y+2<ry)continue;
    const n=cache(a,shape);
    if(!n){stats.fallbacks++;continue;}
    if(n.radius){
      const x=n.center[0]+ox,y=n.center[1]+oy,r=n.radius;
      edges.push({x,y,r,left:x-r,right:x+r,low:y-r,high:y+r,id});
      add(x-r,y);add(x+r,y);add(x,y-r);add(x,y+r);
    }else for(const ring of n.rings)for(let i=0;i<ring.length;i++){
      if(edges.length>=edgeCap||(!(i%128)&&expired())){stats.truncated++;break outer;}
      const [x,y]=ring[i],[u,v]=ring[(i+1)%ring.length];
      add(x+ox,y+oy);
      segment(x+ox,y+oy,u+ox,v+oy,id);
    }
  }
  edges.sort((a,b)=>a.left-b.left);
  let work=0;
  for(let i=0;i<edges.length;i++){
    const a=edges[i];
    for(let j=i+1;j<edges.length&&edges[j].left<=a.right;j++){
      if(++work>pairCap||(!(work%256)&&expired())){stats.truncated++;return;}
      const b=edges[j];
      if(a.id===b.id||b.low>a.high||a.low>b.high)continue;
      intersect(a,b,add);
    }
  }
}
return {candidates,intersect,pair,offset,createCache,SCALE,PAD,ARC};
});
