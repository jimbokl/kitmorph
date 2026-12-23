import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {model} from '../workshop-agent.mjs';

export async function workshopTest(browser,base){
 const a=await browser.newPage(),b=await browser.newPage();
 const errs=[];
 for(const p of [a,b]){
  p.setDefaultTimeout(4600);p.on('pageerror',err=>errs.push(err.message));
  p.on('request',req=>{if(/^https?:/.test(req.url())&&!(req.url().startsWith(base+'/')&&!new URL(req.url()).pathname.includes('..')))errs.push(req.url())})
 }
 const room=async()=>await (await fetch(base+'/workshop')).json();
 const post=(p,origin=base)=>fetch(base+'/workshop',{method:'POST',headers:{origin,'Content-Type':'application/json','X-Gallery':'1'},body:JSON.stringify(p)});
 const local=pathToFileURL(resolve('docs/index.html')).href+'#community';
 const cli=(args,input)=>JSON.parse(execFileSync(process.execPath,['workshop-agent.mjs',...args],{input:JSON.stringify(input)}));
 const download=async(p,id)=>{
  const [file]=await Promise.all([p.waitForEvent('download'),p.click(id)]);
  return JSON.parse(readFileSync(await file.path(),'utf8'))
 };
 const load=(p,obj)=>p.setInputFiles('#wFile',{name:'packet.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
 const has=(p,id,text)=>p.locator(id).filter({hasText:text}).waitFor();
 const submit=async(p)=>{
  const [resp]=await Promise.all([p.waitForResponse(r=>r.url()===base+'/workshop'&&r.request().method()==='POST'),p.click('#wConfirm')]);
  assert(resp.ok());return await resp.json()
 };
 let cases=0;
 for(const from of model.boards)for(const to of model.boards)for(const mode of ['micro','combos'])for(const key of model.digits){
  const q=model.query(from,to,mode,key);
  for(const other of ['micro','combos']){
   const r=model.simulate(q,other);cases++;
   const round=b=>['circle','knob'].includes(b);
   const paged=key==='8'&&mode==='micro'&&round(from)!==round(to);
   if(key==='8'&&other==='micro')assert.equal(r.action,round(to)?'approve':'unassigned');
   assert.equal(model.compare(r),mode===other&&!paged?'Same behavior':'Different behavior');
   assert(!model.validReply({...r,sent:2},q));
   assert(!model.validReply({...r,script:'x'},q));
  }
 }
 try{
  assert.equal((await room()).items.length,0);
  await a.goto(base+'/#community');await has(a,'#wVerdict','Different behavior');await a.waitForSelector('#wPost');
  assert.equal(await a.locator('#wGot').innerText(),'Start the next sprint · 1 request');
  await has(a,'#eLevel','Simulated');
  await a.click('#eRun');await has(a,'#eLevel','Observed · Local receiver');await has(a,'#eReason','differs');
  assert.equal(await a.locator('#eLevels .reached').count(),3);
  await a.click('#wRepair');await has(a,'#wVerdict','Same behavior');
  await has(a,'#eLevel','Simulated');assert(await a.isHidden('#eSave'));
  await a.click('#eRun');await has(a,'#eLevel','Verified · Local receiver');await has(a,'#eLevel','0 requests');
  const check=await download(a,'#eSave');
  assert.equal(check.evidence.hardwareVerified,false);assert.equal(check.evidence.level,'verified');
  assert.equal((await room()).items.length,0);
  assert.equal((await download(a,'#wSaveR')).kind,'simulation');
  await a.click('#wTry');
  await load(a,check);await has(a,'#wStatus','Cannot use');await has(a,'#eLevel','Simulated');
  await a.selectOption('#eScenario','silent');await a.click('#eRun');await has(a,'#eLevel','Sent');
  await a.selectOption('#eScenario','stale');await a.click('#eRun');await has(a,'#eLevel','Observed');
  await has(a,'#eReason','No receipt matched');assert.equal(await a.locator('#eLevels [aria-current]').textContent(),'Observed');
  await a.selectOption('#eScenario','duplicate');await a.click('#eRun');await has(a,'#eReason','duplicate');
  await a.selectOption('#eScenario','wrong-slot');await a.click('#eRun');await has(a,'#eLevel','Search selected');
  await a.selectOption('#eScenario','silent');await a.click('#eRun');await has(a,'#eLevel','Sent');
  await a.selectOption('#wDigit','4');assert(await a.isHidden('#evidence'));
  await a.selectOption('#wDigit','1');await a.click('#wTry');await has(a,'#eLevel','Simulated');
  assert.equal(await a.inputValue('#eScenario'),'normal');
  const q=await download(a,'#wSaveQ');
  assert.deepEqual(q,cli(['ask','zero','square','micro','1']));
  const r=cli(['reply'],q);
  await a.click('#wPost');await a.click('#wCancel');
  assert.equal((await room()).items.length,0);
  assert.equal((await post({question:q},'https://example.org')).status,403);
  assert.equal((await post({question:{...q,from:'paper'}})).status,422);
  await a.click('#wPost');const request=await submit(a);const parent=request.item.id;
  await a.waitForURL(base+'/#community/'+parent);
  const duplicate=await (await post({question:q})).json();
  assert.equal(duplicate.item.id,parent);assert(!duplicate.token);
  assert.equal((await post({remove:parent,token:'incorrect'})).status,403);
  assert.equal((await post({parent,reply:{...r,action:'approve'}})).status,422);
  assert.equal((await post({parent,reply:{...r,kind:'verified'}})).status,422);
  assert.equal((await post({parent,reply:check})).status,422);
  assert.equal((await post({parent,reply:{...r,evidence:check.evidence}})).status,422);
  assert.equal((await post({parent,reply:{...r,question:{...q,key:'2'}}})).status,422);
  const inbox=cli(['inbox','square'],await room());assert.deepEqual(inbox,[{id:parent,question:q,observations:0,simulations:0}]);
  assert.deepEqual(cli(['inbox','zero'],await room()),[]);
  await b.goto(base+'/#community');await b.click('#wRows a');await has(b,'#wTitle','Shared request');
  assert(await b.locator('#wTarget').isDisabled());assert.equal(await b.locator('#wRows button').count(),0);
  await load(b,{...r,sent:1});await has(b,'#wStatus','Cannot use');
  await load(b,r);await has(b,'#wVerdict','Same behavior');
  await b.click('#wPost');await submit(b);
  await has(b,'#wRows','1 simulation');
  await b.click('#wManual');await b.fill('#wRev','r1.1');await b.selectOption('#wSeen','request');
  await b.click('#wReport button');await has(b,'#wVerdict','Different action type');
  await has(b,'#eLevel','Observed · Self-report');assert(await b.isHidden('#eRun'));
  assert.equal(await b.locator('#eLevels .reached').count(),1);
  assert(!await b.isVisible('#wInspect'));
  await b.click('#wPost');await submit(b);await has(b,'#wRows','1 hardware report');
  const snapshot=await room();
  assert.equal(snapshot.items.length,3);assert(!/owner|token/.test(JSON.stringify(snapshot)));
  const [results]=cli(['evidence','square'],snapshot);
  assert.deepEqual(results.unverifiedReports,[{mode:'micro',revision:'r1.1',observed:'request',expected:'selection',matchesTargetModel:false}]);
  assert(!results.needsHardwareReport&&!results.conflictingReports);
  const extra=structuredClone(snapshot.items.find(i=>i.reply?.kind==='observation'));
  extra.reply.observed='selection';
  assert(cli(['evidence','square'],{...snapshot,items:[...snapshot.items,extra]})[0].conflictingReports);
  extra.reply.revision='r2';
  assert(!cli(['evidence','square'],{...snapshot,items:[...snapshot.items,extra]})[0].conflictingReports);
  await a.click('#wRefresh');await has(a,'#wRows','1 hardware report');
  await a.locator('.wReplies button').filter({hasText:'Self-report'}).click();await has(a,'#wGot','r1.1');
  const report=await download(a,'#wSaveR');assert.equal(report.kind,'observation');
  await b.locator('.wReplies').filter({hasText:'Self-report'}).getByText('Withdraw').click();await submit(b);
  await has(b,'#wRows','0 hardware reports');
  await a.locator('#wRows').getByText('Withdraw').click();await submit(a);
  assert.equal((await room()).items.length,0);
  await b.reload();await has(b,'#wStatus','no longer available');
  await a.goto(local);await has(a,'#wTitle','Local example');
  assert(!await a.isVisible('#wPost'));await load(a,q);await has(a,'#wTitle','Imported request');
  await load(a,report);await has(a,'#wGot','r1.1');
  await a.click('#wTry');await has(a,'#wVerdict','Same behavior');
  await a.click('#eRun');await has(a,'#eLevel','Verified · Local receiver');
  await a.click('.wAside summary');await has(a,'#wEvidence','evidence square');
  for(const width of [320,360,375,390,430,700,701,820,881,960,1100,1440]){
   await a.setViewportSize({width,height:800});
   assert(await a.evaluate(()=>document.body.scrollWidth<=innerWidth&&
    [...document.querySelectorAll('#eLevels li')].every(e=>e.scrollWidth<=e.clientWidth+1)&&
    [...document.querySelectorAll('.wAside pre')].every(e=>e.scrollWidth<=e.clientWidth+1)),'overflow '+width)
  }
  await a.selectOption('#wTarget','circle');await a.selectOption('#wDigit','8');await a.selectOption('#wReplyMode','micro');
  await a.click('#wTry');await has(a,'#wGot','Demo layout approved');await has(a,'#wWant','No agent assigned');
  await has(a,'#wVerdict','Different behavior');assert(!await a.isVisible('#wRepair'));
  await a.click('#wInspect');await a.waitForSelector('#bTrace');
  assert.deepEqual(errs,[]);console.log('OK · Workshops · '+cases+' mode comparisons, two isolated browsers, agent JSON, reports, withdrawal and offline')
 }finally{await a.close();await b.close()}
}
