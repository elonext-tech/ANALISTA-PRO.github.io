// Link curto (?camp=<8 letras>): a tabela pública é espelhada mesmo sem o código no localStorage,
// e a live é encontrada pelo código curto.
const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

function trecho(inicio, fim) {
  const i = html.indexOf(inicio);
  assert(i >= 0, 'não achei: ' + inicio);
  return html.slice(i, html.indexOf(fim, i));
}

(async () => {
  // 1) espelho do link curto sem localStorage
  const linkCurto = trecho('<script id="ap-link-curto-js">', '</script>').replace('<script id="ap-link-curto-js">', '');
  const escritas = [];
  const fsMock = {
    runTransaction: fn => fn({get: ref => ref.get(), set: (ref,data) => ref.set(data)}),
    collection: c => ({
      doc: id => ({
        path: c + '/' + id,
        get: async () => ({ exists: c === 'publicChampionships', data: () => ({ published: true, teams: [1], ownerUid: 'DONO' }) }),
        set: async () => { escritas.push(c + '/' + id); }
      }),
      where: () => ({ limit: () => ({ get: async () => ({ empty: false, docs: [{ id: 'abcd2345' }] }) }) })
    })
  };
  let aoMudar;
  const ctx = {
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } },
    crypto: { getRandomValues: a => a },
    MutationObserver: function () { this.observe = () => {}; },
    pcPublicTable: d => Object.assign({}, d),
    setTimeout: (f, ms) => { if (ms !== 1500) f(); },
    clearTimeout: () => {},
    firebase: {
      apps: [1],
      firestore: Object.assign(() => fsMock, { FieldValue: { serverTimestamp: () => 0 } }),
      auth: () => ({ currentUser: { uid: 'DONO', isAnonymous: false }, onAuthStateChanged: cb => { aoMudar = cb; } })
    }
  };
  ctx.window = ctx;
  new Function(...Object.keys(ctx), linkCurto)(...Object.values(ctx));
  if (!aoMudar) throw new Error('aoEntrar não registrou');
  aoMudar({ uid: 'DONO', isAnonymous: false });
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  await new Promise(r => setTimeout(r, 30));
  assert(escritas.includes('campPub/abcd2345'), 'não espelhou o link curto ao entrar: ' + escritas);
  assert(escritas.includes('liveLink/abcd2345'), 'não ligou o link curto à live');
  escritas.length = 0;
  await ctx.APLinkCurto.sincronizar();
  assert(escritas.includes('campPub/abcd2345'), 'sincronizar() não espelhou');

  // 2) live encontrada pelo código curto
  const frag = trecho('var curto={};function uidCurto', 'function ondeLive(){');
  const docs = { 'liveLink/abcd2345': { uid: 'DONO123' }, 'campOwners/zzzz9999': { owner: 'DONO999' } };
  let redesenhou = 0;
  const fb = { firestore: () => ({ collection: c => ({ doc: id => ({ get: async () => { const d = docs[c + '/' + id]; return { exists: !!d, data: () => d }; } }) }) }) };
  const uidCurto = new Function('firebase', 'desenha', frag + ';return uidCurto;')(fb, () => { redesenhou++; });
  assert.strictEqual(uidCurto('abcd2345'), '');
  await new Promise(r => setTimeout(r, 20));
  assert.strictEqual(uidCurto('abcd2345'), 'DONO123');
  assert(redesenhou >= 1);
  uidCurto('zzzz9999'); await new Promise(r => setTimeout(r, 20));
  assert.strictEqual(uidCurto('zzzz9999'), 'DONO999');
  assert.strictEqual(uidCurto('pc-ABCDEFGHIJ'), '');
  console.log('link-curto: OK');
})().catch(e => { console.error('link-curto: FALHA', e.message); process.exit(1); });
