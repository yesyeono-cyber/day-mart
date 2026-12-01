import { access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
for (const file of ['public/index.html','public/style.css',...Array.from({length:12}, (_, i) => `public/produce-${i}.jpg`)]) await access(file);
for (const file of ['public/app.js','public/model.js','public/vault.js','api/access.js','api/sync.js','public/sync.js']) {
  execFileSync(process.execPath, ['--check', file], {stdio:'inherit'});
}
console.log('DAY MART production files verified.');
