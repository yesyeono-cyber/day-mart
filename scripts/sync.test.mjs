import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHmac } from 'node:crypto';
import sync from '../api/sync.js';

const config = {
  GOOGLE_CLIENT_ID:'fake-client', GOOGLE_CLIENT_SECRET:'fake-secret',
  DAY_MART_OWNER_EMAIL:'owner@example.invalid', DAY_MART_SESSION_SECRET:'x'.repeat(48),
  SUPABASE_URL:'https://storage.example.invalid', SUPABASE_SERVER_KEY:'test-key'
};
const base = {headers:{},method:'GET'};
const records = {version:1,products:[],days:{}};

async function call(request) {
  const response = {
    code:200,headers:{},
    status(code) { this.code = code; return this; },
    setHeader(name,value) {this.headers[name] = value; return this;},
    json(data) {this.data = data; return this;},
    end() {return this;}
  };
  await sync({...base,...request},response);
  return response;
}
function session(email) {
  const data = Buffer.from(JSON.stringify({email,sub:'123',exp:Date.now()+60000})).toString('base64url');
  const sig = createHmac('sha256',config.DAY_MART_SESSION_SECRET).update(data).digest('base64url');
  return '__Host-daymart-session=' + data + '.' + sig;
}

test('sync gates data on verified account and current revision', async () => {
  Object.assign(process.env,config);
  assert.equal((await call({query:{action:'records'}})).code,401);
  assert.equal((await call({query:{action:'records'},headers:{cookie:session('someone@example.invalid')}})).code,401);
  const headers = {origin:'https://day-mart.vercel.app',cookie:session(config.DAY_MART_OWNER_EMAIL)};
  assert.equal((await call({method:'PUT',query:{action:'records'},headers:{...headers,origin:'https://elsewhere.example'},body:{revision:1,records}})).code,403);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url,options) => {
    assert.equal(url.searchParams.get('owner'),'eq.123');
    assert.equal(url.searchParams.get('revision'),'eq.1');
    assert.equal(options.method,'PATCH');
    return Response.json([]);
  };
  try {
    assert.equal((await call({method:'PUT',query:{action:'records'},headers,body:{revision:1,records}})).code,409);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('Google callback fails closed without the initiating browser cookie', async () => {
  Object.assign(process.env,config);
  const response = await call({query:{action:'callback',code:'anything',state:'anything'}});
  assert.equal(response.code,303);
  assert.equal(response.headers.Location,'/?login=failed');
});
