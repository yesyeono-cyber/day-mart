import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDay, newStore, saveJournal, total, entries } from '../public/model.js';

const date = '2026-12-01';
const note = {journal:'작은 기록', quote:'', question:'오늘을 한 단어로?'};

test('writing and updating a journal earns gold once without putting its private text on a receipt', () => {
  const store = newStore();
  store.products.push({id:'my-journal',name:'하루 저널',icon:'🍒'});
  assert.deepEqual(saveJournal(store,date,note),{added:true,removed:false,gold:10});
  assert.deepEqual(saveJournal(store,date,{...note,journal:'수정한 기록'}),{added:false,removed:false,gold:10});
  assert.equal(total(entries(getDay(store,date))),10);
  assert.equal(getDay(store,date).question,note.question);
  assert.equal(getDay(store,date).entries['my-journal'].note,'');
  assert.equal(getDay(store,date).entries['my-journal'].action,'저널 작성');
  assert.equal(saveJournal(store,date,{...note,journal:''}).removed,true);
  assert.equal(total(entries(getDay(store,date))),0);
});

test('editing a journal preserves an existing manually earned reward', () => {
  const store = newStore();
  store.products.push({id:'my-journal',name:'하루 저널',icon:'🍒'});
  const entry = {id:'my-journal',name:'하루 저널',gold:30};
  store.days[date] = getDay(store,date);
  store.days[date].entries[entry.id] = entry;
  assert.equal(saveJournal(store,date,note).gold,30);
  assert.equal(saveJournal(store,date,{...note,journal:''}).removed,false);
  assert.deepEqual(store.days[date].entries[entry.id],entry);
});
