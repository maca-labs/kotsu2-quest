import {shoppingCard,shopStep,orderTotals} from './shop-practice.js';
import {shopPanel,giftPreview} from './shop-ui.js';
import {getRpgView,getBattleStats,getAvailableEncounters,getFieldEncounter} from './rpg.js';
import {mountBattleTurn} from './battle-effects.js';
import {getExpeditionWalkGuide,getRpgMap,getRpgSpawn,getWorldWalkStep,stepRpgMap,renderRpgMap,nearbyRpgFeature,drawTownTravelFeatures,getTownTravelFeatures,isDesert,getTerrainLabel} from './rpg-world.js';
import {getTownLayout} from './towns.js';
import {getTownWalkGuide,drawTownWalkGuide} from './town-guidance.js';
import {renderRpgBattle,renderRpgShop,renderRpgEquipment,mountEncounterIntro,trackEncounterInputs} from './rpg-ui.js';
import {getExtensionView} from './finance-extension.js';
import {renderExtensionPanel,renderDomesticReviewPhone} from './phone-extension.js';
import {getExitTrialSlip} from './exit-trial.js';
import {getPerpReviewExample} from './perp-review.js';
import {getLendingSlip} from './lending-slip.js';
import {getDojoSlip} from './dojo-slip.js';
import {getPerpSlip} from './perp-slip.js';
import {getStakeSlip} from './stake-slip.js';
import {getHlpSlip,getHlpReviewSlip} from './hlp-slip.js';
import {getSpotSlip} from './spot-slip.js';
import {getExitSlip} from './exit-slip.js';
import {getJourneySlip} from './journey-slip.js';
import {getFundingSlip,renderFundingPanel} from './phone-funding.js';
import {getStoryGuide,reportedToClient} from './story-guide.js';
import {createPlaceBanner,renderSpeakerIdentity} from './place-presentation.js';
import {getLessonGuide} from './lesson-guide.js';
import {mountOperationGuide} from './operation-guide.js';
import {renderPhoneNavigation,getStepOpenAppId,getPhoneResumeTarget,getPhoneSurfaceAppId,phoneAppName} from './phone-navigation.js';
import {getFxOperationInstruction,getFxConceptCards,getFxSubmitLabel,getFxOrderConfirmation} from './fx-guidance.js';
import {renderPhoneGuide,getPhoneGuideView} from './phone-guide.js';
import {renderWorldControls} from './world-controls.js';
import {getTownDoors,doorAt,roomSpawn,roomStep,roomPeople,nearbyRoomPerson,roomTitle,drawTownDoors,renderRoom,getTavern} from './rooms.js';
import {getMarketReceipt} from './market-receipt.js';
import {submissionValue,yenInput} from './action-input.js';
import {getAdventure,getChapterChanges,questBrief,recoveryReaction} from './adventure.js';
import {humanFieldLabel,displayPracticeValue} from './help.js';
import {adventureScene,openHelp,openCurrentHelp,townChanges} from './ui-adventure.js';
import {quests,steps,chapters,bosses,objectives,questById,stepById,chapterById,equipment,equipmentById,points,crypto,modeUnlockConfig} from './content.js';
import {createState,dispatch,validateAction,activeStep,chapterResumeKey,chapterAvailable,questAvailable,questState,bossAvailable,getBossTasks,reviewFor,reviewNumber,totalXp,level,mastery,stateKey} from './engine.js';
import {renderPhonePanel,phoneFieldLabels} from './phone-panels.js';
import {scenarioForStep,scenarioSummary} from './finance.js';
import {SaveStore,downloadText} from './storage.js';
import {drawCharacterPortrait,townNpcName} from './character-art.js';
import {renderWorld,drawEquipment,drawBoss,drawEncounter,move,mapTile} from './world.js';

const app=document.querySelector('#app'),modal=document.querySelector('#modal');
let worldControls=null,operationGuide=null,encounterIntro=null,combatArmTimer=null,battleAnimation=null;
const placeBanner=createPlaceBanner({document});
// Observe held movement inputs before any world control can start a battle.
trackEncounterInputs(document);
// A second tap can land on a new action drawn under the same finger.
// Only guard successful transitions. Dragging, typing and keyboard navigation stay immediate.
let tapOrigin=null,tapGuard=null;
let lastPress=null;
// Deliberate typing or picking an option ends the burst, even in a fast form.
document.addEventListener('input',event=>{
 if(event.target.matches('select,textarea,input:not([readonly]):not([type="checkbox"])'))tapGuard=null;
},true);
document.addEventListener('pointerdown',event=>{
 lastPress={at:performance.now(),x:event.clientX,y:event.clientY};
 if(tapGuard&&lastPress.at-tapGuard.at<420&&Math.hypot(lastPress.x-tapGuard.x,lastPress.y-tapGuard.y)<44){
  tapGuard.at=lastPress.at;
  event.preventDefault();event.stopImmediatePropagation();
 }
},true);
document.addEventListener('keydown',()=>{lastPress=null;},true);
function focusAfterTap(event,callback){
 if(lastPress&&tapGuard&&lastPress.at>=tapGuard.at&&performance.now()-tapGuard.at<420&&Math.hypot(lastPress.x-tapGuard.x,lastPress.y-tapGuard.y)<44){
  event.target.blur();return;
 }
 callback();
}
document.addEventListener('click',event=>{
 tapOrigin=null;
 if(!event.detail)return;
 const now=performance.now();
 const point={x:event.clientX,y:event.clientY,at:now};
 if(tapGuard&&now-tapGuard.at<420&&Math.hypot(point.x-tapGuard.x,point.y-tapGuard.y)<44){
  tapGuard.at=now;event.stopImmediatePropagation();event.preventDefault();return;
 }
 tapOrigin=point;
 if(event.target.closest('.shop-option')||(event.target.closest('dialog button')&&ui.view==='world'))tapGuard=point;
 setTimeout(()=>{if(tapOrigin===point)tapOrigin=null;},0);
},true);
let ui={room:null,view:'home',avatar:0,divert:null,hint:0,error:'',bossId:null,reviewId:null,inputs:{},mailId:null,tab:'points',extensionPreviewVenue:null,reviewApp:null};
let store=new SaveStore(()=>{toast('別のタブで記録が更新されました。再読み込みしてください。');render();});
let state=store.load();await store.acquire();ui.view=state.started?(state.rpg?.battle?.status==='active'?'combat':state.rpg?.location?.mapId?.startsWith('shop:')?'shop':'world'):'home';
if(history.state?.hlpReview && ui.view==='world' && state.currentChapter==='CH-6' && questState(state,'HY-HLP')?.completed){ui.reviewId='HY-HLP';ui.view='review';}
if(ui.view==='world'&&history.state?.reviewId&&questById[history.state.reviewId]?.reviewVariant&&questState(state,history.state.reviewId)?.completed){ui.reviewId=history.state.reviewId;ui.view='review';}
if(ui.view==='world'&&history.state?.trialId&&bossAvailable(state,history.state.trialId)){ui.view='boss';ui.bossId=history.state.trialId;}
const names={home:'ホーム',memo:'メモ',mail:'メール',browser:'ブラウザー',bank:'ほしあかり銀行',fx:'ほしぞらFX',market:'星札マーケット',wallet:'練習ウォレット',hyper:'運用ラボ',gift:'ギフト',points:'コツコツモール',exchange:'ギフト交換',auth:'確認画面'};
const appColors={memo:'#bc9d50',mail:'#608bab',browser:'#668e79',bank:'#456b94',fx:'#4a617e',market:'#bc7060',wallet:'#8b78a5',hyper:'#4e897e',gift:'#c29853',points:'#5b8d6b'};
const appSymbols={memo:'≡',mail:'▱',browser:'◎',bank:'▥',fx:'↗',market:'▧',wallet:'▣',hyper:'◇',gift:'▤',points:'P'};
const domainNames={smartphone:'スマホの操作',points:'ポイントの条件',bankKyc:'申込と本人確認',transfer:'振込と着金',fx:'通貨と取引',cards:'カードの売買',crypto_basics:'資産とネットワーク',spot:'現物の売買',hlp:'HLPと拘束',staking:'HYPEステーキング',perps:'無期限先物',crypto_exit:'出金と受取',funding_basics:'国内から練習資金を運ぶ',domesticAccount:'取引所の申込と本人確認',domesticTrading:'販売所と板の売買',leverageChoice:'方向と倍率の練習',domestic_account:'取引所の申込と本人確認',domestic_trade:'販売所と板の売買',lending:'貸出と返還',leverage_choice:'方向と倍率の練習'};
const routeNames={journey:'運用を見送る',spot:'現物',hlp:'HLP',stake:'HYPEステーキング',perp:'無期限先物'};
function h(tag,attrs={},...children){const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v===undefined||v===null)continue;if(k.startsWith('on'))n.addEventListener(k.slice(2).toLowerCase(),v);else if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(['checked','disabled','hidden','readonly'].includes(k))n[k==='readonly'?'readOnly':k]=!!v;else n.setAttribute(k,String(v));}for(const child of children.flat(3)){if(child!==null&&child!==undefined&&child!==false)n.append(child instanceof Node?child:document.createTextNode(String(child)));}return n;}
const btn=(label,fn,cls='',attrs={})=>h('button',{type:'button',class:cls,onClick:fn,...attrs},label);
const p=(text,cls='')=>h('p',{class:cls},text);
const small=text=>h('small',{},text);
const card=(children,cls='')=>h('section',{class:`card card-pad ${cls}`},children);
function toast(text,view=''){const t=document.querySelector('#toast');t.dataset.view=view;t.textContent=text;t.classList.add('show');clearTimeout(ui.toastTimer);ui.toastTimer=setTimeout(()=>t.classList.remove('show'),2300);}
let audio;function tone(kind='step'){if(!state.settings.sound)return;try{audio??=new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=kind==='bell'?1047:kind==='reward'?659:440;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(state.settings.volume*.2,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+(kind==='bell'?0.55:0.18));o.start();o.stop(audio.currentTime+(kind==='bell'?0.55:0.18));}catch{}}
function saveQuiet(){try{store.save(state);}catch(e){toast(e.message);}}
function showError(message){ui.error=message;const target=document.querySelector('#action-error');if(target){target.textContent=message;target.hidden=false;target.scrollIntoView({block:'nearest'});}else toast(message);}
function act(command,options={}){try{if(!store.writable)throw new Error('別のタブが編集中です。このタブを再読み込みしてください。');if(store.rawCorrupt)throw new Error('元のセーブは残っています。「設定・保存」でJSONを書き出してから、読み込みをやり直してください。');const old=state,oldXp=totalXp(old);if(command.type==='STEP')command.recordKey=state.activeQuestKey;
 if(command.type==='REVIEW'||command.type==='REVIEW_ACTION')command.challengeVersion=reviewNumber(state,questById[command.id]);
 if(command.type==='BOSS')command.challengeVersion=state.bossStates[command.id]?.challengeVersion??(state.bossStates[command.id]?0:1);
 const key=command.challengeVersion?trialKey(command):null;
 if(command.challengeVersion)command.hintLevel=Number(state.phoneState.formDrafts[key])||0;
  const next=dispatch(state,command);if(options.worldPosition)Object.assign(next.worldState,options.worldPosition);const gainedItems=next.inventory.filter(id=>!state.inventory.includes(id));if(gainedItems.length)next.phoneState.pendingRewards=[...new Set([...(state.phoneState.pendingRewards??[]),...gainedItems])];if(command.challengeVersion)delete next.phoneState.formDrafts[key];
 const stored=store.save(next);state=next;if(['STEP','REVIEW_ACTION','REVIEW','BOSS'].includes(command.type)&&tapOrigin)tapGuard=tapOrigin;ui.error='';ui.hint=0;if(options.view)ui.view=options.view;if(command.type==='CHAPTER'){ui.room=null;ui.expeditionPosition=null;}if(command.type==='STEP'){ui.divert=null;ui.inputs={};const s=activeStep(state);if(s)state.phoneState.activeApp=s.appId;const gained=totalXp(state)-oldXp;if(ui.view!=='phone'&&gained>2 && !((['HY-HLP-S027','HY-STAKE-S040','HY-PERP-S048','LV-01-S022','LD-01-S022'].includes(command.id) || (command.id==='HY-EXIT-S026' && ['stake','perp'].includes(state.selectedRoute))) && matchMedia('(max-width:760px)').matches))toast(`依頼達成！ +${gained} XP`);tone(command.id==='LD-01-S014'?'bell':gained>2?'reward':'step');}if(!stored&&!ui.storageWarned){ui.storageWarned=true;toast('この環境では保存できません。保存データからJSONを書き出せます。');}if(options.render!==false)render();const fresh=state.inventory.filter(id=>!old.inventory.includes(id));if(fresh.length&&fresh[0]!=='traveler-notebook')setTimeout(()=>rewardDialog(fresh[0]),200);return true;}catch(e){if(['BOSS','REVIEW','REVIEW_ACTION','STEP'].includes(command.type)){
 const id=command.type==='STEP'?stepById[command.id]?.questId:command.id;
 state.phoneState.formDrafts['retry:'+id]={id,step:command.actionId??command.taskId??command.id,message:e.message};saveQuiet();
 }showError(e.message);return false;}}
function ensureStarted(){return state.started||act({type:'START',avatar:ui.avatar},{render:false});}
function enterChapter(c){if(!ensureStarted())return;if(act({type:'CHAPTER',id:c.id},{view:'world'}))window.scrollTo(0,0);}
function nav(view){if(ui.battleAnimating)return;if(view==='world'&&ui.room?.id==='church'){leaveRoom();return;}if(view==='world'&&revivalPending()){wakeAtChurch();return;}if(state.rpg?.battle?.status==='active'&&view!=='settings'){ui.view='combat';render();toast('戦いを終えるか、「にげる」で道へ戻ろう。');return;}if(view==='phone'&&entryEncounter()){ui.view='world';render();window.scrollTo(0,0);return;}if(view==='field'){travelArea('world');return;}if(view==='world'&&state.rpg?.location?.mapId!==`town:${state.currentChapter}`){if(!act({type:'RPG_TRAVEL',mapId:`town:${state.currentChapter}`},{render:false}))return;ui.expeditionPosition=null;}if(['world','quests'].includes(view)&&!ensureStarted())return;ui.room=null;ui.extensionPreviewVenue=null;ui.reviewApp=null;ui.view=view;ui.divert=null;ui.error='';render();window.scrollTo({top:0,behavior:'instant'});if(view==='phone'||(view==='review'&&ui.reviewId==='HY-HLP'))orientPhone();}
function showDialog(title,content,actions=[]){worldControls?.stop();modal.classList.remove('adventure-menu');modal.replaceChildren(h('h2',{id:'modal-title'},title),...content.filter(x=>x!==null&&x!==undefined&&x!==false),h('div',{class:'row',style:'margin-top:22px'},actions.length?actions:btn('閉じる',()=>modal.close(),'primary')));if(!modal.open)modal.showModal();modal.scrollTop=0;}
function showCurrentHelp(mode){worldControls?.stop();openCurrentHelp(state,modal,mode);}
function portrait(identity='hero', avatar=state.avatar){
 const canvas=h('canvas',{width:32,height:32,class:'portrait','aria-hidden':'true'});
 drawCharacterPortrait(canvas,identity,avatar);
 return canvas;
}
function equipmentCanvas(id){const c=h('canvas',{width:64,height:64,class:'equipment-canvas','aria-label':equipmentById[id]?.name??'装備',role:'img'});drawEquipment(c,id);return c;}
function rewardDialog(id){const e=equipmentById[id];if(!e)return;const ch=chapters.find(x=>x.equipment?.id===id);ui.rewardId=id;const c=equipmentCanvas(id);showDialog('宝箱が開いた！',[h('div',{class:'reward-show'},c,h('h3',{},e.name),p(e.description),p(ch?`${ch.npcName??'町の人'}「助かったよ。これは感謝のしるし！」`:'六つの町に、約束の光がともった。'),small('受け取った装備は保存されています。「旅の準備」の「そうび」で持ち替えられます。'))],[...(id==='traveler-notebook'?[btn('ミナと別の手紙で練習する',()=>{modal.close();startReview(questById['PR-01']);},'wide')]:[]),...(id==='insight-loupe'?[btn('ルーペで案件や交換先を比べる',()=>comparisonDialog('all'),'wide'),btn('ハルと別の条件で復習する',()=>{modal.close();startReview(questById['PO-02']);},'wide')]:[]),...(id==='tide-compass'?[btn('注文前・建玉・決済後を見比べる',compassMemo,'wide')]:[]),btn('装備を受け取る',()=>{modal.close();tone('reward');if(id==='traveler-notebook'&&ui.view==='world'){ui.room=null;render();window.scrollTo(0,0);}},'gold wide')]);}
function currentChapter(){return chapterById[state.currentChapter]??chapters[0];}
function chapterLabel(c){return c.id==='CH-0'?'序章':`第${c.id.slice(3)}章`;}
function revivalPending(){const b=state.rpg?.battle,last=state.rpg?.eventLog?.at(-1);return b?.kind==='field'&&b.status==='lost'&&state.currentChapter==='CH-0'&&state.rpg.location.mapId==='town:CH-0'&&last?.kind==='battle-action'&&last.status==='lost';}
function wakeAtChurch(){ui.room={id:'church',position:{...roomSpawn},client:'神官ミル'};ui.view='world';ui.expeditionPosition=null;render();window.scrollTo(0,0);}
function placeName(){if(ui.room)return ui.room.id==='client'?(ui.room.houseName??roomTitle(ui.room.id,ui.room.client,state.currentChapter)):roomTitle(ui.room.id,ui.room.client,state.currentChapter);const map=state.rpg?.location?.mapId;return map==='world'&&isDesert(expeditionPosition())?'砂鳴りの砂漠':map==='world'||map?.startsWith('cave:')?getRpgMap(map)?.title??'旅の道':ui.view==='shop'?'こだま武具店':currentChapter().title;}
function locationCaption(){const chapter=chapterLabel(currentChapter()),map=state.rpg?.location?.mapId;return ui.room||map?.startsWith('shop:')?`${chapter} · ${currentChapter().title}`:chapter;}
function arrivalPlace(){const map=state.rpg?.location?.mapId??`town:${state.currentChapter}`;if(ui.room)return {key:`room:${state.currentChapter}:${ui.room.id}`,title:placeName(),kind:{client:'house',elder:'house',tavern:'tavern',church:'church'}[ui.room.id]??'house'};if(map.startsWith('shop:'))return {key:map,title:'こだま武具店',kind:'shop'};if(map.startsWith('cave:'))return {key:map,title:getRpgMap(map)?.title??'洞窟',kind:'cave'};if(map.startsWith('town:'))return {key:map,title:currentChapter().title,kind:'town'};return {key:map,title:getRpgMap(map)?.title??'旅の道',kind:'field'};}
function renderTownArrival(main){const shop=ui.view==='shop',host=main.querySelector(shop?'.rpg-shop':'.world-view'),anchor=shop?host?.querySelector('.rpg-pixel-shop'):host;placeBanner.sync({place:arrivalPlace(),visible:state.started&&(ui.view==='world'||shop),host,anchor});}
function shell(){
 const view=getRpgView(state),home=ui.view==='home';
 const brand=h('div',{class:'quest-brand'},h('img',{src:'./assets/emblem.svg',alt:'',width:30,height:30}),h('span',{},'こつこつクエスト'));
 const place=h('div',{class:'game-place'},small(locationCaption()),h('strong',{},placeName()));
 const vitals=h('div',{class:'game-vitals'},portrait('hero'),h('div',{},h('span',{},`Lv.${level(state)}`),h('small',{},`HP ${view.hp}/${view.maxHp}`)));
 const menu=btn([h('span',{class:'menu-lines','aria-hidden':'true'}),'メニュー'],openAdventureMenu,'game-menu-toggle',{id:'adventure-menu-toggle','aria-haspopup':'dialog','aria-expanded':'false'});
 const head=h('header',{class:'game-bar'+(home?' at-home':'')},brand,home?null:place,state.started?vitals:null,menu);
 const main=h('main',{id:'main',class:ui.view==='world'?'content exploration-content':'content',tabindex:'-1'}),workspace=h('div',{class:'workspace'},head);if(!store.writable)workspace.append(h('div',{class:'alert-banner'},'別のタブが編集中です。このタブは閲覧用です。'));if(store.rawCorrupt)workspace.append(h('div',{class:'alert-banner'},`保存記録は保護中です。${store.problem} 「設定・保存」から退避できます。`));workspace.append(main);app.replaceChildren(h('div',{class:'shell'},workspace));return main;}
