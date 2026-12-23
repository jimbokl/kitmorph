import {chromium} from 'playwright-core';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {workshopTest} from './check-workshop.mjs';
import {peerTest} from './check-peers.mjs';

const port=process.env.TEST_PORT||'14893',base='http://127.0.0.1:'+port;
const folder=mkdtempSync(join(tmpdir(),'kitmorph-'));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,KITMORPH_DATA:folder}});
let browser;
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Test server failed to start')})]);
 browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(base+'/'))errors.push(req.url())});
 await page.goto(base+'/#catalog');
 await page.waitForSelector('#cards article');
 assert.equal(await page.locator('#cards article').count(),36);
 assert.equal(await page.locator('#cards details').count(),58);
 await page.fill('#query','C425');
 assert.equal(await page.locator('#cards details').count(),1);
 await page.getByText('Try layout →').click();await page.waitForSelector('#wTry');
 assert.equal(await page.inputValue('#wTarget'),'zero');
 const issue=new URL(await page.locator('#askIssue').getAttribute('href'));
 assert.equal(issue.pathname,'/jimbokl/kitmorph/issues/new');
 assert.match(issue.searchParams.get('body'),/"target":"zero"/);
 assert.deepEqual(errors,[]);
 await page.close();
 await workshopTest(browser,base);
 await peerTest(browser,base,folder);
}finally{
 await browser?.close();
 if(server.exitCode===null)server.kill();
 rmSync(folder,{recursive:true,force:true})
}
