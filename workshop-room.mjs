import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFileSync,existsSync,writeFileSync,renameSync} from 'node:fs';
import {model} from './workshop-agent.mjs';
const hash=t=>createHash('sha256').update(t).digest('hex');
const keys=(p,s)=>p&&typeof p==='object'&&Object.keys(p).sort().join(',')===s;
export function openRoom(file){
 let items=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];
 const save=next=>{
  writeFileSync(file+'.new',JSON.stringify(next),{mode:0o600});
  renameSync(file+'.new',file);items=next
 };
 const view=({owner,...item})=>item;
 function handle(send,p){
  if(p===undefined)return send(200,{format:model.version,boards:model.names,items:items.map(view)});
  if(keys(p,'remove,token')){
   const found=items.find(r=>r.id===p.remove);
   if(!found||typeof p.token!=='string'||hash(p.token)!==found.owner)return send(403,{});
   save(items.filter(r=>r!==found&&r.parent!==found.id));
   return send(200,{removed:true})
  }
  let body;
  if(keys(p,'question')&&model.validQuery(p.question)){
   const q=p.question;
   body={question:model.query(q.from,q.target,q.mode,q.key)};
  }else if(keys(p,'parent,reply')){
   const target=items.find(r=>r.id===p.parent&&r.question);
   if(!target)return send(409,{});
   if(!model.validReply(p.reply,target.question))return send(422,{});
   const r=p.reply;
   body={parent:target.id,reply:r.kind==='simulation'?model.simulate(target.question,r.mode):
    {question:target.question,kind:r.kind,mode:r.mode,observed:r.observed,revision:r.revision}};
  }else return send(422,{});
  const old=items.find(({id,when,owner,...rest})=>JSON.stringify(rest)===JSON.stringify(body));
  if(old)return send(200,{item:view(old)});
  if(items.length>=400)return send(507,{});
  const token=randomBytes(24).toString('hex');
  const item={id:randomUUID(),when:new Date().toISOString(),owner:hash(token),...body};
  save([item,...items]);
  return send(201,{item:view(item),token})
 }
 return handle
}