function menuAction(label,action,cls=''){return btn(label,()=>{modal.close();action();},cls);}
function openAdventureMenu(){
 if(modal.open||ui.battleAnimating)return;
 worldControls?.stop();
 const view=getRpgView(state),active=state.rpg?.battle?.status==='active',here=state.rpg?.location?.mapId,guide=storyGuide();
 const grid=(...items)=>h('div',{class:'menu-grid'},...items);
 const fold=(title,...items)=>h('details',{class:'menu-details expedition-folder'},h('summary',{},title),...items);
 const content=[p(`${placeName()}　Lv.${level(state)}　${totalXp(state)} XP`,'menu-status'),p(`HP（体力）${view.hp}/${view.maxHp}　冒険コイン ${view.coins}枚　章印 ${state.worldState.seals.length}/6`,'menu-status')];
 const settings=menuAction('設定・保存',()=>nav('settings'));
 if(active)content.push(grid(menuAction('戦いへ戻る',()=>nav('combat'),'primary'),settings));
 else{
  if(state.started){
   const town=here?.startsWith('town:');
   const next=ui.room?menuAction('ここで話す',roomConversation):town?menuAction(guide.actionLabel,()=>guideAction(guide)):shortcutButton(true);
   content.push(menuAction('いまの用事',openMissionDetails,'primary wide'),p(town?guide.title:expeditionInstruction(),'trail-lead'),grid(next,menuAction('依頼帳',()=>nav('quests'))));
   const places=[];
   if(town)places.push(grid(menuAction((guide.houseName??'依頼人の家')+'へ',()=>enterRoom('client')),menuAction('酒場で聞く · '+getTavern(state.currentChapter).name,()=>enterRoom('tavern')),menuAction('長老の記録を聞く',()=>enterRoom('elder')),menuAction('武器・防具の店へ',openShop),...(state.currentChapter==='CH-0'?[menuAction('教会へ',()=>enterRoom('church'))]:[]),menuAction('宿で休む（無料）',()=>{act({type:'RPG_REST'});toast('体力が全回復した！');})),townChanges(state,state.currentChapter),grid(...[0,1,2,3].map(i=>{const person=npcInfo(i);return menuAction([portrait(person.name),h('span',{},h('strong',{},person.name),small(person.role))],()=>talk(i),'town-person-action');})));
   else if(ui.view==='world')places.push(grid(...(getRpgMap(here)?.features??[]).filter(f=>f.targetMapId).map(f=>menuAction(f.label??f.title,()=>travelArea(f.targetMapId)))));
   content.push(fold(town?'町の人・施設':'近道・移動先',grid(menuAction('町へ近道',()=>nav('world')),menuAction('世界地図へ',()=>travelArea('world'))),...places));
  }
  content.push(fold('旅の準備',grid(menuAction('そうび',()=>nav('inventory')),menuAction('冒険の記録',()=>nav('records')),menuAction('依頼帳を開く',()=>nav('quests')),menuAction('道しるべを'+(ui.guideOff?'つける':'消す'),toggleGuide)),p('十字キーを長押しして歩こう。道しるべをつけると角で止まるよ。指をずらすと曲がれるよ。'),p('HPは体力だよ。0になっても依頼や道具は残るよ。町の宿で無料で回復できるよ。')),grid(menuAction('章を選ぶ',()=>nav('home')),settings));
 }
 showDialog('冒険メニュー',content,[btn('閉じて冒険に戻る',()=>modal.close(),'primary wide')]);modal.classList.add('adventure-menu');document.querySelector('#adventure-menu-toggle')?.setAttribute('aria-expanded','true');
}
function toggleGuide(){ui.guideOff=!ui.guideOff;worldControls?.stop();render();}
function shortcutButton(menu=false){
 const here=state.rpg?.location?.mapId,gate=entryEncounter(),q=state.questStates[state.activeQuestKey];
 let action,label;
 if(gate&&here==='cave:'+gate.chapterId){label='門番へ近道';action=()=>meetGate(gate.chapterId);}
 else if(gate&&here==='world'){label='洞窟へ近道';action=()=>travelArea('cave:'+gate.chapterId);}
 else if(gate&&here?.startsWith('town:')){label='南門へ近道';action=()=>travelArea('world');}
 else if(here==='world'||here?.startsWith('cave:')){
  if(q&&!q.completed&&!gate){label='練習の続きへ';action=()=>resumeFromChapter(state.activeQuestKey);}
  else{label='町へ近道';action=()=>nav('world');}
 }else if(here?.startsWith('town:')){const g=storyGuide();label=g.action?.type==='house'?(g.houseName+'へ'):g.actionLabel;action=()=>guideAction(g);}
 else{label='町へ戻る';action=()=>nav('world');}
 return (menu?menuAction:btn)(label,action,'trail-jump');
}
function trailTools(){return h('div',{class:'trail-tools'},btn('道しるべ '+(ui.guideOff?'切':'入'),toggleGuide,'trail-switch',{'aria-pressed':String(!ui.guideOff)}),shortcutButton());}
function walkGuide(){
 if(ui.room||ui.guideOff)return null;
 return state.rpg.location.mapId.startsWith('town:')?getTownWalkGuide(state,storyGuide()):getExpeditionWalkGuide(expeditionPosition(),state,entryEncounter()?.chapterId);
}
modal.addEventListener('close',()=>{const wasMenu=modal.classList.contains('adventure-menu');modal.classList.remove('adventure-menu');document.querySelector('#adventure-menu-toggle')?.setAttribute('aria-expanded','false');if(wasMenu)document.querySelector('#adventure-menu-toggle')?.focus({preventScroll:true});});
function explorationObjective(text,onDetails=openMissionDetails,label='くわしく'){return h('section',{class:'exploration-objective',role:'region','aria-label':'次の一歩'},h('div',{class:'objective-copy'},small('次の一歩'),h('strong',{},text)),btn(label,onDetails,'objective-button'));}
function openMissionDetails(){if(ui.room){const person=ui.room.id==='client'?ui.room.client:ui.room.id==='elder'?'長老':ui.room.id==='church'?'神官ミル':'酒場の人';showDialog('部屋での目的',[p(person+'に話しかけよう。十字キーで近づいて「話す」。下の扉へ歩くと町へ出られます。')],[menuAction(person+'に話す',roomConversation,'primary'),menuAction('町へ出る',leaveRoom),btn('閉じる',()=>modal.close())]);return;}const mapId=state.rpg?.location?.mapId;if(mapId==='world'||mapId?.startsWith('cave:')){const record=state.questStates[state.activeQuestKey],q=questById[record?.questId];showDialog('旅の目的',[p(expeditionInstruction()),p('門番は、用事を始めるための旅の戦いです。HPは体力。0でも記録は残り、町の無料の宿で回復できます。'),p('街道でも歩くと敵が現れます。洞窟の敵は進み具合の区切りで登場し、初勝利のコインを落とします。最後の区切りの敵は寄り道です。学習の達成に追加の戦いは必要ありません。')],[...(!entryEncounter()&&q&&!record.completed?[menuAction('いまのスマホ練習へ',()=>resumeFromChapter(state.activeQuestKey),'primary')]:[]),menuAction('町へ近道する',()=>travelArea('town:'+state.currentChapter)),btn('閉じて歩く',()=>modal.close(),'primary')]);return;}showDialog('いまの目的',[missionCard(storyGuide())],[btn('閉じて歩く',()=>modal.close(),'primary')]);}

function heading(title,subtitle,tag){return h('div',{class:'page-heading'},h('div',{},h('div',{class:'eyebrow'},'KOTSUKOTSU QUEST'),h('h1',{},title),p(subtitle)),tag?h('span',{class:'tag'},tag):null);}
function nextQuest(c=currentChapter()){const key=chapterResumeKey(state,c.id);if(key)return questById[state.questStates[key].questId];if(c.id==='CH-5'){for(const id of ['DX-01','DX-02']){const q=questById[id];if(q&&questAvailable(state,q)&&!questState(state,id)?.completed)return q;}}if(c.id==='CH-6'){const id={spot:'HY-SPOT',hlp:'HY-HLP',stake:'HY-STAKE',perp:'HY-PERP'}[state.selectedRoute];if(id&&!questState(state,id)?.completed)return questById[id];return !questState(state,'HY-EXIT')?.completed?questById['HY-EXIT']:null;}return quests.find(q=>q.chapterId===c.id&&!q.extra&&!q.extension&&questAvailable(state,q)&&!questState(state,q.id)?.completed);}
function npcInfo(index,ch=currentChapter()){
 const roles=['依頼人 · 次の用事','ヒント · 迷ったときに','振り返り · できたこと','町の便り · 変化を見る'];
 return {name:townNpcName(ch,index),role:roles[index]};
}
function talk(index){if(!ensureStarted())return;if(index===1){if(act({type:'NPC',chapterId:currentChapter().id,index},{render:false}))showCurrentHelp('tavern');return;}const c=currentChapter(),info=npcInfo(index,c);
 const guide=index===0?storyGuide():null;
 if(!act({type:'NPC',chapterId:c.id,index,reportFor:null},{render:false}))return;
 if(guide?.questId && guide.recordKey && guide.action?.type==='house'){
  showDialog(info.name+'と話す',[renderSpeakerIdentity({document,name:info.name,role:info.role,portrait:portrait(info.name)}),p(!['LV-01','LD-01'].includes(guide.questId)?guide.client+'なら、'+guide.houseName+'で待っているよ。結果を伝えてあげて。':guide.questId==='LD-01'?'ソラが学者の家で待っているよ。貸したお金の受取明細を届けてあげて。':'ソラが学者の家で待っているよ。稽古の明細を持っていってあげて。')],[btn(guide.houseName+'へ',()=>{modal.close();guideAction(guide);},'primary'),btn('広場に戻る',()=>{modal.close();render();})]);
  return;
 }
 const q=nextQuest(c),done=state.worldState.seals.includes(c.id);const dialogue=index===0?(done?'ありがとう。前よりずっと、安心して進めるようになったよ。':c.dialogue??'ひとりだと迷ってしまうんだ。練習スマホで、一緒に確かめてくれない？'):index===1?'迷ったら、練習カードと今の画面を見比べよう。途中で休んでも、入力は残っているよ。':index===2?'覚えたつもりでも、条件が変わると迷うことがあるね。章の試練で、もう一度確かめよう。':done?'お店が開き、道に章の旗が立ったよ。みんな、次の旅を応援している。':'小さな用事が片付くと、町の景色も少しずつ変わるんだ。';
 const configured=c.npcs?.[index];const active=state.questStates[state.activeQuestKey],activeQ=active&&questById[active.questId],react=activeQ?.chapterId===c.id?getAdventure(state,activeQ,activeStep(state))?.latestReaction:null;const words=react&&active?.index?react.text:configured?(done?configured.afterDialogue:configured.dialogue):dialogue;const content=[renderSpeakerIdentity({document,name:info.name,role:info.role,portrait:portrait(info.name)}),p(Array.isArray(words)?words.join('\n'):words)];const actions=[];if(q)actions.push(btn('依頼の話を聞く',()=>acceptDialog(q),'primary'));if(!(storyGuide().action?.type==='house'&&storyGuide().recordKey)&&bossAvailable(state,c.id)&&!state.bossStates[c.id]?.completed)actions.push(btn('章の試練へ',()=>{modal.close();ui.bossId=c.id;nav('boss');},'gold'));actions.push(btn('町へ戻る',()=>{modal.close();render();}));showDialog(info.name+'と話す',content,actions);}
function offerQuest(q){if(!questState(state,q.id)&&!state.worldState.talked.some(x=>x.startsWith('npc:'+q.chapterId+':'))){if(!act({type:'NPC',chapterId:q.chapterId,index:0,reportFor:null},{render:false}))return;}acceptDialog(q);}
function extensionCourses(c=currentChapter()){const courses=quests.filter(q=>q.extension&&q.chapterId===c.id);if(!courses.length)return document.createDocumentFragment();return h('section',{class:'extension-courses'},h('h2',{},c.id==='CH-5'?'国内の取引所で学ぶ':'追加の独立した練習'),p(c.id==='CH-5'?'はじめてなら口座づくりから。売買の練習用資金は、送金の旅とは別です。':'貸出と方向・倍率の練習も選べます。4ラボと見送りの章の条件は、そのままです。'),h('div',{class:'extension-course-grid'},courses.map(q=>{const qs=questState(state,q.id),available=questAvailable(state,q);return card([h('h3',{},q.title),p(questBrief(q).goal),small(qs?.completed?'達成済み':qs?'途中から再開できます':available?'依頼人に話を聞けます':'前の依頼を終えると開きます'),btn(qs?.completed?'条件を変えてもう一度':qs?'つづきから':'依頼人に聞く',()=>qs?.completed?startReview(q):offerQuest(q),'primary wide',{disabled:!available})]);})));}
function acceptDialog(q){
 if(q.offerCardRequired&&!Number.isFinite(state.phoneState.offerConditionsSavedAt)){showDialog('先に案件の条件を見よう',[p('対象はUSD/JPYの新規取引1,000通貨以上。対象の建玉を全決済して練習記録を提出します。教材の報酬は300P。'),p('回数や数量を増やしてもXPは増えません。')],[btn('条件を手帳に控える',()=>{if(act({type:'SAVE_OFFER'},{render:false}))acceptDialog(q);},'primary'),btn('閉じる',()=>modal.close())]);return;}
 const qs=questState(state,q.id),brief=questBrief(q),records=h('details',{},h('summary',{},'操作の数と報酬を見る'),p(q.stepIds.length+'工程。初めての工程2 XP。'+(q.extra?'追加課題は工程のXPだけを得られます。':'依頼達成40 XP。'+(q.timedChallenge?.enabled!==false?'任意の時間チャレンジは達成10 XP。':''))));
 showDialog(q.title,[renderSpeakerIdentity({document,name:brief.client,role:'依頼人 · お願いの内容',portrait:portrait(brief.client)}),p(brief.summary),p('今回の作戦：'+brief.goal),records,qs?p('途中の入力と受注した時刻から再開します。'):null,p('時間チャレンジは受注から練習の終了まで。審査や配送はゲーム内の時間送りです。期限を過ぎても装備と基本XPはもらえます。','small-note'),q.id==='HY-EXIT'&&state.selectedRoute==='journey'?p('今回は運用を見送ったので、売ったり預けた分を戻したりする作業はありません。ハイリキにあるコインを、自分の練習財布で受け取ろう。'):q.chapterId==='CH-6'?p('ラボの元手はそれぞれ別です。ほかの残高と足し合わせません。'):null],qs?[btn('つづきから',()=>startQuest(q,false),'primary'),btn('閉じる',()=>modal.close())]:[btn('自分のペースで受ける',()=>startQuest(q,false),'primary'),...(q.timedChallenge?.enabled!==false&&!q.extra&&state.settings.timeBonus?[btn('任意の'+state.settings.durationHours+'時間チャレンジ',()=>startQuest(q,true),'gold')]:[]),btn('閉じる',()=>modal.close())]);
}
function startQuest(q,timed){if(!ensureStarted())return;if((state.currentChapter!==q.chapterId||!questState(state,q.id))&&!act({type:'CHAPTER',id:q.chapterId},{render:false}))return;if(act({type:'ACCEPT',id:q.id,timed},{render:false})){modal.close();ui.divert=null;if(entryEncounter()){ui.room=null;ui.view='world';render();window.scrollTo(0,0);showDialog('依頼を手帳に記した',[p(questBrief(q).client+'のお願いを受けました。南門から村を出て、'+caveName(q.chapterId)+'へ向かおう。'),p('奥の門番に会って戦うと、練習スマホの作業が始まります。負けても入力や依頼はなくなりません。')],[btn('町の地図で南門を探す',()=>modal.close(),'primary wide')]);}else openQuestPhone(q);}}
function worldCanvas(){const layout=getTownLayout(state.currentChapter),canvas=h('canvas',{width:400,height:288,class:'world-canvas',role:'img','aria-label':`${currentChapter().title}の地図。${layout.description}家の扉を押しても入れます。`,onClick:event=>{const r=canvas.getBoundingClientRect(),x=(event.clientX-r.left)*400/r.width/16,y=(event.clientY-r.top)*288/r.height/16,building=layout.buildings.find(b=>x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h);if(building){if(building.id==='shop')openShop();else enterRoom(building.id);return;}const index=layout.npcs.findIndex(([nx,ny])=>Math.abs(nx+.5-x)<1.4&&Math.abs(ny-y)<1.8);if(index>=0)talk(index);}});drawTownWalkGuide(canvas,visualState(),storyGuide(),!ui.guideOff);return canvas;}
function controlPanel(){worldControls=renderWorldControls({document,getGuide:walkGuide,talkLabel:ui.room?.id==='client'&&roomRecord()?.completed&&!reportedToClient(state,questById[ui.room.questId],ui.room.recordKey)?'報告':ui.room?'話す':undefined,onMove:walk,onTalk:nearbyTalk,canMove:()=>!modal.open&&ui.view==='world'&&store.writable&&!store.rawCorrupt});return worldControls.element;}
function guideAction(guide){const a=guide.action;if(!a)return;switch(a.type){case 'hlp-review':startReview(questById['HY-HLP']);break;case 'expedition':travelArea('world');break;case 'meet':meetGate();break;case 'house':enterRoom(a.id,guide.questId??a.questId,guide.recordKey??a.recordKey);break;case 'resume':resumeFromChapter(a.id);break;case 'chapter':enterChapter(chapterById[a.id]);break;case 'boss':ui.bossId=a.id;nav('boss');break;case 'quest':offerQuest(questById[a.id]);break;default:talk(a.index??0);}}
function missionCard(guide){return h('section',{class:'story-mission',role:'region','aria-label':'いまのミッション'},small(guide.eyebrow??'いまのミッション'),h('h2',{},guide.title),p(guide.story),h('strong',{class:'mission-instruction'},guide.instruction),guide.milestones?.length?h('ol',{class:'mission-milestones'},guide.milestones.map(m=>h('li',{'data-status':m.state},h('span',{},m.state==='done'?'✓':m.state==='current'?'▶':'○'),m.label))):null,btn(guide.actionLabel,()=>{modal.close();guideAction(guide);},'primary wide'),guide.controlsHint?small(guide.controlsHint):null);}
function enterRoom(id,questId,recordKey){if(!ensureStarted())return;if(state.rpg?.location?.mapId!==`town:${state.currentChapter}`&&!act({type:'RPG_TRAVEL',mapId:`town:${state.currentChapter}`},{render:false}))return;const guide=storyGuide(),q=questById[questId??guide.questId]??nextQuest()??quests.find(q=>q.chapterId===state.currentChapter&&questState(state,q.id)?.completed);ui.room={id,houseName:guide.houseName,recordKey:recordKey??(guide.questId===q?.id?guide.recordKey:undefined),questId:q?.id,client:q?questBrief(q).client:npcInfo(0).name,position:{...roomSpawn}};ui.view='world';render();window.scrollTo(0,0);}
function leaveRoom(){const id=ui.room?.id;if(id==='church'&&!act({type:'RPG_TRAVEL',mapId:'town:CH-0'},{render:false}))return;const door=getTownDoors(state.currentChapter).find(d=>d.id===id);if(door){Object.assign(state.worldState,{x:door.x,y:door.y+1,direction:0,walkFrame:0});saveQuiet();}ui.room=null;render();window.scrollTo(0,0);}
function roomRecord(){return state.questStates[ui.room?.recordKey]??questState(state,ui.room?.questId);}
function talkRoomClient(){
 const room=ui.room, q=questById[room?.questId]??nextQuest();
 if(!q){talk(0);return;}
 const brief=questBrief(q), done=roomRecord()?.completed;
 const reportedKey=room.recordKey??(q.id==='HY-EXIT'?stateKey(q,state.selectedRoute,state):q.id);
 const revisiting=done&&reportedToClient(state,q,reportedKey);
 if(!revisiting&&!act({type:'NPC',chapterId:q.chapterId,index:0,reportFor:done?q.id:null,reportKey:done?reportedKey:null},{render:false}))return;
 if(done&&!revisiting&&ui.view==='world')render();
 const reaction=done?getAdventure({...state,activeQuestKey:reportedKey},q,null)?.latestReaction?.text:null;
 const words=done&&q.id==='PR-01'?'合言葉が届いたよ！　これで手紙を届けられるよ。旅人の手帳に、今日のことを書き残そう。':done&&q.id==='FX-01'?'注文の前に大切な条件を見分けたな。港の船に出港準備の札をかけたぞ！':done&&q.id==='FX-03'?'取引の終わりまで確かめたね。出港の札を見てごらん！':done&&q.id==='TC-02'?'売上と手元に残るお金は違うんだね。店にカードの台紙を用意したよ！':done&&q.id==='LD-01'?'おかえり！　'+(getLendingSlip(state)?.status??'受取明細を一緒に見よう。'):done&&q.id==='LV-01'?'おかえり！　'+(getDojoSlip(state)?.status??'決済の明細を一緒に見よう。'):done&&q.id==='HY-EXIT'?'おかえり！　財布に届いた分まで確かめてくれたんだね。持ってきてくれた受取明細を、一緒に見よう。':done&&q.id==='HY-HLP'?'おかえり！　HLPから手元に戻った額を確かめよう。次はルカと、このラボのお金を自分の財布へ運ぼう。':done&&q.id==='HY-PERP'?'おかえり！　取引に使った分からいくら戻ってきたかな？　使わずに残したお金と合わせて、次にルカへ渡す明細を見よう。':done&&q.id==='HY-STAKE'?'おかえり！　委任をやめてから、いつ売れるようになったかな？　売ったときの明細を一緒に見よう。帰りの船はルカが案内するよ。':done&&q.id==='HY-SPOT'?'おかえり！　売ったHYPEは何枚で、いくら戻ってきたかな？　売買の記録を一緒に見よう。':reaction??brief.summary;
 const actions=[];
 if(done && q.id==='HY-HLP' && !state.reviewStates[q.id]?.completed)actions.push(btn(hlpPracticeLabel(),()=>{modal.close();startReview(q);},'gold'));
 if(!done){
  actions.push(btn('依頼の話を聞く',()=>acceptDialog(q),'primary'));
 }else{
  const next=storyGuide(), nextQuest=questById[next.questId];
  const sameHouse=next.action?.type==='house' && next.action.id==='client' && next.houseName===room.houseName;
  if(sameHouse && !next.recordKey && nextQuest && nextQuest.id!==q.id){
   Object.assign(room,{questId:nextQuest.id,recordKey:next.recordKey,client:next.client});
   render();
   actions.push(btn(next.client+'の次の依頼を聞く',()=>acceptDialog(nextQuest),'primary'));
  }else if(next.action){
   actions.push(btn(next.actionLabel,()=>{modal.close();guideAction(next);},'primary'));
  }
 }
 if(q.chapterId==='CH-6'){
  for(const [id,label] of [['LD-01','ソラに「レンディング」の話を聞く'],['LV-01','ソラに「向きと倍率の稽古場」の話を聞く']]){
   const course=questById[id];
   if(q.id!==id && !questState(state,id) && questAvailable(state,course))actions.push(btn(label,()=>{enterRoom('client',id);acceptDialog(course);}));
  }
 }
 actions.push(btn('部屋に戻る',()=>{modal.close();render();}));
 if(done&&q.id==='PR-01'&&state.phoneState.pendingRewards?.includes('traveler-notebook'))actions.unshift(btn('宝箱を開ける',()=>rewardDialog('traveler-notebook'),'gold wide'));
 if(done&&q.id==='TC-02')actions.push(btn('明細をもう一度見る',()=>showDialog('シノの入金明細',[questSlip(q.id,null,reportedKey)],[btn('戻る',talkRoomClient)])));
 showDialog(brief.client+'と話す',[renderSpeakerIdentity({document,name:brief.client,role:'依頼人 · この用事を頼んだ人',portrait:portrait(brief.client)}),p(words),done?questSlip(q.id,null,reportedKey):null,!done?p('今回の作戦：'+brief.goal):p('確かめてくれて、ありがとう。できたことは手帳に残っているよ。')],actions);
}
function roomConversation(){if(ui.room?.id==='church'){showDialog('神官ミルと話す',[renderSpeakerIdentity({document,name:'神官ミル',role:'教会の神官',portrait:portrait('神官ミル')}),p(getRpgView(state).hp===getRpgView(state).maxHp?'おかえり。体力はすっかり戻っているね。':'旅で疲れたね。無料の宿で休むと、体力が全回復するよ。'),p('砂漠には、まだ勝てないほど強い魔物もいるの。にげるを選べば、必ず逃げられるよ。'),p('装備やコイン、受けていた用事は残っているから安心してね。次は街道を選ぶのも、強くなってから挑むのも、あなたの自由だよ。')],[menuAction('教会の外へ',leaveRoom,'primary'),btn('部屋に戻る',()=>modal.close())]);return;}if(ui.room?.id==='client')talkRoomClient();else showCurrentHelp(ui.room?.id==='elder'?'archive':'tavern');}
function renderRoomView(main){const room=ui.room,title=room.id==='client'?(room.houseName??roomTitle(room.id,room.client,state.currentChapter)):roomTitle(room.id,room.client,state.currentChapter),person=room.id==='client'?room.client:room.id==='elder'?'長老':room.id==='church'?'神官ミル':'酒場の人';const pending=room.id==='client'&&roomRecord()?.completed&&!reportedToClient(state,questById[room.questId],room.recordKey);const finished=room.id==='client'&&roomRecord()?.completed&&!pending;const next=finished?storyGuide():null;const objective=finished?explorationObjective('報告できた！　'+next.actionLabel,()=>guideAction(next),'次の用事'):explorationObjective(pending?person+(room.questId==='TC-02'?'に明細を見せよう':'に報告しよう'):person+'に話しかけよう',roomConversation,pending?'報告する':'ここで話す');objective.querySelector('button').setAttribute('aria-label',finished?next.actionLabel:pending?person+'に報告する':person+'に話す（ここで話す）');main.append(objective);const canvas=h('canvas',{width:400,height:288,class:'world-canvas room-canvas',role:'img','aria-label':title+'の室内。下の扉が町への出口です。',onClick:e=>{const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*400/r.width/16,y=(e.clientY-r.top)*288/r.height/16;if(y>=14&&x>=11&&x<=14){leaveRoom();return;}if(roomPeople(room.id,state.currentChapter).some(n=>Math.abs(n.x+.5-x)<1.3&&Math.abs(n.y-y)<1.7))roomConversation();}});renderRoom(canvas,visualState(),room);main.append(h('section',{class:'card world-card indoor-card exploration-stage'},h('div',{class:'world-view'},canvas),controlPanel(),p('中央で話せるよ。下の扉から町へ。','world-position-status')));}

