import {getExtensionView} from './finance-extension.js';
import {getPhoneGuideView} from './phone-guide.js';
import {getDojoSlip} from './dojo-slip.js';
import {getLendingSlip} from './lending-slip.js';
import {renderPhoneNavigation} from './phone-navigation.js';

const format=value=>typeof value==='number'?value.toLocaleString('ja-JP',{maximumFractionDigits:6}):String(value??'');
const orderStatus={pending:'未約定・まだ売買していません',cancelled:'取消済み',filled:'約定・売買が成立'};
const sideName=side=>side==='sell'?'売り':'買い';

const reviewScreen={mail:'home','open-mail':'inbox','copy-code':'letter',switcher:'letter',browser:'switcher'};
const screenNames={home:'練習スマホ',inbox:'受信トレイ',letter:'確認メール',switcher:'最近使ったアプリ',browser:'あかつき取引所'};

/** Only the current review action can advance this phone. A detour is a view,
 * never a change to the saved phone's app, mail, recent apps, or clipboard. */
export function renderDomesticReviewPhone({document:doc,state,quest,reviewSnapshot,action,index,total,divert,onNavigate,onAction,renderAction,onHelp,onExit,error}){
 const node=(tag,cls='',text='')=>{
  const el=doc.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  return el;
 };
 const button=(text,fn,cls='extension-button')=>{
  const el=node('button',cls,text);
  el.type='button';
  el.addEventListener('click',fn);
  return el;
 };
 const view=getExtensionView(state,action,{reviewSnapshot});
 const {profile,status}=view.account;
 const delivered=status!=='not_started';
 const opened=delivered&&reviewSnapshot.mailOpened===true;
 const copied=opened&&reviewSnapshot.clipboard===String(profile.verificationCode);
 const current=reviewScreen[action.phoneEffect]??'browser';
 const screen=divert??current;
 const visit=place=>onNavigate(place===current?null:place);
 const resume=()=>onNavigate(null);
 const navigate=id=>{
  if(id===action.navigationAction){onAction(action.value);return;}
  if(id==='back'&&divert){resume();return;}
  visit(id==='back'?(screen==='home'?'browser':'home'):id);
 };
 const wrap=node('section','domestic-review');
 const phone=node('section','phone '+(['letter','inbox'].includes(screen)?'mail':screen));
 phone.setAttribute('aria-label','復習用の練習スマホ');
 const head=node('header','phone-app-head');
 head.append(node('strong','',screenNames[screen]),node('small','','復習　'+(index+1)+' / '+total));
 const goal=node('div','review-goal',divert?'寄り道中。「戻る」で練習の続きへ。':action.instruction);
 goal.setAttribute('aria-live','polite');
 const body=node('div','phone-body');
 const message=node('div','error',error);
 message.id='action-error';
 message.hidden=!error;
 message.setAttribute('role','alert');
 if(!divert){
  const panel=renderExtensionPanel({
   document:doc,state,step:action,quest,reviewSnapshot,onAction,
   onAppNavigate:id=>visit(id==='mail'?(opened?'letter':'inbox'):id)
  });
  body.append(panel.element);
  if(!action.navigationAction&&!panel.handlesAction){
   body.append(renderAction({...action,details:undefined},onAction,'review'));
  }
 }else{
  const card=node('section','review-detour');
  const browser=button('あかつき取引所',()=>visit('browser'));
  if(screen==='home'||screen==='switcher'){
   card.append(browser);
   if(screen==='home'||opened||current==='inbox'){
    card.append(button(opened&&screen==='switcher'?'メールの内容を見直す':'メール'+(delivered&&!opened?'（1）':''),()=>visit(opened&&screen==='switcher'?'letter':'inbox')));
   }else card.append(node('p','','メールはまだ開いていません。'));
  }else if(screen==='inbox'){
   if(delivered)card.append(button('あかつき取引所の確認メールを開く',()=>opened?visit('letter'):resume()));
   else card.append(node('p','','確認メールはまだ届いていません。'));
  }else if(screen==='letter'&&opened){
   card.append(node('strong','','あかつき取引所から '+profile.fullName+' さんへ'),node('p','','メールの確認コード'),node('strong','extension-code',profile.verificationCode));
  }else{
   card.append(node('strong','','申込状況'),node('p','',view.status),node('p','',reviewSnapshot.scenario?.phoneState?.formDrafts?.email??''));
  }
  card.append(button('入力中の確認課題へ戻る',resume,'primary wide'));
  body.append(card);
 }
 body.append(message);
 phone.append(head,goal,body);
 if(copied&&!view.account.emailVerified){
  const pasted=reviewSnapshot.scenario?.phoneState?.formDrafts?.verificationCode===reviewSnapshot.clipboard;
  const result=node('p','review-copy-result',pasted?'確認コードを貼り付けたよ。':'確認コードをコピーしたよ。');
  result.setAttribute('role','status');
  phone.append(result);
 }
 phone.append(renderPhoneNavigation(doc,navigate));
 const help=node('div','operation-help');
 help.append(button('これは何？',()=>onHelp('what'),''),button('酒場で聞く',()=>onHelp('tavern'),''),button('依頼帳へ戻る',onExit,''));
 wrap.append(phone,help,node('p','small-note','復習用の架空の申込です。本編の入力・残高・XPは変わりません。'));
 return wrap;
}

