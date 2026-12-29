import test from 'node:test';
import assert from 'node:assert/strict';
import { quests, bosses } from '../js/content-points.js';
import {
  getPointsReview, getPointsBossTasks, validatePointsAction, applyPointsAction, validateScratchDescription,
} from '../js/points-challenge.js';
import { createState, dispatch, activeStep, parseSave, reviewNumber, totalXp, validateAction } from '../js/engine.js';

const quest = id => quests.find(q => q.id === id);
const review = (id, version = 1) => getPointsReview(quest(id), version);
const answers = task => task.actions.map(action => action.value);
const act = (state, command) => dispatch(state, command, 1_800_000_000_000);
const saved = state => parseSave(JSON.stringify(state));
function completed(...ids) {
  let state = act(createState(), { type: 'START' });
  for (const id of ids) {
    state = act(state, { type: 'NPC', chapterId: quest(id).chapterId, index: 0 });
    state = act(state, { type: 'ACCEPT', id, timed: true });
    while (activeStep(state)) {
      const step = activeStep(state);
      state = act(state, { type: 'STEP', id: step.id, value: step.value ?? true });
    }
  }
  return state;
}

test('all point reviews and chapter trials replay in stable order, without borrowing answers or candidate positions', () => {
  const reviews = [];
  for (const q of quests) {
    assert.equal(getPointsReview(q), q.reviewVariant);
    for (const v of [1, 2, 3]) {
      const rv = getPointsReview(q, v);
      assert.deepEqual(rv, getPointsReview(q, v));
      reviews.push(...rv.tasks);
    }
  }
  assert.equal(quests.length, 17);
  const trials = [];
  for (const boss of bosses) for (const v of [1, 2, 3]) {
    const tasks = getPointsBossTasks(boss.chapterId, v);
    assert.equal(tasks.length, 5);
    assert.deepEqual(tasks, getPointsBossTasks(boss.chapterId, v));
    for (const t of tasks) {
      assert.ok(!reviews.some(r => JSON.stringify(r.details) === JSON.stringify(t.details)), t.id);
      assert.ok(!reviews.some(r => JSON.stringify(answers(r)) === JSON.stringify(answers(t))), t.id);
      trials.push(t);
    }
  }
  assert.equal(trials.length, 60);
  let first = 0, total = 0;
  for (const task of [...reviews, ...trials]) {
    assert.equal(new Set(task.hints).size, 3, task.id);
    assert.ok(task.explanation && task.details.length && task.actions.length);
    assert.ok(!task.details.includes(task.explanation));
    const snapshot = { clipboard: '' };
    for (const a of task.actions) {
      assert.equal(a.initialValue, undefined);
      if (a.choices) {
        total++;
        const keys = a.choices.map(c => c.value);
        assert.equal(new Set(keys).size, keys.length);
        assert.ok(keys.includes(a.value));
        if (keys[0] === a.value) first++;
        for (const wrong of keys.filter(x => x !== a.value)) assert.throws(() => validatePointsAction(a, wrong, snapshot), Error, a.id);
      }
      for (const wrong of [undefined, null, '', [], {}, false]) assert.throws(() => validatePointsAction(a, wrong, snapshot), Error, a.id);
      const entered = a.type === 'tap' ? a.value : String(a.value);
      applyPointsAction(snapshot, a, entered);
      assert.throws(() => applyPointsAction(snapshot, a, entered), /済んで/);
    }
    assert.deepEqual(snapshot.eventLog, task.actions.map(a => a.id));
  }
  assert.ok(first > 0 && first < total * 0.6);
});

