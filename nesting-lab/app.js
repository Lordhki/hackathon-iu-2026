'use strict';
const $=id=>document.getElementById(id),G=Nesting,svg=$('canvas'),NS='http://www.w3.org/2000/svg';
const colors=['#72c8b0','#8fb8ef','#e5bb79','#c4a9e5','#7ed0dc','#e7a7a2'];
let input,output,selected=-1,report,view,drag=null,pan=false,raf=0;
let solverJob=null,solverResult=null,solverView=null;
const copy=x=>JSON.parse(JSON.stringify(x)),fmt=n=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:2});
function el(tag,attrs,parent=svg){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);parent.append(e);return e}
function notify(s){$('message').textContent=s}
function load(f){resetSolver();drag=null;input=copy(f.input);output=copy(f.output);selected=-1;$('description').textContent=f.description;updateTypes();fitView();refresh()}
function updateTypes(){$('pieceType').replaceChildren(...input.pieces.map(p=>new Option(p.id+' × '+p.quantity,p.id)));$('dimensions').textContent=input.L+' × '+input.W+' mm'}
function fitView(){const pad=Math.max(input.L,input.W)*.055;view=[-pad,-pad,input.L+2*pad,input.W+2*pad];draw()}
function applyView(){svg.setAttribute('viewBox',view.join(' '))}
function screenUnit(){const m=svg.getScreenCTM?.();return m&&Math.abs(m.a)>0?1/Math.abs(m.a):view[2]/800}
function drawRotationHandle(){
  const piece=output.placements[selected],s=shapeOf(piece);
  if(!s?.vertices||pan)return;
  const [cx,cy]=G.mean(s.vertices),b=G.bounds(s),unit=screenUnit(),r=13*unit;
  const pivot={x:cx,y:input.W-cy};
  // Choose the upper edge unless it would clip outside the current viewport.
  const top=input.W-b[3]-24*unit,bottom=input.W-b[1]+24*unit;
  let x=cx,y=top>=view[1]+r?top:bottom;
  if(y>view[1]+view[3]-r)y=Math.max(view[1]+r,Math.min(top,view[1]+view[3]-r));
  if(drag?.kind==='rotate'&&drag.index===selected&&drag.handle){
    x=drag.handle.x;y=drag.handle.y;
  }
  const layer=el('g',{'aria-label':'Tay nắm xoay'});
  el('line',{x1:pivot.x,y1:pivot.y,x2:x,y2:y,stroke:'#f0f7f9','stroke-width':1.5,'stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke',class:'rotation-decoration'},layer);
  el('circle',{cx:pivot.x,cy:pivot.y,r:3*unit,fill:'#f0f7f9',class:'rotation-decoration'},layer);
  const handle=el('circle',{cx:x,cy:y,r,fill:'#14262e',stroke:'#8ee3c3','stroke-width':2,'vector-effect':'non-scaling-stroke',class:'rotate-handle','data-rotate':selected},layer);
  el('title',{},handle).textContent='Kéo để xoay đa giác';
  const label=el('text',{x,y,'font-size':18*unit,fill:'#e9f1f4','text-anchor':'middle','dominant-baseline':'central',class:'rotation-decoration'},layer);
  label.textContent='↻';
}
function centerOf(p){return Array.isArray(p.center)&&p.center.length===2&&p.center.every(Number.isFinite)?p.center.slice():Array.isArray(p.vertices)&&p.vertices.length&&p.vertices.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))?G.mean(p.vertices):null}
function shapeOf(p){if(!p)return null;const t=input.pieces.find(t=>t.id===p.piece_id);if(!t)return null;if(t.radius&&Array.isArray(p.center)&&p.center.length===2&&p.center.every(Number.isFinite))return {center:p.center,radius:t.radius};if(Array.isArray(p.vertices)&&p.vertices.length>=2&&p.vertices.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)))return {vertices:p.vertices};return null}
function drawPhase1Boundary(){
  // Keep the original phase-1 bounding rectangle as a reference, even in phase 2.
  const p=solverResult?.metrics?.phase1;
  const [X,Y]=p?.rectangle||[];
  const visible=!!(p?.sets>0&&Number.isFinite(X)&&Number.isFinite(Y)&&X>0&&Y>0&&X<=input.L&&Y<=input.W);
  $('phase1BoundaryLegend').hidden=!visible;
  if(!visible)return;
  const layer=el('g',{id:'phase1Boundary','aria-label':'Biên chữ L của pha 1 ban đầu','pointer-events':'none'});
  const style={stroke:'#ff5555','stroke-width':2,'stroke-dasharray':'2 6','stroke-linecap':'round','vector-effect':'non-scaling-stroke','pointer-events':'none'};
  el('line',{...style,x1:X,y1:0,x2:X,y2:input.W},layer);
  el('line',{...style,x1:0,y1:input.W-Y,x2:input.L,y2:input.W-Y},layer);
}
function draw(){if(!input||!view)return;svg.replaceChildren();applyView();
 const step=input.L>=3000?500:100,defs=el('defs',{}),pattern=el('pattern',{id:'grid',width:step,height:step,patternUnits:'userSpaceOnUse'},defs);el('path',{d:'M '+step+' 0 L 0 0 0 '+step,fill:'none',stroke:'#b1c3cd','stroke-opacity':'.16','stroke-width':1,'vector-effect':'non-scaling-stroke'},pattern);
 el('rect',{x:0,y:0,width:input.L,height:input.W,fill:'#273d46',stroke:'#9aabb4','stroke-width':1.6,'vector-effect':'non-scaling-stroke'});el('rect',{x:0,y:0,width:input.L,height:input.W,fill:'url(#grid)'});
 const badSets=new Set((report?.errors||[]).filter(e=>e.code!=='QUANTITY').flatMap(e=>e.setIds||[])),badIdx=new Set(report?.invalidIndices||[]);
 const fitted=new Map((report?.fitted||[]).map(s=>[s.index,s]));
 output.placements.forEach((p,i)=>{const s=fitted.get(i)||shapeOf(p);if(!s)return;const bad=badSets.has(p.set_id)||badIdx.has(i);const index=input.pieces.findIndex(t=>t.id===p.piece_id),fill=colors[index%colors.length]||'#9aa';const attr={fill,'fill-opacity':'.83',stroke:'#23333b',class:'piece'+(bad?' bad':'')+(selected===i?' selected':''),'data-i':i};
 if(s.center)el('circle',{...attr,cx:s.center[0],cy:input.W-s.center[1],r:s.radius});else el('polygon',{...attr,points:s.vertices.map(v=>v[0]+','+(input.W-v[1])).join(' ')});
 const c=s.center||G.mean(s.vertices),b=G.bounds(s),size=Math.max(1,Math.min((b[2]-b[0])*.21,(b[3]-b[1])*.25,110));const label=el('text',{x:c[0],y:input.W-c[1],class:'piece-label','font-size':size});label.textContent=p.piece_id+'·'+p.set_id;
 });
 drawPhase1Boundary();
 drawRotationHandle();
}
function refresh(){closePieceMenu();report=G.validate(input,output);$('count').textContent=report.n;$('usage').textContent=(report.utilization*100).toFixed(2)+'%';$('waste').textContent=fmt(report.waste);$('upper').textContent=report.upperBound;$('status').textContent=report.valid?'Hợp lệ theo validator':'Không hợp lệ · '+report.errors.length+' lỗi';$('status').className='status'+(report.valid?'':' bad');$('strict').textContent='WA thận trọng: '+fmt(report.strictWaste)+' mm²'+(input.L!==6000||input.W!==1500?' · Kích thước thử nghiệm khác đề':'');$('errors').replaceChildren(...report.errors.map(e=>{const d=document.createElement('div');d.className='err';const b=document.createElement('b');b.textContent=e.code;d.append(b,document.createTextNode(e.message));return d}));$('pieceCount').textContent='('+output.placements.length+')';$('pieceList').replaceChildren(...output.placements.map((p,i)=>{const b=document.createElement('button');b.className='item'+(i===selected?' sel':'')+(report.invalidIndices.includes(i)||report.badSets.includes(p?.set_id)?' bad':'');b.textContent='#'+(i+1)+'  '+(p?.piece_id??'?')+' · bộ '+(p?.set_id??'?');b.onclick=()=>{selected=i;refresh()};return b}));$('json').textContent=JSON.stringify(output,null,2);
 $('delete').disabled=selected<0||!output.placements[selected];updateAddSet();draw();
}
function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;refresh()})}
function move(p,dx,dy){if(p.center)p.center=p.center.map((v,i)=>v+(i?dy:dx));else if(p.vertices)p.vertices=p.vertices.map(([x,y])=>[x+dx,y+dy])}
// Per-piece collision check; intentionally ignores set completeness while editing.
function obstacles(exclude=-1){
  return output.placements.flatMap((p,i)=>{if(i===exclude)return [];const s=shapeOf(p);return s?[{shape:s,box:G.bounds(s)}]:[]});
}
function canPlace(p,others){
  const s=shapeOf(p);if(!s)return false;
  const b=G.bounds(s),[x,y,X,Y]=b;
  if(x< -G.EPS||y< -G.EPS||X>input.L+G.EPS||Y>input.W+G.EPS)return false;
  for(const other of others){
    const c=other.box,dx=Math.max(0,c[0]-X,x-c[2]),dy=Math.max(0,c[1]-Y,y-c[3]);
    if(Math.hypot(dx,dy)>=G.GAP-G.EPS)continue;
    if(G.distance(s,other.shape)<G.GAP-G.EPS)return false;
  }
  return true;
}
function nextAddSet(){
  const ids=output.placements.map(p=>p?.set_id).filter(Number.isSafeInteger);
  const latest=ids.reduce((m,id)=>Math.max(m,id),0);
  const counts=new Map();
  for(const p of output.placements)if(p?.set_id===latest)counts.set(p.piece_id,(counts.get(p.piece_id)||0)+1);
  const missing=latest>0?input.pieces.filter(t=>(counts.get(t.id)||0)<t.quantity):[];
  return missing.length?{id:latest,missing,counts}:{id:latest+1,missing:input.pieces,counts:new Map()};
}
function updateAddSet(){
  const next=nextAddSet(),typeId=$('pieceType').value;
  $('nextSetId').textContent='Bộ '+next.id+' · còn thiếu: '+next.missing.map(t=>t.id+' × '+(t.quantity-(next.counts.get(t.id)||0))).join(', ');
  $('addPiece').disabled=!next.missing.some(t=>t.id===typeId);
}
function findFreePlacement(t,set){
  const others=obstacles(),deadline=performance.now()+180,gap=G.GAP+1e-5;
  const angles=t.radius?[0]:[0,90,180,270,...Array.from({length:24},(_,i)=>15*i).filter(a=>a%90!==0)];
  // Search a bounded set of contact candidates followed by a sparse grid.
  for(const angle of angles){
    if(performance.now()>=deadline)break;
    const p={piece_id:t.id,set_id:set};
    if(t.radius)p.center=[t.radius,t.radius];
    else {p.vertices=G.transform(t.vertices,angle*Math.PI/180,[0,0]);const b=G.bounds(p);move(p,-b[0],-b[1]);}
    const b=G.bounds(shapeOf(p)),w=b[2]-b[0],h=b[3]-b[1],X=input.L-w,Y=input.W-h;
    if(X< -G.EPS||Y< -G.EPS)continue;
    const candidates=new Map(),add=(x,y)=>{
      if(x< -G.EPS||y< -G.EPS||x>X+G.EPS||y>Y+G.EPS)return;
      x=Math.max(0,Math.min(X,x));y=Math.max(0,Math.min(Y,y));
      candidates.set(x.toFixed(6)+','+y.toFixed(6),[x,y]);
    };
    for(const x of [0,X])for(const y of [0,Y])add(x,y);
    for(const {box:c,shape} of others){
      if(performance.now()>=deadline)break;
      for(const x of [c[0],c[2]+gap,c[0]-w-gap,c[2]-w,0,X])for(const y of [c[1],c[3]+gap,c[1]-h-gap,c[3]-h,0,Y])add(x,y);
      if(shape.vertices)for(let i=0;i<shape.vertices.length;i+=Math.max(1,Math.ceil(shape.vertices.length/16))){
        const [x,y]=shape.vertices[i];for(const dx of [gap,-w-gap])for(const dy of [gap,-h-gap])add(x+dx,y+dy);
      }
    }
    const dx=Math.max(w/3,input.L/40,.5),dy=Math.max(h/3,input.W/30,.5);
    for(let y=0;y<=Y;y+=dy)for(let x=0;x<=X;x+=dx)add(x,y);
    for(const [x,y] of [...candidates.values()].sort((a,b)=>a[1]-b[1]||a[0]-b[0])){
      if(performance.now()>=deadline)return null;
      const candidate=copy(p);move(candidate,x-b[0],y-b[1]);
      if(canPlace(candidate,others))return candidate;
    }
  }
  return null;
}
function coords(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const m=svg.getScreenCTM();return m?p.matrixTransform(m.inverse()):p}
function angleAt(p,pivot){return Math.atan2(pivot.y-p.y,p.x-pivot.x)}
svg.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.button!==1)return;
  const p=coords(e),idx=e.target.getAttribute('data-i'),rot=e.target.getAttribute('data-rotate');
  if(pan||e.button===1){drag={pan:true,start:p,view:view.slice(),clientX:e.clientX,clientY:e.clientY,scale:svg.getScreenCTM().a};svg.setPointerCapture(e.pointerId);return}
  if(rot!==null){
    const index=Number(rot),original=output.placements[index];
    if(!original?.vertices||index!==selected)return;
    const [cx,cy]=G.mean(original.vertices),pivot={x:cx,y:input.W-cy};
    drag={kind:'rotate',index,original:copy(original),pivot,startAngle:angleAt(p,pivot),radius:Math.hypot(p.x-pivot.x,p.y-pivot.y),handle:p,others:obstacles(index)};
    svg.setPointerCapture(e.pointerId);return;
  }
  if(idx===null){selected=-1;refresh();return}
  selected=+idx;
  const original=output.placements[selected];if(!original||!centerOf(original)){refresh();return}
  drag={kind:'move',index:selected,start:p,original:copy(original),others:obstacles(selected)};
  svg.setPointerCapture(e.pointerId);refresh()
});
svg.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(drag.pan){view=drag.view.slice();view[0]-=(e.clientX-drag.clientX)/drag.scale;view[1]-=(e.clientY-drag.clientY)/drag.scale;draw();return}
  const p=coords(e),item=copy(drag.original);let handle;
  if(drag.kind==='rotate'){
    if(Math.hypot(p.x-drag.pivot.x,p.y-drag.pivot.y)<1e-9)return;
    const angle=angleAt(p,drag.pivot),delta=angle-drag.startAngle;
    item.vertices=G.transform(drag.original.vertices,delta,G.mean(drag.original.vertices));
    handle={x:drag.pivot.x+drag.radius*Math.cos(angle),y:drag.pivot.y-drag.radius*Math.sin(angle)};
  }else move(item,p.x-drag.start.x,drag.start.y-p.y);
  if(!canPlace(item,drag.others)){notify('Vị trí bị chặn: cần nằm trong vải và cách mảnh khác ít nhất 1 mm.');return;}
  if(handle)drag.handle=handle;
  markManual();output.placements[drag.index]=item;notify('');schedule();
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(name,()=>{if(!drag)return;drag=null;refresh()});
function zoom(f,x=view[0]+view[2]/2,y=view[1]+view[3]/2){closePieceMenu();if(view[2]*f<input.L/100||view[2]*f>input.L*30)return;view=[x+(view[0]-x)*f,y+(view[1]-y)*f,view[2]*f,view[3]*f];draw()}
svg.addEventListener('wheel',e=>{e.preventDefault();const p=coords(e);zoom(e.deltaY>0?1.18:1/1.18,p.x,p.y)},{passive:false});
$('zoomIn').onclick=()=>zoom(.8);$('zoomOut').onclick=()=>zoom(1.25);$('fitView').onclick=fitView;$('panToggle').onclick=()=>{pan=!pan;$('panToggle').textContent='Pan: '+(pan?'bật':'tắt');svg.style.cursor=pan?'grab':'';draw()};
$('fixture').replaceChildren(...FIXTURES.map((f,i)=>new Option(f.title,i)));$('fixture').onchange=()=>load(FIXTURES[+$('fixture').value]);$('loadFixture').onclick=()=>load(FIXTURES[+$('fixture').value]);
$('pieceType').onchange=updateAddSet;
$('addPiece').onclick=()=>{
  const t=input.pieces.find(p=>p.id===$('pieceType').value);if(!t)return;
  const next=nextAddSet();
  if(!next.missing.some(p=>p.id===t.id)){notify('Bộ '+next.id+' đã đủ loại mảnh này. Chọn một loại còn thiếu.');return;}
  if(!Number.isSafeInteger(next.id)){notify('Không thể tạo Set ID mới.');return;}
  const p=findFreePlacement(t,next.id);
  if(!p){notify('Chưa tìm được vị trí trống hợp lệ. Hãy sắp xếp lại mảnh hoặc chọn loại khác.');return;}
  markManual();output.placements.push(p);selected=output.placements.length-1;
  const remaining=nextAddSet();
  if(remaining.id===next.id&&remaining.missing.length)$('pieceType').value=remaining.missing[0].id;
  notify('Đã thêm '+t.id+' vào bộ '+next.id+'.');refresh();
};
$('clear').onclick=()=>{if(!output.placements.length||confirm('Xóa toàn bộ mảnh đã đặt?')){markManual();output={placements:[]};selected=-1;refresh()}};
function assignSelectedSet(value){
  const p=output.placements[selected],id=Number(value);
  if(!p||String(value).trim()===''||!Number.isInteger(id)){notify('Set ID phải là số nguyên.');return false}
  markManual();p.set_id=id;refresh();return true;
}
function deleteSelected(){if(selected<0||!output.placements[selected])return;markManual();drag=null;output.placements.splice(selected,1);selected=-1;refresh()}
$('delete').onclick=deleteSelected;
const pieceMenu=$('pieceContext');
function closePieceMenu(){if(pieceMenu)pieceMenu.hidden=true}
function openPieceMenu(index,x,y){
  if(!output.placements[index])return;
  drag=null;selected=index;refresh();
  const piece=output.placements[index];
  $('contextTitle').textContent=piece.piece_id+' · bộ '+piece.set_id;
  $('contextSet').value=String(piece.set_id);
  pieceMenu.hidden=false;
  // Measure after showing so the menu stays on screen even near an edge.
  const bounds=pieceMenu.getBoundingClientRect();
  pieceMenu.style.left=Math.max(8,Math.min(x,window.innerWidth-bounds.width-8))+'px';
  pieceMenu.style.top=Math.max(8,Math.min(y,window.innerHeight-bounds.height-8))+'px';
  $('contextSet').focus({preventScroll:true});
}
svg.addEventListener('contextmenu',e=>{
  const raw=e.target.getAttribute('data-i')??e.target.getAttribute('data-rotate');
  if(raw===null||!output.placements[Number(raw)]){closePieceMenu();return}
  e.preventDefault();openPieceMenu(Number(raw),e.clientX,e.clientY);
});
$('contextSetForm').onsubmit=e=>{
  e.preventDefault();if(pieceMenu.hidden)return;
  if(!$('contextSet').checkValidity())return;
  assignSelectedSet($('contextSet').value);
};
$('contextDelete').onclick=()=>{if(!pieceMenu.hidden)deleteSelected()};
document.addEventListener('pointerdown',e=>{if(!pieceMenu.hidden&&!pieceMenu.contains(e.target))closePieceMenu()});
window.addEventListener('resize',closePieceMenu);
window.addEventListener('scroll',closePieceMenu,true);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closePieceMenu();return}

  if(e.key!=='Delete'||e.target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName))return;
  if(selected>=0){e.preventDefault();deleteSelected()}
});
function download(name,data){const blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('exportOutput').onclick=()=>download('placements.json',output);$('exportInput').onclick=()=>download('input.json',input);$('exportReport').onclick=()=>{const {fitted,...rest}=report;download('validation-report.json',rest)};
function file(id,handler){$(id).onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{handler(JSON.parse(await f.text()));notify('Đã nạp '+f.name)}catch(err){notify('Không nạp được: '+err.message)}}}
$('importInput').onclick=()=>$('inputFile').click();$('importOutput').onclick=()=>$('outputFile').click();
file('inputFile',data=>{data=G.normalizeInput(data);const err=G.inputErrors(data);if(err.length)throw Error(err.join(' '));resetSolver();drag=null;input=data;output={placements:[]};selected=-1;$('description').textContent='Input tùy chỉnh';updateTypes();fitView();refresh()});
file('outputFile',data=>{if(!data||!Array.isArray(data.placements))throw Error('Output cần mảng placements.');markManual();drag=null;output=data;selected=-1;refresh()});
// Solver is intentionally separate from the editable canvas. Snapshots are
// never mutated by manual edits and late/cancelled worker replies are ignored.
function solverStatus(message,running=false){
  $('solverStatus').textContent=message;
  $('solverStatus').className='muted'+(running?' running':'');
}
function setSolverRunning(running){
  $('runSolver').disabled=running;
  $('cancelSolver').disabled=!running;
  for(const id of ['solverMode','solverTime','solverAngle','solverLayers','solverRelease','showPhase1','showFinal'])$(id).disabled=running;
}
function finishJob(){
  if(solverJob){solverJob.cancel?.();solverJob.close();clearInterval(solverJob.timer);solverJob=null;}
  setSolverRunning(false);
}
function resetSolver(){
  finishJob();solverResult=null;solverView=null;
  $('solverResults').hidden=true;$('solverDetails').hidden=true;
  $('solverIterations').replaceChildren();
  solverStatus('Sẵn sàng chạy với input hiện tại.');updateSolverView();
}
function markManual(){
  if(solverJob){finishJob();solverStatus('Đã dừng solver để chỉnh sửa bố cục.');}
  solverView=null;updateSolverView();
}
function updateSolverView(){
  $('showPhase1').setAttribute('aria-pressed',String(solverView==='phase1'));
  $('showFinal').setAttribute('aria-pressed',String(solverView==='final'));
  $('solverView').textContent=solverView==='phase1'?'· Đang xem pha 1':solverView==='final'?'· Đang xem pha 2':'· Bố cục hiện tại đã tách khỏi kết quả solver';
}
function showSolverPhase(phase){
  if(!solverResult||solverJob)return;
  solverView=phase;
  output=copy(phase==='phase1'?solverResult.phase1Output:solverResult.output);
  drag=null;selected=-1;updateSolverView();refresh();
}
function renderSolverResult(result){
  solverResult=result;
  const m=result.metrics,p=m.phase1,f=m.final;
  $('solverResults').hidden=false;$('solverDetails').hidden=false;
  $('solverSummary').textContent='Pha 1: '+p.sets+' bộ · Pha 2: '+f.sets+' bộ · +'+m.phase2.gain+' bộ · '+fmt(m.wallMs??f.timeMs)+' ms'+(m.insertion?.enabled?' · Toàn tấm +'+m.insertion.added:'');
  const reasons={watchdog:'Đã hết giờ, dùng nghiệm đã kiểm tra gần nhất',max_layers:'Đã thử hết số lớp',release_cap:'Đạt giới hạn mở khóa',area_bound:'Đạt cận trên diện tích',piece_cap:'Đạt giới hạn số mảnh',time_budget:'Hết ngân sách tìm kiếm',full_region:'Đã thử toàn vùng',experimental_roi:'Dừng theo ROI thử nghiệm'};
  $('solverIterationSummary').textContent='S ban đầu: '+fmt(p.S)+' mm² · '+(reasons[m.phase2.stopReason]||m.phase2.stopReason)+' · Metrics của lần chạy gốc';
  $('solverIterations').replaceChildren(...m.phase2.iterations.map(it=>{
    const row=document.createElement('tr');
    for(const value of [it.layer,it.releasedSets,it.attemptedSets,it.incumbentSets,it.deltaS,it.roiMm2PerMs,it.timeMs]){
      const cell=document.createElement('td');cell.textContent=fmt(value);cell.style.padding='5px 3px';row.append(cell);
    }
    return row;
  }));
  showSolverPhase('final');
}
$('runSolver').onclick=()=>{
  if(solverJob)return;
  const fields=['solverTime','solverAngle','solverLayers','solverRelease'].map($);
  if(fields.some(e=>e.value===''||!e.checkValidity())){solverStatus('Kiểm tra lại tham số solver.');return;}
  const [seconds,angleStep,maxLayers,release]=fields.map(e=>Number(e.value));
  if(![seconds,angleStep,maxLayers,release].every(Number.isFinite)||seconds<=0||seconds>120||!Number.isInteger(angleStep)||angleStep<1||angleStep>360||!Number.isInteger(maxLayers)||maxLayers<0||maxLayers>100||release<0||release>100){
    solverStatus('Tham số solver không hợp lệ.');return;
  }
  const errors=G.inputErrors(input);if(errors.length){solverStatus(errors.join(' '));return;}
  try {
    const start=performance.now();
    const options={mode:$('solverMode').value||'baseline',timeMs:seconds*1000,angleStep,maxLayers,maxReleaseFraction:release/100};
    const prepared=NestingWorker.prepare(input,options);
    const job=NestingWorker.createWorker();solverJob=job;
    setSolverRunning(true);solverStatus('Đang chạy solver…',true);
    job.timer=setInterval(()=>solverStatus('Đang chạy solver… '+fmt((performance.now()-start)/1000)+' giây',true),250);
    job.cancel=NestingWorker.supervise(job.worker,prepared,start,data=>{
      if(solverJob!==job)return;
      finishJob();
      if(!data?.ok){solverStatus('Solver lỗi: '+(data?.error||'Không nhận được kết quả.'));return;}
      try{renderSolverResult(data.result);solverStatus('Hoàn tất · '+data.result.metrics.final.sets+' bộ hợp lệ theo validator.');}
      catch(error){solverStatus('Không hiển thị được kết quả: '+error.message);}
    });
  }catch(error){finishJob();solverStatus('Không chạy được solver: '+error.message);}
};
$('cancelSolver').onclick=()=>{finishJob();solverStatus('Đã dừng solver; giữ bố cục trước khi chạy.');};
$('showPhase1').onclick=()=>showSolverPhase('phase1');
$('showFinal').onclick=()=>showSolverPhase('final');
$('exportMetrics').onclick=()=>{if(solverResult)download('metrics.json',solverResult.metrics);};
load(FIXTURES[0]);
