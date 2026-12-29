import test from 'node:test';
import assert from 'node:assert/strict';
import {createState, dispatch, activeStep, parseSave, totalXp} from '../js/engine.js';
import {questById} from '../js/content.js';
import {renderDomesticReviewPhone, renderExtensionPanel} from '../js/phone-extension.js';
import {renderPhonePanel} from '../js/phone-panels.js';
import {renderPhoneNavigation} from '../js/phone-navigation.js';

const doc={createElement:tag=>({
 tag,children:[],attributes:{},events:{},textContent:'',style:{},
 get childNodes(){return this.children;},
 setAttribute(k,v){this.attributes[k]=v;},
 addEventListener(k,fn){this.events[k]=fn;},
 append(...nodes){this.children.push(...nodes);}
})};
const walk=n=>[n,...n.children.flatMap(walk)];
const text=n=>walk(n).map(el=>el.textContent).join(' ');
const tap=(root,label)=>{
 const button=walk(root).find(n=>n.tag==='button'&&n.textContent===label);
 assert.ok(button,'Missing button '+label);
 button.events.click();
};
const quest=questById['DX-01'];
const task=quest.reviewVariant.tasks[0];
const now=1792700000000;
const go=(state,command)=>dispatch(state,command,now);
function start(q){
 let state=go(createState(),{type:'START'});
 state=go(state,{type:'CHAPTER',id:q.chapterId});
 state=go(state,{type:'NPC',index:0});
 return go(state,{type:'ACCEPT',id:q.id,timed:false});
}
const value=a=>a.type==='check'?true:a.value;
function next(state){
 const step=activeStep(state);
 return go(state,{type:'STEP',id:step.id,value:value(step)});
}

test('the same navigation bar dispatches only explicit presses and has one guided target in story mode',()=>{
 const calls=[];
 const nav=renderPhoneNavigation(doc,id=>calls.push(id),'home');
 assert.deepEqual(nav.children.map(b=>b.attributes['data-phone-nav']),['back','home','switcher']);
 assert.deepEqual(nav.children.filter(b=>b.attributes['data-guide-target']).map(b=>b.textContent),['⌂ ホーム']);
 assert.deepEqual(calls,[]);
 for(const b of nav.children)b.events.click();
 assert.deepEqual(calls,['back','home','switcher']);
});

test('DX-01 review has 33 reachable actions, survives reloads at 10 and 14 and never touches main mail, funds or XP',()=>{
 let state=start(quest),divert=null;
 while(activeStep(state))state=next(state);
 const before=structuredClone(state);
 const expectedLabels=new Map([
  [10,'⌂ ホーム'],[11,'ゲーム内メールを開く'],[12,'あかつき取引所の確認メールを開く'],
  [13,'このメールの確認コードをコピー'],[14,'▢ アプリ切替'],
  [15,'あかつき取引所 — 入力中のブラウザー'],[17,'確認コードを貼り付け']
 ]);
 const render=(action,index)=>renderDomesticReviewPhone({
  document:doc,state,quest,action,index,total:task.actions.length,divert,
  reviewSnapshot:state.reviewStates[quest.id]?.snapshot??quest.reviewVariant.initialSnapshot,
  onNavigate:v=>{divert=v;},
  onAction:v=>{
   divert=null;
   state=go(state,{type:'REVIEW_ACTION',id:quest.id,taskId:task.id,actionId:action.id,value:v});
  },
  renderAction:(step,submit,namespace)=>{
   assert.equal(namespace,'review');
   assert.equal(expectedLabels.has(index+1),false,step.id+' requires a real phone control');
   const b=doc.createElement('button');
   b.textContent=step.label;
   b.addEventListener('click',()=>submit(value(step)));
   return b;
  }
 });
 assert.equal(task.actions.length,33);
 for(const [i,a] of task.actions.entries()){
  const number=i+1;
  if(number===10||number===14)state=parseSave(JSON.stringify(state));
  const beforeRender=structuredClone(state);
  let root=render(a,i);
  assert.doesNotMatch(text(root),/482615/);
  if(number<=12)assert.doesNotMatch(text(root),/739204/);
  if(number===14)assert.match(text(root),/確認コードをコピーしたよ/);
  if(number===17){
   tap(root,'⌂ ホーム');
   tap(render(a,i),'メール');
   tap(render(a,i),'あかつき取引所の確認メールを開く');
   const letter=render(a,i);
   assert.match(text(letter),/739204/);
   assert.doesNotMatch(text(letter),/482615/);
   tap(letter,'‹ 戻る');
   assert.equal(divert,null);
   root=render(a,i);
  }
  if(number===10||number===14){
   tap(root,number===10?'▢ アプリ切替':'⌂ ホーム');
   tap(render(a,i),'‹ 戻る');
   assert.equal(divert,null);
   root=render(a,i);
  }
  assert.deepEqual(state,beforeRender);
  const panel=renderExtensionPanel({document:doc,step:a,state,quest,reviewSnapshot:state.reviewStates[quest.id]?.snapshot??quest.reviewVariant.initialSnapshot});
  if(panel.handlesAction)assert.ok(walk(panel.element).some(el=>el.tag==='button'&&el.events.click&&!el.disabled),a.id);
  tap(root,expectedLabels.get(number)??a.label);
  assert.equal(state.reviewStates[quest.id].actionIndex,number===33?0:number);
 }
 const record=parseSave(JSON.stringify(state)).reviewStates[quest.id];
 assert.equal(record.completed,true);
 assert.equal(record.snapshot.scenario.data.status,'submitted');
 assert.equal(record.snapshot.scenario.phoneState.formDrafts.verificationCode,'739204');
 assert.deepEqual(state.phoneState,before.phoneState);
 assert.deepEqual(state.financialScenarios,before.financialScenarios);
 assert.equal(totalXp(state),totalXp(before));
});

test('the envelope, draft and saved state follow the actual intro actions and survive reload',()=>{
 const q=questById['PR-01'];
 let state=start(q);
 while(activeStep(state)){
  const step=activeStep(state);
  if(step.id==='PR-01-011'||step.id==='PR-01-012')state=parseSave(JSON.stringify(state));
  const panel=renderPhonePanel({document:doc,step,state,quest:q});
  const shown=text(panel.element);
  if(step.id==='PR-01-006')assert.doesNotMatch(shown,/合言葉をコピーしたよ/);
  if(step.id==='PR-01-007')assert.match(shown,/合言葉をコピーしたよ/);
  if(step.id==='PR-01-010')assert.doesNotMatch(shown,/下書き|保存済み/);
  if(step.id==='PR-01-011')assert.match(shown,/下書き.*一歩ずつ.*メモを保存/);
  if(step.id==='PR-01-012')assert.match(shown,/保存済み.*一歩ずつ/);
  state=next(state);
 }
});
