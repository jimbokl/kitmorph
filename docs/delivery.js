// A private MessageChannel connects the sender to a fresh, in-memory test inbox.
// Neither end reads room packets, accepts URLs, or performs outbound actions.
const workshopDelivery=(()=>{
 const format='kitmorph.delivery/1';
 const scenarios=['normal','silent','stale','wrong-slot','duplicate'];
 const agents=keyboardAgents;
 const differences=(a,b)=>['action','agent','sent'].filter(key=>a[key]!==b[key]);
 const exact=(obj,keys)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
 const binding=['format','runId','question','mode'];
 const matches=(a,b)=>a?.format===format&&a.runId===b.runId&&a.mode===b.mode&&
  workshopModel.sameQuery(a.question,b.question);

 // The receiver sees only the routed command. Count actual writes to its slots.
 // A second delivery of the same run is counted but never applied twice.
 function receive(port,scenario){
  const slots=new Map(agents.map(name=>[name,[]]));
  let first,attempts=0,selected,approvedBy,closed=false;
  port.onmessage=({data})=>{
   if(closed)return;
   if(data.type==='command'){
    attempts++;
    if(first)return;
    first=data;
    const {agent,action}=data;
    if(!slots.has(agent))return;
    if(/^send-[12468]$/.test(action))slots.get(agent).push(action);
    else if(action==='select')selected=agent;
    else if(action==='approve')approvedBy=agent;
    return
   }
   if(data.type!=='finish'||!first||data.runId!==first.runId)return;
   closed=true;
   if(scenario==='silent')return;
   const {runId,question,mode}=first;
   const inbox=[...slots].find(([,messages])=>messages.length);
   const effect={
    action:inbox?inbox[1][0]:selected?'select':approvedBy?'approve':'unassigned',
    agent:inbox?inbox[0]:selected||approvedBy||agents[0],
    sent:[...slots.values()].reduce((sum,list)=>sum+list.length,0)
   };
   const record={format,runId,question,mode,effect,attempts};
   port.postMessage({...record,type:'observation'});
   port.postMessage({...record,type:'receipt',runId:scenario==='stale'?crypto.randomUUID():runId})
  }
 }

 // Compare only events from the current port. A fresh observation alone cannot close a run.
 function run(question,mode,scenario='normal',{signal,onProgress=()=>{}}={}){
  const preview=workshopModel.simulate(question,mode);
  if(!scenarios.includes(scenario))throw Error('Unknown receiver scenario');
  const q=workshopModel.query(question.from,question.target,question.mode,question.key);
  const context={format,runId:crypto.randomUUID(),question:q,mode};
  const expected=workshopModel.effect(q.from,q.mode,q.key);
  const {port1:sender,port2:receiver}=new MessageChannel();
  const timeline=['simulated'];
  const start=performance.now(),limit=1500;
  let observed,attempts,timer,settled=false;
  return new Promise((resolve,reject)=>{
   function stop(){
    settled=true;
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
    sender.close();receiver.close()
   }
   function cancel(){stop();reject(signal.reason)}
   function report(reason){
    return {...context,question:{...q},scenario,expected:{...expected},observed:observed&&{...observed},attempts,timeline:[...timeline],
     differences:observed?differences(expected,observed):undefined,
     evidence:{level:timeline.at(-1),scope:'local-receiver',hardwareVerified:false,reason}}
   }
   function finish(reason){
    if(settled)return;
    stop();resolve(report(reason))
   }
   function expire(){finish(observed?'missing-receipt':'no-response')}
   if(signal?.aborted)return cancel();
   signal?.addEventListener('abort',cancel,{once:true});
   sender.onmessage=({data})=>{
    if(settled)return;
    if(performance.now()-start>=limit)return expire();
    if(!exact(data,[...binding,'type','effect','attempts'])||!matches(data,context)||
     !exact(data.effect,['action','agent','sent'])||!agents.includes(data.effect.agent)||
     !['select','approve','unassigned',...workshopModel.digits.map(n=>'send-'+n)].includes(data.effect.action)||
     !Number.isSafeInteger(data.effect.sent)||data.effect.sent<0||
     !Number.isSafeInteger(data.attempts)||data.attempts<1)return;
    if(data.type==='observation'){
     if(observed)return finish('duplicate');
     observed=data.effect;attempts=data.attempts;timeline.push('observed');
     onProgress(report('awaiting-receipt'));
     if(attempts!==1)return finish('duplicate');
    }else if(data.type==='receipt'&&observed){
     if(data.attempts!==attempts||differences(observed,data.effect).length)return finish('inconsistent');
     if(differences(preview,observed).length||differences(expected,observed).length)return finish('mismatch');
     if(observed.action==='unassigned')return finish('no-command');
     timeline.push('verified');finish('matched')
    }
   };
   try{
    receive(receiver,scenario);
    const agent=scenario==='wrong-slot'?agents[(agents.indexOf(preview.agent)+1)%agents.length]:preview.agent;
    const command={...context,type:'command',action:preview.action,agent};
    sender.postMessage(command);
    if(scenario==='duplicate')sender.postMessage(command);
    sender.postMessage({type:'finish',runId:context.runId});
    timer=setTimeout(expire,limit);
    timeline.push('sent');
    onProgress(report('awaiting-observation'))
   }catch(error){stop();reject(error)}
  })
 }
 return {run,scenarios}
})();
