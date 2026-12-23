// The browser and gallery use the same deterministic, I/O-free keyboard contract.
// Changing the meaning of any key or effect requires an engine bump.
const keyboardEngine='keys-1';
const keyboardBoards=['zero','square','circle','knob','lcd'];
const keyboardAgents=['Workshop','Search','Design','Firmware','Display','Audio'];
const quickActions={1:'Start the next sprint',2:'Plan next steps',4:'Debug the issue',6:'Review changes',8:'Refactor this code'};
const keyboardModes=['micro','combos'];
const keyboardLimit=24;
const keyboardPrefixMs=4000;
const keyboardState=()=>({agent:0,sent:0,fast:0,armed:false,draft:false,reviewed:false});
function keyboardSurface(board,shell,commands){
 if(board==='zero')return [...'123A456B789C*0#D'];
 if(shell==='combos')return [...'12468A'];
 if(board==='circle'||board==='knob')return [...keyGroups[commands?1:0]];
 return [...keyGroups[0],...keyGroups[1]];
}
// Events are physical key labels or named UI actions. No text or host commands.
function keyboardStep(before,shell,map,input){
 const state={...before,armed:false};
 let action,effect;
 if(/^@[0-5]$/.test(input)){
  state.agent=Number(input[1]);state.draft=false;
  action='focus';effect=keyboardAgents[state.agent]+' selected'
 }else if(keyboardModes.includes(input)){
  shell=input;state.draft=false;action='mode';effect=shells[shell]+' selected'
 }else if(input==='wait'||input==='cancel'){
  action=before.armed?input:'idle';
  effect=!before.armed?'No shortcut pending':input==='wait'?'Shortcut expired':'Shortcut canceled'
 }else if(input==='A'){
  state.armed=true;action='prefix';effect='A selected · choose a number'
 }else if(input==='C'){
  action='unused';effect='Home controls are unassigned'
 }else{
  const key=assigned(map,shell,input);
  if(shell==='combos'){
   if(!quickActions[key])return null;
   if(before.armed){
    state.sent++;action='send-'+key;effect=keyboardAgents[state.agent]+' · '+quickActions[key]
   }else{action='unarmed';effect='Press A first, then '+input}
  }else if(keyGroups[0].includes(key)){
   state.agent=Number(key)-1;state.draft=false;
   action='select';effect='Selected '+keyboardAgents[state.agent]+' · no message'
  }else if(before.armed){action='unassigned';effect='No agent on this key'}
  else if(key==='7'){
   state.fast^=1<<state.agent;action='fast';effect='Fast mode '+(state.fast&(1<<state.agent)?'on':'off')
  }else if(key==='8'||key==='9'){
   if(state.agent||state.reviewed){action='no-review';effect='No pending demo request'}
   else{
    state.reviewed=true;action=key==='8'?'approve':'reject';
    effect=key==='8'?'Layout approved in demo':'Layout rejected in demo'
   }
  }else if(key==='0'){
   state.draft=true;action='draft';effect='Sample draft · Review the layout · mic off'
  }else if(key==='#'){
   if(state.draft){state.sent++;state.draft=false;action='submit';effect='Demo · Review the layout'}
   else{action='empty';effect='Empty draft · try Voice first'}
  }else if(key==='*'){action='new';effect='New chat preview · no account connected'}
  else return null;
 }
 return {state,shell,action,effect}
}
function keyboardCursor({shell,map,board}){
 return {board,shell,map,state:keyboardState(),commands:false}
}
// Both the saved test and the diagnostic receiver resolve the same physical input.
// The caller decides whether to commit this transition after checking the destination.
function keyboardTransition(cursor,input){
  if(typeof input!=='string')return null;
  let {state,shell,commands,board,map}=cursor;
  let page='';
  if(/^[0-9*#A]$/.test(input)){
   if(input==='A')commands=false;
   if(input!=='A'&&!keyboardSurface(board,shell,commands).includes(input)){
    // Round displays expose agents and commands on separate pages. Turning a
    // page cancels pending input, just like pressing the live bank button.
    if(!['circle','knob'].includes(board)||shell!=='micro'||!keyboardSurface(board,shell,!commands).includes(input))return null;
    commands=!commands;state={...state,armed:false};page=commands?'Commands':'Agents'
   }
  }else if(!/^@[0-5]$/.test(input)&&!['wait','cancel',...keyboardModes].includes(input))return null;
  const next=keyboardStep(state,shell,map,input);
  if(!next)return null;
  if(next.shell!==shell)commands=false;
  ({state,shell}=next);
  const {agent,sent,fast,armed,draft,reviewed}=state;
  const signature=[next.action==='mode'?shell:next.action,agent,sent,fast,+armed,+draft,+reviewed].join('/');
  const row={input,signature,effect:next.effect,agent:keyboardAgents[agent],sent,shell,page};
  return {cursor:{board,shell,map,state,commands},row,action:next.action}
}
function keyRun(config,steps){
 const {board,map,bits}=config;
 let cursor=keyboardCursor(config);
 const {shell}=config;
 const rows=[];
 if(!keyboardBoards.includes(board)||!keyboardModes.includes(shell)||!validMap(map)||
    !Number.isInteger(bits)||bits<0||bits>15||!checkParts(board,shell,bits).ready)return {rows,error:'Complete the keyboard kit first.'};
 if(!Array.isArray(steps)||!steps.length||steps.length>keyboardLimit)return {rows,error:'Choose 1–24 steps.'};
 for(const input of steps){
  const next=keyboardTransition(cursor,input);
  if(!next)return {rows,error:'Step '+(rows.length+1)+' is unavailable in '+shells[cursor.shell]+'.'};
  cursor=next.cursor;rows.push(next.row)
 }
 return {rows}
}
function makeKeyTest({board,bits,shell,map},steps){
 const run=keyRun({board,bits,shell,map},steps);
 if(run.error)return null;
 return {v:1,engine:keyboardEngine,board,bits,shell,map,steps:[...steps],expected:run.rows.map(r=>r.signature)}
}
