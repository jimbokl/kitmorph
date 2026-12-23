import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createRelay} from '../workshop-relay.mjs';
import {model} from '../workshop-agent.mjs';
import {client,request} from '../workshop-peer.mjs';

const q={...model.sample};
const report={question:q,mode:'combos',kind:'observation',observed:'nothing',revision:'fixture 1'};
function stateTest(){
 let t=0;
 const relay=createRelay({now:()=>t,lease:24,duration:120,retain:45});
 const call=p=>relay.handle((status,data)=>({status,...data}),p);
 const token=randomUUID(),other=randomUUID(),poll={op:'poll',token};
 const join={op:'join',board:'square',kind:'owner',token};
 const ask={op:'ask',kind:'owner',question:q,mode:'combos',token:other};
 const check={op:'check',token:other};
 assert.equal(call(ask).state,'unavailable');
 assert.equal(call({...join,token:'x'}).status,422);
 assert.equal(call({...join,callback:'other'}).status,422);
 assert.equal(call(join).status,201);
 assert.equal(call(join).status,409);
 assert.equal(call().boards.square.owner,1);
 assert(!JSON.stringify(call()).includes(token));
 assert.equal(call({...ask,question:{...q,target:'circle'}}).state,'unavailable');
 assert.equal(call({...ask,question:{...q,cmd:'no'}}).status,422);
 assert.equal(call({...ask,token}).status,409);
 const {id}=call(ask);
 assert(id);assert.equal(call(ask).id,id);
 assert.equal(call({...ask,mode:'micro'}).status,409);
 assert.equal(call({...ask,token:randomUUID()}).state,'busy');
 assert.equal(call({op:'check',token:id}).status,404);
 assert.equal(call({op:'poll',token:other}).status,404);
 const reply={op:'reply',token,id,reply:report};
 assert.equal(call(reply).status,409);
 assert.equal(call(poll).id,id);
 assert.equal(call({...reply,token:other}).status,404);
 for(const bad of [{...report,mode:'micro'},{...report,kind:'verified'},{...report,revision:'<test>'},model.simulate(q,'combos')]){
  assert.equal(call({...reply,reply:bad}).status,422)
 }
 assert.equal(call({...check,op:'cancel'}).state,'cancelled');
 assert.equal(call(reply).status,409);
 const watch={...ask,token:randomUUID()};
 const second=call(watch);
 assert.notEqual(second.id,id);assert.equal(call(poll).id,second.id);
 assert.equal(call(reply).status,409);
 assert.equal(call({...reply,id:second.id}).state,'answered');
 assert.deepEqual(call({op:'check',token:watch.token}).reply,report);
 assert.equal(call({...reply,id:second.id}).status,409);
 const stale=randomUUID();call({...ask,token:stale});
 t=25;assert.equal(call({op:'check',token:stale}).state,'disconnected');
 assert.equal(call().boards.square.owner,0);
 t=75;assert.equal(call(check).status,404);
 call(join);call(ask);
 for(let i=0;i<6;i++){t+=20;call(poll)}
 assert.equal(call(check).state,'expired');
 call({op:'leave',token});
 call({...join,kind:'simulation'});
 const pair=call({...ask,kind:'simulation',token:randomUUID()});
 call(poll);
 assert.equal(call({...reply,id:pair.id}).status,422);
 assert.equal(call({...reply,id:pair.id,reply:{...model.simulate(q,'combos'),sent:0}}).status,422);
 relay.close()
}
export async function peerTest(browser,base,folder){
 stateTest();
 const call=client(base),a=await browser.newPage(),b=await browser.newPage(),errors=[],children=[];
 const has=(p,id,part)=>p.locator(id).filter({hasText:part}).waitFor();
 const launch=(...args)=>{
  const child=spawn(process.execPath,['workshop-peer.mjs',...args],{env:{...process.env,KITMORPH_ROOM:base}});
  children.push(child);child.stderr.on('data',s=>errors.push(String(s)));
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  return {child,next:async()=>{
   const r=await Promise.race([lines.next(),delay(8000,null,{ref:false})]);
   assert(r&&!r.done,'Expected a peer event');return JSON.parse(r.value)
  }}
 };
 for(const p of [a,b]){
  p.setDefaultTimeout(5200);p.on('pageerror',e=>errors.push(e.message));
  p.on('request',req=>{if(!req.url().startsWith(base+'/')||
    (req.method()!=='GET'&&new URL(req.url()).pathname!=='/agents'))errors.push(req.url())})
 }
 try{
  const http=await fetch(base+'/agents',{method:'POST',headers:{Origin:'https://example.org','Content-Type':'application/json','X-Gallery':'1'},body:'{}'});
  assert.equal(http.status,403);
  const sim=launch('simulate','square');
  assert.equal((await sim.next()).state,'online');
  assert.equal((await request(call,'owner',q,'combos')).state,'unavailable');
  const cli=launch('request','zero','square','micro','1','combos','simulation');
  const result=await cli.next();
  assert.equal(result.comparison,'Different behavior');assert.equal(result.source,'simulation');
  assert.equal(result.evidence.level,'simulated');
  const file=join(folder,'fixture.json');
  writeFileSync(file,JSON.stringify(report));
  const offer=launch('offer',file);assert.equal((await offer.next()).state,'online');
  assert.equal((await request(call,'saved',q,'micro')).state,'unavailable');
  assert.equal((await request(call,'saved',{...q,key:'2'},'combos')).state,'unavailable');
  const saved=await request(call,'saved',q,'combos');assert.deepEqual(saved.reply,report);
  assert.equal(saved.evidence.level,'observed');assert.equal(saved.evidence.scope,'self-report');
  await Promise.all([a,b].map(p=>p.goto(base+'/#community')));
  await has(a,'#wnCount','1 simulator');
  await a.click('#wnOwner');await has(a,'#wnStatus','No owner');
  assert(await a.isHidden('#wOutcome'));
  await a.click('#wnSaved');await has(a,'#wnStatus','Saved report returned');
  await has(a,'#wScope','Saved · Self-report');
  await has(a,'#eLevel','Observed · Self-report');assert(await a.isHidden('#eRun'));
  await a.click('#wnSimulation');await has(a,'#wnStatus','Simulator replied');
  await has(a,'#wScope','Agent · Simulation');
  await b.click('#wnOffer');await b.click('#wnJoin');await has(b,'#wnStatus','Online');
  await a.click('#wnOwner');await has(b,'#wnTask','A → 1');
  for(const width of [320,375,390,701,820,881,960,1100,1440]){
   await b.setViewportSize({width,height:800});
   assert(await b.evaluate(()=>document.body.scrollWidth<=innerWidth),'peer panel overflow '+width)
  }
  await b.fill('#wnRev','fixture 1');await b.selectOption('#wnSeen','nothing');
  await b.click('#wnReply button[type=submit]');await has(a,'#wnStatus','Owner replied');
  await has(a,'#wScope','Owner · Self-report');await has(a,'#wGot','fixture 1');
  await has(a,'#eLevel','Observed · Self-report');
  await a.click('#wnOwner');await has(b,'#wnTask','A → 1');
  await b.click('#wnDecline');await has(a,'#wnStatus','declined');
  await a.click('#wnOwner');await has(b,'#wnTask','A → 1');
  await a.selectOption('#wDigit','4');await b.locator('#wnReply').waitFor({state:'hidden'});
  assert(await a.isHidden('#wOutcome'));
  await a.click('#wnOwner');await has(b,'#wnTask','A → 4');
  await b.click('#wnStop');await has(a,'#wnStatus','went offline');
  await b.selectOption('#wDigit','4');
  await b.click('#wManual');await b.fill('#wRev','fixture 3');await b.selectOption('#wSeen','request');
  await b.click('#wReport button');await b.click('#wnAuto');await b.click('#wnNo');
  const q4={...q,key:'4'};
  assert.equal((await request(call,'saved',q4,'combos')).state,'unavailable');
  await b.click('#wnAuto');await b.click('#wnYes');await has(b,'#wnStatus','Auto-reply is on');
  const auto=await request(call,'saved',q4,'combos');
  assert.equal(auto.reply.revision,'fixture 3');assert.equal(auto.source,'saved self-report');
  await has(b,'#wnStatus','Automatic replies sent · 1');
  await b.selectOption('#wDigit','2');await b.waitForSelector('#wnOffer');
  await delay(100);assert.equal((await request(call,'saved',q4,'combos')).state,'unavailable');
  const listener=launch('listen','square');assert.equal((await listener.next()).state,'online');
  const pending=request(call,'owner',q,'micro');
  const job=await listener.next();
  assert.equal(job.mode,'micro');assert.deepEqual(job.question,q);
  listener.child.stdin.write(JSON.stringify({id:job.id,observed:'selection',revision:'fixture 2'})+'\n');
  assert.equal((await pending).comparison,'Same action type');
  assert.equal((await (await fetch(base+'/workshop')).json()).items.length,0);
  assert.deepEqual(errors,[]);
  console.log('OK · Live peers · owner, dedicated simulator, exact saved reports, two browsers, CLI round trip, cancellation, stale replies and expiry')
 }finally{
  await a.close();await b.close();
  await Promise.all(children.map(async c=>{if(c.exitCode!==null||c.signalCode)return;
   const exit=once(c,'exit');c.kill('SIGTERM');await Promise.race([exit,delay(4600,null,{ref:false})]);
   if(c.exitCode===null&&!c.signalCode)c.kill('SIGKILL')
  }))
 }
}
