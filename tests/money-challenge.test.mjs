import test from 'node:test';
import assert from 'node:assert/strict';
import { questById } from '../js/content.js';
import { activeStep, bossAvailable, createState, dispatch, getBossTasks, parseSave, reviewFor, reviewNumber, totalXp } from '../js/engine.js';
import { getExitTrialSlip } from '../js/exit-trial.js';

const act = (s,c) => dispatch(s,c,1_800_000_000_000);
const load = s => parseSave(JSON.stringify(s));
const all = [0,1,2,3,4];
const hold = '送らずに保留する';
const input = (a,fields={}) => fields[a.field] ?? (a.type==='check' ? true : a.value ?? a.choices?.[0].value);

function play(...ids) {
  let s = act(createState(),{type:'START'});
  for (const id of ids) {
    s = act(s,{type:'NPC',chapterId:questById[id].chapterId,index:0});
    s = act(s,{type:'ACCEPT',id,timed:true});
    while (activeStep(s)) {
      const a = activeStep(s);
      s = act(s,{type:'STEP',id:a.id,value:input(a)});
    }
  }
  return s;
}

// The actual actions prepare each ledger. The new questions take answers from
// independent examples below, including the expected number of questions.
function review(before,id,answers,fields={},inspect=()=>{}) {
  const q = questById[id], version = reviewNumber(before,q);
  let s = before, n = 0;
  for (const task of reviewFor(q,version).tasks) for (const a of task.actions) {
    const value = a.decision ? answers[n++] : input(a,fields);
    const cmd = {type:'REVIEW_ACTION',id,taskId:task.id,actionId:a.id,value,challengeVersion:version};
    if (a.decision) {
      assert.throws(()=>act(s,{...cmd,value:undefined}),Error,a.id);
      const wrong = a.choices?.find(o=>o.value!==value)?.value ?? Number(value)+1;
      assert.throws(()=>act(s,{...cmd,value:wrong}),Error,a.id);
      const restored = load(s);
      assert.deepEqual(restored.reviewStates[id],s.reviewStates[id]);
      assert.deepEqual(reviewFor(q,reviewNumber(restored,q)).tasks[s.reviewStates[id].index].actions[s.reviewStates[id].actionIndex].choices,a.choices);
      s = restored;
    }
    const next = act(s,cmd);
    if (a.decision) assert.deepEqual(next.reviewStates[id].snapshot,s.reviewStates[id].snapshot);
    inspect(next.reviewStates[id].snapshot,a,next);
    s = next;
  }
  assert.equal(n,answers.length,id);
  assert.ok(s.reviewStates[id].completed);
  assert.deepEqual(s.financialScenarios,before.financialScenarios);
  assert.deepEqual(s.questStates,before.questStates);
  assert.deepEqual(s.rewardEvents,before.rewardEvents);
  assert.deepEqual(s.equippedItems,before.equippedItems);
  return load(s);
}

test('FI: one answer earns just one matching objective, even with a hint and a replay',()=>{
  let s = play('FI-01','FI-02','FI-03');
  const main = s.financialScenarios, xp = totalXp(s);
  for (const [id,key,answer,wrong,earned] of [
    ['FI-01','remainingJPY',10000,90000,[1]],
    ['FI-02','receivedMCHI',19,20,[1,2]],
    ['FI-03','remainingUSDC',170,180,[1,2,4]]
  ]) {
    const cmd = {type:'REVIEW',id,challengeVersion:1,hintLevel:2,values:{[key]:answer}};
    assert.throws(()=>act(s,{...cmd,values:{[key]:wrong}}));
    s = load(act(s,cmd));
    s = act(s,{...cmd,hintLevel:0});
    assert.equal(s.reviewStates[id].hintLevel,2);
    assert.deepEqual(s.masteryEvidence.funding_basics.transfer,earned);
    s = act(s,{type:'RESTART_REVIEW',id});
    s = load(act(s,{...cmd,challengeVersion:2}));
    assert.deepEqual(s.masteryEvidence.funding_basics.transfer,earned);
  }
  assert.equal(totalXp(s),xp);
  assert.deepEqual(s.financialScenarios,main);
  assert.equal(s.masteryEvidence.crypto_basics,undefined);
});

