// Short-lived rendezvous only. No addresses, callback URLs, chat text or credentials in the directory.
import {randomUUID} from 'node:crypto';
import {model} from './workshop-agent.mjs';

const exact=(obj,fields)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).sort().join(',')===fields;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const kinds=['owner','simulation','saved'];
const mode=x=>['micro','combos'].includes(x);
const canonical=q=>model.query(q.from,q.target,q.mode,q.key);
const version='kitmorph.peers/1';
export function createRelay({now=Date.now,lease=24000,duration=120000,retain=45000}={}){
 const peers=new Map(),jobs=new Map();
 function finish(job,state,reply){
  if(!job.peer)return;
  job.peer.job=null;
  job.peer=null;job.state=state;
  job.until=now()+retain;
  if(reply)job.reply=reply;
 }
 function drop(peer){
  if(peer.job)finish(peer.job,'disconnected');
  peers.delete(peer.token);peer.wake?.()
 }
 function prune(){
  const time=now();
  for(const [key,job] of jobs)if(time>=job.until){
   if(job.peer)finish(job,'expired');
   else jobs.delete(key)
  }
  for(const peer of peers.values())if(time>=peer.until)drop(peer)
 }
 function summary(job){
  return {state:job.state,kind:job.kind,id:job.id,reply:job.reply}
 }
 function directory(){
  const boards=Object.fromEntries(model.boards.map(b=>[b,{owner:0,simulation:0,saved:0}]));
  for(const p of peers.values())if(!p.job)boards[p.board][p.kind]++;
  return {format:version,boards}
 }
 function handle(send,p){
  prune();
  if(p===undefined)return send(200,directory());
  const error=(status,reason)=>send(status,{error:reason});
  if(!uuid(p?.token))return error(422,'invalid_token');
  const {token,op,kind,board,question,mode:targetMode}=p;
  const peer=peers.get(token),job=jobs.get(token);
  if(op==='join'){
   if(!kinds.includes(kind)||!model.boards.includes(board))return error(422,'invalid_profile');
   const saved=kind==='saved';
   if(!exact(p,saved?'board,kind,mode,op,question,token':'board,kind,op,token')||
    (saved&&(!model.validQuery(question)||question.target!==board||!mode(targetMode))))return error(422,'invalid_profile');
   if(job||peer)return error(409,'already_registered');
   if(peers.size>=64)return error(429,'room_busy');
   peers.set(token,{token,board,kind,until:now()+lease,job:null,
     filter:saved?JSON.stringify([canonical(question),targetMode]):null});
   return send(201,{state:'online',lease})
  }
  if(op==='ask'){
   if(!exact(p,'kind,mode,op,question,token')||!kinds.includes(kind)||!mode(targetMode)||
      !model.validQuery(question))return error(422,'invalid_request');
   const q=canonical(question),filter=JSON.stringify([q,targetMode]);
   if(peer)return error(409,'role_conflict');
   if(job){
    if(job.kind!==kind||job.filter!==filter)return error(409,'request_changed');
    return send(200,summary(job))
   }
   if(jobs.size>=256)return error(429,'room_busy');
   const matches=[...peers.values()].filter(x=>x.kind===kind&&x.board===q.target&&(!x.filter||x.filter===filter));
   const dst=matches.find(x=>!x.job);
   if(!dst)return send(200,{state:matches.length?'busy':'unavailable',kind});
   const item={id:randomUUID(),peer:dst,kind,question:q,mode:targetMode,filter,state:'matched',until:now()+duration};
   jobs.set(token,item);dst.job=item;
   // Put the last matched responder at the back of the queue.
   peers.delete(dst.token);peers.set(dst.token,dst);
   dst.wake?.();return send(201,summary(item))
  }
  if(['check','cancel'].includes(op)&&exact(p,'op,token')){
   if(!job)return error(404,'unknown_request');
   if(op==='cancel')finish(job,'cancelled');
   return send(200,summary(job))
  }
  if(!peer)return error(404,'unknown_peer');
  if(op==='leave'&&exact(p,'op,token')){drop(peer);return send(200,{state:'offline'})}
  const j=peer.job;
  if((op==='poll'||op==='wait')&&exact(p,'op,token')){
   peer.until=now()+lease;
   const deliver=()=>{
    const active=peer.job;
    if(!active)return send(200,{state:'idle'});
    active.state='checking';
    return send(200,{state:'checking',id:active.id,question:active.question,mode:active.mode,kind:active.kind})
   };
   if(op==='poll'||j)return deliver();
   // Only one outstanding wait per provider. Wake it immediately when a match arrives.
   if(peer.wake)return error(409,'already_waiting');
   const wake=()=>{clearTimeout(sleeper);peer.wake=null;deliver()};
   const sleeper=setTimeout(wake,3800);sleeper.unref();
   peer.wake=wake;return
  }
  if(!j||!uuid(p.id)||j.id!==p.id||j.state!=='checking')return error(409,'stale_job');
  if(op==='decline'&&exact(p,'id,op,token'))finish(j,'declined');
  else if(op==='reply'&&exact(p,'id,op,reply,token')){
   const r=p.reply;
   const simulation=j.kind==='simulation';
   if(!model.validReply(r,j.question)||r.mode!==j.mode||
       r.kind!==(simulation?'simulation':'observation'))return error(422,'invalid_reply');
   finish(j,'answered',simulation?model.simulate(j.question,j.mode):r)
  }else return error(422,'invalid_operation');
  return send(200,{state:j.state})
 }
 // Also clear silent sessions when nobody is browsing.
 const timer=setInterval(prune,5000);timer.unref();
 return {handle,close:()=>clearInterval(timer)}
}