/** The review uses its own applicant and selections, never the first attempt's. */
export function getIdentityReviewView(state,step,{reviewSnapshot}={}){
 const view=getExtensionView(state,step,{reviewSnapshot});if(!view?.account)return null;
 const draft=(reviewSnapshot?reviewSnapshot.scenario?.phoneState?.formDrafts:state.financialScenarios?.['domestic-account']?.phoneState?.formDrafts)??{};
 const labels={clear:'文字が読める枠内',blurred:'ぼやけたまま',outside:'枠の外','clear-centered':'明るい枠の中央',dark:'暗い隅'};
 return {profile:view.account.profile,idType:draft.idType??null,idTypeLabel:draft.idType==='valid-demo-id'?'期限内の本人の教材カード':draft.idType==='expired-demo-id'?'期限切れの教材カード':draft.idType==='other-demo-id'?'別の人の教材カード':'まだ選んでいません',pictures:[['front','表面','idFront'],['back','裏面','idBack'],['person','画面内人物','selfie']].map(([kind,label,key])=>({kind,label,value:draft[key]??null,selection:labels[draft[key]]??'まだ合わせていません'}))};
}

/** Real local HTML controls. This view never calculates or mutates money. */
export function renderExtensionPanel({document:doc,state,step,quest,onAction,onNavigate,onAppNavigate,previewVenue=null,reviewSnapshot}){
 if(!step?.extension||!doc)return null;
 const view=getExtensionView(state,step,{reviewSnapshot});if(!view)return null;
 const node=(tag,text='',className='')=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
 const root=node('section','','extension-phone-panel');root.setAttribute('aria-label',`${view.title}の教材画面`);
 const reviewLabel=view.scenarioId==='leverage-choice'&&!view.changedConditions?'方向と倍率の復習':'別条件の確認';
 const top=node('header','','extension-app-head');top.append(node('strong',view.title),node('span',view.isReview?reviewLabel:'架空の教材','extension-demo'));root.append(top);
 let body=node('div','','extension-app-body');root.append(body);
 const p=(t)=>node('p',t);
 const box=(title,copy)=>{const n=node('section','','extension-box');n.append(node('h4',title));if(copy)n.append(p(copy));return n;};
 const button=(text,fn,primary=false)=>{const n=node('button',text,primary?'extension-button primary':'extension-button');n.type='button';if(primary&&!view.isReview)n.setAttribute('data-guide-target','true');n.addEventListener('click',fn);return n;};
 const action=(label=step.label,value=step.value)=>button(label,()=>onAction?.(value),true);
 const lines=items=>{const list=node('dl','','extension-ledger');for(const r of items??[]){list.append(node('dt',r.label),node('dd',format(r.value)));}return list;};
 const orderBook=()=>{if(!view.orderBook)return null;const book=box(view.orderBook.label,'待機枚数は、板に並んで待っている相手の注文数です。自分が入力する枚数とは別です。');for(const [kind,label]of [['asks','売り注文 — 買いたい人が見る側'],['bids','買い注文 — 売りたい人が見る側']]){const table=node('table','',`extension-order-book ${kind}`);table.append(node('caption',label));const head=node('thead'),headRow=node('tr');for(const title of ['1枚の値段（円）','待機枚数（枚）'])headRow.append(node('th',title));head.append(headRow);table.append(head);const body=node('tbody');for(const row of view.orderBook[kind]??[]){const tr=node('tr');tr.append(node('td',format(row.price)),node('td',format(row.quantity)));body.append(tr);}table.append(body);book.append(table);}return book;};
 let handlesAction=false;
 const dojo=!view.isReview&&step.questId==='LV-01'?getDojoSlip(state,step.id):null;
 const lending=!view.isReview&&step.questId==='LD-01'?getLendingSlip(state,step.id):null;
 const currentSlip=dojo??lending;
 const earlyReturn=()=>{
  const early=box('満期前の返還窓口');
  const unavailable=button('満期前の返還はできません',()=>{});unavailable.disabled=true;early.append(unavailable);return early;
 };
 if(currentSlip){
  const card=box(currentSlip.title,currentSlip.route);
  card.append(p(currentSlip.reference),p(currentSlip.status));body.append(card);
  if(lending&&step.phoneScreen==='lending-early')body.append(earlyReturn());
  const ledger=node('details','','extension-notices');ledger.append(node('summary',lending?'貸出条件と残高の内訳':'稽古場の残高と取引の記録'));body.append(ledger);
  body=ledger;
 }
 const domesticReview=view.isReview&&step.questId==='DX-01';
 const status=node('p',view.status,'extension-status');status.setAttribute('role','status');
 if(!domesticReview||!step.phoneEffect&&step.field!=='verificationCode'&&step.effect!=='DX-01-S031')body.append(status);
 if(view.isReview&&!domesticReview){body.append(p('本編とは別の確認用コピーです。元のお金・XP・時計は変わりません。'));if(view.scenarioId==='leverage-choice'&&!view.changedConditions)body.append(p('同じ条件でも復習できます。方向・倍率・値動きのどれかを変えて結果まで確かめると、別条件の確認として記録します。'));}

 if(view.venue){
  const tabs=node('nav','','extension-venue-tabs');tabs.setAttribute('aria-label','売買画面の切替');
  for(const [v,label]of [['dealer','販売所'],['board','板取引所']]){
   const b=button(label,()=>step.venueSwitch&&v===step.value?onAction?.(v):onNavigate?.(v));b.setAttribute('aria-pressed',String((previewVenue??view.venue)===v));
   if(step.venueSwitch&&v===step.value&&!view.isReview&&!reviewSnapshot&&previewVenue===null&&/^DX-\d{2}-S\d{3}$/.test(step.id))b.setAttribute('data-guide-target','true');
   tabs.append(b);
  }
  body.append(tabs);
  if(step.venueSwitch){body.append(p('販売所はお店が相手。板取引所では、並んだ注文の値段と枚数を見ます。'));handlesAction=true;}
  if(previewVenue&&previewVenue!==view.venue){
   const peek=box(`${previewVenue==='dealer'?'販売所':'板取引所'}を見学中`,'取引は元の画面へ戻って続けます。見学だけでは注文や残高は変わりません。');
   const v=view.venues?.[previewVenue];if(v)peek.append(lines([{label:'買うときの1枚の値段（教材円）',value:v.ask},{label:'売るときの1枚の値段（教材円）',value:v.bid},{label:'教材の明示手数料（円）',value:v.fee}]));
   if(previewVenue==='board'){const book=orderBook();if(book)peek.append(book);}
   peek.append(button('元の作業画面へ戻る',()=>onNavigate?.(null),true));body.append(peek);return {element:root,handlesAction:true};
  }
 }

 if(view.account){
  const profile=view.account.profile??{};
  const current=step.phoneEffect;const scenario=reviewSnapshot?reviewSnapshot.scenario:state.financialScenarios?.['domestic-account'];if(step.extensionAction==='account-verify')body.append(box('確認コードの欄へ写した内容',String(scenario?.phoneState?.formDrafts?.verificationCode??'まだ入力されていません。')));
  const mailOpened=reviewSnapshot?reviewSnapshot.mailOpened===true:state.phoneState?.mailById?.['domestic-registration']?.read===true;
  const clipboard=reviewSnapshot?(reviewSnapshot.clipboard??''):(state.phoneState?.clipboard??'');
  if(current==='home'){
   body.append(box('確認メールを送りました',String(scenario?.phoneState?.formDrafts?.email??'')),p('入力した内容は残っています。スマホ下部の「⌂ ホーム」を押し、そこからメールを探しましょう。'));
  }else if(current==='mail'){
   body.append(action('ゲーム内メールを開く'));handlesAction=true;
   if(domesticReview&&onAppNavigate)body.append(button('あかつき取引所',()=>onAppNavigate('browser')));
  }else if(current==='open-mail'){
   const inbox=box('受信トレイ','あかつき取引所から確認メールが届いています。');inbox.append(action('あかつき取引所の確認メールを開く'));body.append(inbox);handlesAction=true;
  }else if(current==='copy-code'||current==='switcher'){
   if(mailOpened){const mail=box('あかつき取引所のメール確認','この確認コードは、あかつき取引所の入力画面へ写すためのものです。');mail.append(node('strong',String(profile.verificationCode),'extension-code'));body.append(mail);}
   if(current==='copy-code'){body.append(action('このメールの確認コードをコピー'));handlesAction=true;}
   else body.append(p('スマホ下部の「▢ アプリ切替」を押し、入力中の画面を選ぼう。'));
  }else if(current==='browser'){
   const cards=box('最近使ったアプリ','メールの中のリンクではなく、入力していたアプリへ戻ります。');
   cards.append(action('あかつき取引所 — 入力中のブラウザー'));if(onAppNavigate)cards.append(button('メールの内容を見直す',()=>onAppNavigate('mail')));body.append(cards);handlesAction=true;
  }else if(step.field==='verificationCode'&&step.type==='input'){
   const copiedCode=reviewSnapshot?(mailOpened&&clipboard===String(profile.verificationCode)&&clipboard!==''?clipboard:null):(getPhoneGuideView(state,quest??{id:step.questId},step)?.copyText??null);
   const copyStatus=copiedCode!==null
    ?(domesticReview?'復習メールからコピー済み':'今回の確認メールから、ゲーム内でコピー済みです。')
    :(reviewSnapshot?'確認課題のメール操作からやり直そう。':'今回の確認メールへ戻り、コピーし直そう。');
   const code=box(domesticReview?'':'メールから持ってきたコード',copyStatus);
   const codeLabel=node('label','メールの確認コード');const codeField=node('input');codeField.type='text';codeField.readOnly=true;codeField.value='';codeField.placeholder='貼り付ける前は空の欄です';codeField.setAttribute('aria-label','メールの確認コード');codeLabel.append(codeField);code.append(codeLabel);if(copiedCode!==null){code.append(node('strong',copiedCode,'extension-code'),button('確認コードを貼り付け',()=>onAction?.(copiedCode),true));}
   else if(onAppNavigate)code.append(button('今回の確認メールを見直す',()=>onAppNavigate('mail'),true));
   body.append(code);handlesAction=true;
  }else if(step.field==='verificationCode'){
   body.append(box('登録中のメールアドレス',String(scenario?.phoneState?.formDrafts?.email??'')));
  }else if(step.phoneScreen==='terms'||step.field==='termsAccepted'){
   body.append(box('練習サービスの利用条件','これはゲーム内だけの架空サービスです。申込者は内蔵の架空成人です。実名・本物のパスワード・秘密の情報は入力しません。口座の申込受付、本人確認の審査、利用開始は別々です。実際のお金は動きません。'));
  }else if(quest?.id==='DX-02'||step.questId==='DX-02'){
   const reviewing=step.phoneScreen==='identity-review'||step.extensionAction==='kyc-submit'||/申込者・書類・画面内人物/.test(step.instruction??'');
   if(reviewing){
    const identity=getIdentityReviewView(state,step,{reviewSnapshot});
    const applicant=box('申込者と、表・裏・顔を見比べよう','実カメラは使いません。三つとも、この画面だけの教材です。');
    applicant.append(lines([{label:'申込者の氏名',value:identity.profile.fullName},{label:'生年月日',value:identity.profile.birthDate},{label:'住所・部屋番号',value:identity.profile.address},{label:'教材の日付',value:identity.profile.today},{label:'カードの有効期限',value:identity.profile.documentExpires},{label:'選んだ教材カード',value:identity.idTypeLabel}]));body.append(applicant);
    const copies=node('div','','extension-identity-review');copies.setAttribute('aria-label','提出する表面・裏面・画面内人物の三点');
    for(const picture of identity.pictures){const copy=node('figure','','extension-identity-copy');copy.append(node('figcaption',picture.label),identityPicture(doc,picture.kind),p(`合わせた位置：${picture.selection}`));if(picture.kind==='front')copy.append(p(`照合する氏名：${identity.profile.fullName}`),p(`照合する生年月日：${identity.profile.birthDate}`));if(picture.kind==='back')copy.append(p(`照合する住所：${identity.profile.address}`));if(picture.kind==='person')copy.append(p(`照合する人物：${identity.profile.fullName}`));copies.append(copy);}body.append(copies);
   }else{
    const face=step.field==='selfie'||step.phoneScreen==='identity-face';
    const card=box(face?'画面内の架空人物':'教材専用の本人確認カード','実カメラは使いません。カードも人物も、この画面だけの教材です。');
    card.append(identityPicture(doc,face?'person':step.phoneScreen==='identity-back'?'back':'front'),lines([{label:'教材の氏名',value:profile.fullName},{label:'生年月日',value:profile.birthDate},{label:'住所・部屋番号',value:profile.address},{label:'教材の日付',value:profile.today},{label:'カードの有効期限',value:profile.documentExpires}]));body.append(card);
   }
   if(step.identityControl){const choices=node('div','','extension-choices');for(const c of step.choices)choices.append(button(c.label,()=>onAction?.(c.value),!view.isReview&&c.value===step.value));body.append(choices);handlesAction=true;}
   if(/審査|履歴|結果|利用/.test(step.instruction))body.append(box('口座の状態','あかつき取引所が、申込内容と本人確認の結果を審査します。利用を認めたお知らせと、利用開始の表示を確認してから、入金や売買へ進みます。'));
  }else{
   const fields=['email','password','fullName','birthDate','address','phone','occupation','purpose'];
   const labels={email:'練習メール',password:'練習パスワード',fullName:'氏名',birthDate:'生年月日',address:'住所・部屋番号',phone:'練習電話番号',occupation:'仕事',purpose:'利用の目的'};
   if(step.field&&fields.includes(step.field)){
    const value=step.field==='occupation'?'会社員':step.field==='purpose'?'教材内の練習':profile[step.field];
    body.append(box('今回の教材カード',`${labels[step.field]}：${value??''}`));
   }else if(step.effect==='DX-01-S031'||step.id==='DX-01-S031'){
    const table=node('table','','applicant-comparison'),head=node('tr');
    const draft=scenario?.phoneState?.formDrafts??{};
    for(const label of ['項目','教材カード','入力した内容'])head.append(node('th',label));
    table.append(head);
    for(const key of ['fullName','birthDate','address']){
     const tr=node('tr');
     tr.append(node('th',labels[key]),node('td',profile[key]),node('td',draft[key]??'未入力'));
     table.append(tr);
    }
    body.append(table);
   }else if(view.account.status==='submitted'){
    body.append(box('申込履歴','申込を受け付けました。本人確認はまだです。取引は本人確認の審査を終えてから始められます。'));
   }else if(step.extensionAction==='account-submit'){
    const summary=box('これから提出する内容');
    summary.append(lines(['fullName','birthDate','address','phone'].map(key=>({label:labels[key],value:scenario?.phoneState?.formDrafts?.[key]??'未入力'}))));
    body.append(summary);
   }else body.append(box('国内の架空取引サービス','銀行口座とは別に、このサービスを使うための申込をします。申込受付だけでは、まだ利用を始められません。'));
  }
 }else{
  if(view.venue){
   const v=view.venues?.[view.venue];
   if(v){const prices=box(view.venue==='dealer'?'販売所 — お店が示す二つの値段':'板取引所 — この教材の注文');prices.append(lines([{label:'買うときの1枚の値段（円）',value:v.ask},{label:'売るときの1枚の値段（円）',value:v.bid}]));if(view.venue==='board')prices.append(p('ここでは一つの注文を全枚数で成立させる教材です。実際の板では、希望枚数すべてが同じ値段で成立するとは限りません。'));body.append(prices);}
   if(view.venue==='board'){const book=orderBook();if(book)body.append(book);}
  }
  if(!dojo&&view.quote?.length){const title=view.scenarioId==='lending-lab'?'今回の貸出条件':view.scenarioId==='leverage-choice'?'選んだ条件の内訳':'今回の注文の見積り';const q=box(title);q.append(lines(view.quote));body.append(q);}
  if(view.scenarioId==='lending-lab'&&!lending){
   body.append(box('元本と利息','元本は、あなたが貸した数量です。利息は、契約の条件から計算する追加の数量です。貸出中や返還処理中の数量は、手元の使える残高と分けて表示します。'));
   if(step.phoneScreen==='lending-early')body.append(earlyReturn());
  }
  if(!dojo&&view.metrics)body.append(box('損益の読み方','ロングは上がると利益、下がると損失。ショートはその逆です。倍率が大きいほど同じ値動きで損益も大きくなります。利益が出る方を当てる課題ではありません。'));
  if(view.position){const position=box('現在の建玉 — まだ閉じていない取引',view.position.open?'この数量の取引を保有中です。':'いま保有している建玉はありません。残量はゼロです。');position.append(lines([{label:'現在の建玉数量（残量）',value:view.position.quantity},{label:'現在の建玉金額（Mock USDC）',value:view.position.notional},{label:'現在配分中の証拠金（Mock USDC）',value:view.position.collateral}]));body.append(position);}
  if(view.leverageHistory?.length){const history=box('決済した取引の履歴 — 過去の記録','下の数量は、すでに閉じた取引の記録です。現在の残量に足しません。');for(const item of view.leverageHistory){const record=node('section','','extension-history-record');record.append(lines([{label:'終えた取引の方向',value:item.side==='short'?'ショート（売り）':'ロング（買い）'},{label:'終えた取引の倍率',value:`${format(item.leverage)}倍`},{label:'始めた価格（Mock USDC）',value:item.entryPrice},{label:'決済した価格（Mock USDC）',value:item.exitPrice},{label:'決済した数量（過去）',value:item.quantity},{label:'配分した証拠金（過去）',value:item.collateral},{label:'確定した損益（Mock USDC）',value:item.netPnl},{label:'返却された資金（Mock USDC）',value:item.returned},{label:'終えた方法',value:item.reason==='liquidation'?'清算':'全決済'}]));history.append(record);}body.append(history);}
  if(view.rows?.length){
   const money=box('この練習だけの残高');
   const rows=view.lending?view.rows.map(row=>row.key==='pendingPrincipal'?{...row,label:'受取待ちの元本（Mock USDC）'}:row.key==='pendingInterest'?{...row,label:'受取待ちの利息（Mock USDC）'}:row):view.rows;
   money.append(lines(rows));body.append(money);
  }
  if(view.orders?.length){const orders=box('注文の受付・取消・成立');for(const o of view.orders)orders.append(p(`${sideName(o.side)} / ${format(o.quantity)}枚 / 指値${format(o.price)}円 / ${orderStatus[o.status]??o.status}`));body.append(orders);}
  if(view.fills?.length){const fills=box('約定履歴 — 成立した売買');for(const f of view.fills)fills.append(p(`${sideName(f.side)} ${format(f.quantity)}枚 × ${format(f.price)}円 / 代金${format(f.total)}円 / 教材費${format(f.fee)}円`));body.append(fills);}
 }
 if(!domesticReview){
  const note=node('details','','extension-notices');note.append(node('summary','教材の条件・気をつけること'));for(const t of view.notices??[])note.append(p(t));body.append(note);
 }
 return {element:root,handlesAction};
}