test('CH5: hold a mismatched address, then separate a 49 USDC receipt from gas and pending funds',()=>{
  let s = play('FI-01','FI-02','FI-03','CR-01','CR-02','CR-03','CR-04');
  s = review(s,'CR-03',[hold],{},(r,a,next)=>{
    if (a.decision) {
      assert.deepEqual([r.wallet,r.eth,r.pending,r.core],[1000,0.001,0,0]);
      assert.deepEqual(next.masteryEvidence.crypto_basics.transfer,[2]);
    }
    if (a.effect==='review:network:send') assert.deepEqual([r.wallet,r.eth,r.pending,r.core,r.fee],[950,0.0009,49,0,1]);
    if (a.effect==='review:network:receive') assert.deepEqual([r.wallet,r.eth,r.pending,r.core,r.fee],[950,0.0009,0,49,1]);
  });
  assert.deepEqual(s.masteryEvidence.crypto_basics.transfer,[2,3]);
  s = review(s,'CR-01',[500]);
  s = review(s,'CR-02',['閉じてゲーム内の窓口で確かめる']);
  s = review(s,'CR-04',['5日後の買い物']);
  assert.deepEqual([...s.masteryEvidence.crypto_basics.transfer].sort(),all);
  const main = s.financialScenarios.journey, xp = totalXp(s);
  const tasks = getBossTasks(s,'CH-5',1);
  assert.equal(tasks.length,5);
  assert.deepEqual(tasks.map(t=>t.actions.filter(a=>a.decision).length),[1,1,1,1,1]);
  for (const [task,id] of [[tasks[1],'CR-02'],[tasks[2],'CR-03']]) {
    const prior = reviewFor(questById[id],1).tasks[0].actions.find(a=>a.decision);
    assert.notDeepEqual(task.actions[0].details,prior.details);
  }
  for (const t of tasks) for (const a of t.actions) {
    const value = a.decision ? ({'CH5-B1':9,'CH5-B2':'未送金。履歴を確認する','CH5-B3':hold,'CH5-B4':49,'CH5-B5':'運用しない'}[t.id] ?? a.value) : input(a);
    const cmd = {type:'BOSS',id:'CH-5',taskId:t.id,actionId:a.id,value,challengeVersion:1};
    if (a.decision || a.type==='select') {
      const wrong = a.choices?.find(o=>o.value!==value)?.value ?? (t.id==='CH5-B1'?14:50);
      assert.throws(()=>act(s,{...cmd,value:wrong}),Error,a.id);
    }
    s = act(s,cmd);
    const {accounts:money,eventLog} = s.financialScenarios['boss-ch5-transfer'];
    if (a.effect==='boss:CH5-B4:send') {
      assert.deepEqual(money,{walletUSDC:950,walletETH:0.0009,incomingUSDC:49,availableUSDC:0,depositFee:1});
      s = load(s);
      assert.throws(()=>act(s,cmd));
    }
    if (a.effect==='boss:CH5-B4:receive') {
      assert.deepEqual(money,{walletUSDC:950,walletETH:0.0009,incomingUSDC:0,availableUSDC:49,depositFee:1});
      assert.equal(eventLog.length,2);
    }
  }
  assert.deepEqual(load(s).financialScenarios.journey,main);
  assert.deepEqual(s.masteryEvidence.funding_basics.transfer,[]);
  assert.equal(totalXp(s)-xp,50);
});

