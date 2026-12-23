const partsCatalog={
 zero:['ESP32-S3-Zero','Zero + C425','4 × 4 keypad','matrix'],
 square:['ESP32-S3-Touch-AMOLED-2.16','AMOLED 2.16″','480 × 480 · touch','square'],
 circle:['ESP32-S3-Touch-AMOLED-1.75C','AMOLED 1.75C','466 × 466 · round','circle'],
 knob:['ESP32-P4-Knob-Touch-AMOLED-1.75X','Knob 1.75″','466 × 466 · dial','circle'],
 paper:['ESP32-S3-ePaper-1.54','e-Paper 1.54″ V2','200 × 200 · mono','paper'],
 lcd:['ESP32-S3-Touch-LCD-4','Touch LCD 4″','480 × 480 · panel','square']
};
const shells={micro:'Micro',combos:'Shortcuts'};
function checkParts(board,shell,bits){
 return {ready:(bits&12)===12&&(board!=='zero'||bits===15)}
}
const keyGroups=['123456','789*0#','12468'];
const factoryMap=keyGroups.map(group=>[...group].map((_,i)=>i).join('')).join('');
function validMap(value){
 if(typeof value!=='string'||value.length!==factoryMap.length)return false;
 return [0,6,12].every((offset,i)=>[...value.slice(offset,offset+keyGroups[i].length)].sort().join('')===factoryMap.slice(offset,offset+keyGroups[i].length))
}
function assigned(map,shell,key){
 const g=shell==='combos'?2:shell==='micro'?(keyGroups[0].includes(key)?0:1):-1;
 if(g<0||!keyGroups[g].includes(key))return key;
 return keyGroups[g][Number(map[g*6+keyGroups[g].indexOf(key)])]
}
