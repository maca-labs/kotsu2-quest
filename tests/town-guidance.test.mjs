import test from 'node:test';
import assert from 'node:assert/strict';
import {getTownWalkGuide,drawTownWalkGuide} from '../js/town-guidance.js';
import {getTownLayout} from '../js/towns.js';
import {drawPerson,move} from '../js/world.js';
import {getExpeditionWalkGuide,getRpgSpawn,stepRpgMap} from '../js/rpg-world.js';
import {activeStep,createState,dispatch,parseSave,totalXp} from '../js/engine.js';
import {getStoryGuide} from '../js/story-guide.js';

test('every town guides a new traveler to the named house using actual walkable steps',()=>{
 for(let chapter=0;chapter<=6;chapter++)for(const start of [[12,10],[12,16]]){
  let state=dispatch(createState(),{type:'CHAPTER',id:`CH-${chapter}`},1000);Object.assign(state.worldState,{x:start[0],y:start[1]});
  const guide=getStoryGuide(state),before=JSON.stringify(state),route=getTownWalkGuide(state,guide),door=getTownLayout(chapter).buildings.find(b=>b.id==='client').door;
  assert.ok(route.text.includes(guide.houseName));assert.ok(route.path.length<40);assert.equal(JSON.stringify(state),before);
  let count=0;
  while(state.worldState.x!==door.x||state.worldState.y!==door.y+1){
   const next=getTownWalkGuide(state,guide);assert.match(next.text,/[↑←→↓].*へ\d+歩/);assert.ok(next.next);assert.equal(move(state,next.next.dx,next.next.dy),true);assert.ok(++count<40);
  }
  assert.match(getTownWalkGuide(state,guide).text,/上で入ろう/);assert.equal(totalXp(state),0);assert.deepEqual(state.financialScenarios,JSON.parse(before).financialScenarios);
 }
});

test('bridge directions avoid water, walls and guests from every reachable outdoor tile',()=>{
 for(let chapter=0;chapter<=6;chapter++){
  const layout=getTownLayout(chapter),state=createState();state.currentChapter=layout.chapterId;const guide=getStoryGuide(state),queue=[[12,16]],seen=new Set(['12,16']);
  for(let i=0;i<queue.length;i++){
   const [x,y]=queue[i];Object.assign(state.worldState,{x,y});const route=getTownWalkGuide(state,guide);assert.ok(route?.next);
   if(!/上で入ろう/.test(route.text)){const next=structuredClone(state);assert.equal(move(next,route.next.dx,route.next.dy),true,`${chapter} ${x},${y}`);}
   for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const next=structuredClone(state);if(!move(next,dx,dy))continue;const {x:xx,y:yy}=next.worldState,k=`${xx},${yy}`;if(!seen.has(k)){seen.add(k);queue.push([xx,yy]);}}
  }
 }
});

test('non-walking missions and unreachable positions never invent a walking direction',()=>{
 const state=createState();for(const type of ['resume','boss','chapter'])assert.equal(getTownWalkGuide(state,{action:{type}}),null);
 assert.equal(getTownWalkGuide(state,{action:{type:'house',id:'missing'}}),null);
 state.worldState.x=NaN;assert.equal(getTownWalkGuide(state,getStoryGuide(state)),null);
 state.worldState.x=-9;state.worldState.y=-9;assert.equal(getTownWalkGuide(state,getStoryGuide(state)).next,null);
});

function capture(){
 const rects=[],labels=[];
 const ctx={clearRect(){},save(){},restore(){},scale(){},translate(){},measureText:txt=>({width:txt.length*10}),
  fillText(label){labels.push(label);},
  fillRect(...args){assert.ok(args.every(Number.isFinite));rects.push([...args,this.fillStyle]);}};
 return {canvas:{getContext:()=>ctx},ctx,rects,labels};
}
test('destination flags and walking points are optional and never mutate progress',()=>{
 for(let chapter=0;chapter<=6;chapter++){
  const state=createState();state.currentChapter=`CH-${chapter}`;const before=JSON.stringify(state),{canvas,rects}=capture();
  const flags=()=>rects.filter(r=>r[4]==='#ffe08b').length,steps=()=>rects.filter(r=>r[4]==='#ffdf67').length;
  const guide=getStoryGuide(state),route=getTownWalkGuide(state,guide);
  drawTownWalkGuide(canvas,state,guide);assert.equal(flags(),6);assert.equal(steps(),route.path.length-1);
  rects.length=0;drawTownWalkGuide(canvas,state,guide,false);assert.equal(flags(),0);assert.equal(steps(),0);
  drawTownWalkGuide(canvas,state,{action:{type:'resume'}});assert.equal(flags(),0);assert.equal(JSON.stringify(state),before);
 }
});

