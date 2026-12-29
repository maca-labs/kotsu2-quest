import {shopStep} from './shop-practice.js';
import {getTavern} from './rooms.js';
import * as help from './help.js';
import {getAdventure,getChapterChanges,questBrief,getTavernAdvice,getAdventureChronicle,recoveryReaction} from './adventure.js';
import {drawCharacterPortrait} from './character-art.js';
import {drawEncounter,drawTavern,tavernSeats} from './world.js';
import {stepById,questById,quests} from './content.js';
import {getStoryGuide} from './story-guide.js';
import {renderSpeakerIdentity} from './place-presentation.js';

const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
const paragraph=text=>el('p','',text);
const button=(text,fn,cls='')=>{const n=el('button',cls,text);n.type='button';n.addEventListener('click',fn);return n;};
const heading=text=>el('h3','',text);
function person(name){const c=el('canvas','portrait');c.setAttribute('aria-hidden','true');drawCharacterPortrait(c,name);return c;}
function currentContext(state){const matches=record=>questById[record?.questId]?.chapterId===state.currentChapter;const active=state.questStates[state.activeQuestKey];const inChapter=Object.values(state.questStates).filter(matches);const record=matches(active)&&!active.completed?active:inChapter.find(r=>!r.completed);const q=record?questById[record.questId]:questById[getStoryGuide(state).questId]??questById[inChapter.at(-1)?.questId]??quests.find(q=>q.chapterId===state.currentChapter&&!q.extra);return {q,step:q&&record&&!record.completed?shopStep(stepById[q.stepIds[record.index]]):null};}

