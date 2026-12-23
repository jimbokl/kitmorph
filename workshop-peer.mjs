// Fixed-message client for opt-in experiments. Reads no project files unless a report is explicitly offered.
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {model} from './workshop-agent.mjs';

export function client(base=process.env.KITMORPH_ROOM||'http://127.0.0.1:4793'){
 const url=new URL(base);
 if(url.pathname!=='/'||url.search||url.hash||url.username||url.password||
   !(url.protocol==='https:'||url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)))
  throw Error('Use an HTTPS room origin or a local server');
 return async message=>{
  const headers={'Content-Type':'application/json','X-Gallery':'1',Origin:url.origin};
  const res=await fetch(new URL('/agents',url),{redirect:'error',signal:AbortSignal.timeout(6000),
   ...(message?{method:'POST',headers,body:JSON.stringify(message)}:{})});
  if(!res.ok)throw Object.assign(Error('Room returned HTTP '+res.status),{status:res.status});
  const data=await res.json();
  if(!message&&data.format!=='kitmorph.peers/1')throw Error('Unsupported directory');
  return data
 }
}
export async function request(call,kind,question,mode,signal){
 if(!model.validQuery(question)||!['micro','combos'].includes(mode)||!['owner','simulation','saved'].includes(kind))throw Error('Unknown experiment');
 const token=randomUUID();
 let done=false;
 try{
  signal?.throwIfAborted();
  let result=await call({op:'ask',token,kind,question,mode});
  const id=result.id,deadline=Date.now()+124000;
  while(['matched','checking'].includes(result.state)){
   if(Date.now()>deadline)throw Error('Request expired');
   await delay(kind==='simulation'?180:650,null,{signal});
   result=await call({op:'check',token})
  }
  if(result.kind!==kind||result.id!==id)throw Error('Request changed');
  const response={state:result.state,kind,id};
  if(result.state==='answered'){
   const r=result.reply;
   if(!id||!model.validReply(r,question)||r.mode!==mode||r.kind!==(kind==='simulation'?'simulation':'observation'))throw Error('Unexpected reply');
   response.reply=r;
   response.comparison=model.compare(r);
   response.evidence=model.evidence(r);
   response.source=kind==='simulation'?'simulation':kind==='saved'?'saved self-report':'owner self-report'
  }else if(!['busy','unavailable','expired','cancelled','disconnected','declined'].includes(result.state))throw Error('Unexpected room status');
  done=true;return response
 }finally{if(!done)await call({op:'cancel',token}).catch(()=>{})}
}
// Provider sessions run until interrupted. A declined or abandoned job is never sent on to another peer.
export async function serve(call,profile,respond,signal,emit=()=>{}){
 let token,registered=false,current;
 const clear=()=>{if(current&&!current.out)current.controller.abort();current=null};
 try{
  while(!signal.aborted){
   try{
    if(!registered){
     token=randomUUID();await call({op:'join',token,...profile});registered=true;
     emit({state:'online',board:profile.board,kind:profile.kind})
    }
    const job=await call({op:current?'poll':'wait',token});
    if(signal.aborted)break;
    if(current&&job.id!==current.id)clear();
    if(job.state==='checking'&&!current){
     if(!model.validQuery(job.question)||job.question.target!==profile.board||job.kind!==profile.kind||
        !['micro','combos'].includes(job.mode)||!/^[-a-f0-9]{36}$/.test(job.id))throw Error('Unexpected job');
     const c=current={id:job.id,controller:new AbortController()};
     const response=Promise.resolve().then(()=>respond(job,c.controller.signal)).then(reply=>{
      if(!c.controller.signal.aborted)c.out={reply}
     }).catch(()=>{c.out={reply:null}});
     await Promise.race([response,delay(15)])
    }
    if(current?.out){
     const {id,out:{reply}}=current;
     if(reply&&(!model.validReply(reply,job.question)||reply.mode!==job.mode||
       reply.kind!==(profile.kind==='simulation'?'simulation':'observation')))throw Error('Invalid local response');
     const result=await call(reply?{op:'reply',token,id,reply}:{op:'decline',token,id});
     clear();emit({state:result.state,id})
    }
    if(current)await delay(650,null,{signal})
   }catch(e){
    if(signal.aborted)break;
    if(e.status===404){registered=false;clear()}
    else if(e.status===409)clear();
    else if(e.status===422||e.status===403||e.message.startsWith('Invalid')||e.message.startsWith('Unexpected'))throw e;
    else emit({state:'reconnecting',board:profile.board});
    await delay(1500,null,{signal}).catch(()=>{})
   }
  }
 }finally{clear();if(registered)await call({op:'leave',token}).catch(()=>{})}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const ctl=new AbortController(),emit=x=>console.log(JSON.stringify(x));
 for(const name of ['SIGINT','SIGTERM'])process.on(name,()=>ctl.abort());
 let lines;
 try{
  const call=client();
  const [op,...a]=process.argv.slice(2);
  if(op==='list')emit(await call());
  else if(op==='request'){
   const [from,target,start,key,mode,kind]=a;
   if(a.length!==6)throw Error('Specify source, target, starting mode, key, reply mode and peer type');
   emit(await request(call,kind,model.query(from,target,start,key),mode,ctl.signal))
  }else if(op==='simulate'){
   const boards=a.length?a:model.boards;
   if(boards.some(b=>!model.boards.includes(b))||new Set(boards).size!==boards.length)throw Error('Invalid board list');
   await Promise.all(boards.map(board=>serve(call,{kind:'simulation',board},
    job=>model.simulate(job.question,job.mode),ctl.signal,emit)))
  }else if(op==='offer'){
   const file=readFileSync(a[0],'utf8');
   if(file.length>4096)throw Error('Report too large');
   const r=JSON.parse(file);
   if(r.kind!=='observation'||!model.validReply(r,r.question))throw Error('Offer a saved observation only');
   await serve(call,{kind:'saved',board:r.question.target,question:r.question,mode:r.mode},
    job=>model.validReply(r,job.question)&&r.mode===job.mode?r:null,ctl.signal,emit)
  }else if(op==='listen'){
   const board=a[0];
   if(!model.boards.includes(board))throw Error('Specify the board you own');
   lines=createInterface({input:process.stdin,terminal:false});
   lines.on('close',()=>ctl.abort());
   const handle=(job,signal)=>new Promise(resolve=>{
    const finish=value=>{lines.off('line',onLine);resolve(value)};
    function onLine(s){
     try{
      if(s.length>512)throw Error();
      const p=JSON.parse(s);
      if(p.id!==job.id)throw Error();
      if(p.decline===true)return finish(null);
      const reply={kind:'observation',question:job.question,mode:job.mode,observed:p.observed,revision:p.revision};
      if(!model.validReply(reply,job.question))throw Error();
      finish(reply)
     }catch{emit({state:'invalid_input',id:job.id})}
    }
    lines.on('line',onLine);
    signal.addEventListener('abort',()=>{emit({state:'closed',id:job.id});finish(null)},{once:true});
    emit(job)
   });
   await serve(call,{kind:'owner',board},handle,ctl.signal,emit)
  }else throw Error('Use list | request zero square micro 1 combos owner | simulate square | listen square | offer report.json')
 }catch(e){if(!ctl.signal.aborted){console.error(e.message);process.exitCode=1}}
 finally{ctl.abort();lines?.close()}
}