test('DX: changing the amount and venue preserves independent balances and does not credit the funds course',()=>{
  let s = play('DX-01','DX-02','DX-03','DX-04','DX-05');
  s = review(s,'DX-01',[]);
  assert.deepEqual(s.masteryEvidence.domesticAccount.transfer,[0,1,2]);
  s = review(s,'DX-02',['審査の結果を待つ']);
  assert.deepEqual(s.masteryEvidence.domesticAccount.transfer,all);
  for (const [id,answer,jpy,earned] of [
    ['DX-03',60,99990,[0,1]],
    ['DX-04','成行',100025,[0,1,2]],
    ['DX-05','注文中',100050,all]
  ]) {
    s = review(s,id,[answer]);
    assert.equal(s.reviewStates[id].snapshot.scenario.accounts.jpy,jpy);
    assert.deepEqual(s.masteryEvidence.domesticTrading.transfer,earned);
  }
  assert.equal(s.masteryEvidence.funding_basics,undefined);
});

test('LD: 200 at 12% for 30/365 year only credits 1.972603 interest at actual receipt',()=>{
  const main = play('LD-01');
  assert.equal(main.financialScenarios['lending-lab'].accounts.availableUSDC,1000.986301);
  const stages = {
    'lending-apply':[800,200,0,0,0],
    'lending-advance':[800,200,0,0,0],
    'lending-request':[800,0,200,1.972603,0],
    'lending-settle':[800,0,200,1.972603,0],
    'lending-receive':[1001.972603,0,0,0,1.972603]
  };
  const seen = [];
  const s = review(main,'LD-01',[800,201.972603,1001.972603],{},(r,a,next)=>{
    if (!next.reviewStates['LD-01'].completed) assert.deepEqual(next.masteryEvidence.lending.transfer,[]);
    if (!a.extensionAction) return;
    const {availableUSDC,lentPrincipal,pendingPrincipal,pendingInterest,interestReceived} = r.scenario.accounts;
    seen.push(a.extensionAction);
    assert.deepEqual([availableUSDC,lentPrincipal,pendingPrincipal,pendingInterest,interestReceived],stages[a.extensionAction]);
    if (a.extensionAction==='lending-settle') assert.deepEqual(load(next).reviewStates['LD-01'].snapshot,r);
  });
  assert.deepEqual(seen,Object.keys(stages));
  assert.deepEqual(s.masteryEvidence.lending.transfer,all);
  assert.equal(s.masteryEvidence.hlp,undefined);
});

test('LV: unchanged conditions earn no transfer, short five units loses 25 with collateral released once',()=>{
  let s = review(play('LV-01'),'LV-01',[500,975],{side:'long',leverage:'2',markPrice:'95'});
  assert.deepEqual(s.masteryEvidence.leverageChoice.transfer,[]);
  assert.equal(s.reviewStates['LV-01'].snapshot.scenario.accounts.availableUSDC,990);
  s = act(s,{type:'RESTART_REVIEW',id:'LV-01'});
  s = review(s,'LV-01',[500,975],{side:'short',leverage:'5',markPrice:'105'},(r,a)=>{
    const {accounts:m,data} = r.scenario;
    if (a.extensionAction==='leverage-mark') {
      assert.deepEqual([m.availableUSDC,m.collateral,m.unrealizedPnl],[900,100,-25]);
      assert.deepEqual([data.perp.position.quantity,data.perp.position.notional],[5,500]);
    }
  });
  const m = s.reviewStates['LV-01'].snapshot.scenario.accounts;
  assert.deepEqual([m.availableUSDC,m.collateral,m.realizedPnl,m.unrealizedPnl],[975,0,-25,0]);
  assert.deepEqual(s.masteryEvidence.leverageChoice.transfer,all);
  assert.equal(s.masteryEvidence.perps,undefined);
});