test('every town routes to its gate and the traveler renders above the threshold',()=>{
 const guide={action:{type:'expedition'}};
 for(let i=0;i<=6;i++){
  const state=dispatch(createState(),{type:'CHAPTER',id:'CH-'+i},1000);
  const start=getTownWalkGuide(state,guide);
  if(i===3)assert.equal(start.directions,'右2歩 → 下5歩 → 左2歩 → 下2歩');
  for(let index=0;index<start.path.length-1;index++){
   const {path,next}=getTownWalkGuide(state,guide);
   assert.equal(path.length,start.path.length-index);
   assert.ok(move(state,next.dx,next.dy));
  }
  const {x,y,direction,walkFrame}=state.worldState;
  assert.deepEqual([x,y],[12,16]);
  assert.match(getTownWalkGuide(state,guide).text,/南門.*下へ1歩/);
  const scene=capture(),hero=capture();
  drawTownWalkGuide(scene.canvas,state,guide);
  drawPerson(hero.ctx,x*16,y*16-9,state.avatar,direction,walkFrame,state.equippedItems);
  assert.deepEqual(scene.rects.slice(-hero.rects.length),hero.rects);
 }
});

test('street and cave guides count actual straight segments and find the return route',()=>{
 const state=createState();state.activeQuestKey='FX-01';
 const record=state.questStates['FX-01']={questId:'FX-01',completed:false};
 const street=getRpgSpawn('world','town:CH-3'),cave=getRpgSpawn('cave:CH-3');
 assert.equal(getExpeditionWalkGuide(street,state,'CH-3').directions,'右6歩 → 下2歩');
 assert.equal(getExpeditionWalkGuide(cave,state,'CH-3').directions,'上12歩');
 assert.equal(getExpeditionWalkGuide(cave,state),null);
 record.completed=true;
 assert.equal(getExpeditionWalkGuide(cave,state).directions,'下1歩');
 let here=getRpgSpawn('world','cave:CH-3');
 const back=getExpeditionWalkGuide(here,state);
 assert.equal(back.path.length,10);assert.match(back.text,/報告.*通貨の港/);
 for(const {dx,dy}of back.path){
  const result=stepRpgMap(here,dx,dy);assert.ok(result.moved);here=result.location;
  if(result.transition)assert.equal(result.transition.mapId,'town:CH-3');
 }
 assert.deepEqual([here.x,here.y],[48,36]);
});

test('the harbor plaque and packing boards appear after a matching report and persist on reload',()=>{
 for(const [chapterId,quests]of [['CH-3',[['FX-01','出港準備'],['FX-02','出港準備'],['FX-03','出港']]],['CH-4',[['TC-01',null],['TC-02','台紙']]]]){
  let state=createState(),previous=null;
  const act=command=>{state=dispatch(state,command,1000);};
  const landmark=()=>{
   const frame=capture(),before=structuredClone(state);
   drawTownWalkGuide(frame.canvas,state,getStoryGuide(state));
   assert.deepEqual(state,before);
   return frame.labels.find(label=>['出港準備','出港','台紙'].includes(label))??null;
  };
  act({type:'START'});act({type:'CHAPTER',id:chapterId});
  assert.equal(landmark(),null);
  for(const [id,label]of quests){
   act({type:'NPC',index:0,chapterId,reportFor:null});
   if(id==='FX-01')act({type:'SAVE_OFFER'});
   act({type:'ACCEPT',id,timed:false});
   while(activeStep(state)){
    const step=activeStep(state);
    act({type:'STEP',id:step.id,value:step.type==='check'?true:step.value??true});
   }
   assert.equal(landmark(),previous);
   act({type:'NPC',index:0,chapterId,reportFor:null});assert.equal(landmark(),previous);
   act({type:'NPC',index:0,chapterId,reportFor:id,reportKey:id});assert.equal(landmark(),label);
   state=parseSave(JSON.stringify(state));assert.equal(landmark(),label);
   previous=label;
  }
 }
});

test('harbor visitors leave both narrow walking lanes open',()=>{
 const state=createState();state.currentChapter='CH-3';Object.assign(state.worldState,{x:12,y:16});
 let route=getTownWalkGuide(state,{houseName:'港バー',action:{type:'house',id:'tavern'}});assert.ok(route.path.length<=16,route.path.length);
 Object.assign(state.worldState,{x:12,y:10});route=getTownWalkGuide(state,{houseName:'武具店',action:{type:'house',id:'shop'}});assert.ok(route.path.length<=11,route.path.length);assert.match(route.text,/武器・防具店/);
 assert.deepEqual(getTownLayout(3).npcs.slice(2),[[8,10],[17,9]]);
});
