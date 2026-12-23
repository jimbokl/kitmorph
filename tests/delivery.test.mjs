import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {delivery,model} from '../workshop-agent.mjs';
import {request} from '../workshop-peer.mjs';

const q=model.sample;
const run=(mode,scenario,options)=>delivery.run(q,mode,scenario,options);

test('all 500 pairs require a single matching action, slot and count in the local receiver',async()=>{
 const ids=new Set();
 for(const from of model.boards)for(const to of model.boards)for(const key of model.digits){
  for(const mode of ['micro','combos'])for(const dest of ['micro','combos']){
   const question=model.query(from,to,mode,key);
   const preview=model.simulate(question,dest);
   const result=await delivery.run(question,dest);
   const same=model.compare(preview)==='Same behavior';
   const level=same&&preview.action!=='unassigned'?'verified':'observed';
   assert.equal(result.evidence.level,level);
   assert.equal(result.evidence.scope,'local-receiver');
   assert.equal(result.evidence.hardwareVerified,false);
   assert.deepEqual(result.observed,model.effect(to,dest,key));
   assert.equal(result.attempts,1);
   assert(!model.validReply(result,question));
   ids.add(result.runId)
  }
 }
 assert.equal(ids.size,500)
});

test('A → 1 verifies a selection only in Micro and one local inbox item in Shortcuts',async()=>{
 const wrong=await run('combos');
 assert.equal(wrong.evidence.reason,'mismatch');
 assert.equal(wrong.expected.sent,0);
 assert.equal(wrong.observed.sent,1);
 assert.deepEqual([...wrong.differences],['action','sent']);
 const good=await run('micro');
 assert.deepEqual([...good.timeline],['simulated','sent','observed','verified']);
 assert.equal(good.observed.action,'select');
 assert.equal(good.observed.sent,0);
 const both=await delivery.run({...q,mode:'combos'},'combos');
 assert.equal(both.evidence.level,'verified');
 assert.equal(both.observed.sent,1);
 assert.equal(both.observed.action,'send-1')
});

test('the same action in another slot, duplicate delivery and no-op cannot verify',async()=>{
 const wrong=await run('micro','wrong-slot');
 assert.notEqual(wrong.expected.agent,wrong.observed.agent);
 assert.deepEqual([...wrong.differences],['agent']);
 assert.equal(wrong.evidence.level,'observed');
 const duplicate=await delivery.run({...q,mode:'combos'},'combos','duplicate');
 assert.equal(duplicate.attempts,2);
 assert.equal(duplicate.observed.sent,1);
 assert.equal(duplicate.evidence.reason,'duplicate');
 assert.equal(duplicate.evidence.level,'observed');
 const noop=await delivery.run({...q,key:'8'},'micro');
 assert.equal(noop.evidence.reason,'no-command');
 assert.equal(noop.evidence.level,'observed')
});

test('only a timely receipt for the exact run, setup and readback can verify',async()=>{
 // Intercept the receiver port in a separate context. Production callers cannot
 // supply their own receipt, clock, ID or transport.
 const src=['keyboard.js','delivery.js'].map(file=>readFileSync('docs/'+file,'utf8')).join('\n');
 async function intercept(change){
  let late=false,seen=false;
  class Channel extends MessageChannel{
   constructor(){
    super();
    const send=this.port2.postMessage.bind(this.port2);
    this.port2.postMessage=p=>send(p.type==='receipt'?change(p,()=>{late=true}):p)
   }
  }
  const check=runInNewContext(src+'\n;workshopDelivery',{workshopModel:model,MessageChannel:Channel,crypto,
   setTimeout:fn=>setTimeout(fn,400),clearTimeout,performance:{now:()=>late&&seen?1501:0}});
  return check.run(q,'micro','normal',{onProgress:r=>{seen=r.evidence.level==='observed'}})
 }
 assert.equal((await intercept(p=>p)).evidence.level,'verified');
 const results=await Promise.all([
  p=>({...p,runId:randomUUID()}),
  p=>({...p,question:{...p.question,target:'circle'}}),
  p=>({...p,question:{...p.question,from:'lcd'}}),
  p=>({...p,question:{...p.question,key:'2'}}),
  p=>({...p,question:{...p.question,mode:'combos'}}),
  p=>({...p,mode:'combos'}),
  p=>({...p,retained:true}),
  p=>({...p,effect:{...p.effect,sent:2}}),
  p=>({...p,effect:{...p.effect,agent:'Search'}}),
  p=>({...p,attempts:2}),
  (p,expire)=>{expire();return p}
 ].map(intercept));
 for(const result of results)assert.equal(result.evidence.level,'observed')
});

test('concurrent attempts cannot share a receipt or promote a missed reply',async()=>{
 const [silent,stale,valid]=await Promise.all(['silent','stale','normal'].map(s=>run('micro',s)));
 assert.equal(silent.evidence.level,'sent');
 assert.equal(silent.observed,undefined);
 assert.equal(silent.evidence.reason,'no-response');
 assert.equal(stale.evidence.level,'observed');
 assert.equal(stale.evidence.reason,'missing-receipt');
 assert.equal(valid.evidence.level,'verified');
 assert.equal(new Set([silent,stale,valid].map(r=>r.runId)).size,3)
});

test('only live checks can verify, cancellation closes a pending run',async()=>{
 const ctl=new AbortController();
 const pending=run('micro','normal',{signal:ctl.signal,onProgress:()=>ctl.abort()});
 await assert.rejects(pending,{name:'AbortError'});
 await assert.rejects(run('micro','normal',{signal:ctl.signal}),{name:'AbortError'});
 assert.throws(()=>run('micro','invalid'));
 assert.throws(()=>run('other','normal'));
 const report={kind:'observation',mode:'micro',question:q,observed:'selection',revision:'r1'};
 assert.equal(model.evidence(report).level,'observed');
 assert.equal(model.evidence(model.simulate(q,'micro')).level,'simulated');
 assert.throws(()=>model.evidence({...report,evidence:{level:'verified'}}));
 const forged={state:'answered',id:randomUUID(),kind:'saved',reply:report,
  evidence:{level:'verified'},level:'verified',receipt:'old'};
 const answer=await request(async()=>forged,'saved',q,'micro');
 assert.equal(answer.evidence.scope,'self-report');
 assert.equal(answer.evidence.level,'observed');
 assert(!('level' in answer||'receipt' in answer))
});

test('offline CLI separates reply comparison and a local check',()=>{
 const cli=(...args)=>JSON.parse(execFileSync(process.execPath,['workshop-agent.mjs',...args]));
 assert.equal(cli('compare','examples/request.json','examples/simulation.json').evidence.level,'simulated');
 const result=cli('check','zero','square','micro','1','micro');
 assert.equal(result.evidence.level,'verified');
 assert.equal(result.format,'kitmorph.delivery/1');
 assert.equal(result.evidence.hardwareVerified,false)
});
