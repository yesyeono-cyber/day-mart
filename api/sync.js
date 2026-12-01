import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const sessionAge = 30 * 86400;
const origin = 'https://day-mart.vercel.app';
const callback = origin + '/api/sync?action=callback';
const token = () => randomBytes(32).toString('base64url');
const sha = value => createHash('sha256').update(value).digest('base64url');
const equal = (a,b) => typeof a === 'string' && typeof b === 'string' &&
  timingSafeEqual(Buffer.from(sha(a)),Buffer.from(sha(b)));
const cookie = (name,value,age) => `__Host-daymart-${name}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`;
function redirect(res,url) {
  res.setHeader('Location',url);
  return res.status(303).end();
}
function loginFailure(res, reason) {
  console.warn('DAY MART login:', reason);
  return redirect(res,'/?login=' + reason);
}
const sign = (value,secret) => createHmac('sha256',secret).update(value).digest('base64url');
const modelValid = value => value?.version === 1 && Array.isArray(value.products) &&
  value.days && typeof value.days === 'object' && !Array.isArray(value.days);

function readIdentity(session, secret, owner) {
  const [data, mac, extra] = (session || '').split('.');
  if (!data || extra || !equal(mac,sign(data,secret))) return null;
  try {
    const user = JSON.parse(Buffer.from(data,'base64url'));
    return user.email === owner && user.exp > Date.now() && /^[a-zA-Z0-9_-]{1,128}$/.test(user.sub) ? user : null;
  } catch {
    return null;
  }
}

export default async function sync(req,res) {
  res.setHeader('Cache-Control','no-store');
  const setting = name => process.env[name]?.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  const GOOGLE_CLIENT_ID = setting('GOOGLE_CLIENT_ID');
  const GOOGLE_CLIENT_SECRET = setting('GOOGLE_CLIENT_SECRET');
  const DAY_MART_OWNER_EMAIL = setting('DAY_MART_OWNER_EMAIL');
  const DAY_MART_SESSION_SECRET = setting('DAY_MART_SESSION_SECRET');
  const SUPABASE_URL = setting('SUPABASE_URL');
  const SUPABASE_SERVER_KEY = setting('SUPABASE_SERVER_KEY');
  const owner = DAY_MART_OWNER_EMAIL?.trim().toLowerCase();
  const configured = Boolean(owner && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET &&
    DAY_MART_SESSION_SECRET?.length >= 32 && SUPABASE_SERVER_KEY && SUPABASE_URL?.startsWith('https://'));
  const action = req.query.action;
  if (!configured) return res.status(action === 'status' ? 200 : 503).json({enabled:false});
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(part => {
    const [name,...value] = part.trim().split('=');
    return [name,value.join('=')];
  }));
  const user = readIdentity(cookies['__Host-daymart-session'],DAY_MART_SESSION_SECRET,owner);
  if (action === 'status' && req.method === 'GET') return res.json({enabled:true,signedIn:!!user});

  try {
    if (action === 'login' && req.method === 'GET') {
      const verifier = token();
      const state = token();
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({client_id:GOOGLE_CLIENT_ID,redirect_uri:callback,
        response_type:'code',scope:'openid email',state,code_challenge:sha(verifier),code_challenge_method:'S256'});
      res.setHeader('Set-Cookie',cookie('oauth',state + '.' + verifier,600));
      return redirect(res,url.toString());
    }
    if (action === 'callback' && req.method === 'GET') {
      const [state,verifier] = (cookies['__Host-daymart-oauth'] || '').split('.');
      res.setHeader('Set-Cookie',cookie('oauth','',0));
      if (req.query.error === 'access_denied') return loginFailure(res,'cancelled');
      if (!verifier || !equal(req.query.state,state)) return loginFailure(res,'state');
      if (typeof req.query.code !== 'string') return loginFailure(res,'code');
      const exchange = await fetch('https://oauth2.googleapis.com/token',{
        method:'POST',body:new URLSearchParams({client_id:GOOGLE_CLIENT_ID,client_secret:GOOGLE_CLIENT_SECRET,
          redirect_uri:callback,code:req.query.code,code_verifier:verifier,grant_type:'authorization_code'})
      });
      if (!exchange.ok) {
        const {error} = await exchange.json().catch(() => ({}));
        if (error === 'invalid_client' || error === 'unauthorized_client') {
          console.warn('DAY MART Google client rejected', {
            error, clientIdFormat: /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID),
            clientSecretFormat: /^GOCSPX-[a-zA-Z0-9_-]+$/.test(GOOGLE_CLIENT_SECRET)
          });
        }
        return loginFailure(res,error === 'invalid_client' || error === 'unauthorized_client' ? 'client' :
          error === 'invalid_grant' ? 'expired' : 'exchange');
      }
      const {access_token} = await exchange.json();
      const identityResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo',{
        headers:{Authorization:'Bearer ' + access_token}
      });
      if (!identityResponse.ok) return loginFailure(res,'identity');
      const identity = await identityResponse.json();
      if (!identity.email_verified || identity.email?.toLowerCase() !== owner ||
          !/^[a-zA-Z0-9_-]{1,128}$/.test(identity.sub || '')) {
        return loginFailure(res,'denied');
      }
      const session = Buffer.from(JSON.stringify({sub:identity.sub,email:owner,exp:Date.now() + sessionAge*1000})).toString('base64url');
      res.setHeader('Set-Cookie',[cookie('oauth','',0),
        cookie('session',session + '.' + sign(session,DAY_MART_SESSION_SECRET),sessionAge)]);
      return redirect(res,'/');
    }
    if (req.method !== 'GET' && req.headers.origin !== origin) return res.status(403).json({});
    if (action === 'logout' && req.method === 'POST') {
      res.setHeader('Set-Cookie',cookie('session','',0));
      return res.json({ok:true});
    }
    if (action !== 'records') return res.status(404).json({});
    if (!user) return res.status(401).json({});

    const url = new URL('/rest/v1/day_mart_records',SUPABASE_URL);
    url.searchParams.set('select','revision,records');
    const headers = {apikey:SUPABASE_SERVER_KEY,'Content-Type':'application/json',Prefer:'return=representation'};
    if (SUPABASE_SERVER_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SUPABASE_SERVER_KEY;
    if (req.method === 'GET') {
      url.searchParams.set('owner','eq.' + user.sub);
      const result = await fetch(url,{headers});
      if (!result.ok) return res.status(502).json({});
      const [row] = await result.json();
      return res.json(row ?? {revision:0,records:null});
    }
    if (req.method !== 'PUT') return res.status(405).json({});
    const {revision,records} = req.body || {};
    if (!Number.isInteger(revision) || revision < 0 || revision >= 2147483647 || !modelValid(records) ||
        Buffer.byteLength(JSON.stringify(records)) > 3000000) return res.status(400).json({});
    if (revision) {
      url.searchParams.set('owner','eq.' + user.sub);
      url.searchParams.set('revision','eq.' + revision);
    }
    const result = await fetch(url,{headers,method:revision ? 'PATCH' : 'POST',body:JSON.stringify({
      ...(!revision ? {owner:user.sub} : {}),revision:revision + 1,records
    })});
    if (result.status === 409) return res.status(409).json({});
    if (!result.ok) return res.status(502).json({});
    const [row] = await result.json();
    if (!row) return res.status(409).json({});
    return res.json({revision:row.revision});
  } catch {
    return action === 'callback' ? loginFailure(res,'failed') : res.status(502).json({});
  }
}
