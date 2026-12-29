import {getRpgView,getBattleStats} from './rpg.js';
import {equipmentById} from './content.js';
import {makeBattleStage,makeBattleActionIcon} from './battle-art.js';
import {drawWalkingCharacter} from './character-art.js';

const format=value=>Number.isFinite(value)?value.toLocaleString('ja-JP'):String(value??'');
const actionCopy={attack:'装備した武器で攻撃。相手も反撃します。',guard:'このターンに受けるダメージを小さくします。',skill:'この戦いで1回だけ、強い攻撃を出します。',flee:'敵から離れます。用事の記録は残ります。'};
const slotName=slot=>slot==='weapon'?'武器':slot==='armor'?'防具':'冒険の装備';
const itemName=id=>equipmentById[id]?.name??id??'なし';

// Begin tracking before walking starts, so an encounter can wait for the finger
// or key that caused it to be released. This is display-only, outside the save.
const encounterInputs=new WeakMap();
const inputKey=event=>event.code||event.key;
function acquireEncounterInputs(doc){
 let tracker=encounterInputs.get(doc);
 if(!tracker){
  const host=doc.defaultView??globalThis,listeners=[];
  tracker={pointers:new Set(),keys:new Set(),subscribers:new Set(),users:0};
  const notify=event=>{for(const subscriber of [...tracker.subscribers])subscriber(event);};
  const listen=(target,type,fn)=>{target?.addEventListener(type,fn,true);listeners.push(()=>target?.removeEventListener(type,fn,true));};
  listen(doc,'pointerdown',event=>{tracker.pointers.add(event.pointerId??1);notify(event);});
  for(const type of ['pointerup','pointercancel'])listen(host,type,event=>{tracker.pointers.delete(event.pointerId??1);notify(event);});
  listen(doc,'keydown',event=>{tracker.keys.add(inputKey(event));notify(event);});
  listen(host,'keyup',event=>{tracker.keys.delete(inputKey(event));notify(event);});
  const release=event=>{tracker.pointers.clear();tracker.keys.clear();notify(event);};
  listen(host,'blur',release);
  listen(doc,'visibilitychange',event=>{if(doc.hidden)release(event);else notify(event);});
  tracker.remove=()=>{for(const remove of listeners)remove();encounterInputs.delete(doc);};
  encounterInputs.set(doc,tracker);
 }
 tracker.users++;
 let released=false;
 return {tracker,release(){if(released)return;released=true;if(--tracker.users===0)tracker.remove();}};
}

export function trackEncounterInputs(document){
 const tracking=acquireEncounterInputs(document);
 return ()=>tracking.release();
}

