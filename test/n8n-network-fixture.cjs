const assert = require('node:assert/strict');
const nock = require('nock');
const domain = 'smoozypool.es';
const question = 'What is the verified lunar hotel booking deposit?';
const refusal = {entity:domain,outcome:'refused_not_attested',refused:true,facts:[],stale:false};
const meta = { 'content-type': 'application/json' };
nock.disableNetConnect();
const scope = nock('https://intesta.io');
if (process.env.INTESTA_FIXTURE_PATH === 'custom') {
 scope.get('/api/v1/entities/'+domain+'/passport').reply(200,{entity:domain,attestation:{level:'A1'},count:1,facts:[{statement:'synthetic fact',stale:false}],passport_hash:'test-fixture',signature:{sig:'synthetic'}},meta);
 scope.get('/api/v1/search').query({q:domain,limit:10,offset:0}).reply(200,{items:[{domain}],count:1},meta);
 scope.get('/api/v1/entities/'+domain+'/facts').reply(200,{entity:domain,facts:[{statement:'synthetic fact'}],count:1},meta);
}
scope.post('/api/v1/entities/'+domain+'/ask',{question,channel:'agent'}).reply(200,refusal,meta);
process.on('exit',()=>{try{assert.ok(scope.isDone(),scope.pendingMocks().join(', '));process.stderr.write('INTESTA_FIXTURE_ALL_REQUESTS_OBSERVED\n');}catch(e){process.stderr.write('INT TEST MISSING CALLS: '+e.message+'\n');process.exitCode=1;}});
