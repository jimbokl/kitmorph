const owned=new Set();
try{const ids=JSON.parse(localStorage.getItem('kitmorph.hardware.v1')||'[]');if(Array.isArray(ids))for(const id of ids)owned.add(id)}catch{}
const ownedProfiles=()=>[...owned].filter(b=>workshopModel.boards.includes(b));
let catalogData,mineOnly=false;
function renderCatalog(){
 if(!catalogData)return;
 const query=$('query').value.toLowerCase().trim(),group=$('group').value;
 const matches=row=>Object.values(row).flat().join(' ').toLowerCase().includes(query);
 const cards=$('cards');cards.replaceChildren();
 const projects=new Set();
 for(const d of catalogData.devices){
  const id=d.preview||d.id;
  if(mineOnly&&!owned.has(id))continue;
  const rows=catalogData.projects.filter(p=>p.model===d.model&&(!group||group===p.category)&&(matches(d)||matches(p)));
  if(!rows.length&&(!matches(d)||group))continue;
  for(const p of rows)projects.add(p.source);
  const card=el('article','');
  const link=(name,url)=>Object.assign(el('a',name+' ↗'),{href:url,target:'_blank',rel:'noopener noreferrer'});
  card.append(el('span',d.brand+' · '+d.chip),el('h2',d.model),el('strong',d.display),el('p',d.features));
  const links=el('div','');links.append(link('Documentation',d.docs),link('Product',d.url));card.append(links);
  const own=button(owned.has(id)?'In my devices ✓':'+ My devices',()=>{
   if(owned.has(id))owned.delete(id);else owned.add(id);
   try{localStorage.setItem('kitmorph.hardware.v1',JSON.stringify([...owned]))}catch{}
   if(mineOnly)renderCatalog();else{own.textContent=owned.has(id)?'In my devices ✓':'+ My devices';own.setAttribute('aria-pressed',String(owned.has(id)))}
  });own.setAttribute('aria-pressed',String(owned.has(id)));card.append(own);
  if(d.preview)card.append(button('Try layout →',()=>{location.hash='#try/'+d.preview}));
  for(const p of rows){
   const item=el('details','');item.append(el('summary',p.title),el('p',p.goal),el('p',[p.stack,...p.parts].join(' · ')),
    el('p',p.note),link('Source',p.source),el('p','License at catalog date · '+p.license));card.append(item)
  }
  cards.append(card)
 }
 show('count',cards.children.length+' device'+(cards.children.length===1?'':'s')+' · '+projects.size+' project'+(projects.size===1?'':'s')+' · '+catalogData.snapshot)
}
async function loadCatalog(){
 if(!catalogData){
  try{
   const r=await fetch('./catalog.json');
   if(!r.ok)throw Error();
   catalogData=await r.json();
   if($('group').options.length===1)for(const key of [...new Set(catalogData.projects.map(p=>p.category))].sort())$('group').add(new Option(key,key))
  }catch{show('count','Open the catalog through the local server with npm start, or download the JSON file.');return}
 }
 renderCatalog()
}
$('query').oninput=renderCatalog;$('group').onchange=renderCatalog;
$('mine').onclick=()=>{mineOnly=!mineOnly;$('mine').setAttribute('aria-pressed',String(mineOnly));renderCatalog()};
$('wStatic').hidden=online;$('wFeed').hidden=!online;$('roomExtras').hidden=false;
function route(){
 const [page,id]=location.hash.slice(1).split('/');
 const catalog=page==='catalog';
 workshopView.leave();
 for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
 $('community').hidden=catalog;$('catalog').hidden=!catalog;
 for(const key of ['catalog','sandbox'])$(key+'Link').removeAttribute('aria-current');
 $((catalog?'catalog':'sandbox')+'Link').setAttribute('aria-current','page');
 if(catalog)loadCatalog();
 else{
  workshopView.open(page==='community'&&/^[0-9a-f-]{36}$/.test(id)?id:'');
  if(page==='try'&&workshopModel.boards.includes(id)){
   $('wTarget').value=id;$('wTarget').dispatchEvent(new Event('change'));$('wTry').click()
  }
 }
 window.scrollTo(0,0)
}
addEventListener('hashchange',route);route();
