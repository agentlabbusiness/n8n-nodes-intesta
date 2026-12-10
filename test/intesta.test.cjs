const assert = require('node:assert/strict');
const test = require('node:test');
const {Intesta}=require('../dist/nodes/Intesta/Intesta.node');
const run = async (rows, handler, continuing=false) => {
 const requests=[];
 const out=await new Intesta().execute.call({
  getInputData:()=>rows, getNodeParameter:(name, i)=>rows[i][name],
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
test('Passport Descriptor fetches public HTTP and preserves signature and hash unchanged',async()=>{
 const payload={domain:'test.example',attestation:{level:'A1'},passport_hash:'sample',signature:{sig:'synthetic'},facts_count:2};
 const {out,requests}=await run([{operation:'getPassportDescriptor',domain:'Test.Example'}],()=>payload);
 assert.deepEqual(out[0].json,payload);
 assert.equal(requests[0].url,'https://intesta.io/.well-known/intesta/test.example');
 assert.equal(requests[0].method,'GET');
 assert.equal(out[0].json.facts,undefined);
 await assert.rejects(run([{operation:'getPassportDescriptor',domain:'test.example'}],()=>({domain:'wrong.example'})),/Invalid Intesta passport descriptor/);
});
test('A legacy Get Passport workflow is rejected before I/O', async()=> {
 const {out,requests}=await run([{operation:'getPassport',domain:'test.example'}],()=>null,true);
 assert.equal(requests.length,0);
 assert.match(out[0].json.error,/moved to the built-in n8n MCP Client/);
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
