import {createServer} from 'node:http';
import {mkdirSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openRoom} from './workshop-room.mjs';
import {createRelay} from './workshop-relay.mjs';

const root=fileURLToPath(new URL('./docs/',import.meta.url));
const port=Number(process.env.PORT||4793);
const dir=resolve(process.env.KITMORPH_DATA||'.local');
mkdirSync(dir,{recursive:true,mode:0o700});
const relay=createRelay(),room=openRoom(join(dir,'posts.json'));
const types={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',txt:'text/plain'};
const files=new Set(['index.html','base.css','workshop.css','app.js','keyboard.js','lab-data.js',
 'workshop-core.js','delivery.js','workshop-net.js','workshop-ui.js','boot.js','catalog.json','fonts/inter.woff2','fonts/Inter-license.txt']);
const local=['http://127.0.0.1:'+port,'http://localhost:'+port];
const origins=new Set(local);
if(process.env.KITMORPH_ORIGIN){
 const u=new URL(process.env.KITMORPH_ORIGIN);
 if(u.protocol!=='https:'||u.origin!==process.env.KITMORPH_ORIGIN)throw Error('Use an exact HTTPS origin');
 origins.add(u.origin)
}
const hosts=new Set([...origins].map(x=>new URL(x).host));
const server=createServer(async(req,res)=>{
 const send=(code,body,type='application/json')=>{
  if(res.destroyed||res.writableEnded)return;
  res.writeHead(code,{'Content-Type':type+(type.startsWith('font/')?'':'; charset=utf-8'),
   'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
   'Permissions-Policy':'microphone=(), camera=(), geolocation=()',
   'Content-Security-Policy':"default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data:"});
  res.end(req.method==='HEAD'?undefined:Buffer.isBuffer(body)?body:JSON.stringify(body))
 };
 try{
  if(!hosts.has(req.headers.host))return send(403,{});
  const path=req.url.split('?')[0];
  const api=path==='/agents'?relay.handle:path==='/workshop'?room:null;
  if(req.method==='GET'||req.method==='HEAD'){
   if(api)return api(send);
   const name=path==='/'?'index.html':path.slice(1);
   if(!files.has(name))return send(404,{});
   let content=readFileSync(join(root,name));
   if(name==='index.html')content=Buffer.from(content.toString().replace('data-room="off"','data-room="on"'));
   return send(200,content,types[name.split('.').pop()])
  }
  if(!api||req.method!=='POST')return send(404,{});
  if(!origins.has(req.headers.origin)||req.headers['content-type']!=='application/json'||req.headers['x-gallery']!=='1')return send(403,{});
  let s='';req.setEncoding('utf8');
  for await (const chunk of req){s+=chunk;if(s.length>2200)return send(413,{})}
  let packet;
  try{packet=JSON.parse(s)}catch{return send(400,{})}
  return api(send,packet)
 }catch{if(!res.headersSent)send(500,{})}
});
server.listen(port,'127.0.0.1',()=>console.log('KitMorph · '+local[0]));
