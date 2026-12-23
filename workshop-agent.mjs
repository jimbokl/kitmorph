// Offline adapter. Only load our packaged JS files, never run input as a program.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {pathToFileURL} from 'node:url';
const src=['lab-data.js','keyboard.js','workshop-core.js'].map(file=>readFileSync(new URL('./docs/'+file,import.meta.url),'utf8')).join('\n');
export const model=runInNewContext(src+'\n;workshopModel');
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  const [action,...args]=process.argv.slice(2);
  const read=f=>{const s=readFileSync(f||0,'utf8');if(s.length>4096)throw Error('Packet too large');return JSON.parse(s)};
  let output;
  if(action==='inbox'||action==='evidence'){
   const [board]=args;
   if(!model.boards.includes(board))throw Error('Choose a board ID from the room index');
   const data=readFileSync(0,'utf8');
   if(data.length>1000000)throw Error('Room snapshot too large');
   const room=JSON.parse(data);
   if(room.format!==model.version||!Array.isArray(room.items)||room.items.length>400)throw Error('Invalid room snapshot');
   output=room.items.filter(row=>model.validQuery(row?.question)&&row.question.target===board)
    .map(({id,question})=>{
     if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid experiment ID');
     const replies=room.items.filter(row=>row?.parent===id&&model.validReply(row.reply,question));
     if(action==='evidence'){
      const reports=replies.filter(row=>row.reply.kind==='observation').map(({reply})=>{
       const {mode,revision,observed}=reply;
       const expected=model.actionType(model.effect(question.target,mode,question.key));
       return {mode,revision,observed,expected,matchesTargetModel:observed===expected}
      });
      return {id,question,unverifiedReports:reports,needsHardwareReport:!reports.length,
       conflictingReports:reports.some(a=>reports.some(b=>a.mode===b.mode&&a.revision===b.revision&&a.observed!==b.observed))}
     }
     return {id,question,observations:replies.filter(row=>row.reply.kind==='observation').length,
      simulations:replies.filter(row=>row.reply.kind==='simulation').length}
    })
  }else if(action==='ask')output=model.query(...args);
  else if(action==='reply'){
   const q=read(args[0]);
   output=model.simulate(q,args[1]||q.mode)
  }else if(action==='compare'){
   const q=read(args[0]),r=read(args[1]);
   if(!model.validReply(r,q))throw Error('Reply does not match request or model');
   output={kind:r.kind,comparison:model.compare(r),target:q.target,mode:r.mode}
  }else throw Error('Use inbox|evidence square < room.json | ask zero square micro 1 | reply question.json [micro|combos] | compare question.json answer.json');
  console.log(JSON.stringify(output,null,2))
 }catch(err){console.error(err.message);process.exitCode=1}
}
