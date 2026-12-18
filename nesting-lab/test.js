const assert=require('node:assert/strict'),fs=require('node:fs'),G=require('./geometry');const FIXTURES=require('./test-fixtures');
require('./fixtures');
let passed=0;function test(name,fn){fn();passed++;console.log('PASS',name)}
for(const f of FIXTURES)test(f.id,()=>{const r=G.validate(f.input,f.output);assert.equal(r.valid,f.expected.valid);assert.equal(r.n,f.expected.n);if(f.expected.code)assert(r.errors.some(e=>e.code===f.expected.code));assert.equal(r.strictWaste,r.valid?r.waste:f.input.L*f.input.W)});
test('browser fixtures match manifest and dataset JSON',()=>{
  const manifest=require('./datasets/manifest.json');
  assert.deepEqual(globalThis.FIXTURES.map(f=>f.id),manifest.map(f=>f.id));
  for(const f of globalThis.FIXTURES){
    assert.deepEqual(JSON.parse(fs.readFileSync(__dirname+'/datasets/'+(f.file||f.id+'.input.json'))),f.input);
    assert.deepEqual(f.output,{placements:[]});
    assert.deepEqual(G.inputErrors(f.input),[]);
  }
});
const rect=(x,y,w,h)=>({vertices:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]});
test('polygon containment',()=>assert.equal(G.distance(rect(0,0,20,20),rect(3,3,2,2)),0));
test('polygon crossing',()=>assert.equal(G.distance(rect(0,3,10,4),rect(3,0,4,10)),0));
test('edge touch',()=>assert.equal(G.distance(rect(0,0,10,10),rect(10,0,10,10)),0));
test('diagonal clearance',()=>assert(Math.abs(G.distance(rect(0,0,10,10),rect(10.6,10.8,10,10))-1)<1e-12));
test('circle inside polygon',()=>assert.equal(G.distance({center:[3,3],radius:1},rect(0,0,20,20)),0));
test('polygon inside circle',()=>assert.equal(G.distance({center:[3,3],radius:100},rect(0,0,20,20)),0));
test('rotation 37.812 degrees and nonzero original origin',()=>{let p=[[14,44],[18,44],[15,47]],q=G.transform(p,37.812*Math.PI/180,[4321.2,234.5]);assert(G.fit(p,q).error<1e-9)});
test('scale rejected',()=>{let p=[[0,0],[10,0],[0,10]],q=p.map(v=>v.map(x=>x*1.01));assert(G.fit(p,q).error>G.EPS)});
test('epsilon tolerated',()=>{const f=structuredClone(FIXTURES[7]);f.output.placements[1].center=[900.9999995,300];assert(G.validate(f.input,f.output).valid)});
test('epsilon exceeded',()=>{const f=structuredClone(FIXTURES[7]);f.output.placements[1].center=[900.999998,300];assert(!G.validate(f.input,f.output).valid)});
test('out-of-range epsilon',()=>{const f=structuredClone(FIXTURES[7]);f.output.placements[0].center=[299.9999995,300];assert(G.validate(f.input,f.output).valid);f.output.placements[0].center=[299.999998,300];assert(!G.validate(f.input,f.output).valid)});
test('invalid input bowtie',()=>assert(G.inputErrors({L:6000,W:1500,pieces:[{id:'X',quantity:1,vertices:[[0,0],[10,10],[0,10],[10,0]]}]}).length));
test('unknown ID, malformed placement',()=>{let f=structuredClone(FIXTURES[1]);f.output.placements.push(null,{set_id:1,piece_id:'UNKNOWN'});assert(!G.validate(f.input,f.output).valid)});
test('missing dimensions, invalid input and short collinear edges',()=>{
 const p={id:'x',quantity:1,vertices:[[0,0],[0.000001,0],[10,0],[10,2],[0,2]]};
 const input={pieces:[p]};
 assert.deepEqual(G.inputErrors(input),[]);
 assert.equal(G.validate(input,{placements:[]}).waste,9000000);
 assert.equal(G.normalizeInput({...input,L:12}).W,1500);
 assert(!('L' in input));
 for(const change of [{id:' '},{quantity:41},{quantity:0},{vertices:[[0,0],[1,1],[1,1]]}])
   assert(G.inputErrors({pieces:[{...p,...change}]}).length);
 for(const radius of [0,-1,NaN])assert(G.inputErrors({pieces:[{id:'x',quantity:1,radius}]}).length);
 assert(G.inputErrors({...input,L:null}).length);
});
console.log(passed+' tests passed');
