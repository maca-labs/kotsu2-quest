import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,dispatch,activeStep,parseSave,getBossTasks,totalXp} from '../js/engine.js';
import {getStoryGuide} from '../js/story-guide.js';
import {validateScratchDescription} from '../js/points-challenge.js';
const roundtrip=state=>parseSave(JSON.stringify(state));
function journey(chapter){
 let n=1000, state=createState();
 function doIt(command){state=dispatch(state,command,++n);}
 doIt({type:'START'});doIt({type:'CHAPTER',id:chapter});
 const talk=(reportFor=null,reportKey=reportFor)=>doIt({type:'NPC',chapterId:chapter,index:0,reportFor,reportKey});
 const finish=id=>{
  talk();doIt({type:'ACCEPT',id});
  while(activeStep(state)){
   const step=activeStep(state);doIt({type:'STEP',recordKey:state.activeQuestKey,id:step.id,value:step.value??true});
  }
 };
 return {finish,talk,doIt,get s(){return state;}};
}
test('a directions conversation, another request, chapter switch and a boss cannot clear the client’s receipt',()=>{
 const j=journey('CH-4');
 j.finish('TC-01');j.finish('TC-02');
 j.talk();j.talk('TC-01');j.doIt({type:'CHAPTER',id:'CH-1'});j.doIt({type:'CHAPTER',id:'CH-4'});
 assert.equal(getStoryGuide(roundtrip(j.s)).recordKey,'TC-02');
 const cash=structuredClone(j.s.financialScenarios),xp=totalXp(j.s);
 for(const t of getBossTasks(j.s,'CH-4',1))for(const a of t.actions){
  j.doIt({type:'BOSS',id:'CH-4',taskId:t.id,actionId:a.id,challengeVersion:1,value:a.value});
 }
 assert.equal(totalXp(j.s),xp+50);assert.equal(getStoryGuide(roundtrip(j.s)).recordKey,'TC-02');
 j.talk('TC-02');j.talk('TC-02');
 assert.equal(getStoryGuide(roundtrip(j.s)).action.type,'chapter');
 assert.deepEqual(j.s.financialScenarios,cash);assert.equal(totalXp(j.s),xp+50);
});
test('report keys distinguish the two journey exits and an explicit null from a legacy NPC',()=>{
 const j=journey('CH-6');j.finish('HY-EXIT');
 const key=j.s.activeQuestKey;
 j.talk();j.talk('HY-EXIT','HY-EXIT:spot');j.talk('HY-EXIT','HY-EXIT:journey-main');
 assert.equal(getStoryGuide(roundtrip(j.s)).recordKey,key);
 j.talk('HY-EXIT',key);assert.notEqual(getStoryGuide(roundtrip(j.s)).recordKey,key);
 const earlier=journey('CH-0');earlier.finish('PR-01');earlier.doIt({type:'NPC',chapterId:'CH-0',index:0});
 assert.notEqual(getStoryGuide(roundtrip(earlier.s)).recordKey,'PR-01');
});
test('changed-condition answers preserve assistance, block blank input and count each hint once',()=>{
 const j=journey('CH-1');
 for(let n=1;n<=6;n++){const id='PO-0'+n;j.finish(id);j.talk(id);}
 const money=structuredClone(j.s.financialScenarios);
 const task=getBossTasks(j.s,'CH-1',1)[0],action=task.actions[0];
 const command={type:'BOSS',id:'CH-1',taskId:task.id,actionId:action.id,challengeVersion:1,hintLevel:2};
 assert.throws(()=>j.doIt(command));assert.throws(()=>j.doIt({...command,value:''}));
 j.doIt({...command,value:action.value});
 assert.throws(()=>j.doIt({...command,value:action.value}));assert.throws(()=>j.doIt({...command,challengeVersion:2,value:action.value}));
 assert.equal(roundtrip(j.s).bossStates['CH-1'].hintLevel,2);assert.deepEqual(j.s.financialScenarios,money);
});
test('an explicitly wrong scratch count contradicts the inspection',()=>{
 const expected='裏の左上に小さな傷があります。';
 assert.doesNotThrow(()=>validateScratchDescription(expected,'裏面の左上に小さな傷が１つあります。'));
 assert.throws(()=>validateScratchDescription(expected,'裏面の左上に小さな傷が3つあります。'));
});
