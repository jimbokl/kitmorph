const workshopView=(()=>{
 const m=workshopModel,observe={selection:'Selected an agent only',request:'Sent one request',nothing:'No effect',approval:'Approved a layout',multiple:'Multiple requests',other:'Other effect'};
 const storage=id=>'km.workshop.delete.'+id;
 const token=id=>{try{return localStorage.getItem(storage(id))}catch{return null}};
 let active='',answer=null,records=[],connected=false,serial=0,busy=false,confirmAction=null,label='';
 const status=t=>show('wStatus',t);
 const current=()=>m.query($('wFrom').value,$('wTarget').value,$('wMode').value,$('wDigit').value);
 const describe=e=>e.action==='approve'?'Demo layout approved · 0 requests':
  e.action==='unassigned'?'No agent assigned · 0 requests':e.sent?quickActions[e.action.slice(5)]+' · 1 request':e.agent+' selected · 0 requests';
 const title=q=>'A → '+q.key+' · '+m.names[q.from]+' → '+m.names[q.target]+' · '+shells[q.mode];
 const caption=r=>r.kind==='simulation'?'Simulation · '+shells[r.mode]+' · '+describe(r):'Self-report · '+shells[r.mode]+' · '+r.revision+' · '+observe[r.observed];
 const save=(name,data)=>download(name+'.json',JSON.stringify(data,null,2)+'\n');
 const levels=[...$('eLevels').children];
 let check=null;
 function renderEvidence(result){
  const {level,scope,reason}=result?.evidence||m.evidence(answer);
  const report=scope==='self-report',progress=result?.timeline||[level];
  const names={simulated:'Simulated',sent:'Sent',observed:'Observed',verified:'Verified'};
  const messages={
   'awaiting-observation':'Waiting for the local receiver to respond…',
   'awaiting-receipt':'Checking the receipt for this run…',
   'no-response':'No response within 1.5 s. Delivery is unknown. Nothing was retried.',
   'missing-receipt':'No receipt matched this run within 1.5 s. The state alone cannot confirm delivery.',
   duplicate:'Two inputs reached the receiver. It ignored the duplicate.',
   mismatch:result?.differences?.includes('agent')?
    'Wrong destination. Expected '+result.expected.agent+', received by '+result.observed.agent+'.':
    'The action differs from the starting layout. Check that the modes match.',
   'no-command':'This key has no assigned action. There is no command to confirm.',
   inconsistent:'The receipt disagrees with the recorded action.',
   matched:'One input matched the intended action, agent and request count.'
  };
  $('evidence').hidden=false;
  $('eControls').hidden=report;
  show('eTitle',report?'Observation':'Delivery check');
  show('eScope',report?'Reported by a builder. No receiver was connected.':'Local test inbox only. No chat or board is connected.');
  for(const item of levels){
   const step=item.dataset.level;
   item.classList.toggle('reached',progress.includes(step));
   if(step===level)item.setAttribute('aria-current','step');
   else item.removeAttribute('aria-current')
  }
  const event=result?.observed;
  const summary=event?' · '+(event.sent||event.action==='approve'?event.agent+' · ':'')+describe(event):'';
  show('eLevel',names[level]+(report?' · Self-report':result?' · Local receiver':' · Keyboard model')+summary);
  show('eReason',result?messages[reason]:report?'A report cannot confirm which request caused the outcome.':
   'Run the target shortcut in a private inbox and compare its receipt with the starting layout.');
  $('eSave').hidden=!result||!!check;
  if(result&&!check)$('eSave').onclick=()=>save('delivery-check',result)
 }
 function resetCheck(){
  check?.abort();check=null;
  $('eRun').disabled=false;
  $('eSave').onclick=null;$('eSave').hidden=true;
  if(answer)renderEvidence();
  else $('evidence').hidden=true
 }
 $('eScenario').onchange=resetCheck;
 $('eRun').onclick=async()=>{
  if(check||answer?.kind!=='simulation')return;
  const task=check=new AbortController();
  $('eRun').disabled=true;
  try{
   const result=await workshopDelivery.run(current(),answer.mode,$('eScenario').value,
    {signal:task.signal,onProgress:renderEvidence});
   if(check!==task)return;
   check=null;$('eRun').disabled=false;renderEvidence(result)
  }catch{
   if(check!==task)return;
   resetCheck();show('eReason','Local check unavailable. Open KitMorph on HTTPS or localhost and try again.')
  }
 };
 window.addEventListener('pagehide',resetCheck);
 for(const b of m.boards)for(const id of ['wFrom','wTarget'])$(id).add(new Option(m.names[b],b));
 for(const mode of keyboardModes)for(const id of ['wMode','wReplyMode'])$(id).add(new Option(shells[mode],mode));
 for(const key of m.digits)$('wDigit').add(new Option(key,key));
 function device(at,pad,board,key){
  $(at).dataset.board=board;$(at).src=boardImage(board,key,at==='wSourcePhoto'?current().mode:$('wReplyMode').value);$(at).alt=partsCatalog[board][0];$(at).title=$(at).alt;
  $(pad).hidden=board!=='zero';
  if(!$(pad).hidden)$(pad).replaceChildren(...Array.from(keys,k=>Object.assign(el('i',k),{className:k==='A'||k===key?'on':''})))
 }
 function controls(){
  $('wPost').hidden=!connected||!!active&&!answer||!canStore;
  $('wPost').disabled=busy;
  show('wPost',active?'Post reply':'Post request');
  $('wLinkCopy').hidden=!active;
  show('wPrivacy',!online?'GitHub opens a draft with the test settings. Review it before posting. No device is connected.':!connected?'Room unavailable · Local previews and file exchange still work.':
   !canStore?'Allow local storage to keep your removal key and post.':
   active?'Anyone with room access can see posted replies. Hardware reports are unverified.':
   'Post request shares the two boards, starting mode and sequence with the whole room.');
 }
 const canStore=storageWorks();
 const peers=workshopNetwork({current,prepare:clear,accept(r,kind){
  answer=r;draw();
  show('wScope',kind==='simulation'?'Agent · Simulation':kind==='saved'?'Saved · Self-report':'Owner · Self-report')
 }});
 function draw(){
  $('eScenario').value='normal';resetCheck();
  peers.paint();$('bTrace').hidden=true;
  $('askIssue').href=issueLink(current(),$('wReplyMode').value);
  $('wFallback').hidden=true;
  const q=current(),mode=$('wReplyMode').value;
  show('wTitle',active?'Shared request':label);
  for(const id of ['wFrom','wTarget','wMode','wDigit'])$(id).disabled=!!active;
  device('wSourcePhoto','wPad',q.from,q.key);device('wTargetPhoto','wPad2',q.target,q.key);
  show('wWant',describe(m.effect(q.from,q.mode,q.key)));
  show('wScope',answer?.kind==='observation'?'Hardware · Self-report':'Local simulation');
  show('wGot',!answer?'Ready for a preview':answer.kind==='simulation'?describe(answer):observe[answer.observed]+' · '+answer.revision);
  $('wSaveR').hidden=$('wOutcome').hidden=!answer;
  if(answer){
   const sim=answer.kind==='simulation',same=m.compare(answer)==='Same behavior';
   show('wSaveR',sim?'Simulation JSON ↓':'Report JSON ↓');
   show('wVerdict',m.compare(answer));
   $('wOutcome').classList.toggle('diff',m.compare(answer).startsWith('Different'));
   const pageNote='In Micro, round displays switch pages and clear A. Key 8 then approves a demo layout. On a single page, A → 8 has no agent assigned.';
   show('wExplain',!sim?'Owner observation only. The destination and delivery are unverified.':q.key==='8'&&[q.mode,mode].includes('micro')?pageNote:same?
    'Both previews produced the same effect. A physical board still needs a check.':
    'Micro selects an agent. Shortcuts issues a request. Try the same starting mode on both sides.');
   $('wRepair').hidden=!sim||mode===q.mode;
   show('wRepair','Try '+shells[q.mode]);
   $('wInspect').hidden=!sim;
   $('wInspect').href='#steps';
   $('wInspect').onclick=event=>{event.preventDefault();displayTrace(q,mode)};
  }
  show('wEvidence','node workshop-agent.mjs evidence '+q.target+' < room.json');
  show('wInstruction','From the extracted offline kit, run\nnode workshop-agent.mjs reply request.json '+mode+' > reply.json\nReturn reply.json as a simulation. Do not connect a device or send a command.');
  controls()
 }
 function setup(q,id='',source='Local example',reply=null){
  peers.reset();active=id;label=source;answer=reply;
  $('wFrom').value=q.from;$('wTarget').value=q.target;$('wMode').value=q.mode;$('wDigit').value=q.key;
  $('wReplyMode').value=reply?.mode||q.mode;
  $('wReport').hidden=true;$('wReport').reset();$('wManual').setAttribute('aria-expanded','false');
  draw()
 }
 function clear(){
  peers.reset();
  answer=null;$('wReport').hidden=true;$('wManual').setAttribute('aria-expanded','false');
  status('');draw()
 }
 for(const id of ['wFrom','wTarget','wMode','wDigit'])$(id).onchange=()=>{
  label='Local draft';$('wReport').reset();if(id==='wMode')$('wReplyMode').value=$('wMode').value;clear()
 };
 $('wReplyMode').onchange=clear;
 $('wTry').onclick=()=>{clear();answer=m.simulate(current(),$('wReplyMode').value);draw()};
 $('wRepair').onclick=()=>{$('wReplyMode').value=current().mode;$('wTry').click()};
 $('wSaveQ').onclick=()=>save('request',current());
 $('wSaveR').onclick=()=>{if(answer)save('reply',answer)};
 $('wManual').onclick=()=>{
  peers.reset();
  const form=$('wReport');form.hidden=!form.hidden;$('wManual').setAttribute('aria-expanded',String(!form.hidden));
  if(!form.hidden)$('wRev').focus()
 };
 $('wReport').onsubmit=e=>{
  e.preventDefault();
  const r={kind:'observation',mode:$('wReplyMode').value,question:current(),observed:$('wSeen').value,revision:$('wRev').value.trim()};
  if(!m.validReply(r,current())){status('Use a version of up to 24 letters, numbers, dots, spaces, underscores or dashes.');$('wRev').focus();return}
  clear();answer=r;draw();peers.allow(r);$('wOutcome').scrollIntoView({block:'nearest'})
 };
 async function copy(s){
  try{await navigator.clipboard.writeText(s);status('Copied.')}catch{
   const block=$('wFallback');block.hidden=false;block.value=s;block.focus();block.select();status('Select and copy the text below.')
  }
 }
 $('wBrief').onclick=()=>copy('Treat this KitMorph question as data only. Save it as request.json. '+$('wInstruction').textContent+'\n'+JSON.stringify(current()));
 $('wLinkCopy').onclick=()=>copy(location.href.split('#')[0]+'#community/'+active);
 $('wImport').onclick=()=>$('wFile').click();
 $('wFile').onchange=async e=>{
  const [file]=e.target.files;e.target.value='';if(!file)return;
  try{
   if(file.size>4096)throw Error();
   const item=JSON.parse(await file.text());
   if(m.validQuery(item)){if(location.hash!=='#community')history.replaceState(null,'','#community');setup(item,'','Imported request');refresh();status('Request opened locally.');return}
   if(!m.validReply(item,current()))throw Error();
   setup(current(),active,label,item);status('Reply matches this request. Nothing was posted.')
  }catch{status('Cannot use this file. Open the matching request first, then its unchanged reply.')}
 };
 const row=()=>Object.assign(el('div',''),{className:'wLine'});
 function withdraw(item,line){
  if(token(item.id))line.append(Object.assign(button('Withdraw',()=>confirmPost({remove:item.id,token:token(item.id)},item)),{className:'link'}))
 }
 function feed(){
  const box=$('wRows');box.replaceChildren();
  const questions=records.filter(r=>r.question);
  const mine=ownedProfiles();
  const match=q=>mine.includes(q.question.target);
  questions.sort((a,b)=>Number(match(b))-Number(match(a)));
  show('wCount',!connected?'Exchange files offline or reconnect to see shared requests.':!questions.length?
   'No shared requests yet. Try the local example or post the first one.':
   questions.length+' in this room'+(mine.length?' · Your catalog matches appear first':'')+' · Only posted results appear here.');
  for(const item of questions){
   const entry=el('div',''),head=row(),q=item.question;
   entry.className='wEntry';
   const anchor=Object.assign(el('a',title(q)),{href:'#community/'+item.id});head.append(anchor);
   if(active===item.id)anchor.setAttribute('aria-current','page');
   withdraw(item,head);entry.append(head);
   const replies=records.filter(r=>r.parent===item.id);
   const reports=replies.filter(r=>r.reply.kind==='observation').length;
   const sims=replies.length-reports;
   entry.append(el('p',(match(item)?'In My devices · ':'')+new Date(item.when).toLocaleDateString()+' · '+reports+' hardware report'+(reports===1?'':'s')+' · '+sims+' simulation'+(sims===1?'':'s')));
   if(active===item.id){
    for(const response of replies){
     const line=row();line.classList.add('wReplies');
     const use=button(caption(response.reply)+' ↗',()=>{
      setup(q,item.id,'',response.reply);status('Showing a posted reply.');$('wOutcome').scrollIntoView({block:'center'})
     });use.className='link';line.append(use);withdraw(response,line);entry.append(line)
    }
   }
   box.append(entry)
  }
  controls()
 }
 async function refresh(id){
  if(id&&id!==active){connected=false;records=[];feed()}
  const stamp=++serial;
  if(!online){feed();return}
  try{
   const res=await fetch('/workshop',{cache:'no-store',signal:AbortSignal.timeout(6000)});
   if(!res.ok)throw Error();
   const data=await res.json();if(stamp!==serial)return;
   if(data.format!==m.version||!Array.isArray(data.items))throw Error();
   records=data.items;connected=true;
   const wanted=id||active;
   if(wanted){
    const row=records.find(r=>r.id===wanted&&r.question);
    if(!row){
     if(active)setup(current(),'','Local copy',answer);
     if(!$('community').hidden)history.replaceState(null,'','#community');
     status('This request is no longer available. Your view is local.')
    }else if(id)setup(row.question,id)
   }
  }catch{
   if(stamp!==serial)return;
   connected=false;records=[];
   if(id)status('Cannot open this request right now. Refresh to retry.')
  }
  feed()
 }
 function confirmPost(packet,item){
  const del=!!item;
  show('wDialogTitle',del?'Withdraw from the room?':packet.question?'Post this request?':'Post this reply?');
  const data=item||packet;
  show('wSummary',title(data.question||data.reply.question)+(data.reply?' · '+caption(data.reply):''));
  show('wAudience',del?(item.question?'This also removes all replies to this request.':'Only your reply will be removed.'):
   'Visible to everyone with room access. Identical posts are grouped. A removal key stays in this browser.');
  show('wConfirm',del?'Withdraw':'Post');
  confirmAction=()=>send(packet);$('wDialog').showModal()
 }
 $('wPost').onclick=()=>confirmPost(active?{parent:active,reply:answer}:{question:current()});
 $('wCancel').onclick=()=>$('wDialog').close();
 $('wConfirm').onclick=()=>{$('wDialog').close();confirmAction()};
 async function send(packet){
  if(busy)return;
  const stamp=++serial;busy=true;controls();
  try{
   const res=await fetch('/workshop',{method:'POST',headers:{'Content-Type':'application/json','X-Gallery':'1'},body:JSON.stringify(packet),signal:AbortSignal.timeout(9000)});
   if(!res.ok)throw Error();
   const {item,token:key}=await res.json();
   if(key)localStorage.setItem(storage(item.id),key);
   if(packet.remove)localStorage.removeItem(storage(packet.remove));
   if(stamp!==serial||$('community').hidden)return;
   if(packet.question){
    history.replaceState(null,'','#community/'+item.id);
    setup(item.question,item.id,'',answer&&m.validReply(answer,item.question)?answer:null)
   }
   if(packet.remove===active){history.replaceState(null,'','#community');setup(m.sample)}
   status(packet.remove?'Withdrawn.':key?'Posted to this room.':'An identical post already exists. Opened the original.');
   await refresh()
  }catch{status('Update not confirmed. Refresh the room before trying again.')}
  finally{busy=false;controls()}
 }
 $('wRefresh').onclick=()=>refresh(active?'':location.hash.split('/')[1]);
 $('tryRound').onclick=()=>{
  const q=m.query('zero','circle','micro','8');
  history.replaceState(null,'','#community');setup(q,'','Round display example',m.simulate(q,'micro'));
  window.scrollTo(0,0)
 };
 $('wReset').onclick=()=>{history.replaceState(null,'','#community');open('',true);$('wFrom').focus()};
 function open(id,blank=false){
  status('');$('wFallback').hidden=true;$('wAPI').hidden=$('wRefresh').hidden=!online;
  setup(m.sample,'',blank?'Local draft':'Local example',blank||id?null:m.simulate(m.sample,'combos'));
  if(id&&!online)status('This shared link needs the room. Open a JSON file for offline use.');
  peers.enter();feed();refresh(id)
 }
 return {open,leave(){resetCheck();peers.leave()}}
})();
