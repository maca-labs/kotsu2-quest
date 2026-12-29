import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,activeStep,dispatch,parseSave,totalXp} from '../js/engine.js';
import {quests,stepById} from '../js/content.js';
import {shoppingCard,shopStep,checkShopping,quoteGift,orderTotals} from '../js/shop-practice.js';
const tasks=quests.filter(q=>q.chapterId==='CH-1');
const gates={
 P013:'registration-mail',P021:'A',P024:'B',P027:'A',P032:'offer',
 P037:100,P038:0,P043:'DEMO',P045:2000,P052:'mall',P054:'PQ-001',P055:15,
 P058:'PQ-001',P060:'overdue',P062:'offer-conditions',P064:'points',P069:'A',P071:300,P077:'received'
};
test('Haru: all six jobs require explicit choices, no default selection or leaked answers',()=>{
 assert.equal(tasks.length,6);
 assert.equal(tasks.flatMap(q=>q.stepIds).length,77);
 for(const q of tasks)assert.ok(q.stepIds.some(id=>gates[id]!==undefined));
 const found=[];
 for(const id of tasks.flatMap(q=>q.stepIds)){
  const step=stepById[id],card=shoppingCard(step),view=shopStep(step);
  if(/^P02[0-7]$/.test(id))assert.doesNotMatch(JSON.stringify(view.details),/＝|−100円分|−400円分/);
  if(!card)continue;
  found.push(id);
  assert.equal(view.instruction,card.goal);
  assert.notEqual(view.instruction,step.instruction);
  for(const blank of [undefined,'','  '])assert.throws(()=>checkShopping(step,blank));
  assert.equal(checkShopping(step,gates[id]),gates[id]);
  if(card.choices){
   assert.equal(card.choices.filter(o=>o.value===gates[id]).length,1);
   for(const option of card.choices)if(option.value!==gates[id])assert.throws(()=>checkShopping(step,option.value),/。|！|？/);
  }
 }
 assert.deepEqual(found,Object.keys(gates));
});
test('gift estimates, coupon and eligible amount include timing and fee boundaries',()=>{
 for(const n of [100,200,300]){
  assert.deepEqual(quoteGift('A',n),{amount:n,remaining:300-n,days:30,planned:true});
  assert.deepEqual(quoteGift('B',n),{amount:n/100*110,remaining:300-n,days:7,planned:false});
 }
 for(const n of [-100,0,99,101,250,400,NaN])assert.ok(quoteGift('A',n).error);
 assert.match(quoteGift('C',300).error,/500P.*200P/);
 assert.deepEqual(orderTotals(100,2000,100),{eligible:1900,payment:2000,short:100});
 assert.deepEqual(orderTotals(0),{eligible:2000,payment:2000,short:0});
 assert.throws(()=>checkShopping(stepById.P055,14),/待つ/);
 assert.throws(()=>checkShopping(stepById.P055,16),/過ぎ/);
 assert.throws(()=>checkShopping(stepById.P071,'2e2'));
 assert.equal(checkShopping(stepById.P055,'１５'),15);
 assert.equal(checkShopping(stepById.P058,'ｐｑー００１'),'PQ-001');
 assert.equal(checkShopping(stepById.P071,'３００'),300);
});
function play(modern){
 let state=createState(),clock=3000;
 const apply=c=>{state=dispatch(state,c,++clock);};
 apply({type:'START'});apply({type:'CHAPTER',id:'CH-1'});apply({type:'NPC',index:0,chapterId:'CH-1',reportFor:null});
 for(const q of tasks){
  apply({type:'ACCEPT',id:q.id});
  while(activeStep(state)){
   const step=activeStep(state),id=step.id;
   const ask=modern&&Object.hasOwn(gates,id);
   const command={type:'STEP',id,value:ask?gates[id]:step.value??true,recordKey:q.id,...(ask?{shoppingVersion:1}:{})};
   if(ask){
    const before=JSON.stringify(state);
    assert.throws(()=>apply({...command,value:''}));
    assert.throws(()=>apply({...command,value:'99999'}));
    assert.equal(JSON.stringify(state),before);
   }
   apply(command);
   if(id==='P037')assert.equal(state.phoneState.formDrafts['PO-03'].coupon,100);
   if(id==='P038')assert.equal(state.phoneState.formDrafts['PO-03'].coupon,0);
   if(ask){
    assert.throws(()=>apply(command));
    state=parseSave(JSON.stringify(state));
   }
  }
  apply({type:'NPC',chapterId:'CH-1',index:0,reportFor:q.id,reportKey:q.id});
 }
 return parseSave(JSON.stringify(state));
}
test('new decisions replay, reject duplicate commits and preserve historical finance, XP and order IDs',()=>{
 const current=play(true),old=play(false);
 assert.equal(totalXp(current),397);
 assert.equal(totalXp(current),totalXp(old));
 assert.deepEqual(current.phoneState.orderMemo,old.phoneState.orderMemo);
 assert.deepEqual(current.financialScenarios,old.financialScenarios);
 assert.deepEqual(current.journal.filter(e=>e.command.shoppingVersion===1).map(e=>e.command.id),Object.keys(gates));
 const broken=JSON.parse(JSON.stringify(current));
 broken.journal.find(e=>e.command.id==='P055').command.value=14;
 assert.throws(()=>parseSave(JSON.stringify(broken)));
});
