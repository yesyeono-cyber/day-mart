const storageKey = 'day-mart-v1';
const encode = new TextEncoder();
const decode = new TextDecoder();
const toBase64 = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export function storedVault() {
  return localStorage.getItem(storageKey);
}
export function persistVault(value, expected) {
  if (storedVault() !== expected) throw new Error('다른 창에서 기록을 변경했어요. 잠근 뒤 다시 열어 주세요.');
  localStorage.setItem(storageKey, value);
}
export function newSalt() {
  return toBase64(crypto.getRandomValues(new Uint8Array(16)));
}
export function parseVault(raw) {
  const vault = JSON.parse(raw);
  if (vault?.version !== 1 || typeof vault.data !== 'string' ||
    fromBase64(vault.salt).length !== 16 || fromBase64(vault.iv).length !== 12) throw new Error('백업 형식이 올바르지 않아요.');
  return vault;
}
export async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', encode.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {name:'PBKDF2', salt:fromBase64(salt), iterations:600000, hash:'SHA-256'},
    material, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']
  );
}
export async function seal(value, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, encode.encode(JSON.stringify(value)));
  return JSON.stringify({version:1, salt, iv:toBase64(iv), data:toBase64(new Uint8Array(encrypted))});
}
export async function unseal(vault, key) {
  const decrypted = await crypto.subtle.decrypt({name:'AES-GCM', iv:fromBase64(vault.iv)}, key, fromBase64(vault.data));
  const value = JSON.parse(decode.decode(decrypted));
  if (value.version !== 1 || !Array.isArray(value.products) || !value.days || typeof value.days !== 'object') throw new Error('기록 형식이 올바르지 않아요.');
  return value;
}

export function devicePassword() {
  const name = 'day-mart-device-key-v1';
  let value = localStorage.getItem(name);
  if (!value) {
    value = toBase64(crypto.getRandomValues(new Uint8Array(32)));
    localStorage.setItem(name, value);
  }
  return value;
}
