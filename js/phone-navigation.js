// Older authored home steps predate openAppId. Keep their IDs and rewards intact.
const legacyOpenApps=Object.freeze({'PR-01-001':'memo','PR-01-004':'mail',P001:'browser',P012:'mail','BK-01-001':'bank','TR-01-001':'bank','FX-01-001':'fx','FX-03-001':'points','TC-01-001':'market'});
export const homeAppNames=Object.freeze({memo:'メモ',mail:'メール',browser:'ブラウザー',points:'ポイント',bank:'銀行',fx:'FX',market:'カード市場',wallet:'ウォレット',hyper:'運用ラボ',gift:'ギフト'});
export function getStepOpenAppId(step){return step?.openAppId??legacyOpenApps[step?.id]??(/スマホホーム/.test(step?.screenTitle??'')?step.appId:null);}
export function getPhoneSurfaceAppId(step){return step?.questId==='FX-03'?'points':step?.appId??'home';}
export function getPhoneResumeTarget(step){return getStepOpenAppId(step)??step?.displayAppId??getPhoneSurfaceAppId(step);}
export function phoneAppName(id,questId){
 if(questId==='HY-EXIT')return ({hyper:'ハイリキ（出金）',wallet:'自分の練習ウォレット'})[id]??homeAppNames[id];
 if(/^CR-/.test(questId??''))return ({memo:'資産の地図（メモ）',hyper:'そらの取引練習',wallet:'練習ウォレット'})[id]??homeAppNames[id];
 return homeAppNames[id];
}
export function getPhoneHomeApps(quest,step){const chapter=Number(quest?.chapterId?.slice(3))||0,wanted=getStepOpenAppId(step);return Object.entries(homeAppNames).filter(([id])=>id===wanted||(!(['bank','fx','market'].includes(id)&&chapter<({bank:2,fx:3,market:4}[id]))&&!(['wallet','hyper'].includes(id)&&quest?.partId!=='crypto')&&!(id==='gift'&&chapter<1)&&!(id==='points'&&chapter<1))).map(([id])=>[id,phoneAppName(id,quest?.id)]);}

// Both phones have the same controls, but the review has its own action handler.
export function renderPhoneNavigation(doc,onNavigate,target=null){
 const nav=doc.createElement('nav');
 nav.className='phone-nav';
 nav.setAttribute('aria-label','練習スマホのナビゲーション');
 for(const [id,label] of [['back','‹ 戻る'],['home','⌂ ホーム'],['switcher','▢ アプリ切替']]){
  const button=doc.createElement('button');
  button.type='button';
  button.textContent=label;
  button.setAttribute('data-phone-nav',id);
  if(id===target)button.setAttribute('data-guide-target','true');
  button.addEventListener('click',()=>onNavigate(id));
  nav.append(button);
 }
 return nav;
}