const routes = {
  journey:{initial:98,ready:100,received:99,preparation:100},
  spot:{initial:979,ready:105,received:104,preparation:105,lab:'HY-SPOT',answers:[205],domain:'spot'},
  hlp:{initial:990,ready:100,received:99,preparation:2,lab:'HY-HLP',answers:[4],domain:'hlp'},
  stake:{initial:807,ready:80,received:79,preparation:7,lab:'HY-STAKE',answers:[7],domain:'staking'},
  perp:{initial:989,ready:50,received:49,preparation:50,lab:'HY-PERP',answers:[500,975],domain:'perps'}
};

function checkLab(r,a) {
  switch (a.effect) {
    case 'review:spot:limit': assert.deepEqual([r.available,r.limitAvailable,r.reserved],[1005,905,95]); break;
    case 'review:spot:cancel': assert.deepEqual([r.available,r.limitAvailable,r.reserved],[1005,1000,0]); break;
    case 'review:hlp:add': assert.deepEqual([r.simulationDay,r.unlockDay,r.available,r.units],[2,6,650,3.5]); break;
    case 'review:hlp:withdraw': assert.deepEqual([r.simulationDay,r.available,r.units],[6,1000,0]); break;
    case 'review:stake:request': assert.deepEqual([r.simulationDay,r.arrivalDay,r.spot,r.waiting],[1,8,5,5]); break;
    case 'review:stake:seven-days': assert.deepEqual([r.simulationDay,r.spot,r.waiting],[8,10,0]); break;
    case 'review:perp:short-close': assert.deepEqual([r.available,r.collateral,r.realized],[990,0,-10]); break;
    case 'review:perp:sl-fill': assert.deepEqual([r.available,r.collateral,r.realized],[993,0,-7]); break;
  }
}

for (const [route,{initial,ready,received,preparation,lab,answers,domain}] of Object.entries(routes)) {
  test('CH6 '+route+': preserve the chosen route across a save, credit funds once, leave the other labs untouched',()=>{
    let s = play(...(lab?[lab]:[]),'HY-EXIT');
    const source = lab ? route : 'chapter6-journey';
    const main = s.financialScenarios[source], xp = totalXp(s);
    assert.equal(main.accounts.walletUSDC,initial);
    if (lab) {
      s = review(s,lab,answers,{},checkLab);
      assert.deepEqual(s.masteryEvidence[domain].transfer,all);
    }
    const id = 'CH-6', scenario = 'boss-ch6-'+route;
    const tasks = getBossTasks(s,id,1);
    assert.equal(tasks.length,5);
    const decisions = [preparation,hold,received];
    let last;
    for (const [index,t] of tasks.entries()) for (const a of t.actions) {
      assert.equal(t.routeId,route);
      assert.deepEqual(s.masteryEvidence.crypto_exit.transfer,all.slice(0,index));
      const slip = getExitTrialSlip(s,t,a);
      if (a.decision) assert.equal(slip,null);
      else {
        assert.ok(slip,a.id);
        if (t.id==='CH6-B5') {
          if (s.financialScenarios[scenario].accounts.withdrawalPending)
            assert.ok(slip.status.includes('到着待ち'+received+' Mock USDC。受取財布はまだ0'));
          else assert.ok(slip.status.includes('今回の到着は'+received+' Mock USDC'));
        }
      }
      const value = a.decision ? decisions.shift() : input(a,{available:ready,received,expected:received});
      const cmd = {type:'BOSS',id,taskId:t.id,actionId:a.id,value,challengeVersion:1};
      if (a.decision || a.type==='input') {
        const wrong = a.decision && a.type==='select' ? 'そのまま送る' : Number(value)+1;
        assert.throws(()=>act(s,{...cmd,value:wrong}),Error,a.id);
      }
      s = act(s,cmd);
      last = cmd;
      const {accounts:m,simulationTime} = s.financialScenarios[scenario];
      if (a.decision && index===0) {
        s = load(act(s,{type:'ROUTE',route:route==='journey'?'spot':'journey'}));
        assert.equal(bossAvailable(s,id),true);
        assert.deepEqual(getBossTasks(s,id,1),tasks);
      }
      if (a.effect==='boss:CH6-B1:stake:request') assert.deepEqual([m.waitingHYPE,m.spotHYPE,m.availableUSDC],[1,0,0]);
      if (a.effect==='boss:CH6-B1:stake:wait') assert.deepEqual([m.waitingHYPE,m.spotHYPE,simulationTime],[0,1,604800000]);
      if (a.effect==='boss:CH6-B1:hlp:wait') assert.deepEqual([m.availableUSDC,m.hlpValue,simulationTime],[0,100,172800000]);
      if (t.id==='CH6-B2') assert.equal(m.availableUSDC,ready);
      if (a.effect==='boss:CH6-B4:withdraw') {
        assert.deepEqual([m.availableUSDC,m.withdrawalPending,m.walletUSDC,m.withdrawalFee],[0,received,0,1]);
        s = load(s);
        assert.throws(()=>act(s,cmd));
      }
      if (a.effect==='boss:CH6-B5:receive') {
        assert.deepEqual([m.withdrawalPending,m.walletUSDC,m.withdrawalFee],[0,received,1]);
        assert.deepEqual(s.masteryEvidence.crypto_exit.transfer,[0,1,2,3]);
        assert.throws(()=>act(s,cmd));
      }
    }
    assert.deepEqual(decisions,[]);
    assert.ok(s.bossStates[id].completed);
    assert.deepEqual(s.masteryEvidence.crypto_exit.transfer,all);
    assert.deepEqual(s.worldState.seals,[id]);
    const finished = load(act(s,last));
    assert.equal(totalXp(finished)-xp,50);
    assert.equal(finished.financialScenarios[scenario].accounts.walletUSDC,received);
    assert.deepEqual(finished.financialScenarios,s.financialScenarios);
    assert.deepEqual(finished.financialScenarios[source],main);
    for (const other of ['spot','hlp','staking','perps','leverageChoice','lending'])
      if (other!==domain) assert.equal(finished.masteryEvidence[other],undefined);
  });
}