function renderWorldView(main){if(ui.room){renderRoomView(main);return;}if(state.rpg?.location?.mapId==='world'||state.rpg?.location?.mapId?.startsWith('cave:')){renderExpedition(main);return;}main.append(explorationObjective(walkGuide()?.text??storyGuide().title),h('section',{class:'card world-card exploration-stage'},h('div',{class:'world-view'},worldCanvas()),controlPanel(),trailTools(),state.currentChapter==='CH-0'&&reportedToClient(state,'PR-01')?btn('ミナと別の手紙で腕試し',()=>startReview(questById['PR-01']),'wide'):null,p('扉や人の近くで「話す」。南門から外へ。','world-position-status')));}

function chapterStrip(){return h('div',{class:'chapter-strip','aria-label':'章を選ぶ'},chapters.map(c=>btn([h('span',{class:'num'},`${chapterLabel(c)}${state.worldState.seals.includes(c.id)?' · ◆':''}`),h('strong',{},c.title)],()=>{if(act({type:'CHAPTER',id:c.id},{view:'world'}))window.scrollTo(0,0);},`chapter-tile${c.id===state.currentChapter?' current':''}${state.worldState.seals.includes(c.id)?' done':''}`,{disabled:!chapterAvailable(state,c.id)})));}
const chapterGoals=[
 'メールの合言葉をメモに写して、郵便屋を助けよう。',
 '買い物の条件を比べて、ポイントを受け取ろう。',
 '自分を証明する方法と、お金の届け方を覚えよう。',
 '通貨の向きと量を確かめて、港の船を進めよう。',
 'カードの傷と費用を調べて、買い手に届けよう。',
 '練習用のお金を国内の銀行から運用ラボへ届けよう。',
 '四つの運用ラボや、運用を見送る道を選んでみよう。'
];
function chapterTicket(chapter,index){
 const map=h('canvas',{width:400,height:288,class:'chapter-preview','aria-hidden':'true'});
 renderWorld(map,{...visualState(),currentChapter:chapter.id},{preview:true});
 const completed=state.worldState.seals.includes(chapter.id);
 const goalId='goal-'+chapter.id;
 return btn([
  h('span',{class:'ticket-map'},map,h('span',{class:'ticket-chapter'},chapterLabel(chapter))),
  h('span',{class:'ticket-copy'},h('strong',{},chapter.title),h('span',{id:goalId},chapterGoals[index]),
   h('span',{class:'ticket-link'},completed?'章印を手にした町へ':'この町へ出発',h('b',{'aria-hidden':'true'},'→')))
 ],()=>enterChapter(chapter),'chapter-ticket',{'aria-label':chapterLabel(chapter)+' '+chapter.title+'へ出発','aria-describedby':goalId});
}
function renderHome(main){
 main.classList.add('atlas-home');
 const first=!state.started,guide=first?getStoryGuide(state,{view:'home'}):storyGuide();
 const chaptersTitle=h('h2',{id:'chapter-destinations',tabindex:'-1'},'出発する章を選ぶ');
 const jumpToChapters=()=>{chaptersTitle.focus({preventScroll:true});chaptersTitle.scrollIntoView({block:'start'});};
 const hero=h('section',{class:'cover', 'aria-labelledby':'game-title'},
  h('img',{class:'cover-art',src:'./assets/valley-cover.webp',alt:'',fetchpriority:'high'}),
  h('div',{class:'cover-copy'},
   h('p',{class:'cover-subtitle'},'小さな一歩の冒険譚'),
   h('h1',{id:'game-title'},h('span',{},'こつこつ'),h('span',{},'クエスト')),
   p(first?'郵便屋ミナのメモから、合言葉が消えた。村で話を聞いて、練習スマホに残った言葉を探そう。':guide.title),
   h('div',{class:'cover-actions'},
    btn([guide.actionLabel,h('b',{'aria-hidden':'true'},' →')],()=>guideAction(guide),'cover-primary'),
    btn('好きな章を選ぶ',jumpToChapters,'cover-secondary'))));
 const cloaks=['緑の上着と赤いスカーフ','紫の上着と金色のスカーフ','青い上着とだいだい色のスカーフ'];
 const avatars=h('div',{class:'traveler-choices',role:'group','aria-label':'旅人の見た目'});
 function selectAvatar(index){
  ui.avatar=index;
  for(const [i,button] of Array.from(avatars.children).entries())button.setAttribute('aria-pressed',String(i===index));
 }
 if(first){
  for(let index=0;index<3;index++)avatars.append(btn(portrait('hero',index),()=>selectAvatar(index),'traveler-choice',{'aria-label':cloaks[index],title:cloaks[index],'aria-pressed':index===ui.avatar}));
 }
 const journey=h('div',{class:'trip-prep'},
  h('section',{class:'trip-brief'},portrait(first?'郵便屋ミナ':'hero'),
   h('div',{},small(first?'最初の依頼人 · 郵便屋ミナ':'冒険のつづき'),h('strong',{},first?'郵便屋の家で、ミナの話を聞こう。':guide.instruction))),
  first?h('section',{class:'traveler-picker'},h('strong',{},'旅人の見た目'),avatars):null);
 main.append(hero,journey,h('section',{class:'chapter-atlas','aria-labelledby':'chapter-destinations'},
  h('div',{class:'atlas-heading'},chaptersTitle,p('序章から第6章まで、どこからでも始められます。')),
  h('div',{class:'chapter-tickets'},chapters.map(chapterTicket))),
  p('練習には、架空の人物とゲーム内のお金を使います。','atlas-footnote'));
}
function unlockDialog(){const input=h('input',{placeholder:'教材の解禁コード',autocomplete:'off',autocapitalize:'characters','aria-label':'解禁コード'});const error=h('div',{id:'action-error',class:'error',hidden:true});showDialog('教材の扉を開く',[p('配布されたコードを入れよう。冒険の記録はそのまま残ります。'),input,error,small('コードは教材を開くための合言葉です。アカウントは不要です。')],[btn('扉を開く',()=>{if(act({type:'UNLOCK',code:input.value})){modal.close();toast('教材の扉が開いた！');if(questState(state,'PR-01')?.completed){const code=String(input.value).normalize('NFKC').trim().toUpperCase();const part=Object.keys(modeUnlockConfig).find(k=>modeUnlockConfig[k]===code);act({type:'CHAPTER',id:part==='crypto'?'CH-5':'CH-1'},{view:'world'});}}},'primary'),btn('閉じる',()=>modal.close())]);input.focus();}
function renderQuests(main){main.append(heading('依頼帳','今の用事も、次の冒険も。途中からいつでも再開できます。',`${quests.filter(q=>!q.extra).length}の依頼 · 標準${quests.filter(q=>!q.extra).reduce((n,q)=>n+q.stepIds.length,0)}工程＋追加24工程`),chapterStrip());if(state.currentChapter==='CH-6')main.append(routePanel());const list=h('div',{class:'quest-list',style:'margin-top:24px'});quests.filter(q=>q.chapterId===state.currentChapter).forEach((q,i)=>{const qs=questState(state,q.id),available=questAvailable(state,q);list.append(h('article',{class:'quest-row'},h('div',{class:'quest-index'},q.extra?'＋':String(i+1).padStart(2,'0')),h('div',{},h('h3',{},q.title),p(`${q.stepIds.length}工程 · ${q.extra?'追加の練習':q.id} ${qs?`· ${qs.index}/${q.stepIds.length}`:''}`),h('span',{class:`status${qs?.completed?' done':''}`},qs?.completed?'達成済み':qs?'受注中':available?'受注できます':'前の用事を待っています')),btn(qs?.completed?(q.id==='HY-HLP'?hlpPracticeLabel():'条件を変えて確認'):qs?'つづきから':'依頼を受ける',()=>{if(qs?.completed){startReview(q);return;}offerQuest(q);},'',{disabled:!available})));});main.append(list);const id=state.currentChapter;if(storyGuide().action?.type==='house'&&storyGuide().recordKey)main.append(card([p(storyGuide().title),btn(storyGuide().actionLabel,()=>guideAction(storyGuide()),'primary')]));else if(bossAvailable(state,id))main.append(card([h('h3',{},state.bossStates[id]?.completed?'章の試練 · 達成済み':'町を守る、最後の確認'),p('条件の違う5つの操作を確かめると、章印と装備を受け取れます。'),btn('章ボスを見る',()=>{ui.bossId=id;nav('boss');},'gold')], 'quest-summary'));}
function routePanel(){return card([h('h3',{},'第6章 · 学びたい道を選ぼう'),p('1ラボと出口、または運用を見送って出口へ。ほかのラボは、あとから自由に学べます。'),h('div',{class:'route-grid'},Object.entries(routeNames).map(([id,name])=>h('div',{class:'route-card'},h('h3',{},name),p({journey:'入金を学んだ人はその99を使用。第6章から始める人は別の練習用99で出口を学ぶ。入口は未受講のまま。',spot:'このラボ専用の1,000 USDCでコインを買う。持っている枚数と、売るといくら戻るかを見よう。',hlp:'お金をまとめて運用する。預けた額の値動きと、追加で預けた日から4日待つ決まりを体験する。',stake:'数量と評価額、1日のロックと7日の待機。',perp:'任意の発展練習。証拠金・損失対応・資金調達料。'}[id]),btn(state.selectedRoute===id?'この道を選択中':'この道を選ぶ',()=>act({type:'ROUTE',route:id}),state.selectedRoute===id?'primary':'',{disabled:state.selectedRoute===id}))))]);}

function openTaskMail(id){phoneSwitch('mail');if(state.phoneState.mailById[id]){ui.mailId=id;render();}}
function phoneSwitch(appId){state.phoneState.recentApps=[...new Set([state.phoneState.activeApp,...state.phoneState.recentApps])].filter(x=>x!=='home').slice(0,8);state.phoneState.activeApp=appId;ui.divert=appId;ui.mailId=null;saveQuiet();render();orientPhone();}
function phoneNav(action){const step=activeStep(state);if(step?.navigationAction===action){runStep(step,step.value);return;}if(step&&((action==='home'&&/ホーム/.test(step.label??step.instruction))||(action==='switcher'&&/アプリ切替|最近使った/.test(step.label??step.instruction))||(action==='back'&&/戻る/.test(step.label??step.instruction)))){runStep(step,step.value);return;}if(action==='back'&&ui.divert){ui.divert=null;render();orientPhone();return;}phoneSwitch(action==='back'?'home':action);}
function scrollToTransferCard(card,through=null){
 if(!card)return false;
 const group=card.parentElement, control=through??group.querySelector('.operation-guide-target')??group.querySelector('[data-guide-target]');
 if(!control)return false;
 const bottom=control.getBoundingClientRect().bottom;
 const anchor=[card,card.querySelector('.transfer-reference'),card.querySelector('.transfer-status')]
  .find(node=>node && bottom-node.getBoundingClientRect().top < (window.visualViewport?.height??innerHeight)-(node===card?108:through?70:80));
 if(!anchor)return false;
 anchor.scrollIntoView({block:'start',behavior:'instant'});return true;
}
function orientPhone(target='guide',focus=false){if(!matchMedia('(max-width:760px)').matches)return;
 const decision=document.querySelector('#phone-body .shop-decision');
 if(decision){
  if(focus)decision.querySelector('input')?.focus({preventScroll:true});
  const anchor=decision.closest('.phone-body').querySelector('.current-operation');
  (anchor?.offsetHeight?anchor:decision).scrollIntoView({block:'start',behavior:'instant'});
  return;
 }
 const handoff=document.querySelector('#phone-body .hlp-next, #phone-body .lab-next');
 if(handoff){handoff.scrollIntoView({block:'start',behavior:'instant'});return;}
 const receipt=document.querySelector('#phone-body .action-group .market-slip');
 if(!focus && receipt?.parentElement.querySelector('button[data-guide-target]')){
  receipt.scrollIntoView({block:'start',behavior:'instant'});return;
 }
 const card=document.querySelector('#phone-body .action-group .transfer-slip');
 const choice=card?.parentElement.querySelector('.perp-choice');
 if(!focus && choice?.value && scrollToTransferCard(card,card.parentElement.querySelector('[data-guide-submit]')))return;
 const compactField=card?.parentElement.querySelector('.amount-field-head')?.parentElement;
 if(compactField){
  if(focus)compactField.querySelector('input')?.focus({preventScroll:true});
  if(scrollToTransferCard(card,compactField.querySelector('[data-guide-submit]')))return;
 }
 if(!focus && scrollToTransferCard(card))return;
 const guided=operationGuide?.scrollToTarget();if(!guided){const node=document.querySelector(target==='action'?'#phone-body .action-group':'#phone-body .current-operation, #phone-body .complete-panel');node?.scrollIntoView({block:'start',behavior:'instant'});}if(focus){const input=document.querySelector('#phone-body .action-group input:not([readonly])');input?.focus({preventScroll:true});const r=input?.getBoundingClientRect();if(r&&(r.top<16||r.bottom>innerHeight-20))input.scrollIntoView({block:'center',behavior:'instant'});}}
