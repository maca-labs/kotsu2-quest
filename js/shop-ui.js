import {checkShopping,orderTotals,quoteGift} from './shop-practice.js';
import {comparisonPanels} from './content-points.js';
export function shopPanel({h,btn,p,small,portrait,state,step,card,submit,save}){
 const drafts=state.phoneState.formDrafts,key='shop:'+step.id;
 let value=String(drafts[key]??''),input;
 const box=h('form',{class:'action-group shop-decision','data-case':step.id});
 const source=h('div',{class:'shop-clue'},h('strong',{},'◆ '+card.title),p(card.source));
 const order=state.phoneState.orderMemo;
 if(['P054','P058'].includes(step.id)&&order)source.append(h('b',{},'注文の控え　'+order.orderNumber+' ／ '+order.amount.toLocaleString('ja-JP')+'円'));
 if(step.id==='P038'){
  const totals=orderTotals(drafts['PO-03']?.coupon??100);
  source.append(h('b',{},`いまの商品代　${totals.eligible.toLocaleString('ja-JP')}円（あと${totals.short}円）`));
 }
 box.append(source);
 const preview=h('output',{class:'shop-preview',hidden:true});
 const message=h('div',{class:'shop-response',role:'alert',hidden:true});
 const commit=h('button',{type:'submit',class:'primary wide','data-guide-submit':'true'},card.submit);
 const group=h('div',{class:'shop-options',role:'group','aria-label':card.goal,'data-guide-target':card.choices?'true':undefined});
 function refresh(){
  const blank=!value.trim();
  message.hidden=true;
  input?.removeAttribute('aria-invalid');
  commit.disabled=blank;
  for(const b of group.querySelectorAll('[data-choice]'))b.setAttribute('aria-pressed',String(value===b.dataset.choice));
  group.dataset.chosen=String(!blank);
  // Show the estimate before editing too, so the confirmation stays in place.
  let line=step.id==='P071'?'ギフト 0円分 ／ 残り 300P':'';
  if(!blank&&step.id==='P071'){
   const n=Number(value.normalize('NFKC')),q=quoteGift('A',n);
   line=!Number.isInteger(n)||n<0?'数字だけを入れよう。':q.error??`ギフト ${q.amount}円分 ／ 残り ${q.remaining}P`;
  }
  if(['P037','P038'].includes(step.id)){
   const t=orderTotals(blank?Number(drafts['PO-03']?.coupon??0):Number(value));
   line=(blank?'いまの商品代　':'試算した商品代　')+t.eligible.toLocaleString('ja-JP')+'円';
  }
  preview.textContent=line;
  preview.hidden=!line;
 }
 function change(next){
  value=String(next);drafts[key]=value;refresh();save();
 }
 if(card.choices){
  for(const option of card.choices){
   const choose=btn([h('b',{},option.name),option.note?small(option.note):null],()=>{
    change(option.value);
    group.dispatchEvent(new Event('change',{bubbles:true}));
   },'shop-option',{'data-choice':option.value});
   group.append(choose);
  }
 }else{
  input=h('input',{id:'field-'+step.id,type:'text',inputmode:card.text?'text':'numeric',maxlength:10,autocomplete:'off','data-guide-target':'true',value,onInput:e=>change(e.target.value)});
  group.append(h('label',{for:input.id,class:'field-label'},card.field),input);
  if(card.text&&order)group.append(btn('注文の控えから番号を写す',()=>{input.value=order.orderNumber;input.dispatchEvent(new Event('input',{bubbles:true}));},'candidate'));
 }
 const help=h('details',{class:'shop-hint'},h('summary',{},'ミナにヒントを聞く'),p(card.hint));
 box.append(group,preview,message,commit,help);
 box.addEventListener('submit',e=>{
  e.preventDefault();
  if(commit.disabled)return;
  let answer;
  try{answer=checkShopping(step,value);}
  catch(err){
   if(input)input.setAttribute('aria-invalid','true');
   message.replaceChildren(portrait('ミナ'),p('ミナ「'+err.message+'」'));
   drafts['retry:'+step.questId]={id:step.questId,step:step.id,message:err.message};save();
   message.hidden=false;
   if(!input){group.dataset.chosen='false';commit.disabled=true;}
   if(message.getBoundingClientRect().bottom>window.innerHeight)message.scrollIntoView({block:'center'});
   return;
  }
  submit(answer);
 });
 refresh();
 return {element:box,handlesAction:true};
}
export function giftPreview({h,p}){
 const output=h('p',{role:'status'});
 const dest=h('select',{'aria-label':'試す交換先'},comparisonPanels.exchangeTargets.map(d=>h('option',{value:d.id},d.name)));
 const points=h('select',{'aria-label':'試すポイント数'},[100,200,300].map(n=>h('option',{value:n},n+'P')));
 function update(){
  const q=quoteGift(dest.value,Number(points.value));
  output.textContent=q.error??`受取 ${q.amount}円分 ／ 残り ${q.remaining}P。受け取った日から${q.days}日間使えるよ。`;
 }
 for(const field of [dest,points])field.addEventListener('change',update);
 update();
 return h('div',{class:'comparison'},p('手持ち300P。交換先と使うポイントを変えてみよう。'),dest,points,output);
}
