import {getTownLayout} from './towns.js';
import {canWalkTown,renderWorld} from './world.js';
import {drawTownDoors} from './rooms.js';
import {describeWalkingPath,findWalkingPath,drawWalkingTrail,drawTownTravelFeatures,getTownTravelFeatures} from './rpg-world.js';

const north={dx:0,dy:-1,label:'上',arrow:'↑'},south={dx:0,dy:1,label:'下',arrow:'↓'};

// A house and the south gate both have a walkable approach followed by
// one real input to enter. Only the app's walk handler may trigger that move.
export function getTownWalkGuide(state,guide){
 const action=guide?.action,gate=action?.type==='expedition';
 if(!gate&&action?.type!=='house')return null;
 const layout=getTownLayout(state.currentChapter);
 const building=gate?null:layout.buildings.find(b=>b.id===action.id);
 const door=gate?getTownTravelFeatures(layout.chapterId).find(f=>f.type==='exit'):building?.door;
 const {x,y}=state.worldState??{};
 if(!door||!Number.isInteger(x)||!Number.isInteger(y))return null;
 const name=gate?'南門':building.id==='client'?guide.houseName??'依頼人の家':
  ({elder:'長老の家',church:'はじまりの教会',shop:'武器・防具店',tavern:'酒場'})[building.id];
 const finish=gate?south:north,approach={x:door.x,y:door.y-finish.dy};
 const path=findWalkingPath({x,y},approach,(a,b)=>canWalkTown(layout.chapterId,a,b));
 if(!path)return {name,building,text:`${name}へ。道が分からないときは「くわしく」。`,path:[],next:null};
 const route=describeWalkingPath(name,[...path,finish]);
 if(!path.length)route.text=gate?'南門から ↓ 下へ1歩で町の外へ':`${name}へ　↑ 上で入ろう`;
 return {...route,building};
}

function drawDestination(c,route){
 c.fillStyle='#ffe08b';
 if(!route.building){
  c.fillRect(182,258,3,30);c.fillRect(215,258,3,30);
  c.fillRect(182,257,8,4);c.fillRect(210,257,8,4);
  return;
 }
 const b=route.building,x=b.x*16,y=b.y*16,w=b.w*16,h=b.h*16;
 c.fillRect(x-1,y-1,w+2,2);c.fillRect(x-1,y+h-1,w+2,2);c.fillRect(x-1,y-1,2,h+2);c.fillRect(x+w-1,y-1,2,h+2);
 c.fillRect(x+3,y-10,2,10);c.fillRect(x+5,y-10,11,6);
}

// Compose the live scene in one pass so standing at a door never obscures
// the traveler. Previews still use renderWorld directly, without guidance.
export function drawTownWalkGuide(canvas,state,guide,showGuide=true){
 const route=showGuide?getTownWalkGuide(state,guide):null;
 renderWorld(canvas,state,{decorate(c){
  drawTownDoors(canvas,route?.building?.id==='client',guide?.houseName,state.currentChapter);
  drawTownTravelFeatures(canvas,state);
  if(!route)return;
  drawWalkingTrail(c,state.worldState,route);
  drawDestination(c,route);
 }});
}
