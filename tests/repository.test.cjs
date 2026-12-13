const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const site = readFileSync('index.html','utf8');

test('Arquivos privados e pacotes de instalação ficam fora do Git', () => {
  const tracked = execFileSync('git',['ls-files','-z'], {encoding:'utf8'}).split('\0');
  const privateFile = /(?:^|\/)(?:\.env(?:\..*)?|google-services\.json|service-account.*\.json|.*-firebase-adminsdk-.*\.json|.*\.(?:apk|aab|jks|keystore|pem|p12|pfx|key|har|zip|bundle|rules(?:\..*)?))$/i;
  assert.equal(tracked.some(name=>privateFile.test(name)),false);
});
test('As páginas públicas não incluem regras do banco ou chaves privadas', () => {
  for(const file of ['index.html','transmitir.html','sensi.html','live-player.js','live-admin.js','sw.js']){
    const text=readFileSync(file,'utf8');
    assert.ok(!/service\s+cloud\.firestore|BEGIN (?:RSA |EC )?PRIVATE KEY|ff-firestore-rules-v5/.test(text),file);
  }
});
test('Site oficial e download apontam para o repositório atual', () => {
  const base='https://elonext-tech.github.io/ANALISTA-PRO.github.io/';
  assert.ok(site.includes('rel="canonical" href="'+base+'"'));
  assert.ok(readFileSync('sitemap.xml','utf8').includes(base));
  assert.ok(site.includes('https://github.com/elonext-tech/ANALISTA-PRO.github.io/releases/download/android-1.19-teste/ANALISTA-PRO.apk'));
});