export function mountEncounterIntro({document:doc,state,onStart,minimumDisplayMs=600}){
 const {node,info}=elements(doc),view=getRpgView(state),battle=view.battle;
 const host=doc.defaultView??globalThis,tracking=acquireEncounterInputs(doc),inputs=tracking.tracker;
 const root=node('section','','rpg-ui rpg-encounter-intro');root.setAttribute('aria-label','魔物との遭遇');
 const title=node('h2','敵が現れた！'),message=node('p','画面を確かめてから戦闘をはじめよう。','rpg-instruction');
 const status=node('p','移動の指やキーをはなして、ひと呼吸おこう。','rpg-small rpg-encounter-ready');status.setAttribute('role','status');
 const start=node('button','戦闘をはじめる','rpg-button is-primary rpg-encounter-start');start.type='button';start.disabled=true;
 root.append(title);
 if(battle){
  root.append(node('h3',battle.enemy.name),makeBattleStage(doc,battle),info('あなたのHP',`${format(battle.playerHP)} / ${format(view.maxHp)}`),message);
  if(battle.fieldKind==='desert')root.append(node('p','とても強い魔物です。戦闘では「にげる」で必ず逃げられます。倒れても教会で回復し、用事と装備は残ります。','rpg-encounter-warning'));
 }else message.textContent='いま、戦いはありません。';
 root.append(status,start);
 const listeners=[];
 let destroyed=false,started=false,elapsed=false,ready=false,timer=null,pointerTicket=null,keyTicket=null,ignoreAssistiveUntil=0;
 const now=()=>host.performance?.now?.()??Date.now();
 const usable=()=>!destroyed&&!started&&root.isConnected&&!doc.hidden&&battle?.status==='active';
 const listen=(target,type,fn)=>{target.addEventListener(type,fn);listeners.push(()=>target.removeEventListener(type,fn));};
 function refresh(){
  if(!usable()||ready||!elapsed||inputs.pointers.size||inputs.keys.size)return;
  ready=true;start.disabled=false;status.textContent='準備ができたら、下のボタンを押そう。';
 }
 function inputChanged(event){
  if(destroyed)return;
  if(event.type==='pointerup'||event.type==='pointercancel'){
   if(pointerTicket?.id===(event.pointerId??1))pointerTicket.released=event.type==='pointerup';
  }else if(event.type==='keyup'){
   // A space/Enter held before the encounter must not activate its new button.
   if(!keyTicket||keyTicket.key!==inputKey(event))ignoreAssistiveUntil=now()+250;
  }else if(event.type==='blur'||(event.type==='visibilitychange'&&doc.hidden)){
   pointerTicket=null;keyTicket=null;ignoreAssistiveUntil=now()+250;
  }
  refresh();
 }
 inputs.subscribers.add(inputChanged);
 listen(start,'pointerdown',event=>{
  pointerTicket=null;
  if(usable()&&ready&&!start.disabled&&(event.button===undefined||event.button===0))pointerTicket={id:event.pointerId??1,released:false};
 });
 listen(start,'keydown',event=>{
  if(!['Enter',' ','Spacebar'].includes(event.key))return;
  if(!usable()||!ready||event.repeat){event.preventDefault();keyTicket=null;return;}
  keyTicket={key:inputKey(event)};
 });
 listen(start,'click',event=>{
  if(!usable()||!ready||start.disabled||inputs.pointers.size){event.preventDefault();return;}
  if(Number(event.detail)>0){
   // Only a new press on this button, after the encounter became ready, counts.
   if(!pointerTicket?.released){event.preventDefault();return;}
  }else if(!keyTicket&&(inputs.pointers.size||inputs.keys.size||now()<ignoreAssistiveUntil)){
   event.preventDefault();return;
  }
  started=true;start.disabled=true;destroy();onStart?.();
 });
 const duration=Number.isFinite(minimumDisplayMs)?Math.max(600,minimumDisplayMs):600;
 timer=host.setTimeout(()=>{timer=null;elapsed=true;refresh();},duration);
 function destroy(){
  if(destroyed)return;destroyed=true;start.disabled=true;
  if(timer!==null){host.clearTimeout(timer);timer=null;}
  inputs.subscribers.delete(inputChanged);tracking.release();
  for(const remove of listeners)remove();
 }
 return {element:root,destroy};
}

function elements(doc){
 const node=(tag,text='',className='')=>{const n=doc.createElement(tag);if(text!==''&&text!==undefined&&text!==null)n.textContent=String(text);if(className)n.className=className;return n;};
 const button=(label,fn,{primary=false,disabled=false}={})=>{const n=node('button',label,`rpg-button${primary?' is-primary':''}`);n.type='button';n.disabled=disabled;n.addEventListener('click',()=>{if(!n.disabled)fn?.();});return n;};
 const info=(label,value)=>{const row=node('div','','rpg-stat');row.append(node('span',label),node('strong',format(value)));return row;};
 const currency=coins=>{const n=node('p','','rpg-coins');n.append(node('span','所持している冒険コイン'),node('strong',`${format(coins)} 枚`));return n;};
 const note=()=>node('p','冒険コインは、この世界の買物だけに使います。教材の円・ポイント・暗号資産とは別です。','rpg-small');
 const stats=view=>{const n=node('dl','','rpg-stats');for(const[label,value]of [['最大HP',view.stats.maxHp],['攻撃',view.stats.attack],['防御',view.stats.defense],['強打の追加の力',view.stats.skill]])n.append(node('dt',label),node('dd',format(value)));return n;};
 return {node,button,info,currency,note,stats};
}