function returnToTown(step){if(step?.id==='PR-01-012'){ui.room=null;if(act({type:'STEP',id:step.id,value:step.value},{render:false})){travelArea('town:'+state.currentChapter);window.scrollTo(0,0);}}else nav('world');}
function runStep(step,value){
 ui.extensionPreviewVenue=null;const q=questById[step.questId],before=getAdventure(state,q,step);
 if(act({type:'STEP',id:step.id,value:value??step.value,...(shoppingCard(step)?{shoppingVersion:1}:{})})){ui.divert=null;const after=getAdventure(state,q,activeStep(state));
  const inlineTradeReaction=['HY-SPOT','HY-HLP','HY-STAKE','HY-PERP','HY-EXIT','LV-01','LD-01'].includes(q.id) && matchMedia('(max-width:760px)').matches;
  if(['TC-02','CR-03','HY-EXIT'].includes(q.id) && after.latestReaction.currentStatus && after.latestReaction.text!==before.latestReaction.text){
   clearTimeout(ui.toastTimer);const oldToast=document.querySelector('#toast');oldToast.classList.remove('show');oldToast.textContent='';
  }
  if(after?.latestReaction.id!==before?.latestReaction.id){if(!inlineTradeReaction&&activeStep(state)){const dock=document.querySelector('.step-response');if(dock)dock.textContent=(after.enemy.hp<before.enemy.hp?'守りがほどけた！ ':'手がかり発見！ ')+after.latestReaction.speaker+'「'+after.latestReaction.text+'」';}document.querySelector('.adventure-scene')?.classList.add('milestone-flash');}const reaction=shoppingCard(step)?.success;
  if(reaction){
   const dock=document.querySelector('.step-response');
   if(dock)dock.textContent=(after.enemy.hp<before.enemy.hp?'守りが1つほどけた！　':'◆ ')+reaction;
  }
  const next=activeStep(state);const encounter=automaticEncounter();if(next&&encounter&&state.rpg?.location?.mapId?.startsWith('cave:')){beginEncounter(encounter);return;}orientPhone(step.type==='focus'&&next?.type==='input'?'action':'guide',step.type==='focus'&&next?.type==='input');}
 else showRecoveryReaction(step,ui.error);
}
function showRecoveryReaction(step,message){
 const box=document.querySelector('.npc-bubble');if(!box)return;
 const reaction=recoveryReaction(step,message);
 box.replaceChildren(portrait(reaction.speaker),p(reaction.speaker+'「'+reaction.text+'」'));
}
function valueDisplay(v){if(v===undefined||v===null)return '';if(typeof v==='number')return v.toLocaleString('ja-JP',{maximumFractionDigits:6});if(typeof v==='object')return Object.entries(v).map(([k,x])=>`${k}：${valueDisplay(x)}`).join(' / ');return String(v);}
function detailsBlock(details){if(!details)return document.createDocumentFragment();const items=typeof details==='string'?[details]:Array.isArray(details)?details:Object.entries(details).map(([k,v])=>`${k}：${valueDisplay(v)}`);return h('div',{class:'details'},items.map(x=>p(valueDisplay(x))));}
function practiceData(step){if(step.hidePracticeValue)return null;const parts=[];if(step.type==='input'&&step.value!==undefined&&!['any','*','all'].includes(step.value))parts.push('使う値：'+displayPracticeValue(step));if(!parts.length)return null;return h('div',{class:'practice-card'},h('strong',{},'依頼人の練習カード'),...parts.map(x=>p(x)));}
function questSlip(questId,stepId=null,recordKey=state.activeQuestKey){
 if(questId==='LD-01')return transferSlip(getLendingSlip(state,stepId));
 if(questId==='LV-01')return transferSlip(getDojoSlip(state,stepId));
 if(questId==='HY-PERP')return transferSlip(getPerpSlip(state,stepId));
 if(questId==='HY-STAKE')return transferSlip(getStakeSlip(state,stepId));
 if(questId==='HY-HLP')return transferSlip(getHlpSlip(state,stepId));
 if(questId==='HY-SPOT')return transferSlip(getSpotSlip(state,stepId));
 if(questId.startsWith('TC-'))return marketSlip(questId,stepId);
 const slip=questId==='HY-EXIT'?getExitSlip(state,recordKey,stepId):questId.startsWith('FI-')?getFundingSlip(state,questId,stepId):getJourneySlip(state,questId,stepId);
 return transferSlip(slip);
}
function transferSlip(slip){
 if(!slip)return null;
 return h('section',{class:'transfer-slip','aria-label':slip.title},
  h('h3',{},slip.title),p(slip.route,'transfer-route'),slip.reference?p(slip.reference,'transfer-reference'):null,p(slip.status,'transfer-status'));
}
function marketSlip(questId,stepId=null){
 const receipt=getMarketReceipt(state,questId,stepId);
 if(!receipt)return null;
 const amounts=rows=>h('dl',{},rows.map(({label,value})=>h('div',{},h('dt',{},label),h('dd',{},value))));
 return h('section',{class:'market-slip','aria-label':receipt.title},h('h3',{},receipt.title),
  amounts(receipt.rows),receipt.note?p(receipt.note):null,
  (receipt.breakdowns??[]).map(detail=>h('details',{},h('summary',{},detail.title),amounts(detail.rows),p(detail.note))));
}
function clearPracticeError(field,alert){
 if(alert&&!alert.hidden){alert.hidden=true;field.removeAttribute('aria-invalid');}
 const error=document.getElementById?.('action-error');
 if(error&&!error.hidden){ui.error='';error.hidden=true;error.textContent='';}
}
function checkPracticeField(step,value,field,alert,help){
 if(!alert)return true;
 try{validateAction(step,value);return true;}catch(error){
  if(step.questId){state.phoneState.formDrafts['retry:'+step.questId]={id:step.questId,step:step.id,message:error.message};saveQuiet();}
  showRecoveryReaction(step,error.message);alert.textContent=help;alert.hidden=false;
  field.setAttribute('aria-invalid','true');
  if(/^CH[56]-/.test(step.id??''))field.scrollIntoView({block:'center',behavior:'instant'});
  else operationGuide?.scrollToTarget();
  return false;
 }
}
function renderAction(step,callback,namespace='step',receipt=null){
 const group=h('div',{class:'action-group',tabindex:'-1'},!step.decision&&h('h3',{class:'action-instruction'},namespace==='step'?getFxOperationInstruction(step):step.instruction)),confirmation=namespace==='step'?getFxOrderConfirmation(state,step):null;
 const shownDetails=Array.isArray(step.details)&&step.result?step.details.map(text=>text===step.result?'操作後の変化：'+text:text):step.details,details=detailsBlock(shownDetails);
 const marketLesson=namespace==='step' && (step.questId==='TC-01'||step.questId==='TC-02');
 const cryptoTrial=!step.manualTrial&&namespace==='boss' && /^CH[56]-/.test(step.id);
 const hlpReview=!step.manualTrial&&namespace==='review' && step.id.startsWith('RV-HLP-');
 const lendingLesson=namespace==='step' && step.questId==='LD-01';
 const dojoLesson=namespace==='step' && step.questId==='LV-01';
 const liveChoice=dojoLesson && ['side','leverage','markPrice'].includes(step.field) || namespace==='step' && step.questId==='HY-PERP' && ['side','leverage'].includes(step.field);
 const transferLesson=lendingLesson || dojoLesson || hlpReview || (namespace==='step' && /^(?:FI-|CR-0[1-4]$|HY-(?:EXIT|SPOT|HLP|STAKE|PERP)$)/.test(step.questId??''));
 if(cryptoTrial && receipt){
  if(details?.textContent)group.append(details);
  group.append(receipt);
 }else if(transferLesson && receipt){
  if(['CR-02','CR-04'].includes(step.questId))group.append(details);
  else if(!hlpReview && !['HY-EXIT','HY-SPOT','HY-HLP','HY-STAKE','HY-PERP','LV-01','LD-01'].includes(step.questId)&&details?.textContent)group.append(h('details',{class:'transfer-material'},h('summary',{},'この工程の練習資料'),details));
  group.append(receipt);
 }else if(marketLesson){if(receipt)group.append(receipt);}
 else if(namespace==='step'&&(step.questId==='FX-01'||confirmation)){if(step.result)group.append(p('操作後の変化：'+step.result,'muted'));group.append(h('details',{class:'fx-offer-material'},h('summary',{},confirmation?'この練習の開始時の資料':'後で使うUSD/JPY案件の資料'),detailsBlock(Array.isArray(step.details)?step.details.filter(text=>text!==step.result):step.details)));}else if(details)group.append(details);
 if(namespace==='step')for(const explanation of getFxConceptCards(step))group.append(h('section',{class:'practice-card fx-concept'},h('strong',{},explanation.title),p(explanation.text)));
 if(confirmation)group.append(h('section',{class:'practice-card fx-confirmation'},h('h4',{},confirmation.title),...confirmation.rows.map(item=>p(item.label+'：'+item.value)),...confirmation.cards.map(item=>h('div',{},h('strong',{},item.title),p(item.text)))));
 if(step.type==='focus'){
 const label=step.fieldLabel??phoneFieldLabels[step.field]??humanFieldLabel(step.field)??step.label??'入力欄';group.append(h('label',{class:'field-label',for:`focus-${step.id}`},label));const input=h('input',{id:`focus-${step.id}`,'aria-label':label,placeholder:'ここを押して入力をはじめる',readonly:true,'data-guide-target':'true','data-action':step.id,onFocus:event=>focusAfterTap(event,()=>callback(step.value))});group.append(input);
 }else if(step.type==='input'){
 const paste=/貼り付け/.test(step.label??'');
 if(namespace==='step'&&!paste&&!transferLesson){const data=practiceData(step);if(data)group.append(data);}
 const key=`${namespace}:${step.id}`,label=step.fieldLabel??phoneFieldLabels[step.field]??humanFieldLabel(step.field)??'練習値';
 const caption=h('label',{class:'field-label',for:'field-'+step.id},label);
 const compactField=lendingLesson || dojoLesson || (step.questId==='HY-STAKE' && step.field==='quantity') || step.questId==='HY-PERP';
 const formHead=compactField?h('div',{class:'amount-field-head'},caption):caption;
 const form=h('form',{},formHead);
 const numeric=typeof step.value==='number'||/金額|数量|lot|証拠金|価格|残高|通貨量|桁|番号/.test(label)&&/^\d+(\.\d+)?$/.test(String(step.value));
 const lotSubmit=namespace==='step'?getFxSubmitLabel(step):undefined;
 const fieldError=(lotSubmit||marketLesson||transferLesson||cryptoTrial)?h('p',{class:'practice-field-error',id:'error-'+step.id,role:'alert',hidden:true}):null;
 const input=h('input',{id:`field-${step.id}`,readonly:paste,'aria-describedby':fieldError?.id,placeholder:paste?'メールでコピーした内容がここへ入ります':'',type:step.inputType==='password'?'password':'text','data-guide-target':paste?undefined:'true',inputmode:step.inputMode??(numeric?'decimal':'text'),autocomplete:'off',value:paste?'':ui.inputs[key]??state.phoneState.formDrafts?.[key]??'','data-action':step.id,onInput:e=>{
  clearPracticeError(e.target,fieldError);
  ui.inputs[key]=e.target.value;state.phoneState.formDrafts[key]=e.target.value;saveQuiet();
 }});
 if((marketLesson||transferLesson||cryptoTrial)&&fieldError)form.append(fieldError);
 form.append(input);
 if(step.signed)form.append(btn('＋ / −　符号を変える',()=>{
  const raw=input.value.normalize('NFKC').trim();input.value=/^[-−]/.test(raw)?raw.slice(1):'-'+raw;
  input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
 },'wide trial-sign'));
 if(lotSubmit&&fieldError)form.append(fieldError);
 const expected=step.value;
 if(namespace==='step'&&!paste&&!step.hidePracticeValue&&expected!==undefined&&expected!=='any'&&expected!=='*')(compactField?formHead:form).append(btn(compactField?'「'+displayPracticeValue(step)+'」を写す':step.inputType==='password'?'練習用パスワードを入れる':`カードの値を入力：${displayPracticeValue(step)}`,()=>{ui.inputs[key]=String(expected);input.value=String(expected);state.phoneState.formDrafts[key]=String(expected);input.dispatchEvent(new Event('input'));operationGuide?.scrollToTarget();},'candidate'));
 form.append(h('button',{type:'submit',class:'primary wide','data-guide-target':paste?'true':undefined,'data-guide-submit':'true',style:'margin-top:16px'},/貼り付け/.test(step.label??'')?(step.field==='introPhrase'||step.field==='phrase'?'合言葉を貼り付け':'確認コードを貼り付け'):(lendingLesson||dojoLesson||cryptoTrial||hlpReview||['HY-STAKE','HY-PERP'].includes(step.questId))?'入力した数で決定':lotSubmit??step.label??'入力する'));
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const value=submissionValue({step,typedValue:input.value,namespace,mainClipboard:state.phoneState.clipboard,reviewClipboard:state.reviewStates[ui.reviewId]?.snapshot?.clipboard});
  const spotHint=step.questId==='HY-SPOT'?{quantity:'買う枚数',limitPrice:'1枚につける値段',limitQuantity:'注文する枚数'}[step.field]:null;
  const help=lendingLesson?'貸す分だけ入力しよう。この依頼で貸すのは「'+displayPracticeValue(step)+'」だよ。':dojoLesson?'取引に使う分だけ入れよう。今回は「100」だよ。':spotHint?spotHint+'の欄だよ。「'+step.value+'」を入れよう。':lotSubmit?'練習カードの数量は「'+step.value+'」だよ。この数字を上の欄に入れよう。'
    :'この欄には「'+displayPracticeValue(step)+'」を入れよう。';
  if(!checkPracticeField(step,value,input,fieldError,help))return;
  callback(step.manualTrial&&numeric?yenInput(String(value).normalize('NFKC').replace(/^−/,'-')):value);
 });
 group.append(form);
 }else if(step.type==='select'&&step.manualTrial&&/^(?:RV-PO-|CH-1-)/.test(step.id)){
  const draft='selection:'+step.id;
  let selected=state.phoneState.formDrafts[draft]??'';
  const options=h('div',{class:'shop-options',role:'group','aria-label':step.fieldLabel});
  const confirm=btn(step.label??'決める',()=>{if(selected)callback(selected);},'primary wide',{'data-guide-submit':'true',disabled:!selected});
  for(const item of step.choices){
   const value=String(item.value);
   options.append(btn(item.label,e=>{
    clearPracticeError(e.target);
    selected=value;
    state.phoneState.formDrafts[draft]=value;saveQuiet();
    for(const row of options.children)row.setAttribute('aria-pressed',String(row.dataset.choice===value));
    confirm.disabled=false;
    if(confirm.getBoundingClientRect().bottom>window.innerHeight)confirm.scrollIntoView({block:'nearest'});
   },'shop-option',{'data-choice':value,'aria-pressed':selected===value}));
  }
  group.append(h('strong',{},step.fieldLabel),options,confirm);
 }else if(step.type==='select'){
 if(namespace==='step'){const data=practiceData(step);if(data)group.append(data);}const label=step.fieldLabel??phoneFieldLabels[step.field]??humanFieldLabel(step.field)??'選択する内容';group.append(h('label',{class:'field-label',for:`select-${step.id}`},label));const choiceError=(marketLesson||transferLesson||cryptoTrial)?h('p',{class:'practice-field-error',id:'error-'+step.id,role:'alert',hidden:true}):null;
 if(choiceError)group.append(choiceError);
 let choices=step.choices??[];if(namespace==='step'&&choices.length>1&&!step.acceptAnyChoice){
 const offset=Array.from(step.id).reduce((v,c)=>v+c.charCodeAt(0),0)%choices.length;
 choices=choices.slice(offset).concat(choices.slice(0,offset));
 }if(!choices.length)choices=[{label:valueDisplay(step.value),value:step.value}];const select=h('select',{class:liveChoice?'perp-choice':undefined,'data-guide-target':'true','aria-describedby':choiceError?.id,id:`select-${step.id}`,'data-action':step.id,onChange:e=>{clearPracticeError(e.target,choiceError);ui.inputs[step.id]=e.target.value;state.phoneState.formDrafts[`selection:${step.id}`]=e.target.value;saveQuiet();
  if(liveChoice){
   const slip=dojoLesson?getDojoSlip(state,step.id):getPerpSlip(state,step.id);
   const card=group.querySelector('.transfer-slip');
   card?.replaceWith(transferSlip(slip));
   const panel=group.closest('.phone-body')?.querySelector(dojoLesson?'.extension-phone-panel':'.native-phone-panel');
   if(panel){const renderPanel=dojoLesson?renderExtensionPanel:renderPhonePanel;const next=renderPanel({document,state,step,quest:questById[step.questId]});if(next?.element)panel.replaceWith(next.element);}
   requestAnimationFrame(()=>{if(group.isConnected)scrollToTransferCard(group.querySelector('.transfer-slip'),group.querySelector('[data-guide-submit]'));});
  }
  if((lendingLesson || dojoLesson || cryptoTrial || ['HY-STAKE','HY-PERP'].includes(step.questId)) && select.value && matchMedia('(max-width:760px)').matches){
   const submit=group.querySelector('[data-guide-submit]');
   if(submit?.getBoundingClientRect().bottom>innerHeight-8)submit.scrollIntoView({block:'nearest',behavior:'instant'});
  }}});select.append(h('option',{value:''},'選んでください'));choices.forEach(x=>{const v=typeof x==='object'?x.value:x,label=typeof x==='object'?x.label:x;select.append(h('option',{value:v},label));});select.value=ui.inputs[step.id]??state.phoneState.formDrafts[`selection:${step.id}`]??'';group.append(select,btn(cryptoTrial?'選んだ内容で決定':transferLesson?'選んだ内容で進む':step.label??'この内容を選ぶ',()=>{if(choiceError){
  const correct=choices.find(option=>String(option.value??option)===String(step.value));
  const help=!select.value?'欄を押して、候補を一つ選ぼう。':lendingLesson?'この窓口で貸せるのは「Mock USDC」だよ。欄を開いて選び直そう。':step.id==='HY-PERP-S007'?'ショートは値下がりで得をする向き。ソラの依頼では「買い・ロング」を選ぼう。':step.id==='HY-PERP-S009'?'この倍率でも見本を比べられるよ。ソラの注文には「2倍」を選ぼう。':transferLesson && correct?'この欄を開き直そう。'+(/network|address|asset|recipient/i.test(step.field)&&step.questId!=='CR-01'?'受取カードと同じ「':'今回の練習では「')+(correct.label??correct)+'」を選ぼう。':'この練習では「'+(correct?.label??correct)+'」を選ぼう。';
  if(!checkPracticeField(step,select.value,select,choiceError,help))return;
 }else if(!select.value){showError('候補を一つ選ぼう。');return;}
 callback(select.value);},'primary wide',{'data-guide-submit':'true',style:'margin-top:15px'}));
 }else if(step.type==='check'){
 group.append(h('label',{class:'check-row','data-guide-target':'true','data-action':step.id},h('input',{type:'checkbox',onChange:e=>{if(e.target.checked)callback(true);}}),h('span',{},step.label??'内容を確認しました')));
 }else{
 group.append(btn(step.label??step.instruction,()=>{
  if(namespace==='step'&&step.id==='CR-03-S016')callback(state.financialScenarios.journey.phoneState.formDrafts['CR-03']?.clipboard??'');
  else callback(step.value);
 },'primary wide',{'data-action':step.id,'data-guide-target':'true'}));
 }
 return group;}
