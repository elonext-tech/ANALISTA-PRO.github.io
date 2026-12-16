// Código único do check-in: o dono define um código para todos os times e pode editar.
const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const pega = (ini, fim) => { const i = html.indexOf(ini); assert(i >= 0, 'não achei ' + ini); return html.slice(i, html.indexOf(fim, i)); };

(async () => {
  // botão na mesma fileira dos outros, só para o dono
  assert(html.includes('data-qa="codigo"><span>🔑</span>Código</button>'), 'botão 🔑 Código não está na fileira');
  assert(!/\/\^\[A-Z0-9\]\{6\}\$\//.test(html), 'ainda há validação fixa de 6 caracteres');

  // novos times herdam o código único
  const fixoSrc = pega('function codigoFixo(){', '\nfunction codigo(){');
  const ls = {};
  const mk = codes => new Function('priv', 'baseId', 'localStorage', fixoSrc + ';return codigoFixo;')({ codes }, () => 'pc-X', { getItem: k => ls[k] || null });
  assert.strictEqual(mk({ a: 'XTREINO3', b: 'XTREINO3' })(), 'XTREINO3');
  assert.strictEqual(mk({ a: 'ABC123', b: 'ZZZ999' })(), '');
  ls['apx_cod_fixo_pc-X'] = 'NATAL30';
  assert.strictEqual(mk({ a: 'NATAL30' })(), 'NATAL30');

  // aplicar o código: grava o hash de cada time, apaga os antigos e salva a lista privada
  const src = pega('function aplicarCodigo(c){', 'function rapido(q){');
  const ops = [];
  const doc = (col, id) => ({ col, id });
  const db = { collection: col => ({ doc: id => doc(col, id) }), batch: () => ({ set: (d, v) => ops.push(['set', d.col + '/' + d.id, v]), delete: d => ops.push(['del', d.col + '/' + d.id]), commit: async () => {} }) };
  const priv = { codes: { t1: 'OLD111', t2: 'OLD222' } };
  const salas = []; const avisos = [];
  const k = { baseId: () => 'pc-X', pcId: () => 'pc-X', priv: () => priv, times: () => [{ id: 't1' }, { id: 't2' }, { id: 't3' }], salvarSalas: async t => salas.push(t), logAcao: () => {}, erroFb: e => String(e) };
  const X = { db: () => db, T: (m, t) => avisos.push([m, t]), lsSet: () => {} };
  const H = { hcod: (id, t, c) => 'h' + t + c };
  const store = {};
  const aplicar = new Function('K', 'X', 'window', 'localStorage', 'rerender', src + ';return aplicarCodigo;')(() => k, X, { APXHash: H }, { setItem: (a, b) => { store[a] = b; } }, () => {});
  await aplicar('XTREINO3');
  const sets = ops.filter(o => o[0] === 'set').map(o => o[1]);
  for (const t of ['t1', 't2', 't3']) assert(sets.includes('pcCheckinCodes/pc-X__' + t + '__h' + t + 'XTREINO3'), 'faltou o código de ' + t);
  assert(ops.some(o => o[0] === 'del' && o[1] === 'pcCheckinCodes/pc-X__t1__ht1OLD111'), 'código antigo do t1 não foi apagado');
  assert.deepStrictEqual(priv.codes, { t1: 'XTREINO3', t2: 'XTREINO3', t3: 'XTREINO3' });
  assert.strictEqual(store['apx_cod_fixo_pc-X'], 'XTREINO3');
  assert.deepStrictEqual(salas,[undefined], 'uma única atualização de todas as salas');
  assert(avisos.some(a => a[1] === 'sucesso'));
  console.log('codigo-fixo: OK');
})().catch(e => { console.error('codigo-fixo: FALHA', e.message); process.exit(1); });
