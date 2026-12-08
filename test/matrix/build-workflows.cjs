const fs = require('node:fs');
const {randomUUID}=require('node:crypto');
const scenarios=require('./scenarios.json');
const root=process.argv[2];
const question='What is the warranty period?';
const wrap = nodes => ({main:nodes.map(names=>names.map(node=>({node,type:'main',index:0})))});
for(const [kind,id,src] of [['custom','intestaMatrixN01','intesta-node-routing-v1.json'],['builtin','intestaMatrixB01','intesta-facts-or-review-v1.json']]) {
 const example=JSON.parse(fs.readFileSync('examples/'+src,'utf8'));
 const controller=example.nodes[0];
 const workflow={id,name:'Intesta isolated matrix '+kind,active:false,nodes:[controller],connections:{},settings:{executionOrder:'v1'}};
 workflow.connections[controller.name]=wrap([[]]);
 for(const [i,scenario] of scenarios.entries()){
  const adapted=structuredClone(example.nodes.slice(1));
  const names=Object.fromEntries(adapted.map(({name})=>[name,scenario.id+': '+name]));
  workflow.connections[controller.name].main[0].push({node:names['Ask Intesta'],type:'main',index:0});
  for(const node of adapted){
   if(node.name==='Ask Intesta'){
    const domain=scenario.id+'.example.com';
    if(kind==='custom'){node.type='CUSTOM.intesta';node.parameters={operation:'ask',domain,question};}
    else {node.parameters.url='https://intesta.io/api/v1/entities/'+domain+'/ask';node.parameters.jsonBody=JSON.stringify({question,channel:'agent'});}
   }
   const orig=example.connections[node.name];if(orig)workflow.connections[names[node.name]]=wrap(orig.main.map(groups=>groups.map(g=>names[g.node])));
   node.name=names[node.name];node.id=randomUUID();node.position[1]+=i*300;workflow.nodes.push(node);
  }
 }
 fs.writeFileSync(root+'/'+kind+'-matrix.json',JSON.stringify(workflow));
}
