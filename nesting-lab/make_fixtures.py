import json
from pathlib import Path
D=Path(__file__).parent/'datasets'
D.mkdir(exist_ok=True)
def write(name,x):
 (D/name).write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n')
def rect(x,y,w,h): return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
def poly(s,i,v): return dict(set_id=s,piece_id=i,vertices=v)
def circle(s,i,x,y): return dict(set_id=s,piece_id=i,center=[x,y])
L=6000; W=1500
cases=[]
def add(name,title,desc,inp,ps,valid,n,code=None):
 out={'placements':ps}; write(name+'.input.json',inp);write(name+'.output.json',out)
 cases.append(dict(id=name,title=title,description=desc,input=inp,output=out,expected=dict(valid=valid,n=n,code=code)))
base=dict(L=L,W=W,pieces=[dict(id='R',quantity=2,vertices=rect(0,0,600,800)),dict(id='C',quantity=1,radius=250)])
p=[]
for s,x in [(1,0),(2,3000)]:
 p.extend([poly(s,'R',rect(x,0,600,800)),poly(s,'R',[[x+1400,0],[x+1400,600],[x+600+1,600],[x+600+1,0]]),circle(s,'C',x+1800,250)])
# second rectangle should be exact width 800, starts x+601
for j in [1,4]:
 p[j]['vertices'][0][0]+=1;p[j]['vertices'][1][0]+=1
add('01-rectangles','01 · Hai bộ hợp lệ','Hai bộ; xoay 90°, chạm mép, khe đúng 1 mm.',base,p,True,2)
conc=dict(L=L,W=W,pieces=[dict(id='L',quantity=1,vertices=[[0,0],[1000,0],[1000,200],[200,200],[200,1000],[0,1000]]),dict(id='C',quantity=1,radius=250)])
l=poly(1,'L',conc['pieces'][0]['vertices'])
add('02-concave','02 · Tận dụng hõm chữ L','Hình tròn trong hõm đa giác lõm; khe đúng 1 mm.',conc,[l,circle(1,'C',451,451)],True,1)
add('03-gap','03 · Khe cắt thiếu','Hai mảnh giao hoặc gần nhau hơn 1 mm.',conc,[l,circle(1,'C',450.5,451)],False,0,'GAP')
add('04-reflection','04 · Phép lật bị cấm','Lật đa giác bất đối xứng, giữ thứ tự đỉnh.',conc,[poly(1,'L',[[1000-x,y] for x,y in l['vertices']]),circle(1,'C',1500,451)],False,0,'RIGID')
add('05-outside','05 · Vượt biên','Tâm hình tròn quá gần mép.',conc,[l,circle(1,'C',5990,451)],False,0,'BOUNDS')
add('06-incomplete','06 · Thiếu mảnh','Một bộ thiếu hình tròn.',conc,[l],False,0,'QUANTITY')
add('07-missing-vertex','07 · Thiếu đỉnh','Đa giác thiếu một đỉnh.',conc,[poly(1,'L',l['vertices'][:-1]),circle(1,'C',451,451)],False,0,'RIGID')
cir=dict(L=L,W=W,pieces=[dict(id='C',quantity=2,radius=300)])
add('08-circles','08 · Hai hình tròn','Hai hình tròn cách đúng 1 mm, chạm mép vải.',cir,[circle(1,'C',300,300),circle(1,'C',901,300)],True,1)
add('09-empty','09 · Bố cục rỗng','Không có bộ nào: hợp lệ, WA = L×W.',conc,[],True,0)
bad=json.loads(json.dumps(p));bad[5]['center']=[3500,250]
add('10-one-bad-set','10 · Một bộ bị lỗi','Bộ 2 có va chạm nội bộ, bộ 1 giữ nguyên hợp lệ.',base,bad,False,1,'GAP')
bad=json.loads(json.dumps(p));bad[5]['center']=[1800,250]
add('11-cross-set','11 · Va chạm giữa hai bộ','Hai hình tròn khác bộ trùng tâm; cả hai bộ bị đánh dấu.',base,bad,False,0,'GAP')
write('manifest.json',[{k:v for k,v in c.items() if k not in ('input','output')} for c in cases])
(Path(__file__).parent/'fixtures.js').write_text('globalThis.FIXTURES='+json.dumps(cases,ensure_ascii=False)+';\n')
