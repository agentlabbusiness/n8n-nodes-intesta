const assert = require('node:assert/strict');
const fs = require('node:fs');
const {DatabaseSync} = require('node:sqlite');
const flatted = require('flatted');
const filename=process.argv[2];const mode=process.argv[3];const dbfile=process.argv[4];const workflowId=process.argv[5];
const raw=fs.readFileSync(filename,'utf8');
assert.match(raw,/INTESTA_FIXTURE_ALL_REQUESTS_OBSERVED/);
const db=new DatabaseSync(dbfile,{readOnly:true});
const row=db.prepare('select e.id,e.status,e.mode,d.data from execution_entity e join execution_data d on e.id=d.executionId where e.workflowId=? order by e.id desc limit 1').get(workflowId);
assert.equal(row.status,'success');
const entries=flatted.parse(row.data).resultData.runData;
function value(name) {return entries[name][0].data.main[0][0].json;}
if(mode==='custom'){
 assert.equal(value('Search Registry').count,1);
 assert.equal(value('Read Public Facts').facts[0].statement,'synthetic fact');
 assert.equal(value('Read Full Passport').passport_hash,'test-fixture');
 assert.equal(value('Read Full Passport').signature.sig,'synthetic');
 assert.equal(value('Read Full Passport').facts[0].statement,'synthetic fact');
 assert.equal(value('Ask Unsupported Fact').outcome,'refused_not_attested');
}else{
 assert.equal(value('Refused - route for review').refused,true);
 assert.equal(entries['Answered - consume evidence'],undefined);
}
console.log(JSON.stringify({version:'n8n 2.41.5',executionId:row.id,mode,status:row.status,nodes:Object.keys(entries),fixtureOnly:true}));