function pixelPicture(doc,kind,item={},avatar=0){
 const canvas=doc.createElement('canvas');canvas.width=kind==='shop'?256:64;canvas.height=kind==='shop'?96:64;canvas.className=`rpg-pixel rpg-pixel-${kind}`;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',kind==='shop'?'ドット絵の武器・防具店':kind==='hero'?'いまの装備を身につけた旅人':`${item.name??'装備'}のドット絵`);
 const c=canvas.getContext('2d');if(!c)return canvas;c.imageSmoothingEnabled=false;
 const r=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
 if(kind==='shop'){
  r(0,0,256,96,'#413c37');r(7,6,242,70,'#aa8660');for(let x=10;x<245;x+=18){r(x,8,1,66,'#c3a170');r(x,40,16,2,'#76573e');}r(0,76,256,20,'#635044');for(let x=3;x<256;x+=24)r(x,78,21,1,'#94765b');r(8,56,240,9,'#634536');r(8,65,240,12,'#b08459');r(60,18,4,26,'#d5dec7');r(53,40,18,4,'#dab46c');r(60,44,4,8,'#6a4b39');r(177,20,26,29,'#78999a');r(181,23,18,18,'#d0bf8d');r(187,27,6,18,'#ac8651');r(119,21,23,9,'#41383a');r(116,30,29,20,'#ebbd98');r(122,36,3,3,'#3b3a3a');r(137,36,3,3,'#3b3a3a');r(111,50,39,13,'#698d77');r(126,50,7,13,'#f0d49c');
 }else if(kind==='hero'){
  r(0,0,64,64,'#e4dcc1');
  const equipment={weapon:item.weaponId,armor:item.armorId};
  for(const id of item.itemIds??[]){
   const slot=equipmentById[id]?.slot;
   if(slot==='head'||slot==='shield')equipment[slot]=id;
  }
  c.save();c.scale(2,2);
  drawWalkingCharacter(c,7,4,'hero',0,0,equipment,avatar);
  c.restore();
 }else if(item.slot==='weapon'||item.slot==='weapon-relic'){
  r(0,0,64,64,'#f0e8ce');r(32,8,6,31,item.id?.includes('iron')?'#c6d4d0':'#c89668');r(34,3,2,7,'#e6e5bd');r(23,38,24,5,'#b79551');r(32,43,6,14,'#6c4c39');r(30,57,10,4,'#b79551');
 }else{
  r(0,0,64,64,'#f0e8ce');r(17,13,31,12,'#a5baa9');r(10,24,13,15,'#6e8b82');r(42,24,13,15,'#6e8b82');r(20,24,25,32,item.id?.includes('mail')?'#8c9f9b':'#8da77a');r(28,12,10,9,'#f0e8ce');r(23,29,18,3,'#cfbc87');r(23,40,18,3,'#cfbc87');
 }
 return canvas;
}

// Read the effective totals from the battle engine on a temporary loadout.
// Exchanging a sword replaces the existing weapon, including a reward item.
function replacementText(state,gear,stats){
 const r=state.rpg;
 const after=getBattleStats({...state,rpg:{...r,ownedGear:[...r.ownedGear,gear.id],equipped:{...r.equipped,[gear.slot]:gear.id}}});
 const changes=[];
 for(const [key,name] of [['attack','攻撃'],['defense','防御'],['skill','強打の追加の力'],['maxHp','最大HP']]){
  if(stats[key]!==after[key]||gear[key])changes.push(`今の${name}${format(stats[key])} → 装備後${format(after[key])}`);
 }
 return changes.join(' ／ ');
}

function reveal(element){
 element?.focus?.({preventScroll:true});
 element?.scrollIntoView?.({behavior:'instant',block:'center',inline:'nearest'});
}