function recentAdventure(state){
 for(let i=state.journal.length-1;i>=0;i--){
  const c=state.journal[i].command;
  if(c.type!=='STEP')continue;
  const step=stepById[c.id],q=questById[step?.questId];
  if(!q)continue;
  const record=state.questStates[c.recordKey??q.id]??Object.values(state.questStates).findLast(r=>r.questId===q.id);
  const next=shopStep(stepById[q.stepIds[record?.index]]);
  const detail=step.result??step.label??step.instruction;
  return `直前の用事は「${q.title}」。${detail}${next?'　次は'+next.instruction:'　最後まで確かめたね。'}`;
 }
 return 'まだ旅を始めたばかりだね。ここでは何度でも質問できるよ。';
}
function remembered(state){
 return Object.entries(state.phoneState.formDrafts).filter(([key,val])=>key.startsWith('retry:')&&typeof val?.message==='string')
 .map(([,item])=>paragraph((questById[item.id]?.title??'章の試練')+'　'+(stepById[item.step]?.label??'')+'　'+item.message));
}
// These menus only display existing records. They never dispatch a game command.
export function openHelp({state,quest,step,modal,mode='what'}){
 const topics=help.getHelpTopics(step??undefined,quest??undefined);let speaker=null;
 function show(title,children,actions=[]){const titleNode=el('h2','',title);titleNode.id='modal-title';modal.replaceChildren(titleNode,...(speaker?[renderSpeakerIdentity({document,name:speaker.name,role:speaker.role,portrait:person(speaker.name)})]:[]),...children,el('div','help-dialog-actions'));const foot=modal.lastChild;for(const a of actions)foot.append(a);foot.append(button('今の作業へ戻る',()=>modal.close(),'primary'));if(!modal.open)modal.showModal();modal.scrollTop=0;}
 function topicPage(topic){if(!topic)return;const body=[paragraph(topic.short??topic.explanation??''),heading('どうして確かめるの？'),paragraph(topic.why??''),heading('この場面では'),paragraph(topic.how??'')];if(topic.diagram)body.push(el('pre','help-diagram',typeof topic.diagram==='string'?topic.diagram:topic.diagram.map(x=>x.label??String(x)).join(' → ')));if(topic.example){const d=el('details','help-example'),s=el('summary','','具体的な例を見る');d.append(s,paragraph(topic.example));body.push(d);}show(topic.title,body,[button('ほかの説明を聞く',topicList)]);}
 function topicList(){speaker=null;show(mode==='why'?'どうして、この確認をするの？':'知らない言葉を聞いてみよう',[paragraph('入力と進み具合はそのまま。知らない言葉は何度聞いても、減点はありません。'),...topics.map(t=>button(t.title,()=>topicPage(t),'help-topic wide'))],[button('ことばの本を開く',glossary)]);}
 function glossary(){speaker=null;const all=help.getGlossary();const rows=Array.isArray(all)?all:Object.values(all);show('酒場のことばの本',[paragraph('気になる言葉を選ぼう。'),...rows.map(t=>button(t.title??t.term??t.id,()=>topicPage(t),'help-topic wide'))],[button('今の場面の説明へ',topicList)]);}
 function tavern(){speaker=null;const advisors=getTavernAdvice(state,quest,step),room=el('canvas','tavern-room');room.width=320;room.height=160;room.setAttribute('role','img');room.setAttribute('aria-label','酒場に集まる9人の相談相手。下の名前からも話せます。');drawTavern(room,state);room.addEventListener('click',event=>{const r=room.getBoundingClientRect(),x=(event.clientX-r.left)*320/r.width,y=(event.clientY-r.top)*160/r.height;const i=tavernSeats.findIndex(([a,b])=>Math.abs(x-a-8)<18&&Math.abs(y-b-10)<20);if(i>=0){const a=advisors[i];a.id==='elder'?chronicle():advisor(a);}});show(getTavern(state.currentChapter).name,[room,paragraph(recentAdventure(state)),paragraph('仕事帰りの大人たちが、旅の控えを広げている。「今どこで困ってる？」'),...advisors.map(a=>{const row=el('section','tavern-person');row.append(person(a.name),button(`${a.name} · ${a.role}`,()=>a.id==='elder'?chronicle():advisor(a),'tavern-name'));return row;})],[button('知らない言葉を聞く',topicList)]);}
 function advisor(a){speaker={name:a.name,role:a.role};const recalls=(a.recallStepIds??[]).map(id=>stepById[id]).filter(Boolean);const body=[paragraph(a.line??a.text??'いまの作業と、ひとつ前の控えを比べてみよう。'),paragraph('いまの用事：'+(a.currentGoal??quest?.title??'町で話を聞く')),...(a.unseen?[paragraph(a.recallText)]:[])];const actions=[];if(recalls.length||a.hasRecall)actions.push(button(a.recallTitle??'あの場面の控えを見せてもらう',()=>{const cards=recalls.map(s=>{const d=el('section','recall-card');d.append(heading(s.screenTitle??'前に確かめた場面'),paragraph(s.instruction));const evidence=a.evidence?.find(e=>e.stepId===s.id);if(evidence)d.append(paragraph(evidence.text));return d;});show(a.recallTitle??'前の場面の控え',[paragraph(a.recallText??'これは、すでに確かめた場面の控えです。残高と進み具合はそのまま。'),...cards],[button('もう少し相談する',()=>advisor(a)),button('酒場の人を選ぶ',tavern)]);},'gold'));const topic=help.explainTerm(a.topicId)??topics.find(t=>t.id===a.topicId)??topics[0];if(topic)actions.push(button('説明を聞く',()=>topicPage(topic)));actions.push(button('酒場の人を選ぶ',tavern));show(`${a.name}に聞く`,body,actions);}
 function revisit(missed){
  const rows=missed?remembered(state):getAdventureChronicle(state).filter(r=>r.completed&&questById[r.questId]?.reviewVariant&&!state.reviewStates[r.questId]?.completed)
    .map(r=>button(r.title+' を読み返す',()=>caseRecord(r),'help-topic wide'));
  show(missed?'前に間違えた場所':'まだ自分で試していないこと',[paragraph(missed?'依頼ごとに、直すときの最後の助言を残したよ。':'最初の練習が終わった用事だよ。読み返したら、依頼帳の「条件を変えて確認」で挑んでみよう。'),...rows.length?rows:[paragraph('今はここに残っている記録はないよ。')]], [button('長老の記録に戻る',chronicle)]);
 }
 function chronicle(){speaker={name:'長老オリベ',role:'冒険の記録を語る長老'};const records=getAdventureChronicle(state);show('長老オリベの冒険の記録',[paragraph('「こなした仕事は、次の旅の道しるべじゃ。どの案件を読み返そうか？」'),button('前に間違えた場所',()=>revisit(true),'help-topic wide'),button('まだ自分で試していないこと',()=>revisit(false),'help-topic wide'),...(records.length?records.map(r=>button((r.completed?'◆ ':'途中の控え · ')+r.title,()=>caseRecord(r),'help-topic wide')):[paragraph('記録はまだ白紙です。ひとつ操作を終えたら、ここへ書き留められます。')])],[button('直近の案件を村人に相談する',tavern)]);}
 function caseRecord(record){speaker={name:'長老オリベ',role:'冒険の記録を語る長老'};const q=questById[record.questId],entries=record.entries??[];const milestones=record.milestones??[];show(record.title,[paragraph('長老オリベ「大切な区切りと、つまずきやすい所を見よう。ここは、その時点で何を確かめたかの記録じゃ。」'),paragraph(record.statusLabel),...(q?.optionalCourse?[paragraph('この巻は独立した寄り道の練習です。別条件の確認課題や、未受講の講座はここに混ぜません。')]:[]),...milestones.map(m=>{const box=el('section','recall-card');box.append(el('small','','その時点の記録'),heading(m.title??'確認した結果'),paragraph(m.reaction?.text??m.meaning??m.text??''));return box;}),heading('終えた工程を選んで聞く'),...entries.map((e,i)=>button((i+1)+'. '+(e.instruction??e.title??stepById[e.stepId]?.instruction),()=>stepRecord(e,q,record),'help-topic wide'))],[button('案件の一覧へ',chronicle)]);}
 function stepRecord(entry,q,record){speaker={name:'長老オリベ',role:'冒険の記録を語る長老'};const s=stepById[entry.stepId],topics=help.getHelpTopics(s,q);show(entry.instruction??s.instruction,[paragraph('長老オリベ「'+(entry.meaning??s.instruction)+'」'),heading('この工程で確かめたこと'),paragraph(entry.recordText??s.result??s.instruction),heading('ここでつまずきやすい'),paragraph(entry.pitfall??recoveryReaction(s).text),...topics.slice(0,2).map(t=>{const d=el('section','recall-card');d.append(heading(t.title),paragraph(t.short),paragraph(t.why),paragraph(t.how));return d;})],[button('この案件の工程一覧へ',()=>caseRecord(record)),button('案件の一覧へ',chronicle)]);}
 if(mode==='archive')chronicle();else if(mode==='tavern')tavern();else if(mode==='glossary')glossary();else topicList();
}
export function openCurrentHelp(state,modal,mode='tavern'){const {q,step}=currentContext(state);openHelp({state,quest:q,step,modal,mode});}

