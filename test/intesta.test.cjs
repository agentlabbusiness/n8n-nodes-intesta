const assert = require('node:assert/strict');
const test = require('node:test');
const {Intesta, decodePassport}=require('../dist/nodes/Intesta/Intesta.node');
const signedFixture = {entity:'test.example',attestation:{level:'A1'},facts:[{id:'sample'}],passport_hash:'example-only',signature:{sig:'synthetic'}};
const rpc = result => ({jsonrpc:'2.0',id:2,result});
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
test('Get Passport calls existing MCP handshake and preserves the complete signature payload',async()=>{
 const {out,requests}=await run([{operation:'getPassport',domain:'test.example'}],o=>{
  if(o.body.method==='initialize')return rpc({protocolVersion:'2025-03-26'});
  if(o.body.method==='notifications/initialized')return '';
  return rpc({structuredContent:signedFixture,content:[{type:'text',text:'not selected'}]});
 });
 assert.deepEqual(out[0].json,signedFixture);
 assert.deepEqual(requests.map(x=>x.body.method),['initialize','notifications/initialized','tools/call']);
 assert.deepEqual(requests[2].body.params,{name:'get_passport',arguments:{entity_domain:'test.example'}});
 assert.ok(requests.every(x=>x.url==='https://intesta.io/mcp'));
});
test('Accept MCP text fallback but reject malformed or ambiguous content',()=>{
 assert.deepEqual(decodePassport(rpc({content:[{type:'text',text:JSON.stringify(signedFixture)}]})),signedFixture);
 assert.throws(()=>decodePassport(rpc({content:[{type:'text',text:'{}'},{type:'text',text:'{}'}]})),/structure/);
 assert.throws(()=>decodePassport(rpc({isError:true})),/could not return/);
 assert.throws(()=>decodePassport({error:{code:-32602}}),/JSON-RPC/);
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