function phoneNavigationForStep(step){return step?.navigationAction??(['P049','BK-01-010'].includes(step?.id)?'switcher':null);}
function phoneAppForStep(step){if(step?.extension&&step.phoneEffect==='mail')return 'home';return step?.displayAppId??(/スマホホーム/.test(step?.screenTitle??'')?'home':getPhoneSurfaceAppId(step));}
function demoDialog(q){const video=h('video',{src:'./assets/phone-copy-demo.webm',poster:'./assets/phone-copy-demo-poster.png',controls:'',playsinline:'',preload:'metadata',class:'lesson-video','aria-label':'序章の実画面。メールの合言葉をコピーしメモへ貼り付けるお手本'});const play=btn('お手本を再生',()=>{if(video.paused){video.play().catch(()=>toast('画面内の再生ボタンから再生できます。'));play.textContent='一時停止';}else{video.pause();play.textContent='お手本を再生';}},'primary wide');video.addEventListener('ended',()=>{play.textContent='もう一度見る';});showDialog('動きを見てみよう',[p('序章の実画面のお手本です。メールでコピーし、元のアプリへ戻り、指定の欄へ貼り付けます。今の用事の言葉やコードは、自分のメールで確かめよう。'),video,play],[btn('説明に戻る',()=>{video.pause();narrationDialog(q);},'wide'),btn('自分でやってみる',()=>{video.pause();modal.close();orientPhone();},'gold wide')]);}
function narrationDialog(q){const step=shopStep(activeStep(state));if(!step||step.questId!==q.id)return;ui.narrationReturn=true;const guide=getLessonGuide({state,quest:q,step}),appId=phoneAppForStep(step),place={home:'練習スマホのホーム',mail:'ゲーム内メール',switcher:'最近使ったアプリの一覧'}[appId]??step.appTitle??names[appId]??'練習スマホ';showDialog('案内役のひとこと',[renderSpeakerIdentity({document,name:'案内役',role:guide.title,portrait:portrait('案内役')}),p(guide.story),h('h3',{},'これから練習すること'),p(guide.practice),h('div',{class:'narration-first'},small('最初に見る場所：'+place),p(guide.firstAction)),h('details',{class:'narration-sequence'},h('summary',{},'これからの順番を見る'),h('ol',{},guide.steps.map(t=>h('li',{},t))))],[btn('この作業をはじめる',()=>{modal.close();orientPhone(step.type==='input'?'action':'guide',step.type==='input');},'primary wide'),...(['PR-01','PO-01','DX-01'].includes(q.id)?[btn('お手本の動画を見る',()=>demoDialog(q),'wide')]:[]),btn('いったん町で相談する',()=>{modal.close();nav('world');},'wide')]);const start=modal.querySelector('.primary');const sequence=modal.querySelector('.narration-sequence');if(start&&sequence)sequence.before(start);const title=modal.querySelector('#modal-title');title?.setAttribute('tabindex','-1');title?.focus({preventScroll:true});modal.scrollTop=0;}
function renderPhone(main){if(entryEncounter()){ui.view='world';renderWorldView(main);return;}
 const qs=state.questStates[state.activeQuestKey];if(!qs){nav('quests');return;}const q=questById[qs.questId],step=shopStep(activeStep(state)),decision=shoppingCard(step),a=getAdventure(state,q,step),brief=questBrief(q);
 main.append(heading(q.title,brief.goal));const help=mode=>openHelp({state,quest:q,step,modal,mode});
 const appId=ui.divert??phoneAppForStep(step),navAction=phoneNavigationForStep(step);
 const phone=h('section',{class:'phone '+appId,'aria-label':'ゲーム内スマホ',style:'--app:'+(appColors[appId]??'#347360')},h('div',{class:'phone-status'},'9:41'),h('header',{class:'phone-app-head'},h('strong',{},(['home','mail','switcher'].includes(appId)?({home:'練習スマホ',mail:'ゲーム内メール',switcher:'最近使ったアプリ'}[appId]):q.id==='HY-EXIT'?phoneAppName(appId,q.id)??names[appId]:ui.divert?names[appId]:step?.appTitle??names[appId])??'練習スマホ'),small('ゲーム内の練習')));
 if(q.id==='FX-03'&&appId==='points')phone.append(h('div',{class:'addressbar'},'▣ コツコツモール / FX練習案件'));else if(!decision&&(appId==='browser'||appId==='points')&&!q.id.startsWith('FI-')&&!q.extension)phone.append(h('div',{class:'addressbar'},'▣ practice.example.invalid'),h('div',{class:'phone-tabs'},btn('コツコツモール',()=>{ui.tab='points';ui.divert='browser-tab';render();}),btn('まいにちストア',()=>{ui.tab='shop';ui.divert='browser-tab';render();})));
 const body=h('div',{class:'phone-body',id:'phone-body'});

 if(qs.completed && (['LD-01','LV-01','HY-STAKE','HY-PERP'].includes(q.id) || (q.id==='HY-EXIT' && ['stake','perp'].includes(qs.routeId))))body.append(labCompletion(q,qs));
 else if(qs.completed && q.id==='HY-HLP')body.append(hlpMainCompletion(q,qs));
 else if(qs.completed)body.append(h('div',{class:'complete-panel'},h('span',{class:'tag'},'依頼達成！'),h('h2',{},q.id==='TC-02'?'入金を確かめた！':brief.client+'の用事を終えた！'),p(q.id==='TC-02'?'明細をシノに届けよう。':a.latestReaction.text),questSlip(q.id),p('町に戻って、'+brief.client+'に結果を届けよう。'),btn('近道で町の人へ報告する',()=>{enterRoom('client',q.id,state.activeQuestKey);talkRoomClient();},'primary wide'),q.id==='DX-02'&&!questState(state,'FI-01')?.completed?btn('円の入金から、ハイリキへの旅を続ける',()=>offerQuest(questById['FI-01']),'gold wide'):null,walkBackButton(),btn('次の依頼を探す',()=>nav('quests'),'wide')));
 else if(ui.divert)renderDiverted(body,appId,step);
 else{
  const guide=h('div',{class:'current-operation'+(decision?' shop-goal':'')},decision?null:small('いま、すること'),h('h2',{},getFxOperationInstruction(step)));body.append(guide,h('div',{class:'step-response',role:'status'}),decision?'':h('h3',{},step.id==='PR-01-012'?'町へ戻るボタン':step.screenTitle??names[appId]??q.title));const copyGuide=!decision&&renderPhoneGuide({document,state,quest:q,step});if(copyGuide)body.append(copyGuide);const copyState=getPhoneGuideView(state,q,step);if(!q.extension&&copyState?.copyStepCompleted&&copyState.copyState==='not-copied'&&/貼り付け/.test(step.label??''))body.append(btn('今回のメールを見直してコピーする',()=>openTaskMail(q.id==='PR-01'?'intro-mail':'registration-mail'),'wide'));
  if(q.id==='LD-01'&&['LD-01-S015','LD-01-S022'].includes(step.id)){const event=deliveryMoment(state.financialScenarios['lending-lab'].data.status);if(event)body.append(event);}
  if(q.id==='FI-01'&&qs.index===0)body.append(card([h('h3',{},'次は、円を入れるところから'),p('ここから使う「こみち交換所」は、申込と本人確認を終えた設定の教材窓口です。口座づくりや売買の練習とは別の財布を使い、この円からハイリキまで運びます。'),!questState(state,'DX-02')?.completed?p('申込と本人確認は、町の「あかつき取引所」の依頼でも一つずつ練習できます。未受講の記録は未受講のままです。'):null]));
  if(step.panel&&typeof step.panel==='object')body.append(q.id.startsWith('FI-')?h('details',{class:'funding-plan'},h('summary',{},'依頼の資料・この区間の予定'),detailsBlock(step.panel)):detailsBlock(step.panel));if(q.id.startsWith('FI-'))body.append(h('details',{class:'funding-current'},h('summary',{},'すべての置き場所と残高'),scenarioBalances(q)));
  const panel=decision?shopPanel({h,btn,p,small,portrait,state,step,card:decision,submit:v=>runStep(step,v),save:saveQuiet}):q.extension?renderExtensionPanel({document,state,step,quest:q,onAction:v=>runStep(step,v),onAppNavigate:id=>id==='mail'?openTaskMail('domestic-registration'):phoneSwitch(id),previewVenue:ui.extensionPreviewVenue,onNavigate:v=>{ui.extensionPreviewVenue=v;render();}}):q.id.startsWith('FI-')?renderFundingPanel({document,state,step,quest:q,onAction:v=>runStep(step,v)}):renderPhonePanel({document,state,step,quest:q,onAction:v=>runStep(step,v),onNavigate:id=>phoneSwitch(id)});if(panel?.element)body.append(panel.element);
  if(decision){
   const scene=h('canvas',{width:320,height:110,'aria-hidden':'true'});
   drawEncounter(scene,state,a);
   const shields=Math.ceil(a.enemy.hp/20),total=Math.ceil(a.enemy.maxHp/20);
   const meter=h('span',{'aria-label':'残りの守り '+shields+' / '+total},'◆'.repeat(shields)+'◇'.repeat(Math.max(0,total-shields)));
   guide.prepend(h('div',{class:'shop-duel'},scene,h('div',{},h('b',{},a.enemy.name),h('div',{},meter,'　',h('span',{class:'shop-count'},(qs.index+1)+' / '+q.stepIds.length)))));
  }else guide.append(btn('矢印の場所へ',()=>operationGuide?.scrollToTarget(),'operation-jump'));if(step.type==='wait')body.append(p('ゲーム内の時間を進めます。現実の時間で待つ必要はありません。'));
  if(!panel?.handlesAction&&!navAction&&step.id!=='PR-01-012'){body.append(renderAction(step,v=>runStep(step,v),'step',questSlip(q.id,step.id)));}if(step.id==='PR-01-012')body.append(p('保存できた！　次はミナの家へ。'),btn('町へ戻る',()=>returnToTown(step),'primary wide',{'data-guide-target':'true'}));body.append(h('div',{class:'operation-help'},btn('ことば・やり方を聞く',()=>help('what')),btn('村人に聞く',()=>help('tavern')),btn('この作業の説明を聞く',()=>narrationDialog(q))));
  if(['PO-02','PO-03','PO-06'].includes(q.id))body.append(btn(q.id==='PO-06'?'交換する額を試す':q.id==='PO-03'?'送料や値引きを変えてみる':'案件と費用を見比べる',()=>comparisonDialog(q.id),'quiet wide'));
 }
 body.append(h('div',{id:'action-error',class:'error',hidden:!ui.error},ui.error));phone.append(body,renderPhoneNavigation(document,phoneNav,navAction));
 const progress=h('details',{class:'operation-progress'},h('summary',{},'進み具合と練習残高'),p(qs.index+' / '+q.stepIds.length+' 工程 · すべて自動保存'),scenarioBalances(q),qs.timedChallengeEnabled?p(qs.completed?(qs.timeBonusAwarded?'時間チャレンジも達成しました。':'通常クリア。基本XP・装備・章印は得られます。'):qs.timeBonusStatus==='clock-unverified'?'時計を確認できないため、基本報酬で続けられます。':state.settings.hideTime?'残り時間は非表示です。自分のペースにも切り替えられます。':Date.now()>qs.deadlineAtReal?'期限後も基本XP・装備・章印を得られます。':'残り約'+Math.max(1,Math.ceil((qs.deadlineAtReal-Date.now())/60000))+'分。期限 '+new Date(qs.deadlineAtReal).toLocaleString('ja-JP')+'。現実の送金を急ぐ必要はありません。'):p('自分のペースで冒険中。'));
 const scene=h('aside',{class:'quest-scene'},adventureScene(state,q,step,help),progress,h('div',{class:'row'},btn('町へ戻る',()=>returnToTown(step)),btn('章を選ぶ',()=>nav('home')),qs.timedChallengeEnabled?btn('自分のペースにする',()=>act({type:'UNTIMED',key:state.activeQuestKey}),'quiet'):null));
 if(ui.divert)scene.append(btn('練習していた画面へ戻る',()=>{ui.divert=null;render();},'primary wide'));
 main.append(h('div',{class:'quest-play-layout'},scene,phone));
}
function chooseDivertedApp(id,step){if(getStepOpenAppId(step)===id){runStep(step,step.value);return;}if(getPhoneResumeTarget(step)===id||step?.appId===id){ui.divert=null;render();orientPhone();return;}phoneSwitch(id);}
function phoneGuideStep(step,phone){const instruction=ui.divert?phone.querySelector('.current-operation h2')?.textContent??step.instruction:getFxOperationInstruction(step);return instruction===step.instruction?step:{...step,instruction};}
function renderDiverted(body,appId,step){const wanted=getPhoneResumeTarget(step),navigation=phoneNavigationForStep(step),targetName=phoneAppName(wanted,step?.questId)??names[wanted]??'練習中のアプリ';if(!['home','switcher'].includes(appId))body.append(btn('練習中の画面へ戻る',()=>{ui.divert=null;render();orientPhone();},'primary wide',{'data-guide-target':navigation?undefined:'true'}));body.append(h('div',{class:'current-operation'},small('いまの練習へ戻ろう'),h('h2',{},navigation?`下の「${{home:'ホーム',switcher:'アプリ切替',back:'戻る'}[navigation]}」を押そう。`:!['home','switcher'].includes(appId)?'「練習中の画面へ戻る」を押そう。':`「${targetName}」${getStepOpenAppId(step)?'のアイコンを押そう。':'へ戻ろう。'}`),p('入力と進み具合は残っています。'),btn('矢印の場所へ',()=>operationGuide?.scrollToTarget(),'operation-jump')));if(appId==='home'||appId==='switcher'){body.append(h('h2',{},appId==='home'?'練習スマホ':'最近使ったアプリ'),small('入力中の内容は、元のアプリに残っています。'),h('div',{class:'app-grid'},Object.keys(appSymbols).map(id=>btn([h('span',{style:`--appcolor:${appColors[id]}`},appSymbols[id]),phoneAppName(id,step?.questId)??names[id]],()=>chooseDivertedApp(id,step),'app-icon',{'data-phone-app':id,'data-guide-target':!navigation&&wanted===id?'true':undefined}))));}
 else if(appId==='mail'){body.append(h('h2',{},'受信メール'));if(ui.mailId){const mail=state.phoneState.mailById[ui.mailId];body.append(h('h3',{},mail.subject??mail.title??'練習メール'),p(mail.body??mail.text??'このメールはゲーム内の練習用です。'),mail.code?btn('ゲーム内でコピー',()=>{state.phoneState.clipboard=String(mail.code);saveQuiet();toast('練習コードをコピーしました。');}):null,btn('受信一覧へ',()=>{ui.mailId=null;render();}));}else Object.entries(state.phoneState.mailById).forEach(([id,m])=>body.append(btn([h('strong',{},`${m.read?'':'● '}${m.subject??m.title??'練習メール'}`),small(m.from??'ゲーム内のお知らせ')],()=>{state.phoneState.mailById[id].read=true;ui.mailId=id;saveQuiet();render();},'mail-row')));}
 else if(appId==='memo'){body.append(h('h2',{},'旅人のメモ'),p('今日の用事：メールを開き、合言葉をメモへ。'),h('div',{class:'practice-card'},`ゲーム内コピー：${getPhoneGuideView(state,questById[step?.questId],step)?.copyText||'この用事では、まだコピーしていません'}`));}
 else if(appId==='browser-tab'){body.append(h('h2',{},ui.tab==='shop'?'まいにちストア':'コツコツモール'),p(ui.tab==='shop'?'日用品セット · 商品代金2,000円、送料0円。':'案件A：300P、追加費用0円。B：500P、追加費用600円。C：600P、追加費用1,000円。'),btn('練習していた画面へ',()=>{ui.divert=null;render();},'primary wide'));}
 else{body.append(h('h2',{},names[appId]??'練習アプリ'),p('このアプリの練習は依頼帳から始められます。途中の依頼と入力は保存されています。'),btn('いまの依頼へ戻る',()=>{ui.divert=null;render();orientPhone();},'primary wide'));}}
function scenarioBalances(q,recordOverride){let scenarioId=q.scenarioId;const step=activeStep(state);try{if(q.id==='HY-EXIT'){const active=state.questStates[state.activeQuestKey],record=recordOverride??(active?.questId===q.id?active:questState(state,q.id));scenarioId=record?.scenarioOverride??record?.routeId??state.selectedRoute;}else if(!recordOverride&&step?.questId===q.id)scenarioId=scenarioForStep(step,{routeId:state.questStates[state.activeQuestKey]?.routeId??state.selectedRoute},state);}catch{}const s=state.financialScenarios[scenarioId];if(!s)return p('この依頼は操作の練習です。','ledger');const labels={cashBalance:'現金（円）',cash:'現金（円）',walletUSDC:'ウォレット（Mock USDC）',usdc:'利用可能（Mock USDC）',available:'利用可能',availableUSDC:'利用可能（Mock USDC）',spotHYPE:'現物（HYPE）',hype:'HYPE',walletETH:'ガス用（Mock ETH）',pendingPoints:'判定待ち（P）',approvedPoints:'承認済み（P）',receivedGift:'受取ギフト（円分）',giftReceived:'受取ギフト（円分）',receiverBalance:'受取（円）',sourceBalance:'送金元（円）',receivedUSDC:'受取（Mock USDC）'};const rows=scenarioSummary(s).filter(row=>q.id.startsWith('FI-')?row.value!==0:true).map(({label,value})=>h('div',{class:'app-balance'},h('span',{},label),h('b',{},valueDisplay(value))));return h('div',{class:'ledger'},rows,small(`教材時間：${Math.floor((s.simulationTime??0)/86400000)}日目 · 記録${s.eventLog?.length??0}件`));}

function showExitTrialAction(){
 const group=document.querySelector('.exit-trial .action-group');
 if(!group || scrollToTransferCard(group.querySelector('.transfer-slip')))return;
 group.querySelector('[data-guide-target]')?.scrollIntoView({block:'center',behavior:'instant'});
}
function renderBossView(main){const id=ui.bossId??state.currentChapter;if(!bossAvailable(state,id)){main.append(heading('町を守る、最後の確認','先に依頼帳の用事を終えると、試練が開きます。'),btn('依頼帳へ',()=>nav('quests'),'primary'));return;}const b=bosses.find(x=>x.chapterId===id),tasks=getBossTasks(state,id,state.bossStates[id]?.challengeVersion??(state.bossStates[id]?0:1)),bs=state.bossStates[id]??{index:0,actionIndex:0},task=tasks[bs.index];main.append(heading(id==='hidden'?'終章 · 虹の試練':`${id.slice(3)}章 · 最後の確認`,'必要な確認を一つずつ。間違えても、その場で直せます。','独立した確認課題 / 本編の残高は変わりません'));const name=id==='hidden'?'虹の守護竜':b?.name??'町の守り手';const c=h('canvas',{width:96,height:80,class:'boss-canvas',role:'img','aria-label':name});drawBoss(c,id);const stage=h('section',{class:'boss-stage'},c,h('h2',{},name),h('div',{class:'progress'},h('i',{style:`width:${(tasks.length-bs.index)/tasks.length*100}%`})),small(`HP ${(tasks.length-bs.index)*20} / ${tasks.length*20}`));const cryptoTrial=id==='CH-5'||id==='CH-6';const form=h('section',{class:id==='CH-6'?'boss-task exit-trial':'boss-task'});
 if(id==='CH-6'&&!bs.completed&&task)main.append(btn('今回の確認へ',showExitTrialAction,'exit-trial-jump'));
 if(bs.completed||!task){form.append(h('span',{class:'tag'},'CHAPTER CLEAR'),h('h2',{style:'margin-top:18px'},'見落としの封印が、すべて解けた。'),p('確認できた力が、町に新しい道を開きました。'),btn('町へ戻る',()=>nav('world'),'primary'),btn('そうびを見る',()=>nav('inventory')));}
 else if(task.actions?.[bs.actionIndex??0]?.decision || (task.independentSnapshot&&task.actions?.length&&/^CH-[1-4]$/.test(id))){
  const step=task.actions[bs.actionIndex??0];
  form.append(trialCard(task,step,bs,'boss',id,value=>{
   if(act({type:'BOSS',id,taskId:task.id,actionId:step.id,value})){
    const hit=state.bossStates[id].index!==bs.index;
    if(hit)trialFeedback(task);
    tone(hit?'reward':'step');
    document.querySelector('.boss-stage')?.classList.add(hit?'seal-broken':'seal-tap');
    document.querySelector('.boss-layout')?.scrollIntoView({block:'start',behavior:'instant'});
   }
  }),btn('いったん町へ',()=>nav('world'),'quiet wide'));
 }
  else{form.append(small(`確認 ${bs.index+1} / ${tasks.length}`),h('h2',{style:'margin-top:14px'},task.title??task.instruction));
  if(!cryptoTrial||(task.instruction&&task.instruction!==task.title))form.append(p(task.instruction??''));
  form.append(detailsBlock(task.details??task.snapshot));
  if(task.actions?.length){const action=task.actions[bs.actionIndex??0];
   if(!cryptoTrial)form.append(h('h3',{},action.instruction??action.label));
   const slip=id==='CH-6'?transferSlip(getExitTrialSlip(state,task,action)):null;
   form.append(renderAction(action,value=>{
    const ok=act({type:'BOSS',id,taskId:task.id,actionId:action.id,value:value??action.value});
    if(ok && id==='CH-6' && matchMedia('(max-width:760px)').matches){
     if(state.bossStates[id].index!==bs.index)document.querySelector('.exit-trial')?.scrollIntoView({block:'start',behavior:'instant'});
     else showExitTrialAction();
    }
   },'boss',slip));}else{const inputs={};const f=h('form');for(const field of task.fields??[]){const key=field.key??field.id;const g=h('div',{class:'form-group'},h('label',{for:`boss-${key}`},field.label));let input;if(field.type==='select'){input=h('select',{id:`boss-${key}`});input.append(h('option',{value:''},'選んでください'));for(const o of field.choices??[])input.append(h('option',{value:o.value??o},o.label??o));input.value=ui.inputs[`${task.id}:${key}`]??field.initialValue??'';input.addEventListener('change',e=>ui.inputs[`${task.id}:${key}`]=e.target.value);}else input=h('input',{id:`boss-${key}`,type:'text',inputmode:field.type==='number'?'decimal':'text',value:ui.inputs[`${task.id}:${key}`]??field.initialValue??'',onInput:e=>ui.inputs[`${task.id}:${key}`]=e.target.value});inputs[key]=input;g.append(input);f.append(g);}f.append(h('button',{type:'submit',class:'primary'},task.submitLabel??'この内容で確認する'));f.addEventListener('submit',e=>{e.preventDefault();act({type:'BOSS',id,taskId:task.id,values:Object.fromEntries(task.fields.map(field=>{const key=field.key??field.id,value=inputs[key].value;return [key,id==='CH-4'&&field.type==='number'?yenInput(value):value];}))});});form.append(f);}form.append(h('div',{id:'action-error',class:'error',hidden:!ui.error},ui.error),h('div',{class:'row',style:'margin-top:20px'},btn('町の人に聞く',()=>{showDialog('確認のヒント',[p(task.hint??'練習カードの条件と、入力した内容を一つずつ見比べよう。'),detailsBlock(task.details)],[]);},'quiet'),btn('いったん町へ',()=>nav('world'),'quiet')));}
 main.append(h('div',{class:'boss-layout'},stage,form));}