export function adventureScene(state,quest,step,onHelp){
 const a=getAdventure(state,quest,step),brief=questBrief(quest),root=el('section','adventure-scene');root.setAttribute('aria-label','作業に反応する冒険の場面');
 const top=el('div','encounter-title');top.append(el('span','scene-tag',quest.optionalCourse?'寄り道のおたすけ戦':'町のおたすけ戦'),el('strong','',a.enemy.name));root.append(top);
 const canvas=el('canvas','encounter-canvas');canvas.width=320;canvas.height=110;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${a.enemy.name}。残りの守り ${a.enemy.hp}/${a.enemy.maxHp}`);drawEncounter(canvas,state,a);root.append(canvas);
 const shields=el('div','enemy-shields');shields.setAttribute('aria-label',`残りの守り ${a.enemy.hp}/${a.enemy.maxHp}`);for(let i=0;i<Math.ceil(a.enemy.maxHp/20);i++)shields.append(el('span',`shield${i<Math.ceil(a.enemy.hp/20)?'':' broken'}`,i<Math.ceil(a.enemy.hp/20)?'◆':'◇'));root.append(shields);
 const bubble=el('div','npc-bubble');const reaction=a.latestReaction;bubble.append(person(reaction?.speaker??brief.client??'町の人'),el('div',''));bubble.lastChild.append(el('strong','',reaction?.speaker??brief.client??'町の人'),paragraph(reaction?.text??brief.incident));bubble.setAttribute('aria-live','polite');root.append(bubble);
 root.append(el('div','scene-goal',`次にすること：${a.nextGoal??brief.goal}`));
 if(quest.optionalCourse)root.append(el('p','course-note','本編と分けた練習です。利益の大きさや倍率で、報酬は変わりません。'));
 if(a.selection){const plan=el('div','course-plan');plan.setAttribute('aria-label','選んだ取引の計画');plan.append(el('strong','',a.selection.side==='short'?'売り方向（ショート）':a.selection.side==='long'?'買い方向（ロング）':'向きはこれから選ぼう'));if(a.selection.leverage)plan.append(el('span','',`倍率 ${a.selection.leverage}倍`));if(a.selection.quantity>0)plan.append(el('span','',`取引数量 ${a.selection.quantity.toLocaleString('ja-JP',{maximumFractionDigits:6})}`));root.append(plan);}
 const tools=el('div','scene-help');tools.append(button('これは何？',()=>onHelp('what')),button('なぜ確認する？',()=>onHelp('why')),button('酒場で聞く',()=>onHelp('tavern'),'gold'));root.append(tools);
 const changes=getChapterChanges(state,quest.chapterId);if(changes.length){const d=el('details','town-changes'),s=el('summary','',`町からの便り ${changes.length}件`);d.append(s,...changes.map(c=>paragraph(`✦ ${c.label}`)));root.append(d);}return root;
}
export function townChanges(state,chapterId){const changes=getChapterChanges(state,chapterId),root=el('section','town-notices');root.append(heading('町からの便り'));if(!changes.length)root.append(paragraph('まだ静かな町。誰かの困りごとを聞いてみよう。'));else for(const c of changes.slice(-5))root.append(paragraph(`✦ ${c.label}`));return root;}
