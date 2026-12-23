// The directory contains counts only. Matching is explicit, never triggered by editing a draft.
function workshopNetwork({current,accept,prepare}){
 const m=workshopModel,local=!online||!window.crypto?.randomUUID;
 const targetMode=()=>$('wReplyMode').value;
 let ownReport=null;
 let open=false,directory=null,refreshId=0,timer=null,session=null,received=null;
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const tell=text=>show('wnStatus',text);
 async function api(data){
  const res=await fetch('/agents',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000),
   ...(data?{method:'POST',headers:{'Content-Type':'application/json','X-Gallery':'1'},body:JSON.stringify(data),keepalive:true}:{})});
  if(!res.ok)throw Error('Room unavailable');
  return res.json()
 }
 function paint(){
  $('wnPanel').hidden=local;
  const q=current();
  show('wnBrief','node workshop-peer.mjs request '+[q.from,q.target,q.mode,q.key,targetMode(),'owner'].join(' '));
  if(local||!open)return;
  const available=directory?.[q.target],hosting=session?.role==='host';
  $('wnOwner').classList.toggle('dark',Boolean(available?.owner||!available?.simulation));
  $('wnSimulation').classList.toggle('dark',Boolean(!available?.owner&&available?.simulation));
  show('wnName',hosting?'Offering '+m.names[session.board]:'Live agents · '+m.names[q.target]);
  const count=available?.owner||0;
  show('wnCount',session?.report?'Auto-reply · A → '+session.report.question.key+' · '+shells[session.report.mode]+' · '+session.report.revision:hosting?'This tab accepts one request at a time. Stop sharing to leave.':
    !available?'Checking availability…':count+' owner'+(count===1?'':'s')+' · '+available.simulation+' simulator'+(available.simulation===1?'':'s')+(available.saved?' · '+available.saved+' saved':'')+' available');
  $('wnPanel').classList.toggle('ready',Boolean(hosting||count||available?.simulation||available?.saved));
  $('wnStart').hidden=!!session;$('wnStop').hidden=!session;
  $('wnSaved').hidden=!available?.saved;
  $('wnReply').hidden=!hosting||!received;
  show('wnStop',hosting?'Stop sharing':'Cancel request');
  $('wnAuto').hidden=!ownReport;
 }
 async function refresh(){
  if(!open||local)return;
  clearTimeout(timer);
  const marker=++refreshId;
  try{
   const data=await api();
   if(refreshId!==marker)return;
   directory=data.format==='kitmorph.peers/1'?data.boards:null;
  }catch{if(refreshId!==marker)return;directory=null}
  paint();if(!directory&&!session)show('wnCount','Directory offline · retrying');
  timer=setTimeout(refresh,10000)
 }
 function end(message='',notify=true){
  const prev=session;session=null;received=null;
  if(prev&&notify)api({op:prev.role==='host'?'leave':'cancel',token:prev.token}).catch(()=>{});
  tell(message);paint();if(prev&&open)refresh()
 }
 function reset(){
  ownReport=null;
  if(session?.role!=='host'||session?.report)end();
  paint()
 }
 function leave(){
  open=false;refreshId++;clearTimeout(timer);directory=null;end()
 }
 const failures={declined:'The owner declined this request.',busy:'All matching agents are busy. Try again in a moment.',
  expired:'The two-minute window closed without a reply.',disconnected:'The other agent went offline.',cancelled:'Request cancelled.'};
 async function ask(kind){
  if(session||!open)return;
  const question=current(),mode=targetMode(),token=crypto.randomUUID();
  prepare();
  const req=session={role:'request',token};
  paint();tell('Finding a match for '+m.names[question.target]+'…');
  const start=performance.now();
  try{
   let res=await api({op:'ask',token,kind,question,mode});
   if(req!==session){if(res.id)api({op:'cancel',token}).catch(()=>{});return}
   const id=res.id;
   while(['matched','checking'].includes(res.state)){
    if(req!==session)return;
    if(performance.now()-start>124000){end(failures.expired);return}
    tell((res.state==='matched'?'Matched':'Checking')+' · '+m.names[question.target]+' · '+shells[mode]+' · A → '+question.key+
     (kind==='owner'?' · Waiting for an owner (up to 2 min)':''));
    await sleep(kind==='owner'?850:220);
    if(req!==session)return;
    res=await api({op:'check',token})
   }
   if(req!==session)return;
   if(res.state==='unavailable'){
    end(kind==='owner'?'No owner is available for this board. Post a request to ask later.':
     kind==='simulation'?'No simulator is online for this board. Run a local preview instead.':
     'No saved report matches this exact test and mode.',false);return
   }
   if(res.state!=='answered'){end(failures[res.state]||'No matching reply.',false);return}
   const r=res.reply;
   if(!id||res.id!==id||kind!==res.kind||!m.validReply(r,current())||r.mode!==targetMode()||
     r.kind!==(kind==='simulation'?'simulation':'observation'))throw Error();
   const elapsed=((performance.now()-start)/1000).toFixed(1);
   end((kind==='simulation'?'Simulator replied':kind==='owner'?'Owner replied':'Saved report returned')+' in '+elapsed+' s · Nothing posted.',false);
   accept(r,kind)
  }catch{if(req===session)end('Connection interrupted. No reply confirmed.')}
 }
 for(const kind of ['Owner','Simulation','Saved'])$('wn'+kind).onclick=()=>ask(kind.toLowerCase());
 $('wnStop').onclick=()=>end(session?.role==='host'?'Sharing stopped.':'Request cancelled.');
 $('wnOffer').onclick=()=>{
  $('wnBoard').value=current().target;
  $('wnDialog').showModal()
 };
 $('wnBack').onclick=()=>$('wnDialog').close();
 $('wnJoin').onclick=()=>{$('wnDialog').close();hostBoard($('wnBoard').value)};
 $('wnAuto').onclick=()=>{
  if(!ownReport)return;
  show('wnAutoDetails',m.names[ownReport.question.from]+' → '+m.names[ownReport.question.target]+
    ' · A → '+ownReport.question.key+' · '+shells[ownReport.question.mode]+' → '+shells[ownReport.mode]+
    ' · '+ownReport.revision+' · '+Array.from($('wnSeen').options).find(o=>o.value===ownReport.observed).text);
  $('wnPermission').showModal()
 };
 $('wnNo').onclick=()=>$('wnPermission').close();
 $('wnYes').onclick=()=>{
  $('wnPermission').close();
  if(ownReport)hostBoard(ownReport.question.target,ownReport)
 };
 async function hostBoard(board,report=null){
  if(session||!open)return;
  const token=crypto.randomUUID(),kind=report?'saved':'owner';
  const host=session={role:'host',board,token,report};
  let replies=0;
  paint();tell('Connecting…');
  try{
   await api({op:'join',board,kind,token,...(report?{question:report.question,mode:report.mode}:{})});
   if(host!==session){api({op:'leave',token}).catch(()=>{});return}
   tell(report?'Online · Auto-reply is on for this exact test.':'Online · Waiting for a request.');
   while(host===session){
    const job=await api({op:received?'poll':'wait',token});
    if(host!==session)return;
    if(job.state==='checking'&&job.id!==received?.id){
     if(!m.validQuery(job.question)||job.question.target!==board||
        !keyboardModes.includes(job.mode)||job.kind!==kind)throw Error();
     if(report){
      if(!m.validReply(report,job.question)||report.mode!==job.mode)throw Error();
      const receipt=await api({op:'reply',token,id:job.id,reply:report});
      if(host===session&&receipt.state==='answered')tell('Automatic replies sent · '+(++replies));
      continue
     }
     received=job;$('wnReply').reset();
     show('wnTask','A → '+job.question.key+' on '+m.names[board]+' in '+shells[job.mode]);
     tell('New request from '+m.names[job.question.from]+' · '+shells[job.question.mode]+'.');
     paint()
    }else if(job.state==='idle'&&received){
     received=null;tell('Request closed. Waiting for the next one.');paint()
    }
    if(received)await sleep(1150)
   }
  }catch{if(host===session)end('Sharing stopped. Check the connection and offer your board again.')}
 };
 async function respond(decline){
  const job=received,host=session;
  if(!job||!host||job.busy)return;
  const reply={kind:'observation',question:job.question,mode:job.mode,
   observed:$('wnSeen').value,revision:$('wnRev').value.trim()};
  if(!decline&&!m.validReply(reply,job.question)){tell('Enter a short board or firmware revision and select an outcome.');return}
  job.busy=true;
  try{
   await api({op:decline?'decline':'reply',id:job.id,token:host.token,...(decline?{}:{reply})});
   if(host===session&&job===received){
    received=null;tell(decline?'Request declined. Waiting for the next one.':'Self-report sent. Waiting for the next request.');paint()
   }
  }catch{if(host===session&&job===received){received=null;tell('Reply unconfirmed. The request may have closed.');paint()}}
 }
 $('wnReply').onsubmit=e=>{e.preventDefault();respond(false)};
 $('wnDecline').onclick=()=>respond(true);
 for(const board of m.boards)$('wnBoard').add(new Option(m.names[board],board));
 $('wnSeen').replaceChildren(...Array.from($('wSeen').options,o=>o.cloneNode(true)));
 function enter(){open=true;paint();refresh()}
 window.addEventListener('pagehide',leave);
 window.addEventListener('pageshow',e=>{if(e.persisted&&!$('community').hidden)enter()});
 return {enter,reset,leave,paint,allow(r){ownReport=r;paint()}}
}