function gearCard({doc,ui,gear,view,onEquip,shop=false,onConfirm}){
 const {node,button}=ui,card=node('article','','rpg-gear-card');card.setAttribute('aria-label',gear.name);card.setAttribute('data-gear-id',gear.id);card.tabIndex=-1;card.append(pixelPicture(doc,'gear',gear));
 const copy=node('div','','rpg-gear-copy');copy.append(node('h3',gear.name),node('p',slotName(gear.slot),'rpg-small'));
 const effects=[];if(gear.attack)effects.push(`攻撃 +${format(gear.attack)}`);if(gear.defense)effects.push(`防御 +${format(gear.defense)}`);copy.append(node('p',effects.join(' ／ '),'rpg-gear-effect'));if(gear.description)copy.append(node('p',gear.description,'rpg-small'));card.append(copy);
 const commands=node('div','','rpg-gear-commands');
 if(gear.owned){
  const power=gear.slot==='weapon'?'攻撃 '+format(view.stats.attack):'防御 '+format(view.stats.defense);
  commands.append(node('p',gear.equipped?'装備中　'+power:'購入済み・まだ装備していません','rpg-owned'),button(gear.equipped?'装備中':'この装備を身につける',()=>onEquip?.(gear.id),{primary:!gear.equipped,disabled:gear.equipped||view.battle?.status==='active'}));
 }else if(shop){
  const buy=button(gear.canBuy?'この品を買う':'冒険コインが足りません',()=>onConfirm(card,gear,commands,buy),{primary:gear.canBuy,disabled:!gear.canBuy});
  commands.append(node('p',`${format(gear.price)} 冒険コイン`,'rpg-price'),buy);
 }
 card.append(commands);return card;
}