function identityPicture(doc,kind){
 const c=doc.createElement('canvas');c.width=160;c.height=104;c.className='extension-identity-pixel';c.setAttribute('role','img');c.setAttribute('aria-label',kind==='person'?'画面内の架空成人':kind==='back'?'教材カードの裏面':'教材カードの表面');const x=c.getContext('2d');if(!x)return c;
 const r=(a,b,w,h,color)=>{x.fillStyle=color;x.fillRect(a,b,w,h);};r(0,0,160,104,'#e3eee7');r(6,6,148,92,'#fffae7');
 if(kind==='person'){r(42,15,76,70,'#bfd2c7');r(65,25,30,10,'#3d3544');r(61,35,38,29,'#e9bf9c');r(67,43,4,4,'#3d3544');r(89,43,4,4,'#3d3544');r(72,56,16,3,'#9d6b61');r(54,64,52,22,'#6c8baf');}
 else{r(13,13,134,13,'#6b9184');if(kind==='front'){r(16,34,37,50,'#cbded2');r(25,39,19,7,'#3d3544');r(22,46,25,18,'#e9bf9c');r(19,64,31,16,'#6c8baf');}for(let i=0;i<5;i++)r(kind==='front'?64:18,38+i*10,kind==='front'?72-i*4:124-i*6,3,'#a5b7ac');r(117,83,24,7,'#c2a25e');}
 x.strokeStyle='#5c947f';x.lineWidth=3;x.strokeRect(7,7,146,90);return c;
}
