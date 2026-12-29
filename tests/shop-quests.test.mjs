import test from 'node:test';
import assert from 'node:assert/strict';
import {questById} from '../js/content.js';
import {getAdventure} from '../js/adventure.js';
import {applyPointsAction, getPointsReview, getPointsBossTasks} from '../js/points-challenge.js';

const review = (id, version) => getPointsReview(questById[id], version).tasks;
const slot = action => action.choices.findIndex(item => item.value === action.value);
const rounds = [1, 2, 3];

test('the same button cannot clear shop comparisons, entry or gift checks on repeat', () => {
  for (const cases of [
    rounds.map(v => ['PO-02', 'PO-03', 'PO-06'].flatMap(id => review(id, v))),
    rounds.map(v => getPointsBossTasks('CH-1', v)),
  ]) {
    for (const field of ['offer', 'participated', 'via', 'target', 'receipt']) {
      const slots = cases.map(tasks => slot(tasks.flatMap(t => t.actions).find(a => a.field === field)));
      assert.deepEqual(slots.sort(), [0, 1, 2], field);
    }
    for (const tasks of cases) for (const task of tasks) {
      const selects = task.actions.filter(a => a.choices);
      if (selects.length === 2) assert.notEqual(slot(selects[0]), slot(selects[1]), task.id);
    }
  }
});

test('old review answers and inquiry effects replay across distinct timing and evidence checks', () => {
  const orders = ['M-731', 'M-624', 'M-825'];
  const first = [8, 6, 13];
  for (const v of rounds) {
    const early = review('PO-04', v)[1], late = review('PO-05', v)[0];
    assert.match(early.actions[1].choices.find(c => c.value === orders[v-1]).label, /保存して待つ/);
    assert.match(early.actions[2].details.join(''), /翌日.*まだ判定待ち/);
    assert.equal(late.actions[1].choices.filter(c => c.label.includes('判定待ち')).length, 2);
    assert.match(late.actions[1].choices.find(c => c.value === 'product').label, /承認済み/);
    for (const [task, index, prefix] of [[early, v-1, 'RV-PO-04-V'+v+'-2'], [late, v%3, 'RV-PO-05-V'+v+'-1']]) {
      const order = orders[index], snapshot = {eventLog: []};
      assert.throws(() => applyPointsAction(snapshot, task.actions[0], first[index]-1));
      applyPointsAction(snapshot, task.actions[0], first[index]);
      for (const wrong of ['other', 'product']) assert.throws(() => applyPointsAction(snapshot, task.actions[1], wrong));
      assert.equal(snapshot.savedOrder, undefined);
      applyPointsAction(snapshot, task.actions[1], order);
      assert.equal(snapshot.inquiry, undefined);
      applyPointsAction(snapshot, task.actions[2], true);
      assert.deepEqual(snapshot, {eventLog: rounds.map(n => prefix+'-a'+n), savedOrder: order, inquiry: order});
    }
  }
});

function after(id, count) {
  const quest = questById[id];
  const record = {questId: id, completedSteps: quest.stepIds.slice(0, count), index: count};
  return getAdventure({questStates: {[id]: record}}, quest);
}

test('shop reactions follow their actual actions and only the final confirmation clears the enemy', () => {
  for (const id of ['PO-01','PO-02','PO-03','PO-04','PO-05','PO-06']) {
    const length = questById[id].stepIds.length;
    assert.ok(after(id, length - 1).enemy.hp > 0, id);
    assert.equal(after(id, length).enemy.hp, 0, id);
  }
  assert.doesNotMatch(after('PO-02', 7).latestReaction.text, /Aを選/);
  assert.match(after('PO-02', 8).latestReaction.text, /Aを選/);
  assert.equal(after('PO-04', 5).latestReaction.kind, 'clue');
  assert.equal(after('PO-04', 10).latestReaction.worldEffect.kind, 'mail-shelf');
  assert.doesNotMatch(after('PO-05', 6).latestReaction.text, /そろった/);
  assert.match(after('PO-05', 7).latestReaction.text, /そろった/);
  assert.match(after('PO-05', 9).latestReaction.text, /受付/);
  assert.match(after('PO-05', 10).latestReaction.text, /返事が来た/);
  assert.match(after('PO-06', 8).latestReaction.text, /受取待ち/);
  assert.match(after('PO-06', 9).latestReaction.text, /受け取れた.*履歴/);
  assert.equal(after('PO-06', 10).latestReaction.worldEffect.kind, 'exchange-window');
});