test('alternative scratch descriptions distinguish the face, corner and size without exact sentence matching', () => {
  const sample = '裏面左上に小さな傷があります。';
  const a = review('TC-02').tasks[0].actions.find(a => a.field === 'description');
  const old = bosses.find(b => b.chapterId === 'CH-4').tasks[1].fields[1];
  for (const value of [sample, '裏面の左上に小さな傷があります。', 'カードの裏側の左上に小さいキズあり', '裏の左上に小傷', 'うらめんのひだりうえにちいさなきずあり', '左上（裏面）に小さな擦り傷が1つあります。']) {
    validatePointsAction(a, value);
    validateAction({ ...old, type: 'input' }, value);
  }
  for (const wrong of ['表面左上に小傷', '裏面右上に小傷', '左上に小傷', '裏の左下に小傷', '裏面左上は傷なし', '裏面左上に小さな傷はありません。', '裏面の左上に大きな傷', '裏面の左上と右下に小傷', '裏面の左上に傷', '裏面左上に小さな傷は無い']) {
    assert.throws(() => validatePointsAction(a, wrong), Error, wrong);
    assert.throws(() => validateAction({ ...old, type: 'input' }, wrong), Error, wrong);
  }
  const main = '裏面右下に小さな傷があります。3枚セットです。';
  validateScratchDescription(main, '裏面の右下に小キズ。３枚組');
  assert.throws(() => validateScratchDescription(main, '裏面の右下に小キズ。13枚組'));
});

test('net offer and eligible amount must be calculated from raw costs, with no tab-switch evidence', () => {
  const [comparison, eligible, route] = getPointsBossTasks('CH-1', 1);
  assert.deepEqual(answers(comparison), ['C', 420]);
  assert.deepEqual(answers(eligible), [2850, 3100]);
  assert.doesNotMatch(comparison.details.join(''), /420|＝/);
  assert.doesNotMatch(eligible.details.join(''), /2,850|3,100|＝/);
  assert.throws(() => validatePointsAction(comparison.actions[0], 'B'), /追加/);
  assert.throws(() => validatePointsAction(eligible.actions[0], '3,100'), /送料/);
  assert.deepEqual(eligible.objectiveEvidence, []);
  assert.deepEqual(route.objectiveEvidence, [{ domain: 'points', objectiveIndex: 1 }]);
});

test('new mail stays sealed until opened, and only the review copy may be pasted after a reload', () => {
  let s = completed('PR-01');
  const rv = review('PR-01'), task = rv.tasks[0];
  const paste = task.actions.find(a => a.paste);
  assert.doesNotMatch([...task.details, ...task.hints, ...(task.actions[0].details ?? [])].join(''), /たしかめよう/);
  assert.throws(() => validatePointsAction(paste, 'たしかめよう', { clipboard: '一歩ずつ' }), /コピー/);
  const main = structuredClone(s.phoneState);
  for (const a of task.actions) {
    const cmd = { type: 'REVIEW_ACTION', id: 'PR-01', taskId: task.id, actionId: a.id, challengeVersion: 1 };
    assert.throws(() => act(s, cmd));
    s = act(s, { ...cmd, value: a.value });
    if (a.field === 'copy') {
      s = saved(s);
      assert.equal(s.reviewStates['PR-01'].snapshot.clipboard, 'たしかめよう');
    }
  }
  assert.deepEqual(s.phoneState, main);
  assert.deepEqual(s.masteryEvidence.smartphone.transfer, [1]);
  assert.equal(s.reviewStates['PR-01'].snapshot.saved, true);
});

test('transfer trial authorizes one payment, checks the receiving statement and leaves the main wallet intact', () => {
  let s = completed('BK-01', 'BK-02', 'TR-01');
  const before = structuredClone(s.financialScenarios);
  const tasks = getPointsBossTasks('CH-2', 1);
  assert.deepEqual(answers(tasks[4]), [9590, '3201759', true, '3201759']);
  for (const task of tasks) for (const a of task.actions) {
    const cmd = { type: 'BOSS', id: 'CH-2', challengeVersion: 1, taskId: task.id, actionId: a.id, value: a.value };
    if (a.field === 'authorize') assert.throws(() => act(s, { ...cmd, value: 'fee' }), /手数料/);
    s = act(s, cmd);
    if (a.field === 'source') {
      assert.equal(s.bossStates['CH-2'].snapshots.executed, undefined);
      assert.ok(!s.masteryEvidence.transfer.transfer.includes(3));
    }
    if (a.field === 'execute') {
      assert.throws(() => act(s, cmd));
      assert.ok(!s.masteryEvidence.transfer.transfer.includes(4));
      s = saved(s);
      const snap = s.bossStates['CH-2'].snapshots;
      assert.equal(snap.balance, 9590);
      assert.equal(snap.credited, 4800);
      assert.equal(snap.fee, 210);
    }
  }
  assert.deepEqual(s.masteryEvidence.transfer.transfer, [0, 1, 2, 3, 4]);
  assert.ok(!s.masteryEvidence.bankKyc.transfer.includes(3));
  assert.deepEqual(saved(s).financialScenarios, before);
});