function labCompletion(q,record){
 const exit=q.id==='HY-EXIT', client=questBrief(q).client;
 const account=state.financialScenarios[exit?record.routeId:q.scenarioId];
 let report='売った代金がハイリキに入ったよ。売却の明細を持って、学者の家へ帰ろう。';
 if(exit)report=record.routeId==='perp'?`自分の財布に${account.accounts.walletUSDC} Mock USDCが届いたよ。受取明細を持って、学者の家のルカへ。`:'自分の財布に届いたよ。受取明細を持って、学者の家で待つルカのところへ帰ろう。';
 else if(q.id==='LD-01')report=(getLendingSlip(state)?.status??'貸した分と利息を受け取ったよ。')+' 学者の家のソラに受取明細を届けよう。';
 else if(q.id==='LV-01')report=`稽古場で使える残高は${account.accounts.availableUSDC} Mock USDC。決済の明細を持って、学者の家のソラへ帰ろう。`;
 else if(q.id==='HY-PERP')report=`決済したときの手元は${account.data.perp.available} Mock USDC。明細を持って、学者の家のソラへ。`;
 const next=h('section',{class:'lab-next'},
  q.id==='LD-01'?deliveryMoment(state.financialScenarios['lending-lab'].data.status):null,small(record.timeBonusAwarded?'依頼達成　40 XP ＋ 時間チャレンジ 10 XP':'依頼達成　40 XP'),
  h('h2',{},client+'に報告しよう'),
  p(report),
  walkBackButton());
 return h('div',{class:'complete-panel lab-complete'},next,questSlip(q.id),
  btn('近道で'+client+'に報告する',()=>{enterRoom('client',q.id,state.activeQuestKey);talkRoomClient();},'wide'));
}
function hlpMainCompletion(q,record){
 const extraDone=state.reviewStates[q.id]?.completed;
 const next=h('section',{class:'hlp-next'},
  small(record.timeBonusAwarded?'本編達成　40 XP ＋ 時間チャレンジ 10 XP':'本編達成　40 XP'),
  h('h2',{},extraDone?'ソラに報告しよう':'ソラのもう一つのお願い'),
  p(extraDone?'本編で引き出した額と、追加で預けて待った日を、学者の家で話そう。':'今度は2日目に50を足すよ。別の練習口座で、いつ引き出せるか試してみよう。'),
  extraDone?walkBackButton():btn(hlpPracticeLabel(),()=>startReview(q),'primary wide'));
 return h('div',{class:'complete-panel hlp-complete'},next,questSlip(q.id),
  extraDone?null:walkBackButton(),btn('近道でソラに報告する',()=>{enterRoom('client',q.id,state.activeQuestKey);talkRoomClient();},'wide'));
}
function walkBackButton(){
 const map=state.rpg?.location?.mapId;
 const label=map?.startsWith('town:')?'町を歩いて依頼人の家へ':map?.startsWith('cave:')?'洞窟から歩いて帰る':'ここから歩いて町へ帰る';
 return btn(label,()=>{ui.room=null;ui.view='world';render();window.scrollTo(0,0);},'wide');
}
function hlpPracticeLabel(){
 const progress=state.reviewStates['HY-HLP'];
 return progress?.completed?'追加預入をもう一度試す':progress?'追加預入のつづきへ':'別の口座で50を追加してみる';
}
function trialKey(c){return 'help:'+(c.type==='BOSS'?'boss:':'review:')+c.id+':'+(c.actionId??c.taskId??'form');}
function hintsFor(task,step,key){
 const localHint=/^(?:RV-PO-|CH-1-)/.test(step?.id??'')&&step?.why&&task.hints;
 const hints=step?.hints??(localHint?[task.hints[0],step.why,task.hints[2]]:task.hints)??['どの条件を守りたいか、依頼を読もう。',step?.why??step?.error??'どこにあるお金かな？　届く前の分は使えないよ。',task.hint??step?.instruction??task.instruction??'資料と同じ単位で入力しよう。'];
 const titles=['何を確かめる？','どこを見る？','どう操作する？'];
 let level=Number(state.phoneState.formDrafts[key]??0);
 const box=h('div',{class:'trial-hint'});
 function update(){
  box.replaceChildren(level?p(hints[level-1],'trail-answer'):'',btn(level===3?'最初のヒントに戻る':'ヒント '+(level+1)+'　'+titles[level],()=>{
   level=level%3+1;
   state.phoneState.formDrafts[key]=Math.max(level,Number(state.phoneState.formDrafts[key])||0);
   saveQuiet();update();box.scrollIntoView({block:'nearest'});
  },'quiet wide'));
 }
 update();return box;
}
function trialResult(q,rv,rs,same=false){
 return card([small('手帳に記録しました'),h('h2',{},same?'同じ条件で、操作を復習できた！':rs.challengeVersion&&!rs.hintLevel?'自分で確かめられた！':'最後まで確かめられた！'),
  p(same?'今回は本編と同じ条件です。方向・倍率・値動きのどれかを変えると、別条件の確認として記録されます。':rv.explanation??rv.tasks?.at(-1)?.explanation??questBrief(q).client+'と一緒に、最後の操作まで確かめたよ。','trail-answer'),
  q.id==='LD-01'?compareLoans():null,p(assistance(rs)),small('練習用の残高とXPはそのままだよ。'),h('div',{class:'trail-pair'},
  btn(rv.fields?'この条件でもう一度':/^CH-[0-4]$/.test(q.chapterId)?'別の条件でもう一度':'もう一度練習する',()=>startReview(q)),
  btn('今日は終える',()=>nav('world'))),btn('記録を見る',()=>nav('records'),'primary wide'),btn('依頼帳へ戻る',()=>nav('quests'),'quiet wide')],'trial-result');
}
function assistance(rs){
 if(!rs?.completed)return '練習の途中';
 if(!rs.challengeVersion)return '以前の確認（ヒントの記録なし）';
 return rs.hintLevel?'ヒントを使って確認　最大 '+rs.hintLevel+' 段階目':'段階ヒントなしで確認';
}
function fundingForm(q,rv){
 const item=rv.fields[0],draft=`review:${q.id}:${item.key}`;
 const input=h('input',{type:'text',inputmode:'decimal',id:'review-'+item.key,value:state.phoneState.formDrafts[draft]??'',onInput:e=>{state.phoneState.formDrafts[draft]=e.target.value;saveQuiet();}});
 const f=h('form',{onSubmit:e=>{
  e.preventDefault();act({type:'REVIEW',id:q.id,values:{[item.key]:yenInput(input.value)}});
 }},h('label',{for:input.id},item.label),input,h('button',{type:'submit',class:'primary wide'},'記録と照合する'));
 return h('section',{class:'trial-form'},f,hintsFor(rv,null,trialKey({id:q.id})));
}
function trialCard(task,step,rs,kind,id,submit){
 const container=h('section',{class:'trail-case'});
 const actions=task.actions,number=rs.actionIndex??0;
 const prompt=step.decision?step.details:task.details;
 const sealed=actions.slice(0,number).filter(a=>(!step.decision||a.decision)&&(a.type==='input'||a.type==='select')).map(a=>{
  const value=a.choices?.find(o=>String(o.value)===String(a.value))?.label??a.value;
  return value!=null&&a.fieldLabel?`${a.fieldLabel}　${value}`:'';
 }).filter(Boolean);
 container.append(small(`この場面の操作　${number+1} / ${actions.length}`),h('h2',{},step.decision?'手を止めて、明細を確認':task.title),!step.decision&&task.instruction!==task.title?p(task.instruction):'',detailsBlock(prompt));
 if(sealed.length)container.append(p('✓ '+sealed.slice(-2).join('　／　'),'trail-stamp'));
 const copy=step.paste?(rs.snapshot??rs.snapshots)?.clipboard:undefined;
 const control=renderAction({...step,details:step.decision?null:step.details,manualTrial:true},v=>submit(step.paste?copy:v),kind);
 if(step.field==='profit'&&id==='TC-02')container.append(h('strong',{class:'trail-stamp'},'◆ 入金の封印が解けた！　残りは利益だけだよ。'));
 container.append(control,h('div',{id:'action-error',role:'alert',class:'error',hidden:!ui.error},ui.error),
  hintsFor(task,step,trialKey({type:kind==='boss'?'BOSS':'REVIEW_ACTION',id,actionId:step.id})));
 return container;
}
function trialFeedback(task){
 if(!task.explanation)return;
 const wrap=document.querySelector('.trail-case')??document.querySelector('.boss-task');
 if(!wrap)return;
 if(/^CH-1-|^RV-PO-/.test(task.id)){
  if(wrap.classList.contains('trail-case'))wrap.prepend(h('details',{class:'trail-answer previous-seal'},h('summary',{},'✓ 前の封印が解けた！　理由を読む'),p(task.explanation)));
  return;
 }
 if(wrap)wrap.prepend(h('div',{role:'status',class:'trail-answer'},h('strong',{},'封印が解けた！ '),task.explanation));
}
function pointReview(main,q,rv,rs){
 const task=rv.tasks[rs.index],step=task.actions[rs.actionIndex];
 const submit=value=>{
  if(act({type:'REVIEW_ACTION',id:q.id,taskId:task.id,actionId:step.id,value})){
   if(state.reviewStates[q.id].index!==rs.index)trialFeedback(task);
   tone('step');window.scrollTo(0,0);
  }
 };
 main.append(h('div',{class:'trial-hero'},portrait(questBrief(q).client),h('div',{},small('別の条件で確認　'+(rs.index+1)+' / '+rv.tasks.length),h('strong',{},questBrief(q).client+'の頼みごと'))),trialCard(task,step,rs,'review',q.id,submit),btn('依頼帳へ戻る',()=>nav('quests'),'quiet wide'));
}
function resetReview(q){
 const old=reviewFor(q,reviewNumber(state,q));
 if(!act({type:'RESTART_REVIEW',id:q.id},{render:false}))return false;
 const ids=new Set(old.tasks?.flatMap(t=>(t.actions??[t]).map(a=>a.id)));
 for(const drafts of [ui.inputs,state.phoneState.formDrafts]){
  for(const key of Object.keys(drafts)){
   if(key.startsWith(`help:review:${q.id}:`)||ids.has(key.replace(/^(?:review|selection):/,''))||key.startsWith(`review:${q.id}:`))delete drafts[key];
  }
 }
 ui.reviewApp=null;ui.lastTrial=null;saveQuiet();return true;
}
function startReview(q){
 if(tapOrigin)tapGuard=tapOrigin;
 ui.extensionPreviewVenue=null;ui.lastTrial=null;
 if(!q.reviewVariant?.tasks?.length && !q.reviewVariant?.fields?.length){
  ui.bossId=q.chapterId;nav('boss');return;
 }
 if(state.reviewStates[q.id]?.completed && !resetReview(q))return;
 ui.reviewId=q.id;nav('review');
}
function domesticReview(main,q,rv,rs){
 const task=rv.tasks[rs.index??0],index=rs.actionIndex??0,action=task.actions[index];
 main.append(renderDomesticReviewPhone({document,state,quest:q,reviewSnapshot:rs.snapshot??rv.initialSnapshot,action,index,total:task.actions.length,divert:ui.reviewApp,
  onNavigate:v=>{ui.reviewApp=v;render();},
  onAction:value=>{
   ui.reviewApp=null;
   if(act({type:'REVIEW_ACTION',id:q.id,taskId:task.id,actionId:action.id,value:value??action.value})&&action.type==='focus')
    document.querySelector('.domestic-review .action-group input:not([readonly])')?.focus({preventScroll:true});
  },
  renderAction,onHelp:mode=>openHelp({state,quest:q,step:action,modal,mode}),onExit:()=>nav('quests'),error:ui.error}));
}
function renderHlpReview(main,q){
 const variant=reviewFor(q,reviewNumber(state,q)), progress=state.reviewStates[q.id];
 const task=variant.tasks[progress?.index??0], action=task?.actions[progress?.actionIndex??0];
 const phone=h('section',{class:'phone hyper hlp-review','aria-label':'HLPの追加預入を練習するスマホ'});
 const body=h('div',{class:'phone-body',id:'phone-body'});
 phone.append(h('header',{class:'phone-app-head'},h('strong',{},'HLP・追加預入の練習口座'),small('ゲーム内の練習')),body);
 main.append(phone);
 if(progress?.completed){
  const reporting=state.activeQuestKey===q.id;
  const next=h('section',{class:'hlp-next'},h('h2',{},'追加した分も引き出せた！'),p(reporting?'追加練習の1,000はこの口座に残るよ。本編の明細を持ってソラに報告しよう。':'追加分と合わせた350を引き出し、この練習口座に戻せたよ。'),reporting?walkBackButton():btn('依頼帳へ戻る',()=>nav('quests'),'primary wide'));
  body.append(h('div',{class:'complete-panel hlp-complete'},next,transferSlip(getHlpReviewSlip(state,null,null)),reporting?btn('本編の明細を見る',()=>nav('phone'),'wide'):null));
  requestAnimationFrame(()=>{if(phone.isConnected)orientPhone();});return;
 }
 const submit=value=>{
  if(!act({type:'REVIEW_ACTION',id:q.id,taskId:task.id,actionId:action.id,value:value??action.value}))return;
  if(action.type==='focus')orientPhone('action',true);
 };
 if(action.decision){
   body.append(trialCard(task,action,progress,'review',q.id,submit));return;
 }
  body.append(small('ソラの追加練習　'+((progress?.index??0)+1)+' / '+variant.tasks.length),
  renderAction(action,submit,'review',transferSlip(getHlpReviewSlip(state,task,action))),
  h('div',{class:'operation-help'},btn('ことばの意味を聞く',()=>openHelp({state,quest:q,step:action,modal,mode:'what'})),
   btn('ソラに聞く',()=>showDialog('学者ソラと話す',[renderSpeakerIdentity({document,name:'学者ソラ',role:'追加預入の相談役',portrait:portrait('学者ソラ')}),p(task.id==='RV-HLP-4'?'引き出せる日は、預けた分すべてに一つだけ。この教材では、最後に預けた日から数えるんだ。追加した日をカレンダーの出発点にして、4日進めてみよう。':'手元は、今使えるお金だよ。預けた額は、HLPに渡したお金。評価額は、その持ち分が今いくらになるかを表しているよ。')],[btn('練習に戻る',()=>modal.close(),'primary')])),btn('いったん依頼帳へ',()=>nav('quests'))));
 operationGuide=mountOperationGuide({document,phone,step:action,showInstruction:['focus','input','select'].includes(action.type)});
 requestAnimationFrame(()=>{if(phone.isConnected)orientPhone();});
}
function renderReview(main){
 const q=questById[ui.reviewId],rv=q&&reviewFor(q,reviewNumber(state,q));if(!rv){nav('quests');return;}
 if(q.id==='HY-HLP'){renderHlpReview(main,q);return;}
 const rs=state.reviewStates[q.id]??{index:0,actionIndex:0};
 if(q.id==='DX-01'&&!rs.completed){domesticReview(main,q,rv,rs);return;}
 if(rs.completed){main.append(trialResult(q,rv,rs,q.id==='LV-01'&&getExtensionView(state,{questId:q.id},{reviewSnapshot:rs.snapshot}).changedConditions===false));return;}
 if(rv.tasks?.[rs.index]?.independentSnapshot){pointReview(main,q,rv,rs);return;}
  main.append(heading('条件を変えて、もう一度',rv.title??q.title,'初回の資金とXPは変わりません'));
 const reviewSnapshot=rs.snapshot??rv.initialSnapshot,reviewView=q.extension?getExtensionView(state,{questId:q.id},{reviewSnapshot}):null;
 const sameConditions=q.id==='LV-01'&&reviewView?.changedConditions===false;
 const box=card([p(rv.description??'別の条件を使う練習です。本編の残高と受注時刻はそのまま。')]);
 if(rv.tasks?.length){const task=rv.tasks[rs.index??0];
  if(rs.completed||!task)box.append(h('h2',{},sameConditions?'同じ条件で、操作を復習できた！':'条件が変わっても、確かめられた！'),sameConditions?p('今回は本編と同じ条件です。方向・倍率・値動きのどれかを変えると、別条件の確認として記録されます。'):document.createDocumentFragment(),btn('別の条件でもう一度',()=>startReview(q),'gold'),btn('依頼帳へ',()=>nav('quests'),'primary'));
  else{const action=task.actions?.[rs.actionIndex??0]??task,submit=value=>act({type:'REVIEW_ACTION',id:q.id,taskId:task.id,actionId:action.id,value:value??action.value});
   if(q.id==='LD-01'&&/A0(15|22)$/.test(action.id)){const event=deliveryMoment(rs.snapshot?.scenario?.data?.status);if(event)box.append(event);}
   if(action.decision){main.append(trialCard(task,action,rs,'review',q.id,submit),btn('依頼帳へ戻る',()=>nav('quests'),'quiet wide'));return;}
    box.append(h('h2',{},task.title??task.instruction),p(task.instruction??''),detailsBlock(task.details),h('div',{class:'current-operation'},small('いま、すること'),p(action.instruction??action.label)));
   if(q.extension&&ui.reviewApp==='mail'){box.append(h('h3',{},'確認課題のメールを見直す'),p('本編とは別の教材人物に届いたメールです。'),p('確認コード：'+(reviewView?.account?.profile?.verificationCode??'')),btn('入力中の確認課題へ戻る',()=>{ui.reviewApp=null;render();},'primary'),btn('確認課題のメール操作からやり直す',()=>{if(act({type:'RESTART_REVIEW',id:q.id},{render:false})){ui.reviewApp=null;ui.inputs={};ui.extensionPreviewVenue=null;render();}}));main.append(box);return;}
   const panel=q.extension?renderExtensionPanel({document,state,step:action,quest:q,reviewSnapshot,onAppNavigate:id=>{ui.reviewApp=id;render();},previewVenue:ui.extensionPreviewVenue,onAction:submit,onNavigate:v=>{ui.extensionPreviewVenue=v;render();}}):null;
   if(panel?.element)box.append(panel.element);
   const example=getPerpReviewExample(task,action);if(example)box.append(transferSlip(example));
   if(!panel?.handlesAction)box.append(renderAction(action,submit,'review'));
   box.append(h('div',{class:'row'},btn('これは何？',()=>openHelp({state,quest:q,step:action,modal,mode:'what'})),btn('酒場で聞く',()=>openHelp({state,quest:q,step:action,modal,mode:'tavern'}))));
  }
 }else box.append(fundingForm(q,rv));
 box.append(h('div',{id:'action-error',class:'error',hidden:!ui.error},ui.error),btn('依頼帳へ戻る',()=>nav('quests'),'quiet'));main.append(box);
}
function compassMemo(){
 const steps=new Map(state.journal.filter(row=>row.command.type==='STEP').map(row=>[row.command.id,row.command]));
 const pairs=steps.get('FX-01-007')?.value,quantity=steps.get('FX-01-014')?.value;
 const pair=pairs==='USDJPY'?'米ドルと円':pairs;
 const states=[
  ['注文する前',steps.has('FX-01-018')?`${pair}を${quantity} lot（${valueDisplay(1000*Number(quantity))}通貨）。確認画面を開いただけでは、まだ持っていないよ。`:'注文の確認はこれからだよ。'],
  ['建玉（取引中）',steps.has('FX-02-004')?'買い注文が成立。持っている取引を一覧で開き、今ならいくらで閉じられるか確かめたよ。':'まだ買い注文は成立していないよ。'],
  ['決済したあと',steps.has('FX-02-016')?'全数量を決済して、建玉が0件になったことを一覧で確認したよ。新しく売る注文とは違うよ。':'決済後は建玉一覧で残りを確かめよう。']
 ];
 const account=state.financialScenarios[questById['FX-02'].scenarioId];
 const pnl=account?.realizedPnl??account?.realizedPnlJPY;
 showDialog('潮読みの羅針盤',[p('あなたの取引の記録。買い注文から決済までを見比べよう。'),...states.map(([title,body])=>h('section',{class:'trail-answer'},h('strong',{},title),p(body))),Number.isFinite(pnl)&&steps.has('FX-02-019')?p('記録に残った確定損益は '+valueDisplay(pnl)+'円。'):null],[btn('閉じる',()=>modal.close(),'primary')]);
}
function renderInventory(main){
 main.append(renderRpgEquipment({document,state,onMemo:id=>id==='insight-loupe'?comparisonDialog('all'):compassMemo(),onEquip:gearId=>act({type:'RPG_EQUIP',gearId})}));
 const missing=equipment.filter(e=>!state.inventory.includes(e.id));
 if(missing.length)main.append(noteSection('まだ出会っていない宝物　'+missing.length+'個',h('div',{class:'inventory'},missing.map(e=>h('article',{class:'equipment-card'},equipmentCanvas(e.id),h('h3',{},e.name),p(e.description))))));
}
function noteSection(title,...contents){return h('details',{class:'note-section'},h('summary',{},title),...contents);}
function recordedPractice(){
 const list=[];
 for(const {command:c}of state.journal.slice().reverse()){
  const id=c.type==='STEP'?stepById[c.id]?.questId:['ACCEPT','REVIEW','REVIEW_ACTION','RESTART_REVIEW'].includes(c.type)?c.id:c.type==='NPC'?c.reportFor:null;
  if(id&&questById[id]&&!list.includes(id))list.push(id);
 }
 return list;
}
function deliveryMoment(status){
 if(!['matured','received'].includes(status))return null;
 const done=status==='received';
 const canvas=h('canvas',{width:23,height:16,'aria-hidden':'true'});
 const grid=done?[
 '         DD      DD','        DYD     DYD','  DDDDDDDDDDDDDDDDD','  DTTTTDGGDGGDTTTTD','  DTTTTDGGDGGDTTTTD','  DDDDDDDDDDDDDDDDD','  DYOOOYOOOYOOOYOOD','  DOOOOYOOOYOOOYOOD','  DDDDDDDDDDDDDDDDDDDD','     DDD      DDD','    DYYYD    DYYYD','    DYDYD    DYDYD','    DYYYD    DYYYD','     DDD      DDD'
 ]:[
 '      DDD    DDD','     DYYYD  DYYYD','    DYYYDDDDDDYYYD','      DYYYYYYYYD','     DYYWWWWWWYYD','    DYYWWWDWWWWYYD','    DYYWWWDWWWWYYD','    DYYWWWDDDDWYYD','    DYYWWWWWWWWYYD','    DYYWWWWWWWWYYD','     DYYWWWWWWYYD','      DYYYYYYYYD','       DDDDDDDD','       DD    DD','      DD      DD'
 ];
 const paint=canvas.getContext('2d'),colors={D:'#203b43',Y:'#f9cb59',O:'#c28948',T:'#408b77',G:'#9fdd8b',W:'#fffbe9'};
 grid.forEach((line,y)=>Array.from(line).forEach((c,x)=>{if(colors[c]){paint.fillStyle=colors[c];paint.fillRect(x,y,1,1);}}));
 return h('div',{role:'status',class:'delivery-moment '+(done?'arrived':'clock')},canvas,h('strong',{},done?'荷車が帰ってきた！　元本と利息を受け取ったよ。':'30日目の鐘！　満期だよ。まだ口座には届いていないよ。'));
}
function compareLoans(){
 const rows=[];
 for(const reviewSnapshot of [null,state.reviewStates['LD-01']?.snapshot]){
  const account=reviewSnapshot?reviewSnapshot.scenario:state.financialScenarios['lending-lab'];
  if(!account||account.data.status!=='received'||(!reviewSnapshot&&rows.length))continue;
  const view=getExtensionView(state,{questId:'LD-01'},{reviewSnapshot});
  const amount=k=>valueDisplay(view.quote.find(row=>row.key===k).value);
  rows.push(p('貸した額 '+amount('principal')+' ＋ 利息 '+amount('interest')+' ＝ 戻った額 '+amount('total')+'。受け取った後の手元は '+valueDisplay(account.accounts.availableUSDC)+'。'));
 }
 return rows.length?h('section',{class:'trail-answer'},h('strong',{},'ソラの貸出帳　30日分の練習用USDC'),...rows):null;
}
function lastReview(id){
 // A new attempt starts blank. Keep the last completed review visible in the notebook.
 const rows=state.journal.filter(({command:c})=>c.id===id&&['RESTART_REVIEW','REVIEW','REVIEW_ACTION'].includes(c.type));
 const end=rows.findLastIndex(row=>row.command.type==='RESTART_REVIEW');
 if(end<1)return null;
 const previous=rows.slice(0,end);
 const last=previous.slice(previous.findLastIndex(row=>row.command.type==='RESTART_REVIEW')+1).map(row=>row.command);
 if(!last.length)return null;
 const version=last.at(-1).challengeVersion;
 const rv=reviewFor(questById[id],version);
 if(!rv.fields&&last.at(-1).actionId!==rv.tasks.at(-1).actions.at(-1).id)return null;
 return {completed:true,challengeVersion:version,hintLevel:Math.max(0,...last.map(c=>c.hintLevel??0))};
}
function recentNote(id){
 const q=questById[id],brief=questBrief(q),rs=state.reviewStates[id],record=questState(state,id)??Object.values(state.questStates).findLast(item=>item.questId===id);
 const mistake=state.phoneState.formDrafts['retry:'+id];
 const previous=rs?.completed?null:lastReview(id),done=rs?.completed?rs:previous;
 const task=record.completed&&done?reviewFor(q,done.challengeVersion):null;
 const explanation=task?.explanation??task?.tasks?.at(-1)?.explanation;
 const key=Object.keys(state.questStates).find(key=>state.questStates[key]===record);
 const pending=record.completed&&!reportedToClient(state,q,key);
 const note=h('article',{class:'field-note'},
  h('div',{class:'note-head'},portrait(brief.client),h('div',{},small(brief.client+'の依頼'),h('strong',{},q.title))),
  p(record.completed?'✓ ガイドで最後まで進めたよ。':`${record.index} / ${q.stepIds.length} 操作を終えたよ。`),
  previous?p('前回は'+assistance(previous)+'。今は再挑戦の途中だよ。','trail-answer'):rs?p(assistance(rs),'trail-answer'):record.completed?p('まだ別の条件では試していないよ。'):null,
  explanation?p(explanation):null,
  id==='PR-01'&&record.completed?noteSection('合言葉を運んだ順番',...['006','007','008','010','011'].map(n=>stepById['PR-01-'+n]).filter(step=>record.completedSteps.includes(step.id)).map(step=>p(step.instruction))):null,
  id==='LD-01'?compareLoans():null,
  mistake?noteSection('前につまずいたところ',p(mistake.message)):null);
 if(pending)note.append(btn(brief.client+'に報告する',()=>{
   if(q.chapterId!==state.currentChapter&&!act({type:'CHAPTER',id:q.chapterId},{render:false}))return;
   enterRoom('client',id,key);
 },'primary wide'));
 if(record.completed&&q.reviewVariant&&questState(state,id)?.completed)note.append(btn(rs?.completed?'もう一度試す':rs?'確認のつづきへ':'条件を変えて確認',()=>startReview(q),'wide'));
 else if(!record.completed)note.append(btn('用事の続きへ',()=>resumeFromChapter(key),'primary wide'));
 return note;
}
function renderRecords(main){
 const recent=recordedPractice();
 main.append(heading('冒険の記録',`Lv.${level(state)}　${totalXp(state)} XP　章印 ${state.worldState.seals.length} / 6`));
 if(recent.length)main.append(recentNote(recent[0]));
 else main.append(p('用事を引き受けたら、ここに最初の記録が残るよ。'));
 if(recent.length>1)main.append(noteSection('これまでの依頼　'+(recent.length-1)+'件',...recent.slice(1).map(id=>noteSection(questById[id].title,recentNote(id)))));
 const cleared=Object.entries(state.bossStates).filter(([,bs])=>bs.completed);
 if(cleared.length)main.append(noteSection('章の試練の記録',...cleared.map(([id,bs])=>p((id==='hidden'?'虹の守護竜':chapterById[id].title)+'　'+assistance(bs)))));
 main.append(btn('長老に工程とつまずく所を聞く',()=>showCurrentHelp('archive'),'gold wide'));
 const skills=objectives.map(o=>{
  const domain=o.domain??o.id,names=o.names??o.objectives??[],m=state.masteryEvidence[domain],score=mastery(state,domain);
  return noteSection(`${domainNames[domain]??domain}　${m?score+' / 100':'未学習'}`,
   h('div',{class:'progress'},h('i',{style:`width:${score}%`})),
   ...names.map((name,i)=>h('div',{class:'mastery-objective'},h('span',{},typeof name==='string'?name:name.name??name.title),h('span',{},`${m?.guided.includes(i)?'ガイド ✓':'ガイド −'} / ${m?.transfer.includes(i)?'確認 ✓':'確認 −'}`))));
 });
 main.append(noteSection(`熟練度　全${skills.length}分野`,p('ガイドは最初の練習、確認は違う条件で試した記録だよ。'),p(`達成した操作　${state.rewardEvents.filter(x=>x.id.startsWith('step:')).length} / ${steps.length}`),...skills),
 noteSection('練習のお金を台帳ごとに見る',p('別々の練習に使ったお金だよ。合計しないでね。'),h('div',{class:'settings-grid'},recordedBalances())));
 if(state.inventory.includes('tide-compass'))main.append(btn('羅針盤で注文と決済を見比べる',compassMemo,'wide'));
}
function recordedBalances(){const seen=new Set(),rows=[];for(const record of Object.values(state.questStates)){const q=questById[record.questId];if(!q)continue;const id=q.id==='HY-EXIT'?(record.scenarioOverride??record.routeId):q.scenarioId;if(seen.has(id))continue;seen.add(id);const suffix=q.id==='HY-EXIT'?' · '+(routeNames[record.routeId]??'帰り道')+(record.scenarioOverride?'（第6章の専用練習）':''):'';rows.push(h('div',{},h('h3',{},q.title+suffix),scenarioBalances(q,record)));}return rows.length?rows:[p('受注した依頼の練習残高が、ここに記録されます。')];}
function renderSettings(main){main.append(heading('設定と保存データ','途中の操作も、もらった装備も。冒険を持ち歩こう。'));const settings=card([h('h2',{},'遊びやすさ'),...Object.entries({sound:'効果音を鳴らす（初期OFF）',reducedMotion:'動きを少なくする',textLarge:'スマホの文字を大きくする',hideTime:'残り時間を隠す',timeBonus:'これからの受注で時間チャレンジを使う'}).map(([key,label])=>h('label',{class:'check-row'},h('input',{type:'checkbox',checked:state.settings[key],onChange:e=>act({type:'SETTINGS',values:{[key]:e.target.checked}})}),label)),h('label',{class:'field-label',for:'volume'},'効果音の音量'),h('input',{id:'volume',type:'range',min:0,max:1,step:.05,value:state.settings.volume,onChange:e=>act({type:'SETTINGS',values:{volume:Number(e.target.value)}})}),h('label',{class:'field-label',for:'duration'},'これから受ける依頼のチャレンジ時間'),h('input',{id:'duration',type:'number',min:1,max:168,value:state.settings.durationHours}),btn('時間設定を保存',()=>act({type:'SETTINGS',values:{durationHours:Number(document.querySelector('#duration').value)}}),'wide',{style:'margin-top:10px'}),p('受注済みの期限は変わりません。期限後も基本XP・装備・章印は得られます。','small-note')]);
 const file=h('input',{type:'file',accept:'.json,application/json',id:'import-file','aria-label':'保存JSONを選ぶ',onChange:async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>2*1024*1024)throw new Error('保存データは2 MiBまでです。');const text=await f.text();const next=store.replace(text);state=next;ui.inputs={};ui.error='';placeBanner.reset();ui.acknowledgedBattleId=null;ui.combatReadyAt=0;ui.room=revivalPending()?{id:'church',position:{...roomSpawn},client:'神官ミル'}:null;ui.expeditionPosition=null;ui.view=state.rpg?.battle?.status==='active'?'combat':state.rpg?.location?.mapId?.startsWith('shop:')?'shop':'world';render();toast('冒険の記録を読み込みました。',ui.view);}catch(error){toast(error.message);}finally{e.target.value='';}}});const data=card([h('h2',{},'冒険のデータ'),p(store.rawCorrupt?'読み取れなかった記録は上書きせず保護しています。':store.available?'このブラウザーに自動保存されています。':'この環境では保存できません。JSONを書き出して保管してください。'),h('div',{class:'stack'},btn('JSONを書き出す',()=>downloadText('kotsukotsu-quest-save.json',store.rawCorrupt??JSON.stringify(state,null,2)),'primary wide'),h('label',{for:'import-file'},'保存JSONを読み込む（全体を検証して置き換え）'),file,btn('教材の解禁コードを入力',unlockDialog),btn('別の編を選ぶ',()=>nav('home')),btn('用語と教材について',glossaryDialog),btn('この冒険を新しくする',()=>showDialog('このブラウザーの冒険を消して、新しくしますか？',[p('工程・XP・装備・章印・練習残高を消去します。旧版の記録は消しません。必要なら先にJSONを書き出してください。')],[btn('消さずに戻る',()=>modal.close(),'primary'),btn('新しい冒険にする',()=>{try{state=store.reset();ui.inputs={};ui.error='';placeBanner.reset();ui.acknowledgedBattleId=null;ui.combatReadyAt=0;ui.view='home';ui.room=null;ui.divert=null;ui.expeditionPosition=null;modal.close();render();window.scrollTo(0,0);}catch(e){toast(e.message);}})]),'quiet')),p('JSONは2 MiB、操作・金融・報酬の記録は合計10,000件まで。取り込めないデータは現在の記録を壊しません。','small-note'),...store.legacy().map(x=>btn(`旧記録 ${x.key} を退避`,()=>downloadText(`${x.key}.json`,x.raw),'wide'))]);main.append(h('div',{class:'settings-grid'},settings,data));}
