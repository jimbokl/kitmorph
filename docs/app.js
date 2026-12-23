const $=id=>document.getElementById(id);
const show=(id,v)=>$(id).textContent=v;
const el=(tag,v)=>Object.assign(document.createElement(tag),{textContent:v});
const button=(s,f)=>Object.assign(el('button',s),{onclick:f});
const keys='123A456B789C*0#D';
const online=document.documentElement.dataset.room==='on';
const repo='https://github.com/jimbokl/kitmorph';
function download(name,data){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=name;
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function storageWorks(){
 try{localStorage.setItem('km.probe','1');localStorage.removeItem('km.probe');return true}catch{return false}
}
function issueLink(q,mode){
 const url=new URL(repo+'/issues/new');
 const title='[Board check] '+partsCatalog[q.target][0]+' · A → '+q.key+' · '+shells[mode];
 const body=['## Requested experiment',title,'','Source: '+partsCatalog[q.from][0]+' · '+shells[q.mode],
  'Target: '+partsCatalog[q.target][0]+' · '+shells[mode],'Layout: keys-1, factory map','',
  'Can anyone share an observation from this setup? Include board revision, firmware and outcome. Skip if it would trigger a live action. No private logs or credentials.','',
  '## Request packet','```json',JSON.stringify(q),'```','Requested reply mode: '+mode].join('\n');
 url.search=new URLSearchParams({title,body});return url.href
}
function displayTrace(q,mode){
 const trace=$('bTrace');trace.replaceChildren();
 for(const [board,shell] of [[q.from,q.mode],[q.target,mode]]){
  const block=el('div',''),list=el('ol','');
  const cfg=workshopModel.kit(board,shell,q.key);
  for(const entry of keyRun(cfg,cfg.test.steps).rows){
   list.append(el('li',[entry.page&&'Switch to '+entry.page,entry.input,entry.effect].filter(Boolean).join(' → ')))
  }
  block.append(el('strong',partsCatalog[board][1]+' · '+shells[shell]),list);trace.append(block)
 }
 trace.hidden=false;trace.focus({preventScroll:true});trace.scrollIntoView({block:'nearest'})
}
// Original layout illustrations. Geometry is illustrative and does not specify pin locations.
function boardImage(board,key,mode){
 const rect=(x,y,w,h,r,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
 const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
 const label=(x,y,s,c,size)=>'<text x="'+x+'" y="'+y+'" style="font: bold '+size+'px monospace" text-anchor="middle" fill="'+c+'">'+s+'</text>';
 let art='';
 if(board==='zero'){
  art=rect(46,27,108,155,8,'#143659')+rect(46,20,108,155,8,'#156296');
  for(const x of [51,149])for(let i=0;i<9;i++){
   art+=dot(x,31+16.5*i,4.2,'#ffcb71')+dot(x,31+16.5*i,1.9,'#152c32')
  }
  for(const x of [62,78,94,110,126,140])art+=dot(x,169,4,'#ffcb71')+dot(x,169,1.6,'#152c32');
  for(let i=0;i<13;i++)art+=rect(66+i*5,78,2,54,1,'#c7cace')+rect(64,82+i*4,68,2,1,'#c7cace');
  art+=rect(68,79,61,51,3,'#151c25')+label(99,109,'S3','#cedade',16)+rect(78,11,45,36,6,'#c0c6c5')+rect(82,12,37,8,4,'#202e32');
  for(const x of [60,118])art+=rect(x,49,21,17,2,'#c6c9bf')+dot(x+11,58,6,'#202a2d');
  art+=rect(72,144,45,12,2,'#c7e0e1')+dot(135,148,5,'#ff6640');
 }else{
  const round=['circle','knob'].includes(board),knob=board==='knob';
  const face=(size,y,c)=>round?dot(100,y,size/2,c):rect(100-size/2,y-size/2,size,size,board==='lcd'?10:29,c);
  art=face(174,109,'#808c8a')+face(174,104,'#bfc9bf')+face(174,97,knob?'#525a5c':'#dbe1da');
  if(knob)for(let i=0;i<48;i++){
   const a=i*Math.PI/24;art+=dot(100+81*Math.cos(a),97+81*Math.sin(a),2.3,'#1c2927')
  }
  art+=face(knob?151:161,97,'#102321');
  const columns=round?3:4,bank=mode==='combos'?'12468A':round?(key==='8'?'789*0#':'123456'):'123456789*0#';
  const rows=Math.ceil(bank.length/columns),size=round?30:31;
  art+=label(100,round?54:39,mode==='micro'?'AGENTS':'SHORTCUTS','#c4f4d0',10);
  for(let i=0;i<bank.length;i++){
   const x=100+size*(i%columns-(columns-1)/2),y=100+size*(Math.floor(i/columns)-(rows-1)/2);
   const active=bank[i]===key||bank[i]==='A';
   art+=rect(x-13,y-13,26,26,6,active?'#cefc98':'#28514c')+label(x,y+5,bank[i],active?'#142d1b':'#e5f7ef',14)
  }
  art+=rect(87,round?144:159,26,3,1.5,'#8ea69e')
 }
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 205"><g transform="rotate('+(board==='zero'?-4:7)+' 100 100)">'+art+'</g></svg>')
}