test('only the designated FX position closes, and new fills exclude close orders and other pairs', () => {
  const tasks = getPointsBossTasks('CH-3', 1), snapshot = {};
  assert.deepEqual(answers(tasks[1]), ['163.00', '買い']);
  assert.deepEqual(answers(tasks[2]), [1.2]);
  assert.deepEqual(answers(tasks[3]), ['F-64', 1.3, true, 0]);
  assert.deepEqual(answers(tasks[4]), [1600, 'A']);
  const [position, size, close, remaining] = tasks[3].actions;
  assert.throws(() => validatePointsAction(position, 'new'), /建玉/);
  applyPointsAction(snapshot, position, 'F-64');
  applyPointsAction(snapshot, size, '１．３');
  assert.equal(snapshot.openPosition, 'F-64');
  applyPointsAction(snapshot, close, true);
  assert.equal(snapshot.openPosition, null);
  assert.equal(snapshot.closedPosition, 'F-64');
  assert.throws(() => validatePointsAction(remaining, ''), /空/);
  assert.throws(() => validatePointsAction(tasks[4].actions[0], '3,200'), /新規/);
});

test('two gains and one loss retain the matched payout while correcting a profit, including replay and restart', () => {
  let s = completed('TC-01', 'TC-02');
  const before = { finance: structuredClone(s.financialScenarios), xp: totalXp(s), quest: structuredClone(s.questStates) };
  const examples = [[3000, 300], [3500, 110], [1950, -80]];
  for (const [index, [payout, profit]] of examples.entries()) {
    if (index) s = act(s, { type: 'RESTART_REVIEW', id: 'TC-02' });
    const v = reviewNumber(s, quest('TC-02'));
    assert.equal(v, index + 1);
    const tasks = review('TC-02', v).tasks;
    assert.deepEqual(answers(tasks.at(-1)), ['held', payout, profit]);
    for (const task of tasks) for (const a of task.actions) {
      const cmd = { type: 'REVIEW_ACTION', id: 'TC-02', taskId: task.id, actionId: a.id, challengeVersion: v, value: a.value };
      if (a.field === 'payout') {
        for (const wrong of ['0xAA', '3e3', '3,00', '3 000', '30,00', '00030.0.0']) assert.throws(() => validatePointsAction(a, wrong), /数字/);
        if (!index) assert.throws(() => act(s, { ...cmd, value: '3,600' }), /売れた額/);
        cmd.value = payout.toLocaleString('ja-JP');
      }
      if (a.field === 'profit') {
        assert.ok(a.signed);
        assert.throws(() => act(s, { ...cmd, value: payout }), /先に払った/);
        s = saved(s);
        assert.equal(s.reviewStates['TC-02'].snapshot.payout, payout);
        if (index === 2) cmd.value = '−８０';
      }
      s = act(s, cmd);
    }
    assert.equal(s.reviewStates['TC-02'].snapshot.profit, profit);
    assert.equal(s.reviewStates['TC-02'].completed, true);
    assert.deepEqual(saved(s).financialScenarios, before.finance);
    assert.equal(totalXp(s), before.xp);
    assert.deepEqual(s.questStates, before.quest);
  }
});