function glossaryDialog(){showCurrentHelp('glossary');}
function normalizeTownPosition(){if(ui.room||!state.rpg?.location?.mapId?.startsWith('town:'))return;const {x,y}=state.worldState,tile=mapTile(Number(state.currentChapter.slice(3)),x,y);if(x<1||x>23||y<1||y>16||getTownLayout(state.currentChapter).npcs.some(([nx,ny])=>nx===x&&ny===y)||(['fountain','house','water','tree'].includes(tile)&&!doorAt(x,y,state.currentChapter))){Object.assign(state.worldState,{x:12,y:16,direction:2});}}
function render(){
 const hlpReviewOpen=ui.view==='review' && ui.reviewId==='HY-HLP';
 const reviewId=ui.view==='review'?ui.reviewId:null;
 const trialId=ui.view==='boss'?ui.bossId??state.currentChapter:null;
 if(history.state?.trialId!==trialId||Boolean(history.state?.hlpReview)!==hlpReviewOpen||history.state?.reviewId!==reviewId)history.replaceState({...history.state,hlpReview:hlpReviewOpen,reviewId,trialId},'');
 const notice=document.querySelector('#toast');
 if(notice?.dataset.view && notice.dataset.view!==ui.view){notice.classList.remove('show');notice.textContent='';delete notice.dataset.view;}
 battleAnimation?.destroy();battleAnimation=null;ui.battleAnimating=false;encounterIntro?.destroy();encounterIntro=null;clearTimeout(combatArmTimer);combatArmTimer=null;normalizeTownPosition();operationGuide?.destroy();operationGuide=null;worldControls?.destroy();worldControls=null;document.body.classList.toggle('exploring',ui.view==='world');document.body.classList.toggle('playing',state.started);document.body.classList.toggle('large-text',state.settings.textLarge);document.body.classList.toggle('no-motion',state.settings.reducedMotion);const main=shell();({home:renderHome,world:renderWorldView,combat:renderCombatView,shop:renderShopView,quests:renderQuests,phone:renderPhone,boss:renderBossView,review:renderReview,inventory:renderInventory,records:renderRecords,settings:renderSettings}[ui.view]??renderWorldView)(main);renderTownArrival(main);if(ui.view==='phone'&&activeStep(state)){const phone=document.querySelector('.phone');if(phone)operationGuide=mountOperationGuide({document,phone,step:phoneGuideStep(shopStep(activeStep(state)),phone),showInstruction:true});}}
