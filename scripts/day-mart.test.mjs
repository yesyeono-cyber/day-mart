import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayKey, newStore, getDay, available, gold, monthly } from '../public/model.js';
import { seal, unseal, parseVault, derive, newSalt, storedVault, persistVault } from '../public/vault.js';
import access from '../api/access.js';

test('Seoul day boundary, weekday, inclusive end date and one-time stock', () => {
  assert.equal(dayKey(new Date('2026-11-30T15:00:00Z')), '2026-12-01');
  const product = {type:'regular', start:'2026-12-01', end:'2026-12-08', weekdays:[2]};
  assert.equal(available(product, '2026-12-01'), true);
  assert.equal(available(product, '2026-12-02'), false);
  assert.equal(available(product, '2026-12-08'), true);
  assert.equal(available(product, '2026-12-15'), false);
  assert.equal(available({...product, archived:true}, '2026-12-01'), false);
  assert.equal(available({...product, type:'today'}, '2026-12-08'), false);
});

test('upgrading a cart item replaces gold, aggregates actual duration and preserves historical labels', () => {
  const store = newStore();
  const first = store.days['2026-12-01'] = getDay(store,'2026-12-01');
  const second = store.days['2026-12-08'] = getDay(store,'2026-12-08');
  const reading = {id:'reading',name:'독서',icon:'🍅'};
  first.entries.reading = {...reading, minutes:10, gold:gold('small')};
  first.entries.reading = {...reading, minutes:60, gold:gold('goal')};
  second.entries.reading = {...reading, minutes:8, gold:gold('small')};
  store.products.push({...reading, name:'읽기'});
  assert.deepEqual(monthly(store, '2026-12'), {
    dates:['2026-12-01','2026-12-08'],
    activity:[{name:'독서',icon:'🍅',count:2,minutes:68,gold:40,completed:false}],
    total:40
  });
  delete first.entries.reading;
  assert.equal(monthly(store,'2026-12').total, 10);
  assert.equal(monthly(store,'2026-11').total, 0);
});

test('encrypted backup round trips and rejects the wrong key', async () => {
  const store = newStore();
  store.days['2026-12-01'] = {...getDay(store,'2026-12-01'),journal:'비공개 메모'};
  const salt = newSalt();
  const key = await derive('local test passphrase A',salt);
  const encrypted = await seal(store,key,salt);
  assert.equal(encrypted.includes('비공개 메모'), false);
  assert.deepEqual(await unseal(parseVault(encrypted),key),store);
  await assert.rejects(unseal(parseVault(encrypted),await derive('local test passphrase B',salt)));
});

test('a stale browser window cannot overwrite a newer vault', () => {
  const memory = new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem: name => memory.get(name) ?? null,
    setItem: (name,value) => memory.set(name,value)
  }});
  persistVault('latest', null);
  assert.throws(() => persistVault('stale',null));
  assert.equal(storedVault(),'latest');
  delete globalThis.localStorage;
});

test('server refuses requests without configuration and rejects wrong credentials', async () => {
  const previous = process.env.DAY_MART_PASSWORD;
  const call = async (method,password) => {
    const result = {setHeader() {}, status(code) { this.code = code; return this; }, json(body) {return [this.code,body];}};
    return access({method,body:{password}},result);
  };
  try {
    delete process.env.DAY_MART_PASSWORD;
    assert.deepEqual(await call('POST','sample'),[503,{ok:false}]);
    process.env.DAY_MART_PASSWORD = 'test-only-not-a-real-secret';
    assert.deepEqual(await call('POST','wrong'),[401,{ok:false}]);
    assert.deepEqual(await call('POST',process.env.DAY_MART_PASSWORD),[200,{ok:true}]);
    assert.deepEqual(await call('GET',process.env.DAY_MART_PASSWORD),[405,{ok:false}]);
  } finally {
    if (previous === undefined) delete process.env.DAY_MART_PASSWORD;
    else process.env.DAY_MART_PASSWORD = previous;
  }
});