export function renderRpgBattle({document:doc,state,onAction,onContinue,onTown}){
 const ui=elements(doc),{node,button,info,currency,note}=ui,view=getRpgView(state),battle=view.battle,root=node('section','','rpg-ui rpg-battle');root.setAttribute('aria-label','旅の魔物との戦い');
 if(!battle){root.append(node('h2','いま、戦いはありません'),node('p','洞窟で会う魔物を選ぶと、戦いが始まります。'),button('町へ戻る',onTown,{primary:true}));return root;}
 const active=battle.status==='active',title={active:`${battle.enemy.name}が道をふさいだ！`,won:'敵を退けた！',lost:battle.kind==='field'?'強い一撃に倒れた……':'村で一休みしよう',fled:'いったん敵から離れた'}[battle.status];
 const instruction=node('p',active?(battle.fieldKind==='desert'?'とても勝てそうにない！「にげる」なら必ず逃げられる。':'敵の予告を見て、行動を一つ選ぼう。'):battle.status==='won'?'用事の続きを進めよう。':'用事の記録と、持っている道具は残っています。','rpg-instruction');instruction.setAttribute('data-battle-message','');instruction.setAttribute('role','status');instruction.setAttribute('aria-atomic','true');root.append(node('h2',title),instruction);
 const arena=node('div','','rpg-arena');
 arena.append(makeBattleStage(doc,battle));
 const foe=node('div','','rpg-combatant'),enemyInfo=info('敵のHP',`${format(battle.enemyHP)} / ${format(battle.enemy.maxHp)}`);enemyInfo.children[1].setAttribute('data-battle-enemy-hp-text','');foe.append(node('strong',battle.enemy.name),enemyInfo);const enemyHp=node('progress');enemyHp.max=battle.enemy.maxHp;enemyHp.value=battle.enemyHP;enemyHp.setAttribute('aria-label',`${battle.enemy.name}のHP`);enemyHp.setAttribute('data-battle-enemy-hp','');foe.append(enemyHp);arena.append(foe);root.append(arena);
 const hero=node('div','','rpg-player-status');hero.setAttribute('data-battle-hero','');const heroHeading=node('div','','rpg-hero-heading'),heroInfo=info(battle.kind==='field'&&battle.status==='lost'?'教会で回復したHP':'あなたのHP',`${format(battle.playerHP)} / ${format(view.maxHp)}`);heroInfo.children[1].setAttribute('data-battle-hero-hp-text','');heroHeading.append(pixelPicture(doc,'hero',view.stats,state.avatar),heroInfo);hero.append(heroHeading);const hp=node('progress');hp.max=view.maxHp;hp.value=battle.playerHP;hp.setAttribute('aria-label','あなたのHP');hp.setAttribute('data-battle-hero-hp','');hero.append(hp,node('p',`この戦いの装備込みの攻撃 ${format(battle.stats.attack)} ／ 防御 ${format(battle.stats.defense)}`,'rpg-small'));root.append(hero);
 if(active){
  const intent=node('div','','rpg-enemy-intent');intent.setAttribute('role','status');intent.setAttribute('data-battle-intent','');intent.append(node('strong',`敵の予告・ターン ${format(battle.turn)}`),node('p',battle.enemyIntent?.label??'敵の動きを見てみよう。'));root.append(intent);
  const actions=node('div','','rpg-battle-actions');actions.setAttribute('data-battle-actions','');for(const action of battle.actions){const b=button(action.label,()=>onAction?.(action.id,battle.id,battle.turn),{primary:action.id==='attack',disabled:!action.enabled});b.setAttribute('data-rpg-action',action.id);b.append(makeBattleActionIcon(doc,action.id),node('small',action.id==='skill'&&battle.skillUsed?'この戦いでは使用済み':actionCopy[action.id]??''));actions.append(b);}root.append(actions);
 }else{
  const result=node('div','','rpg-battle-result');result.setAttribute('role','status');result.append(node('p',battle.status==='won'?(battle.firstVictory?`初勝利の冒険コイン ${format(battle.coins)}枚を受け取りました。`:'再戦にも勝利。冒険コインは初勝利のときだけ受け取ります。'):battle.status==='fled'?'敵は倒していないので、勝利コインは増えません。':'冒険コインや用事の続きは、そのまま残っています。'));result.append(currency(view.coins));
  if(battle.status==='won')result.append(button(battle.kind==='field'?'道を進む':state.questStates[battle.recordKey]?.completed?'道へ戻る':'用事の続きを進める',onContinue,{primary:true}),button('町の宿へ戻る',onTown));else if(battle.status==='fled')result.append(button('道へ戻る',onContinue,{primary:true}),button('町の宿へ戻る',onTown));else result.append(button(battle.kind==='field'?'教会で目を覚ます':'町の宿へ戻る',onTown,{primary:true}));root.append(result);
 }
 const recent=node('section','','rpg-turn-log');recent.setAttribute('aria-label','直前の行動');recent.append(node('h3','直前の行動'));for(const line of battle.log.slice(-2))recent.append(node('p',line));const log=node('details');log.append(node('summary','この戦いの記録を見る'));for(const line of battle.log)log.append(node('p',line));recent.append(log);root.append(recent,note(),node('p','装備を強くしても、スマホの大切な確認は一つずつ行います。','rpg-small'));return root;
}