let lastWalk=0;function walk(dx,dy){if(!store.writable||store.rawCorrupt||modal.open)return;if(!ensureStarted())return;if(state.rpg?.location?.mapId==='world'||state.rpg?.location?.mapId?.startsWith('cave:')){walkExpedition(dx,dy);return;}if(ui.room){const next=roomStep(ui.room.id,ui.room.position,dx,dy,state.currentChapter);ui.room.position=next;if(next.exit){leaveRoom();return;}document.querySelectorAll('.room-canvas').forEach(c=>renderRoom(c,visualState(),ui.room));const near=nearbyRoomPerson(ui.room.id,next,state.currentChapter);const label=document.querySelector('.world-position-status');if(label)label.textContent=near?'近くに人がいます。中央の「話す」で話しかけよう。':'';return;}const x=state.worldState.x+dx,y=state.worldState.y+dy,feature=getTownTravelFeatures(state.currentChapter).find(f=>f.x===x&&f.y===y),door=doorAt(x,y,state.currentChapter);if(feature?.type==='exit'){travelArea('world');return;}if(feature?.type==='shop'){openShop();return;}if(door){enterRoom(door.id);return;}move(state,dx,dy);saveQuiet();document.querySelectorAll('.world-canvas').forEach(c=>{drawTownWalkGuide(c,visualState(),storyGuide(),!ui.guideOff);});const objective=document.querySelector('.objective-copy strong');if(objective)objective.textContent=walkGuide()?.text??storyGuide().title;}
function nearbyTalk(){if(state.rpg?.location?.mapId==='world'||state.rpg?.location?.mapId?.startsWith('cave:')){const f=nearbyRpgFeature(expeditionPosition());if(f)interactFeature(f);else toast('入口や魔物の近くへ歩こう。近道はメニューから選べます。');return;}if(ui.room){roomConversation();return;}const {x,y}=state.worldState,feature=getTownTravelFeatures(state.currentChapter).find(f=>Math.abs(f.x-x)+Math.abs(f.y-y)<=1);if(feature?.type==='shop'){openShop();return;}if(feature?.type==='exit'){travelArea('world');return;}const entrance=getTownDoors(state.currentChapter).find(d=>Math.abs(d.x-x)+Math.abs(d.y-y)<=1);if(entrance){enterRoom(entrance.id);return;}const index=getTownLayout(state.currentChapter).npcs.findIndex(([nx,ny])=>Math.abs(nx-x)+Math.abs(ny-y)<=2);if(index<0){toast('町の人に近づこう。メニューから依頼人の家へも入れます。');return;}talk(index);}
addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.open){e.preventDefault();openAdventureMenu();return;}if(modal.open||ui.view!=='world'||/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName))return;const keys={ArrowUp:[0,-1],w:[0,-1],W:[0,-1],ArrowDown:[0,1],s:[0,1],S:[0,1],ArrowLeft:[-1,0],a:[-1,0],A:[-1,0],ArrowRight:[1,0],d:[1,0],D:[1,0]};if(keys[e.key]){e.preventDefault();if(!e.repeat||Date.now()-lastWalk>100){worldControls?.keyStep(...keys[e.key],e.repeat);lastWalk=Date.now();}}else if(e.key==='Enter'||e.key===' '){e.preventDefault();nearbyTalk();}});
addEventListener('hashchange',()=>{if(ui.battleAnimating)return;if(state.rpg?.battle?.status==='active'){ui.view='combat';render();return;}const id=location.hash.slice(1);if(chapterById[id]&&chapterAvailable(state,id))act({type:'CHAPTER',id},{view:'world'});else nav('home');});
if(revivalPending())ui.room={id:'church',position:{...roomSpawn},client:'神官ミル'};
if(location.hash&&ui.view!=='review'&&ui.view!=='boss'&&state.rpg?.battle?.status!=='active'){const id=location.hash.slice(1);if(chapterById[id]&&chapterAvailable(state,id)){if(act({type:'CHAPTER',id},{render:false}))ui.view='world';}else ui.view='home';}
modal.addEventListener('close',()=>{modal.querySelectorAll('video').forEach(v=>v.pause());if(ui.narrationReturn){ui.narrationReturn=false;if(ui.view==='phone'){const s=activeStep(state);orientPhone(s?.type==='input'?'action':'guide',s?.type==='input');}}if(ui.rewardId){state.phoneState.pendingRewards=(state.phoneState.pendingRewards??[]).filter(id=>id!==ui.rewardId);ui.rewardId=null;saveQuiet();}});
render();if(store.rawCorrupt)nav('settings');else if(state.phoneState.pendingRewards?.length&&(state.phoneState.pendingRewards[0]!=='traveler-notebook'||reportedToClient(state,'PR-01')))setTimeout(()=>rewardDialog(state.phoneState.pendingRewards[0]),200);

function comparisonDialog(section='all'){
 const pages={
  'PO-02':['案件と費用',()=>h('div',{class:'shop-clue'},p('1Pは1円分。もらえる分から追加で払う分を引いて比べよう。'),p('A　300P ／ 追加なし'),p('B　500P ／ 送料600円'),p('C　600P ／ 余分な品1,000円'),section==='all'?h('details',{},h('summary',{},'計算を確かめる'),detailsBlock(points.comparisonDisplay.通販案件)):null)],
  'PO-03':['カートの計算',cartPreview],
  'PO-06':['ギフトの交換',()=>giftPreview({h,p})]
 };
 const body=h('div',{class:'shop-notebook'},small('ここで試しても、注文やポイントは変わらないよ。'));
 for(const [id,[title,make]] of Object.entries(pages)){
  if(section==='all')body.append(h('details',{},h('summary',{},title),make()));
  else if(section===id)body.append(make());
 }
 showDialog(section==='all'?'見通しのルーペ':pages[section][0],[body],[btn('閉じる',()=>modal.close(),'wide')]);
}
function cartPreview(){const box=h('div',{class:'comparison'});const output=h('p');const set=h('select',{'aria-label':'比較用の商品セット'},h('option',{value:2000},'標準セット2,000円'),h('option',{value:1900},'石けん小のセット1,900円'));const ship=h('select',{'aria-label':'比較用の送料'},h('option',{value:0},'送料0円'),h('option',{value:100},'送料100円'));const coupon=h('select',{'aria-label':'比較用のクーポン'},h('option',{value:0},'クーポンなし'),h('option',{value:100},'100円引き'));const update=()=>{const {eligible,payment}=orderTotals(Number(coupon.value),Number(set.value),Number(ship.value));output.textContent='対象金額 '+eligible.toLocaleString()+'円 / 支払い '+payment.toLocaleString()+'円。'+(eligible>=2000?'対象金額の条件を満たします。':'送料は対象金額に含めません。2,000円に届きません。');};for(const input of[set,ship,coupon])input.addEventListener('change',update);box.append(set,ship,coupon,output);update();return box;}

function resumeFromChapter(key){const qs=state.questStates[key];if(!qs||qs.completed)return;if(qs.questId==='HY-EXIT'&&state.selectedRoute!==qs.routeId){if(!act({type:'ROUTE',route:qs.routeId},{render:false}))return;}startQuest(questById[qs.questId],false);}

// Travel combat uses its own coins and health. Lesson STEP/XP and money stay in the engine.
function caveName(ch=state.currentChapter){return ['ことばの小洞','ふた札の洞窟','うつし灯の洞窟','ふた風の海洞','星包みの洞窟','みち結びの洞窟','帰り帆の洞窟'][Number(ch.slice(3))]??'冒険の洞窟';}
function visualState(){const gear=state.rpg?.equipped??{};return {...state,equippedItems:{...state.equippedItems,...(gear.weapon?{weapon:gear.weapon}:{}),...(gear.armor?{shield:gear.armor}:{})}};}
function entryEncounter(){const record=state.questStates[state.activeQuestKey];if(!record||record.completed||record.index>0)return null;return getAvailableEncounters(state).find(e=>e.recordKey===state.activeQuestKey&&e.checkpoint===0&&!e.defeated&&e.available);}
function storyGuide(){const original=getStoryGuide(state),entry=entryEncounter();if(!entry)return original;return {...original,title:caveName(entry.chapterId)+'の門番に会いに行こう',story:questBrief(questById[entry.questId]).client+'の依頼を手帳に記しました。まずは町を出て、洞窟の門番に会う冒険です。',instruction:'南門から世界地図へ。'+caveName(entry.chapterId)+'を探し、奥の魔物に近づこう。',action:{type:'expedition'},actionLabel:'南門から世界地図へ',milestones:[{label:'村人の依頼を受ける',state:'done'},{label:'洞窟まで歩く',state:'current'},{label:'門番と戦い、作業をはじめる',state:'pending'}],controlsHint:'世界地図では十字キーで歩きます。武器・防具の店にも入れます。'};}
function openQuestPhone(q){ui.view='phone';ui.divert=null;render();window.scrollTo(0,0);orientPhone();const record=state.questStates[state.activeQuestKey];
 if(!record?.index){narrationDialog(q);return;}
 const prev=stepById[q.stepIds[record.index-1]],next=activeStep(state);
 if(next)showDialog('練習のつづき',[small('ここまでできた'),p(prev.result??prev.label??prev.instruction),small('次の一歩'),p(getFxOperationInstruction(shopStep(next))??next.instruction)],[btn('続きから始める',()=>{modal.close();orientPhone();},'primary'),btn('説明を聞く',()=>narrationDialog(q))]);}
function travelArea(mapId){if(!ensureStarted())return;const from=state.rpg?.location?.mapId??('town:'+state.currentChapter);if(!act({type:'RPG_TRAVEL',mapId},{render:false}))return;ui.room=null;ui.view='world';ui.expeditionPosition=getRpgSpawn(mapId,from);if(mapId.startsWith('town:')){Object.assign(state.worldState,{x:12,y:16,direction:2,walkFrame:0});saveQuiet();}render();window.scrollTo(0,0);}
function expeditionPosition(){const mapId=state.rpg?.location?.mapId??'world';if(ui.expeditionPosition?.mapId!==mapId)ui.expeditionPosition=getRpgSpawn(mapId,'town:'+state.currentChapter);return ui.expeditionPosition;}
function interactFeature(feature){if(feature.type==='quest-gate'){meetGate(feature.chapterId);return;}if(feature.targetMapId)travelArea(feature.targetMapId);}
function walkExpedition(dx,dy){const result=stepRpgMap(expeditionPosition(),dx,dy,{state});ui.expeditionPosition=result.location;if(result.transition){travelArea(result.transition.mapId);return;}if(result.feature?.type==='quest-gate'){meetGate(result.feature.chapterId);return;}const canvas=document.querySelector('.expedition-canvas');if(canvas)renderExpeditionMap(canvas,expeditionPosition());const near=nearbyRpgFeature(expeditionPosition());const gateButton=document.querySelector('#near-gate');if(gateButton)gateButton.disabled=near?.type!=='quest-gate';const label=document.querySelector('.world-position-status');if(label)label.textContent=near?'近くに'+(near.label??near.title??'入口')+'があります。「話す」で確かめよう。':'十字キーで歩こう。近道はメニューにあります。';if(result.moved)ui.fieldSteps=(ui.fieldSteps??0)+1;const encounter=automaticEncounter();const objective=document.querySelector('.objective-copy strong');if(objective)objective.textContent=expeditionInstruction();const place=document.querySelector('.game-place strong');if(place)place.textContent=placeName();if(result.moved&&ui.expeditionPosition.mapId==='world'&&maybeFieldEncounter())return;if(result.moved&&ui.expeditionPosition.mapId.startsWith('cave:')&&ui.fieldSteps%12===0&&encounter)beginEncounter(encounter);}
function meetGate(ch=state.currentChapter){const list=getAvailableEncounters(state),encounter=list.find(e=>e.available&&!e.defeated&&e.chapterId===ch&&e.recordKey===state.activeQuestKey)??list.find(e=>e.available&&!e.defeated&&e.chapterId===ch);if(encounter){beginEncounter(encounter);return;}const activeRecord=state.questStates[state.activeQuestKey],resumeKey=activeRecord&&questById[activeRecord.questId]?.chapterId===ch&&!activeRecord.completed?state.activeQuestKey:chapterResumeKey(state,ch),qs=state.questStates[resumeKey],q=qs&&questById[qs.questId];if(q&&!qs.completed){resumeFromChapter(resumeKey);return;}if(bossAvailable(state,ch)&&!state.bossStates[ch]?.completed){ui.bossId=ch;nav('boss');return;}showDialog('洞窟の奥の声',[p('いまは新しい戦いはありません。町の人に依頼を聞くか、終えた用事を報告しよう。')],[btn('洞窟に戻る',()=>modal.close(),'primary')]);}
function beginEncounter(encounter){worldControls?.stop();if(act({type:'RPG_BATTLE_START',encounterId:encounter.id},{view:'combat'})){ui.battleQuestKey=encounter.recordKey;window.scrollTo(0,0);}}
function continueAfterBattle(){const battle=state.rpg?.battle;if(battle?.fieldKind==='desert'&&battle.status==='fled')ui.desertGrace=8;const record=state.questStates[battle?.recordKey??ui.battleQuestKey??state.activeQuestKey],q=record&&questById[record.questId];if(battle?.kind!=='field'&&battle?.status!=='fled'&&q&&!record.completed&&!entryEncounter()){openQuestPhone(q);return;}ui.view='world';render();window.scrollTo(0,0);}
function renderCombatView(main){
 const battle=state.rpg?.battle;
 if(battle?.status==='active'&&battle.turn===1&&ui.acknowledgedBattleId!==battle.id){
  encounterIntro=mountEncounterIntro({document,state,onStart:()=>{
   if(ui.view!=='combat'||state.rpg?.battle?.id!==battle.id||state.rpg.battle.status!=='active')return;
   ui.acknowledgedBattleId=battle.id;ui.combatReadyAt=Date.now()+350;render();window.scrollTo(0,0);
  }});
  main.append(encounterIntro.element);return;
 }
 const root=renderRpgBattle({document,state,onAction:(action,battleId,turn)=>{
  if(battleInputBlocked()||modal.open)return;
  const beforeState=state;ui.battleAnimating=true;
  if(!act({type:'RPG_BATTLE_ACTION',action,battleId,turn},{render:false})){ui.battleAnimating=false;return;}
  const afterState=state;clearTimeout(combatArmTimer);combatArmTimer=null;
  const menu=document.querySelector('#adventure-menu-toggle');if(menu)menu.disabled=true;
  try{battleAnimation=mountBattleTurn({document,root,beforeState,afterState,action,reducedMotion:state.settings.reducedMotion||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,onComplete:()=>{
   if(!ui.battleAnimating||ui.view!=='combat'||state!==afterState)return;
   battleAnimation=null;ui.battleAnimating=false;ui.combatReadyAt=Date.now()+180;render();
  }});}catch{battleAnimation?.destroy();battleAnimation=null;ui.battleAnimating=false;ui.combatReadyAt=Date.now()+180;render();}
 },onContinue:()=>{if(!battleInputBlocked())continueAfterBattle();},onTown:()=>{if(battleInputBlocked())return;if(state.rpg?.battle?.kind==='field'&&state.rpg.battle.status==='lost'){wakeAtChurch();return;}travelArea('town:'+state.currentChapter);act({type:'RPG_REST'});}});
 const resumeQuest=escapedPracticeQuest();if(resumeQuest)(root.querySelector?.('.rpg-battle-result')??root).append(btn('スマホ練習へ戻る',()=>{if(!battleInputBlocked()&&escapedPracticeQuest()?.id===resumeQuest.id)openQuestPhone(resumeQuest);},'primary wide'));
 main.append(root);
 const remaining=(ui.combatReadyAt??0)-Date.now();
 if(battle&&remaining>0){
  const buttons=[...root.querySelectorAll('button')].map(button=>[button,button.disabled]);
  for(const[button]of buttons)button.disabled=true;
  combatArmTimer=setTimeout(()=>{combatArmTimer=null;if(ui.view!=='combat'||state.rpg?.battle?.id!==battle.id)return;for(const[button,disabled]of buttons)if(button.isConnected)button.disabled=disabled;},remaining);
 }
}
function battleInputBlocked(){return ui.battleAnimating||Date.now()<(ui.combatReadyAt??0);}
function escapedPracticeQuest(){const battle=state.rpg?.battle,record=state.questStates?.[battle?.recordKey];if(battle?.kind==='field'||battle?.status!=='fled'||battle.recordKey!==state.activeQuestKey||!record||record.completed||state.rpg.location.mapId!==`cave:${battle.chapterId}`)return null;const encounters=getAvailableEncounters(state),current=encounters.find(e=>e.id===battle.encounterId);return current?.checkpoint>0&&encounters.some(e=>e.recordKey===battle.recordKey&&e.checkpoint===0&&e.defeated)?questById[record.questId]??null:null;}
function maybeFieldEncounter(){const pos=expeditionPosition();if(pos.mapId!=='world')return false;const desert=isDesert(pos);if((ui.desertGrace??0)>0){ui.desertGrace--;return false;}if(desert){ui.desertSteps=(ui.desertSteps??0)+1;if(ui.desertSteps===1)toast('砂漠の奥から、とてつもない気配がする……');if(ui.desertSteps<2)return false;ui.desertSteps=0;return startFieldBattle('desert');}ui.desertSteps=0;ui.roadSteps=(ui.roadSteps??0)+1;const enc=getFieldEncounter('road',state.currentChapter),threshold=state.rpg.attempts[enc.id]?20:4;if(ui.roadSteps<threshold)return false;ui.roadSteps=0;return startFieldBattle('road');}
function startFieldBattle(kind){worldControls?.stop();if(act({type:'RPG_FIELD_START',kind,chapterId:state.currentChapter},{view:'combat'})){ui.battleQuestKey=null;window.scrollTo(0,0);return true;}return false;}
function openShop(){if(!ensureStarted())return;ui.room=null;if(act({type:'RPG_TRAVEL',mapId:'shop:'+state.currentChapter},{view:'shop'}))window.scrollTo(0,0);}
function leaveShop(){const shop=getTownTravelFeatures(state.currentChapter).find(f=>f.type==='shop');if(!act({type:'RPG_TRAVEL',mapId:'town:'+state.currentChapter},{render:false,worldPosition:{x:shop.x,y:shop.y+1,direction:0,walkFrame:0}}))return;ui.room=null;ui.view='world';ui.expeditionPosition=null;render();window.scrollTo(0,0);}
function renderShopView(main){main.append(renderRpgShop({document,state,onBuy:gearId=>act({type:'RPG_BUY',gearId}),onEquip:gearId=>act({type:'RPG_EQUIP',gearId}),onLeave:leaveShop}));}
function expeditionInstruction(){const pos=expeditionPosition();if(isDesert(pos))return '危険な砂漠！ とても強い気配。戦うなら覚悟を、にげるも選べます。';const route=walkGuide();if(route)return route.text;const map=getRpgMap(pos.mapId),record=state.questStates[state.activeQuestKey],q=questById[record?.questId];if(pos.mapId.startsWith('cave:'))return record?.completed?'結果を村人へ届けよう。下の出口から外へ。':entryEncounter()?'洞窟の奥にある「門番」の札まで歩こう。近づいたら「話す」を押そう。':'用事のつづきは「くわしく」から。下の出口で外へ。';if(!q)return '好きな町の入口へ歩こう。近くで「話す」。';const returning=record.completed,f=map.features.find(x=>x.targetMapId===(returning?'town:':'cave:')+q.chapterId);if(!f)return '好きな町へ歩こう。';const step=getWorldWalkStep(pos,f.targetMapId),destination=(returning?'報告へ：':'')+f.label;
 if(step)return destination+'へ。次は「'+step.arrow+' '+step.label+'」に1歩。';
 return destination+'の入口の近くで「話す」を押そう。';
}
function renderExpeditionMap(canvas,position){
 const gateChapter=position.mapId.startsWith('cave:')?entryEncounter()?.chapterId:undefined;
 return renderRpgMap(canvas,visualState(),position,gateChapter,!ui.guideOff);
}
function renderExpedition(main){const pos=expeditionPosition(),map=getRpgMap(pos.mapId);main.append(explorationObjective(expeditionInstruction()));const canvas=h('canvas',{width:400,height:288,class:'world-canvas expedition-canvas',role:'img','aria-label':map?.title??'世界地図',onClick:e=>{const r=canvas.getBoundingClientRect(),current=expeditionPosition(),camera=renderExpeditionMap(canvas,current),x=camera.x+(e.clientX-r.left)*25/r.width,y=camera.y+(e.clientY-r.top)*18/r.height,feature=map.features.find(f=>Math.abs(f.x+.5-x)<1.3&&Math.abs(f.y+.5-y)<1.3);if(feature){if(Math.abs(feature.x-current.x)+Math.abs(feature.y-current.y)<=3)interactFeature(feature);else toast((feature.label??feature.title??'入口')+'へ十字キーで近づこう。');}}});renderExpeditionMap(canvas,pos);main.append(h('section',{class:'card world-card expedition-card expedition-map exploration-stage'},h('div',{class:'world-view'},canvas),controlPanel(),trailTools(),p('入口や魔物の近くで「話す」。','world-position-status')));}


function automaticEncounter(){const log=state.rpg?.eventLog??[],escaped=new Set(log.filter(e=>e.kind==='battle-action'&&e.status==='fled').map(e=>e.battleId)),deferred=new Set(log.filter(e=>e.kind==='battle-start'&&escaped.has(e.battleId)).map(e=>e.encounterId));return getAvailableEncounters(state).find(e=>e.recordKey===state.activeQuestKey&&!state.questStates[e.recordKey]?.completed&&e.checkpoint>0&&e.available&&!e.defeated&&!deferred.has(e.id));}

function gearName(id){return equipmentById[id]?.name??getRpgView(state).shop.find(g=>g.id===id)?.name??'なし';}
