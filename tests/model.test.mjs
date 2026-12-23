import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {model} from '../workshop-agent.mjs';
import {createRelay} from '../workshop-relay.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
test('every modeled key, pair and mode has a reproducible result',()=>{
 let total=0;
 for(const from of model.boards)for(const to of model.boards)for(const key of model.digits){
  for(const mode of ['micro','combos'])for(const dest of ['micro','combos']){
   const q=model.query(from,to,mode,key),r=model.simulate(q,dest);
   const round=b=>['circle','knob'].includes(b);
   const diff=mode!==dest||mode==='micro'&&key==='8'&&round(from)!==round(to);
   assert.equal(model.compare(r),diff?'Different behavior':'Same behavior');
   assert.equal(model.validReply({...r,action:'other'},q),false);
   assert.equal(model.validReply({...r,command:'test'},q),false);
   total++
  }
 }
 assert.equal(total,500)
});
test('public examples replay without a device',()=>{
 const q=read('examples/request.json'),r=read('examples/simulation.json');
 assert(model.validReply(r,q));
 assert.deepEqual(JSON.parse(JSON.stringify(model.simulate(q,r.mode))),r);
 assert.equal(model.compare(r),'Different behavior')
});
test('catalog has unique IDs and matching boards and source links',()=>{
 const {devices,projects}=read('docs/catalog.json');
 assert.equal(new Set(devices.map(x=>x.model)).size,devices.length);
 const ids=new Set();
 for(const x of [...devices,...projects]){
  assert.match(x.id,/^[a-z0-9-]+$/);assert(!ids.has(x.id));ids.add(x.id);
  for(const url of [x.source,x.evidence,x.url,x.docs,x.bsp].filter(Boolean)){
   const u=new URL(url);assert.equal(u.protocol,'https:');assert(!u.username&&!u.password)
  }
 }
 for(const p of projects)assert(devices.some(d=>d.model===p.model));
 for(const b of model.boards)assert.equal(devices.filter(d=>d.preview===b).length,1)
});
test('owner requests cannot be answered by a simulation or late submission',()=>{
 const r=createRelay(),call=p=>r.handle((code,v)=>({code,...v}),p);
 const token=randomUUID(),ask={op:'ask',token:randomUUID(),kind:'owner',question:model.sample,mode:'micro'};
 try{
  call({op:'join',token:randomUUID(),kind:'simulation',board:'square'});
  assert.equal(call(ask).state,'unavailable');
  call({op:'join',token,kind:'owner',board:'square'});
  const {id}=call(ask);assert.equal(call({op:'poll',token}).id,id);
  const post={op:'reply',token,id,reply:model.simulate(model.sample,'micro')};
  assert.equal(call(post).code,422);
  assert.equal(call({op:'cancel',token:ask.token}).state,'cancelled');
  assert.equal(call(post).code,409)
 }finally{r.close()}
});
