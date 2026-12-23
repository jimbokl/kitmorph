import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
import {readFileSync} from 'node:fs';
import {model,delivery} from '../workshop-agent.mjs';
import {client,request} from '../workshop-peer.mjs';

const data=JSON.parse(readFileSync(new URL('../docs/catalog.json',import.meta.url),'utf8'));
const server=new McpServer({name:'kitmorph',version:'0.2.0'});
const local={readOnlyHint:true,openWorldHint:false};
const board=z.enum([...model.boards]),mode=z.enum(['micro','combos']);
const setup={from:board,target:board,mode:mode.describe('Source mode'),key:z.enum([...model.digits]),replyMode:mode};
const query=p=>model.query(p.from,p.target,p.mode,p.key);
const output=(value,isError=false)=>({content:[{type:'text',text:JSON.stringify(value)}],isError});
server.registerTool('kitmorph_catalog',{
 description:'Look up ESP32 boards and project leads from the local catalog. Project references are not hardware test results.',
 inputSchema:{query:z.string().max(100).default(''),offset:z.number().int().min(0).default(0)},annotations:local
},({query,offset})=>{
 const has=row=>Object.values(row).flat().join(' ').toLowerCase().includes(query.trim().toLowerCase());
 const rows=data.devices.flatMap(d=>{
  const projects=data.projects.filter(p=>p.model===d.model&&(has(d)||has(p)));
  return projects.length||has(d)?[{...d,projects}]:[]
 });
 return output({snapshot:data.snapshot,total:rows.length,boards:rows.slice(offset,offset+5),nextOffset:offset+5<rows.length?offset+5:null})
});
server.registerTool('kitmorph_compare',{
 description:'Simulate A followed by a key on two keyboard layouts. Returns predicted actions only. No hardware commands.',
 inputSchema:setup,annotations:local
},p=>{
 const q=query(p),result=model.simulate(q,p.replyMode);
 return output({source:'simulation',expected:model.effect(q.from,q.mode,q.key),result,comparison:model.compare(result),evidence:model.evidence(result)})
});
server.registerTool('kitmorph_check_delivery',{
 description:'Test a shortcut in a fresh local inbox. Verified applies only to this private software receiver. No hardware, chat or room traffic.',
 inputSchema:{...setup,scenario:z.enum([...delivery.scenarios]).default('normal')},annotations:local
},async(p,ctx)=>output(await delivery.run(query(p),p.replyMode,p.scenario,{signal:ctx.signal})));
server.registerTool('kitmorph_check_reply',{
 description:'Check a JSON reply against a KitMorph request. An observation remains an unverified self-report.',
 inputSchema:{question:z.unknown(),reply:z.unknown()},annotations:local
},({question,reply})=>{
 if(!model.validQuery(question)||!model.validReply(reply,question))return output({valid:false},true);
 return output({valid:true,source:reply.kind==='observation'?'self-report':'simulation',comparison:model.compare(reply),evidence:model.evidence(reply)})
});
// No network tools are advertised until the operator explicitly chooses a room at startup.
if(process.env.KITMORPH_ROOM){
 const call=client();
 server.registerTool('kitmorph_available',{
  description:'Read aggregate responder counts in the configured room.',inputSchema:{},annotations:{readOnlyHint:true,openWorldHint:true}
 },async()=>output(await call()));
 server.registerTool('kitmorph_request',{
  description:'Send one experiment to one room participant. Only use when authorized to share these board IDs, key and modes. No fallback or automatic retry.',
  inputSchema:{...setup,kind:z.enum(['owner','simulation','saved'])},
  annotations:{readOnlyHint:false,openWorldHint:true,destructiveHint:false,idempotentHint:false}
 },async(p,ctx)=>output(await request(call,p.kind,query(p),p.replyMode,ctx.signal)))
}
await server.connect(new StdioServerTransport());