test('HY-EXIT: a 200 withdrawal is pending before arrival and a separate 79 receipt never credits that ledger',()=>{
  const s = review(play('HY-EXIT'),'HY-EXIT',[79],{},(r,a,next)=>{
    if (a.effect==='review:exit:withdraw') {
      assert.deepEqual([r.available,r.pending,r.wallet,r.fee],[0,199,0,1]);
      assert.deepEqual(load(next).reviewStates['HY-EXIT'].snapshot,r);
    }
    if (a.effect==='review:exit:receive') {
      assert.deepEqual([r.pending,r.wallet],[0,199]);
      assert.deepEqual(next.masteryEvidence.crypto_exit.transfer,[0,1,2,3]);
    }
  });
  assert.equal(s.reviewStates['HY-EXIT'].snapshot.wallet,199);
  assert.deepEqual(Object.keys(s.masteryEvidence),['crypto_exit']);
});

test('versionless CH6 saves retain the original cursor and do not claim unrecorded hints',()=>{
  let s = play('HY-EXIT');
  for (const [type,id,tasks,records] of [
    ['REVIEW_ACTION','HY-EXIT',questById['HY-EXIT'].reviewVariant.tasks,'reviewStates'],
    ['BOSS','CH-6',getBossTasks(s,'CH-6'),'bossStates']
  ]) {
    for (const t of tasks) for (const a of t.actions) {
      const cmd = {type,id,taskId:t.id,actionId:a.id,value:input(a)};
      s = act(s,cmd);
      if (t===tasks[0] && a===t.actions[0]) {
        s = load(s);
        assert.equal(s[records][id].actionIndex,1);
        assert.throws(()=>act(s,{...cmd,challengeVersion:1,actionId:t.actions[1].id,value:true}));
      }
    }
    const record = load(s)[records][id];
    assert.ok(record.completed);
    assert.equal(record.challengeVersion,undefined);
    assert.equal(record.hintLevel,undefined);
  }
});
