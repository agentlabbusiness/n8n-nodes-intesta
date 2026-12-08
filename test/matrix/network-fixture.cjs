const assert=require('node:assert/strict');
const nock=require('nock');
const fs=require('node:fs');
const cases=require('./scenarios.json');
const capture=process.env.INTESTA_CORE_CAPTURE?JSON.parse(fs.readFileSync(process.env.INTESTA_CORE_CAPTURE,'utf8')):null;
const scope=nock('https://intesta.io');nock.disableNetConnect();
const response=(caseSpec,domain)=>({
 entity:domain,
 outcome:caseSpec.outcome,
 refused:caseSpec.outcome!=='answered',
 stale:caseSpec.outcome==='refused_stale',
 answer:caseSpec.evidenceClass?'The warranty period is 24 months.':null,
 facts:caseSpec.evidenceClass?[{id:'synthetic-'+caseSpec.id,statement:'The warranty period is 24 months.',evidence_class:caseSpec.evidenceClass}]:[],
});
for(const c of cases){
 const domain=c.id+'.example.com';
 const req=scope.post('/api/v1/entities/'+domain+'/ask',{question:'What is the warranty period?',channel:'agent'});
 if(c.id==='timeout') {req.delayConnection(16000).reply(200,response({...c,outcome:'answered',evidenceClass:'owner_claimed'},domain));continue;}
 if(c.code===503){req.reply(503,{detail:'service_unavailable'});continue;}
 if(capture){
  const payload=capture.responses[c.id];
  assert.ok(payload && payload.httpStatus===c.code,'Missing or unexpected core replay for '+c.id);
  req.reply(payload.httpStatus,payload.body);
 } else if(c.code===404)req.reply(404,{detail:'entity_not_found'});
 else req.reply(c.code,response(c,domain));
}
process.on('exit',()=>{if(scope.isDone()){process.stderr.write('INTESTA_MATRIX_ALL_REQUESTS_OBSERVED\n');return;}process.stderr.write('INCOMPLETE MATRIX: '+scope.pendingMocks().join(', ')+'\n');process.exitCode=1;});
