import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const sha = (algorithm, bytes, encoding='hex') => createHash(algorithm).update(bytes).digest(encoding);
const fail = (message) => { throw new Error(message); };
const registry = 'https://registry.npmjs.org';
const maxBytes = 2_000_000;
const hot = [404, 408, 429, 500, 502, 503, 504];

export function verifyReadback(metadata, attestations, bytes, locked) {
  const repository='https://github.com/'+locked.repository;
  const tarball=registry+'/'+locked.name+'/-/'+locked.name+'-'+locked.version+'.tgz';
  if(metadata.name!==locked.name||metadata.version!==locked.version)fail('Unexpected package name/version.');
  if(metadata.repository?.url!==('git+'+repository+'.git'))fail('Unexpected package repository.');
  if(metadata.dist?.tarball!==tarball)fail('Unexpected tarball URL.');
  if(sha('sha256',bytes)!==locked.digest)fail('Unexpected tarball digest.');
  const digest=sha('sha512',bytes);
  if(metadata.dist?.shasum!==sha('sha1',bytes)||metadata.dist?.integrity!==('sha512-'+Buffer.from(digest,'hex').toString('base64')))fail('Registry integrity does not match the reviewed bytes.');
  const entry=attestations.attestations?.find(x=>x.predicateType==='https://slsa.dev/provenance/v1');
  if(!entry)fail('SLSA provenance entry missing.');
  const payload=JSON.parse(Buffer.from(entry.bundle?.dsseEnvelope?.payload??'','base64').toString('utf8'));
  const subject=payload.subject?.find(x=>x.name===('pkg:npm/'+locked.name+'@'+locked.version));
  const detail=payload.predicate?.buildDefinition;
  const work=detail?.externalParameters?.workflow;
  if(payload.predicateType!=='https://slsa.dev/provenance/v1'||subject?.digest?.sha512!==digest)fail('Provenance subject mismatch.');
  if(work?.repository!==repository||work?.ref!==('refs/tags/v'+locked.version)||work?.path!=='.github/workflows/publish.yml')fail('Provenance workflow reference mismatch.');
  if(!detail?.resolvedDependencies?.some(x=>x.uri===('git+'+repository+'@refs/tags/v'+locked.version)&&x.digest?.gitCommit===locked.commit))fail('Provenance source commit mismatch.');
  const logIndex=entry.bundle?.verificationMaterial?.tlogEntries?.[0]?.logIndex;
  if(!/^\d+$/.test(String(logIndex??'')))fail('Transparency log index missing.');
  return {package:locked.name+'@'+locked.version,sha256:locked.digest,sha512:digest,repository,commit:locked.commit,
    githubInvocation:payload.predicate?.runDetails?.metadata?.invocationId,transparencyLogIndex:String(logIndex),
    note:'Byte/provenance identity checks passed; npm audit signatures separately verifies cryptographic signatures.'};
}

async function boundedRead(url) {
  let last;
  for(let retry=0;retry<7;retry++){
    let response;
    try{response=await fetch(url,{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(7000),redirect:'error'});}
    catch(error){last=error.message;}
    if(response?.ok){
      const size=Number(response.headers.get('content-length'));
      if(size>maxBytes)fail('Registry payload exceeds expected size.');
      const bytes=Buffer.from(await response.arrayBuffer());
      if(bytes.length>maxBytes)fail('Registry payload exceeds expected size.');
      return bytes;
    }
    if(response&&!hot.includes(response.status))fail('Unexpected registry HTTP '+response.status+'.');
    if(response)last='HTTP '+response.status;
    if(retry<6)await sleep([1500,3000,6000,12000,18000,24000][retry]);
  }
  fail('Registry readback not yet available: '+last+'. Retry this read-only workflow; do not republish.');
}
const parse=(bytes)=>JSON.parse(bytes.toString('utf8'));

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const commit=process.argv[2]??'';
  if(!/^[a-f0-9]{40}$/.test(commit))fail('Supply the approved 40-character release commit.');
  const locked={name:'n8n-nodes-intesta',version:'0.1.2',repository:'agentlabbusiness/n8n-nodes-intesta',comment:'exact owner-reviewed archive',
    digest:'b2a4f3e59876e799a778ccd9f038a2791e1af82356a7d4963f0c9819453635af',commit};
  const base=registry+'/'+locked.name;
  const [meta,att,bytes]=await Promise.all([
    boundedRead(base+'/'+locked.version),
    boundedRead(registry+'/-/npm/v1/attestations/'+locked.name+'@'+locked.version),
    boundedRead(base+'/-/'+locked.name+'-'+locked.version+'.tgz'),
  ]);
  console.log(JSON.stringify(verifyReadback(parse(meta),parse(att),bytes,locked),null,2));
}
