/* Shared vector geometry and independent contest-rule validator (browser + Node). */
(function(root,factory){const lib=factory();if(typeof module==='object'&&module.exports)module.exports=lib;else {root.Nesting=lib;root.NestingGeometryFactory=factory}})(globalThis,()=>{
'use strict';
const EPS=1e-6,GAP=1;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const area=v=>v.reduce((s,p,i)=>{let q=v[(i+1)%v.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const edges=v=>v.map((p,i)=>[p,v[(i+1)%v.length]]);
function pointSegment(p,a,b){const x=b[0]-a[0],y=b[1]-a[1],d=x*x+y*y,t=d?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/d)):0;return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y)}
function on(a,b,p){return cross(a,b,p)===0&&p[0]>=Math.min(a[0],b[0])&&p[0]<=Math.max(a[0],b[0])&&p[1]>=Math.min(a[1],b[1])&&p[1]<=Math.max(a[1],b[1])}
function intersects(a,b,c,d){const u=cross(a,b,c),v=cross(a,b,d),w=cross(c,d,a),z=cross(c,d,b);return ((u>0&&v<0||u<0&&v>0)&&(w>0&&z<0||w<0&&z>0))||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)}
function inside(p,v){let yes=false;for(const [a,b] of edges(v)){if(on(a,b,p))return true;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
function bounds(s){if(s.center){const [x,y]=s.center,r=s.radius;return [x-r,y-r,x+r,y+r]}return s.vertices.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity])}
function boxDistance(a,b){return Math.hypot(Math.max(0,a[0]-b[2],b[0]-a[2]),Math.max(0,a[1]-b[3],b[1]-a[3]))}
function distance(a,b){
 if(a.center&&b.center)return Math.max(0,dist(a.center,b.center)-a.radius-b.radius);
 if(b.center&&!a.center)return distance(b,a);
 if(a.center){if(inside(a.center,b.vertices))return 0;let d=Infinity;for(const [p,q] of edges(b.vertices))d=Math.min(d,pointSegment(a.center,p,q));return Math.max(0,d-a.radius)}
 if(inside(a.vertices[0],b.vertices)||inside(b.vertices[0],a.vertices))return 0;
 let d=Infinity;
 for(const [p,q] of edges(a.vertices))for(const [r,s] of edges(b.vertices)){
   if(intersects(p,q,r,s))return 0;
   d=Math.min(d,pointSegment(p,r,s),pointSegment(q,r,s),pointSegment(r,p,q),pointSegment(s,p,q));
 }
 return d;
}
function mean(v){return [v.reduce((a,p)=>a+p[0],0)/v.length,v.reduce((a,p)=>a+p[1],0)/v.length]}
function transform(v,angle,center){const m=mean(v),c=Math.cos(angle),s=Math.sin(angle);return v.map(([x,y])=>[center[0]+c*(x-m[0])-s*(y-m[1]),center[1]+s*(x-m[0])+c*(y-m[1])])}
function fit(p,q){if(!Array.isArray(q)||q.length!==p.length||!q.every(point))return null;
 const m=mean(p),n=mean(q);let a=0,b=0;
 for(let i=0;i<p.length;i++){let x=p[i][0]-m[0],y=p[i][1]-m[1],u=q[i][0]-n[0],v=q[i][1]-n[1];a+=x*u+y*v;b+=x*v-y*u}
 if(!Number.isFinite(a)||!Number.isFinite(b)||(!a&&!b))return null;
 const angle=Math.atan2(b,a),vertices=transform(p,angle,n),error=Math.max(...vertices.map((v,i)=>dist(v,q[i])));return {vertices,angle,error};
}
function normalizeInput(input){
 return input && typeof input==='object' ? {L:6000,W:1500,...input} : input;
}
function inputErrors(input){
 input=normalizeInput(input);
 const errors=[];
 if(!input||typeof input!=='object'||!Number.isInteger(input.L)||!Number.isInteger(input.W)||input.L<=0||input.W<=0)return ['L, W phải là số nguyên dương.'];
 if(!Array.isArray(input.pieces)||!input.pieces.length||input.pieces.length>30)return ['pieces phải có 1–30 loại.'];
 const ids=new Set();let count=0;
 for(const p of input.pieces){if(!p||typeof p.id!=='string'||!p.id.trim()||ids.has(p.id)){errors.push('ID mảnh trống hoặc trùng.');continue}ids.add(p.id);
 if(!Number.isInteger(p.quantity)||p.quantity<1)errors.push(p.id+': quantity phải là số nguyên dương.');else count+=p.quantity;
 if(('radius'in p)===('vertices'in p)){errors.push(p.id+': phải có đúng một trong radius/vertices.');continue}
 if('radius'in p){if(!Number.isInteger(p.radius)||p.radius<1)errors.push(p.id+': radius không hợp lệ.');continue}
 let v=p.vertices;if(!Array.isArray(v)||v.length<3||v.length>256||!v.every(point)){errors.push(p.id+': đa giác cần 3–256 đỉnh hữu hạn.');continue}
 if(!(area(v)>0)||!Number.isFinite(area(v)))errors.push(p.id+': diện tích phải dương, thứ tự CCW.');
 let bad=false;
 for(let i=0;i<v.length&&!bad;i++){let a=v[i],b=v[(i+1)%v.length],c=v[(i+2)%v.length];if(dist(a,b)===0||cross(a,b,c)===0&&((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))<0){bad=true;break}
 for(let j=i+2;j<v.length;j++){if(i===0&&j===v.length-1)continue;if(intersects(a,b,v[j],v[(j+1)%v.length])){bad=true;break}}}
 if(bad)errors.push(p.id+': đa giác tự cắt hoặc cạnh không hợp lệ.');
 }
 if(count>40)errors.push('Một bộ tối đa 40 mảnh.');
 return errors;
}
function validate(input,output){
 input=normalizeInput(input);
 const errors=[],badSets=new Set(),invalidIndices=new Set(),fitted=[],sets=new Map();
 const errs=inputErrors(input);if(errs.length)return {valid:false,n:0,waste:null,utilization:null,errors:errs.map(message=>({code:'INPUT',message})),badSets:[],invalidIndices:[],fitted:[],areaSet:null,upperBound:null};
 const types=new Map(input.pieces.map(p=>[p.id,p]));
 const areaSet=input.pieces.reduce((a,p)=>a+p.quantity*(p.radius?Math.PI*p.radius*p.radius:area(p.vertices)),0),total=input.L*input.W;
 const add=(code,message,indices=[],ids=[])=>{errors.push({code,message,indices,setIds:ids});for(const i of indices)invalidIndices.add(i);for(const id of ids)badSets.add(id)};
 if(!output||!Array.isArray(output.placements)){add('OUTPUT','Output cần mảng placements.');return finish()}
 output.placements.forEach((p,i)=>{
  if(!p||!Number.isInteger(p.set_id)){add('SET_ID','Mảnh #'+(i+1)+': set_id phải là số nguyên.',[i]);return}
  const id=p.set_id;if(!sets.has(id))sets.set(id,new Map());const counts=sets.get(id);
  const t=types.get(p.piece_id);if(!t){add('PIECE_ID','Mảnh #'+(i+1)+': piece_id không tồn tại.',[i],[id]);return}
  counts.set(t.id,(counts.get(t.id)||0)+1);
  let s;
  if(t.radius){if(!point(p.center)||'vertices'in p){add('CIRCLE','Mảnh #'+(i+1)+': hình tròn phải có center, không có vertices.',[i],[id]);return}s={center:p.center.slice(),radius:t.radius}}
  else {if('center'in p){add('POLYGON','Mảnh #'+(i+1)+': đa giác không có center.',[i],[id]);return}const f=fit(t.vertices,p.vertices);if(!f||f.error>EPS){add('RIGID','Mảnh #'+(i+1)+': sai số bản sao cứng '+(f?f.error.toExponential(3):'(sai số đỉnh / định dạng)'),[i],[id]);return}s={vertices:f.vertices}}
  s.index=i;s.set_id=id;s.piece_id=t.id;s.box=bounds(s);fitted.push(s);
  const [x,y,X,Y]=s.box;if(x< -EPS||y< -EPS||X>input.L+EPS||Y>input.W+EPS)add('BOUNDS','Mảnh #'+(i+1)+': vượt biên vải.',[i],[id]);
 });
 for(const [id,counts] of sets)for(const t of input.pieces){const c=counts.get(t.id)||0;if(c!==t.quantity)add('QUANTITY','Bộ '+id+': '+t.id+' có '+c+'/'+t.quantity+' mảnh.',[],[id])}
 // Sweep along x: only pairs whose bounding boxes could violate the cutting gap.
 const sorted=fitted.slice().sort((a,b)=>a.box[0]-b.box[0]);
 for(let i=0;i<sorted.length;i++){const a=sorted[i];for(let j=i+1;j<sorted.length;j++){const b=sorted[j];if(b.box[0]-a.box[2]>=GAP-EPS)break;if(boxDistance(a.box,b.box)>=GAP-EPS)continue;const d=distance(a,b);if(d<GAP-EPS)add('GAP','Mảnh #'+(a.index+1)+' và #'+(b.index+1)+': khe '+d.toFixed(9)+' mm < 1 mm.',[a.index,b.index],[a.set_id,b.set_id])}}
 return finish();
 function finish(){const n=[...sets.keys()].filter(id=>!badSets.has(id)).length;return {valid:errors.length===0,n,waste:total-n*areaSet,utilization:n*areaSet/total,strictWaste:errors.length?total:total-n*areaSet,areaSet,upperBound:Math.floor(total/areaSet),errors,badSets:[...badSets],invalidIndices:[...invalidIndices],fitted}}
}
return {normalizeInput,EPS,GAP,area,bounds,distance,mean,transform,fit,inputErrors,validate};
});