export function renderRpgShop({document:doc,state,onBuy,onEquip,onLeave}){
 const ui=elements(doc),{node,button,currency,note,stats}=ui,view=getRpgView(state),root=node('section','','rpg-ui rpg-shop');root.setAttribute('aria-label','武器・防具店');root.append(node('h2','こだま武具店'),button('店の外へ',onLeave),pixelPicture(doc,'shop'),node('p','店主「どの装備を見る？ 値段と強さを見比べておくれ。」','rpg-instruction'),currency(view.coins),note());
 const total=node('details','','rpg-equipment-total');total.append(node('summary','いまの装備込みの強さを見る'),stats(view));root.append(total);
 let pending=null;
 const findCard=id=>doc.querySelector?.(`.rpg-shop [data-gear-id="${id}"]`);
 const confirm=(card,gear,commands,opener)=>{
  pending?.cancel(false);
  const box=node('section','','rpg-purchase-confirm');
  box.setAttribute('aria-label',`${gear.name}の購入確認`);box.tabIndex=-1;
  function cancel(restore=true){
   if(pending?.box!==box)return;
   box.remove();commands.hidden=false;pending=null;
   if(restore)reveal(opener);
  }
  const commit=button('この内容で買う',()=>{
   if(pending?.box!==box)return;
   commit.disabled=true;
   if(onBuy?.(gear.id)===false){commit.disabled=false;return;}
   reveal(findCard(gear.id));
  },{primary:true});
  const actions=node('div','','rpg-purchase-actions');
  actions.append(commit,button('買わずに戻る',cancel));
  box.append(node('h4',`${gear.name}を買いますか？`),
   node('p',`価格　${format(gear.price)} 冒険コイン`),
   node('p',`いま持っている冒険コイン：${format(view.coins)} 枚`,'rpg-small'),
   node('strong',`買ったあとの残り　${format(view.coins-gear.price)} 枚`),
   node('strong',replacementText(state,gear,view.stats),'rpg-power-change'),
   node('p','買ったあとに「この装備を身につける」を押すと、強さが変わるよ。','rpg-small'),actions);
  box.addEventListener('keydown',event=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel();}
  });
  commands.hidden=true;card.append(box);pending={box,cancel};reveal(box);
 };
 const equip=id=>{if(onEquip?.(id)!==false)reveal(findCard(id));};
 const shelf=node('div','','rpg-gear-list');for(const gear of view.shop)shelf.append(gearCard({doc,ui,gear,view,onEquip:equip,shop:true,onConfirm:confirm}));root.append(shelf,node('p','武器は攻撃、防具は守りを強くします。装備してから旅へ出よう。','rpg-small'),node('p','装備が強くても、大切な確認工程は飛ばしません。','rpg-small'),button('店を出て町へ戻る',onLeave));return root;
}

export function renderRpgEquipment({document:doc,state,onEquip,onMemo}){
 const ui=elements(doc),{node,button,stats}=ui,view=getRpgView(state),root=node('section','','rpg-ui rpg-equipment');root.setAttribute('aria-label','旅の戦闘装備');root.append(node('h2','旅の装備'),node('p','身につけたい装備を一つ選ぼう。','rpg-instruction'));
 const current=node('section','','rpg-equipped-summary');current.append(pixelPicture(doc,'hero',view.stats,state.avatar),stats(view));const weapon=view.shop.find(gear=>gear.id===view.stats.weaponId),armor=view.shop.find(gear=>gear.id===view.stats.armorId);current.append(node('p',`武器：${weapon?.name??itemName(view.stats.weaponId)}`),node('p',`旅服・よろい：${armor?.name??'まだ身につけていません'}`));root.append(current);
 const list=node('div','','rpg-gear-list');for(const gear of view.shop.filter(gear=>gear.owned))list.append(gearCard({doc,ui,gear,view,onEquip}));
 for(const id of state.inventory??[]){
  const equipment=equipmentById[id];if(!equipment)continue;
  const equipped=view.stats.itemIds.includes(id),card=node('article','','rpg-gear-card');
  card.append(pixelPicture(doc,'gear',{...equipment,slot:equipment.slot==='weapon'?'weapon-relic':equipment.slot}));
  const copy=node('div','','rpg-gear-copy');
  copy.append(node('h3',equipment.name),node('p',equipment.description??equipment.effect??'冒険で受け取った装備です。','rpg-small'),node('p',equipped?'装備中・上の強さに反映しています':'所持しています','rpg-owned'));
  const commands=node('div','','rpg-gear-commands');
  commands.append(button(equipped?'装備中':'この装備を身につける',()=>onEquip?.(id),{primary:!equipped,disabled:equipped||view.battle?.status==='active'}));
  if(id==='tide-compass'&&onMemo)commands.append(button('注文前・建玉・決済後を見比べる',()=>onMemo(id)));
  if(id==='insight-loupe'&&onMemo)commands.append(button('ルーペで案件や交換先を比べる',()=>onMemo(id)));
  card.append(copy,commands);list.append(card);
 }
 root.append(list,node('p','買っただけでは強さは変わりません。身につけた装備の効果が、上の合計に反映されます。','rpg-small'),node('p','装備は旅の戦闘を助けます。スマホの確認や章の試練は、自分で一つずつ進めます。','rpg-small'));return root;
}
