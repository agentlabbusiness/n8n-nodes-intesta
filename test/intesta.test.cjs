const assert = require('node:assert/strict');
const test = require('node:test');
const {Intesta}=require('../dist/nodes/Intesta/Intesta.node');
const run = async (rows, handler, continuing=false) => {
 const requests=[];
 const out=await new Intesta().execute.call({
  getInputData:()=>rows, getNodeParameter:(name, i, fallback)=>rows[i][name] ?? fallback,
  helpers:{httpRequest:async (options)=>{requests.push(options);return handler(options);}},
  getNode:()=>({name:'Intesta',type:'CUSTOM.intesta',typeVersion:1,id:'fixture-node',position:[0,0],parameters:{}}),
  continueOnFail:()=>continuing,
 });
 return {out:out[0],requests};
};
test('Search uses exact public URL/params and preserves result envelope and paired item',async()=>{
 const payload={results:[{entity:'intesta.io'}],count:1};
 const {out,requests}=await run([{operation:'search',query:' Intesta & API ',limit:3,offset:2}],()=>payload);
 assert.deepEqual(out,[{json:payload,pairedItem:{item:0}}]);assert.deepEqual(requests[0].qs,{q:'Intesta & API',limit:3,offset:2});
 assert.equal(requests[0].url,'https://intesta.io/api/v1/search');assert.equal(requests[0].disableFollowRedirect,true);
});
test('Ask preserves factual answer and both behavior-level refusal outcomes',async()=>{
 const refusal={refused:true,outcome:'refused_not_attested',stale:false};
 const stale={refused:true,outcome:'refused_stale',stale:true};
 const answer={refused:false,outcome:'answered_with_stale_flag',stale:true,facts:[{statement:'fixture'}]};
 const items=[refusal,stale,answer];let idx=0;
 const {out,requests}=await run(items.map(()=>({operation:'ask',domain:'Test.Example',question:' example question '})),()=>items[idx++]);
 assert.deepEqual(out.map(i=>i.json),items);assert.equal(requests[0].url,'https://intesta.io/api/v1/entities/test.example/ask');
 assert.deepEqual(requests[0].body,{question:'example question',channel:'agent'});
});
test('Facts are not confused with signed Passport',async()=>{
 const facts={entity:'test.example',facts:[],count:0};
 const {out,requests}=await run([{operation:'getFacts',domain:'test.example'}],()=>facts);
 assert.deepEqual(out[0].json,facts);assert.match(requests[0].url,/\/facts$/);
});
test('Get Passport returns canonical REST facts, freshness, attestation and signature',async()=>{
 const payload={entity:'test.example',attestation:{level:'A1'},passport_hash:'sample',signature:{sig:'synthetic'},count:1,facts:[{statement:'sample',stale:false,evidence_class:'owner_claimed'}]};
 const {out,requests}=await run([{operation:'getPassport',domain:'Test.Example'}],()=>payload);
 assert.deepEqual(out[0].json,payload);
 assert.equal(requests[0].url,'https://intesta.io/api/v1/entities/test.example/passport');
 assert.equal(requests[0].method,'GET');
 await assert.rejects(run([{operation:'getPassport',domain:'test.example'}],()=>({entity:'wrong.example'})),/Invalid Intesta public passport/);
 await assert.rejects(run([{operation:'getPassport',domain:'test.example'}],()=>{throw new Error('HTTP 404 entity_not_found');}),/entity_not_found/);
});
test('Invalid domains, unsupported operations and invalid limits are rejected before I/O', async()=>{
 const rows=[{operation:'getFacts',domain:'https://test.example'},{operation:'missing'},{operation:'search',query:'x',limit:Infinity,offset:0}];
 const {out,requests}=await run(rows,()=>null,true);assert.equal(requests.length,0); assert.equal(out.length,3); assert.ok(out.every(i=>i.json.error));
});
test('HTTP error uses n8n error path, not fake business refusal',async()=>{
 await assert.rejects(run([{operation:'ask',domain:'missing.example',question:'test'}],()=>{throw new Error('HTTP 404 entity_not_found');}),/entity_not_found/);
 const {out}=await run([{operation:'ask',domain:'missing.example',question:'test'}],()=>{throw new Error('HTTP 404 entity_not_found');},true);
 assert.match(out[0].json.error,/404/);assert.equal(out[0].json.refused,undefined);
});

test('Search uses optional nested pagination, preserves legacy options and applies defaults', async()=>{
 const rows=[
  {operation:'search',query:'nested',additionalOptions:{limit:8,offset:4},limit:3,offset:2},
  {operation:'search',query:'legacy',limit:7,offset:5},
  {operation:'search',query:'default'},
 ];
 const {requests}=await run(rows,()=>({count:0}));
 assert.deepEqual(requests.map(r=>r.qs),[
  {q:'nested',limit:8,offset:4},
  {q:'legacy',limit:7,offset:5},
  {q:'default',limit:50,offset:0},
 ]);
});
