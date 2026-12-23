import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';
const entry=fileURLToPath(new URL('./server.mjs',import.meta.url));

test('SDK client can browse, simulate and validate with no remote tools by default',async()=>{
 const client=new Client({name:'kitmorph-test',version:'1'});
 await client.connect(new StdioClientTransport({command:process.execPath,args:[entry]}));
 try{
  const {tools}=await client.listTools();
  assert.deepEqual(tools.map(x=>x.name).sort(),['kitmorph_catalog','kitmorph_check_delivery','kitmorph_check_reply','kitmorph_compare']);
  const run=async(name,args)=>JSON.parse((await client.callTool({name,arguments:args})).content[0].text);
  assert.equal((await run('kitmorph_catalog',{query:'C425'})).boards[0].preview,'zero');
  const data=await run('kitmorph_compare',{from:'zero',target:'square',mode:'micro',key:'1',replyMode:'combos'});
  assert.equal(data.comparison,'Different behavior');
  assert.equal(data.evidence.level,'simulated');
  const setup={...data.result.question,replyMode:'micro'};
  delete setup.format;
  const verified=await run('kitmorph_check_delivery',setup);
  assert.deepEqual(verified.evidence,{level:'verified',scope:'local-receiver',hardwareVerified:false,reason:'matched'});
  const wrong=await run('kitmorph_check_delivery',{...setup,scenario:'wrong-slot'});
  assert.equal(wrong.evidence.level,'observed');
  assert.notEqual(wrong.runId,verified.runId);
  assert.equal((await run('kitmorph_check_reply',{question:verified.question,reply:verified})).valid,false);
  const pair={question:data.result.question,reply:data.result};
  assert.equal((await run('kitmorph_check_reply',pair)).valid,true);
  const report={question:pair.question,mode:'micro',kind:'observation',observed:'selection',revision:'r1'};
  const checked=await run('kitmorph_check_reply',{question:pair.question,reply:report});
  assert.deepEqual(checked.evidence,{level:'observed',scope:'self-report',hardwareVerified:false});
  pair.reply.sent=0;
  assert.equal((await run('kitmorph_check_reply',pair)).valid,false)
 }finally{await client.close()}
});
