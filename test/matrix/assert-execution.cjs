const assert=require('node:assert/strict');
const fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
const flat=require('flatted');
const cases=require('./scenarios.json');
const [file,log,workflowId,variant]=process.argv.slice(2);
assert.match(fs.readFileSync(log,'utf8'),/INTESTA_MATRIX_ALL_REQUESTS_OBSERVED/);
const db=new DatabaseSync(file,{readOnly:true});
const row=db.prepare('select e.id,e.status,e.mode,d.data from execution_entity e join execution_data d on e.id=d.executionId where e.workflowId=? order by e.id desc limit 1').get(workflowId);
assert.equal(row.status,'success');
const entries=flat.parse(row.data).resultData.runData;
function outputs(n){return entries[n]?.[0]?.data?.main??[];}
const routes=['Use facts','Review fact result','Report request failure'];
for(const c of cases){
 const key=c.id+': ';
 const reached=routes.filter(r=>outputs(key+r)[0]?.length>0);
 assert.deepEqual(reached,[c.route],c.id);
 const json=outputs(key+c.route)[0][0].json;
 const ask=entries[key+'Ask Intesta'][0];
 let errorMessage;
 if(c.outcome){
  assert.equal(json.outcome,c.outcome,c.id);
  assert.equal(json.refused,c.outcome!=='answered',c.id);
  assert.equal(json.stale,c.outcome==='refused_stale',c.id);
  if(c.evidenceClass)assert.equal(json.facts[0].evidence_class,c.evidenceClass,c.id);
  else {assert.deepEqual(json.facts,[],c.id);assert.equal(json.answer,null,c.id);}
 }else{
  assert.equal(json.refused,undefined,c.id);
  assert.equal(json.outcome,undefined,c.id);
  errorMessage=typeof json.error==='string'?json.error:json.error?.message??json.message;
  assert.ok(typeof errorMessage==='string' && errorMessage.length>0, c.id);
  if(c.id==='timeout')assert.match(errorMessage,/time|abort/i,c.id);
  if(c.id==='unavailable')assert.match(errorMessage,/503|unavailable/i,c.id);
  if(c.id==='unknown-domain')assert.match(errorMessage,/404|not found/i,c.id);
 }
 console.log(JSON.stringify({version:'n8n 2.41.5',executionId:row.id,variant,id:c.id,workflowStatus:row.status,expectedHTTPStatus:c.code,observedRoute:reached[0],outcome:json.outcome,refused:json.refused,stale:json.stale,evidenceClass:json.facts?.[0]?.evidence_class,askElapsedMs:ask.executionTime,errorMessage,capture:['unavailable','timeout'].includes(c.id)?'synthetic-transport-injection':process.env.INTESTA_CORE_CAPTURE?'isolated-core-wire-replay':'synthetic-wire'}));
}
