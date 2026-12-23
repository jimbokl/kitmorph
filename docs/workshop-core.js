// Fixed vocabulary shared by the browser, room and offline agent. No code or host commands in packets.
const workshopModel=(()=>{
 const version='kitmorph.workshop/1',digits=['1','2','4','6','8'];
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&
   Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const validQuery=q=>!!(exact(q,['format','from','target','mode','key'])&&q.format===version&&
  keyboardBoards.includes(q.from)&&keyboardBoards.includes(q.target)&&keyboardModes.includes(q.mode)&&digits.includes(q.key));
 function kit(board,mode,key){
  const cfg={board,shell:mode,bits:15,map:factoryMap};
  return {...cfg,intent:'keyboard',recipe:'ping',test:makeKeyTest(cfg,['A',key]),origin:''}
 }
 function effect(board,mode,key){
  const cfg=kit(board,mode,key);
  const end=keyRun(cfg,cfg.test.steps).rows[1],action=end.signature.split('/')[0];
  return {action,agent:end.agent,sent:end.sent}
 }
 function query(from,target,mode,key){
  const q={format:version,from,target,mode,key};
  if(!validQuery(q))throw Error('Unsupported request');
  return q
 }
 const equivalent=(a,b)=>validQuery(a)&&validQuery(b)&&['from','target','mode','key'].every(k=>a[k]===b[k]);
 function simulate(q,mode){
  if(!validQuery(q)||!keyboardModes.includes(mode))throw Error('Invalid experiment');
  return {question:q,kind:'simulation',mode,...effect(q.target,mode,q.key)}
 }
 function validReply(r,q){
  if(!equivalent(r?.question,q)||!keyboardModes.includes(r.mode))return false;
  if(r.kind==='simulation'){
   const model=simulate(q,r.mode);
   return exact(r,Object.keys(model))&&['sent','agent','action'].every(k=>r[k]===model[k])
  }
  return r.kind==='observation'&&exact(r,['question','kind','mode','observed','revision'])&&
   ['selection','request','nothing','approval','multiple','other'].includes(r.observed)&&
   typeof r.revision==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9. _-]{0,23}$/.test(r.revision)&&r.revision===r.revision.trim()
 }
 const actionType=e=>e.sent?'request':{select:'selection',approve:'approval',unassigned:'nothing'}[e.action];
 // Evidence is derived after validation. A saved packet cannot assert verification.
 function evidence(reply){
  if(!validReply(reply,reply?.question))throw Error('Invalid reply');
  return reply.kind==='simulation'?
   {level:'simulated',scope:'keyboard-model',hardwareVerified:false}:
   {level:'observed',scope:'self-report',hardwareVerified:false}
 }
 function compare(r){
  const q=r?.question;
  if(!validReply(r,q))throw Error('Invalid reply');
  const goal=effect(q.from,q.mode,q.key);
  if(r.kind==='observation')return r.observed===actionType(goal)?'Same action type':'Different action type';
  return ['sent','agent','action'].every(k=>r[k]===goal[k])?'Same behavior':'Different behavior'
 }
 const sample=query('zero','square','micro','1');
 return {version,digits,actionType,validQuery,validReply,sameQuery:equivalent,query,simulate,compare,evidence,effect,kit,sample,boards:keyboardBoards,
         names:Object.fromEntries(keyboardBoards.map(b=>[b,partsCatalog[b][1]]))}
})();
