/* v12.18.1 (limite por organizador; iniciar/faz exportados para a aba Ao vivo) — v12.18.0 — ANALISTA PRO Live: painel "🔴 Lives — Admin" (sem Worker). Carregado só quando as regras deixam a conta listar
   liveTransmissores (só o super admin). Cada escrita é conferida de novo pelas regras do Firestore. Nenhum segredo aqui. */
let caixa = null, db = null, FV = null, eu = '', dados = null, tim = 0;
let validade = 0, rodada = 0, consulta = null, ultimaLista = 0, sairAuth = null;
const atual = (l) => window.APLive?.presente?.(l.uid, l) === true;
const publicarErro = (e) => ERROS[e.code] || 'Não foi possível concluir. Verifique sua conexão e atualize o painel.';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hora = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const ERROS = { sem_pedido: 'Essa conta não tem pedido com aceite das regras.', 'permission-denied': 'Sua conta não tem permissão para esta ação.', alterado: 'O pedido já mudou. Atualize o painel.', bloqueado: 'Revise a suspensão ou bloqueio antes de aprovar.', invalido: 'Confira os dados da solicitação.' };
const ms = (t) => (t && t.toMillis ? t.toMillis() : Number(t) || 0);

const CSS = `#aplvAdm{position:fixed;inset:0;z-index:2147483000;background:rgba(2,11,22,.86);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px;box-sizing:border-box;font-family:Inter,system-ui,sans-serif}
#aplvAdm .ad{width:100%;max-width:820px;background:#071a2c;border:1px solid #18c8ff55;border-radius:13px;padding:14px;color:#d7e9f7;box-sizing:border-box}
#aplvAdm h2{margin:0 0 4px;color:#fff;font:800 20px Inter,system-ui,sans-serif}#aplvAdm h3{margin:18px 0 8px;color:#18c8ff;font:800 15px Inter,system-ui,sans-serif}
#aplvAdm .it{border:1px solid #18c8ff33;border-radius:10px;padding:10px;margin:8px 0;background:#020b16}
#aplvAdm .it p{margin:3px 0;font-size:13.5px}#aplvAdm b{color:#fff}
#aplvAdm .bt{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
#aplvAdm button{min-height:48px;padding:0 14px;border-radius:10px;border:1px solid #18c8ff66;background:#071a2c;color:#e8f6ff;font:700 14px Inter,system-ui,sans-serif;cursor:pointer}
#aplvAdm button.ok{background:#18c8ff;color:#021018;border-color:#18c8ff}#aplvAdm button.no{border-color:#ff3b5c;color:#ff8a9c}
#aplvAdm button.stop{width:100%;min-height:52px;background:linear-gradient(90deg,#ff3b5c,#ff7a45);color:#fff;border:0;border-radius:13px;font-size:16px}
#aplvAdm button:focus-visible{outline:3px solid #18c8ff;outline-offset:2px}
#aplvAdm .topo{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
#aplvAdm .st{display:inline-block;padding:2px 8px;border-radius:8px;font-size:12px;font-weight:800;background:#18c8ff22;color:#18c8ff}
#aplvAdm .st.suspenso,#aplvAdm .st.banido{background:#ff3b5c22;color:#ff8a9c}
#aplvAdm .msg{min-height:20px;color:#ffe66d;font-weight:700;margin:6px 0}`;

function linha(t) {
  return `<div class="it"><p><b>${esc(t.nome || 'Organizador')}</b> · ${esc(t.camp || '')} <span class="st ${esc(t.status)}">${esc(t.status)}</span>${t.limite ? ` · até ${esc(t.limite)} espectadores` : ''}</p>
  ${t.motivo ? `<p>Motivo: ${esc(t.motivo)}</p>` : ''}
  <div class="bt">${t.status === 'aprovado' ? `<button class="no" data-a="suspender" data-u="${esc(t.uid)}">Suspender</button>` : `<button data-a="reativar" data-u="${esc(t.uid)}">Reativar</button>`}
  ${t.status !== 'banido' ? `<button class="no" data-a="banir" data-u="${esc(t.uid)}">Banir</button>` : ''}</div></div>`;
}
function desenha() {
  const d = dados;
  if (!d) { caixa.querySelector('.corpo').innerHTML = '<p>Carregando…</p>'; return; }
  const pend = d.pendentes == null ? '<p>Não deu para ler os pedidos agora.</p>' : d.pendentes.length ? d.pendentes.map((p) => `<div class="it"><p><b>${esc(p.nome)}</b> · ${esc(p.campeonato)}</p>
    <p>${esc(p.frequencia)} lives/mês · média de ${esc(p.mediaEspectadores)} espectadores · aceitou as regras em ${esc(hora(ms(p.aceiteEm)))}</p>
    <div class="bt"><button class="ok" data-a="aprovar" data-u="${esc(p.uid)}">Aprovar</button><button class="no" data-a="recusar" data-u="${esc(p.uid)}">Recusar</button></div></div>`).join('') : '<p>Nenhum pedido pendente.</p>';
  const ativas = d.aoVivo.filter(atual);
  const vivo = ativas.length ? ativas.map((l) => `<div class="it"><p><b>${esc(l.titulo)}</b> · desde ${esc(hora(ms(l.inicio)))}</p><div class="bt"><button data-a="assistir" data-u="${esc(l.uid)}" data-c="${esc(l.camp)}">Assistir</button><button class="no" data-a="encerrar" data-u="${esc(l.uid)}">Encerrar</button></div></div>`).join('') : '<p>Nenhuma live no ar.</p>';
  caixa.querySelector('.corpo').innerHTML = `<p>O vídeo sai da internet de cada transmissor (P2P): sem servidor de vídeo.</p>
  <h3>Lives no ar agora (${ativas.length})</h3>${vivo}
  ${ativas.length ? '<div class="bt"><button class="stop" data-a="parar-todas">■ Parar todas as lives</button></div>' : ''}
  <h3>Pedidos pendentes</h3>${pend}<h3>Transmissores</h3>${d.transmissores.length ? d.transmissores.map(linha).join('') : '<p>Nenhum ainda.</p>'}`;
}
// As listas grandes são atualizadas separadamente dos pulsos de transmissão.
async function carrega(forcar = false) {
  if (!caixa || document.hidden || (consulta && !forcar)) return;
  const id = ++rodada;
  consulta = id;
  const completas = forcar || !dados || Date.now() - ultimaLista >= 120000;
  try {
    const [p, t, l] = await Promise.all([
      completas ? db.collection('liveSolicitacoes').where('status', '==', 'pendente').limit(100).get({source:'server'}) : null,
      completas ? db.collection('liveTransmissores').limit(300).get({source:'server'}) : null,
      db.collection('lives').where('status', '==', 'live').limit(50).get({source:'server'})
    ]);
    if (id !== rodada) return;
    const lista = (q) => {
      const o = [];
      q.forEach((d) => o.push({ ...d.data(), uid: d.id }));
      return o;
    };
    if (completas) ultimaLista = Date.now();
    dados = {
      pendentes: completas ? lista(p) : dados.pendentes,
      transmissores: completas ? lista(t) : dados.transmissores,
      aoVivo: lista(l).filter(atual).map((x) => ({ ...x, camp: x.campeonatoId }))
    };
    desenha();
  } catch (e) {
    if (id !== rodada) return;
    dados = null;
    caixa.querySelector('.corpo').textContent = 'Dados indisponíveis. Toque em Atualizar para tentar novamente.';
    msg(publicarErro(e));
  } finally {
    if (consulta === id) consulta = null;
  }
}
function visibilidade() {
  if (document.hidden) {
    rodada++;
    consulta = dados = null;
    if (caixa) desenha();
  } else carrega(true);
}
const log = (tipo, alvo, detalhe) => db.collection('liveLogs').add({ tipo, alvo, por: eu, detalhe: String(detalhe || '').slice(0, 300), em: FV.serverTimestamp() }).catch(() => {});
const desliga = (uid, motivo) => db.collection('lives').doc(uid).get().then((d) => d.exists && d.data().status === 'live'
  ? db.collection('lives').doc(uid).update({ status: 'off', fim: FV.serverTimestamp(), motivo }) : null);
export function iniciar(op) {
  if (caixa && (eu !== op.uid || db !== op.db)) fechar();
  db = op.db; FV = op.FV; eu = op.uid;
}
function falha(code) { throw Object.assign(new Error(code), { code }); }
export async function faz(a, uid, motivo, limite) {
  if (!eu || (a !== 'parar-todas' && (typeof uid !== 'string' || !uid || uid.includes('/')))) falha('invalido');
  const ts = FV.serverTimestamp();
  if (a === 'aprovar' || a === 'recusar') {
    const pedido = db.collection('liveSolicitacoes').doc(uid);
    const transmissor = db.collection('liveTransmissores').doc(uid);
    // O SDK relê o pedido se outro administrador decidir primeiro.
    await db.runTransaction(async (tx) => {
      const s = await tx.get(pedido);
      if (!s.exists || s.data().status !== 'pendente') falha('alterado');
      if (a === 'recusar') {
        tx.update(pedido, { status: 'recusado', motivo: String(motivo || 'Pedido recusado.').slice(0, 200), recusadoEm: ts, analisadoEm: ts });
        return;
      }
      const x = s.data();
      if (x.aceiteRegras !== true || !x.aceiteEm) falha('sem_pedido');
      const anterior = await tx.get(transmissor);
      if (anterior.exists && ['suspenso', 'banido'].includes(anterior.data().status)) falha('bloqueado');
      const max = Number(limite ?? 20);
      if (!Number.isInteger(max) || max < 1 || max > 200) falha('invalido');
      tx.set(transmissor, {
        status: 'aprovado', nome: String(x.nome || '').slice(0, 60),
        camp: String(x.campeonato || '').slice(0, 80), aceiteEm: x.aceiteEm,
        aprovadoEm: ts, motivo: '', atualizadoEm: ts, limite: max
      });
      tx.update(pedido, { status: 'aprovado', analisadoEm: ts });
    });
  } else if (a === 'suspender' || a === 'banir' || a === 'reativar') {
    const canal = db.collection('liveTransmissores').doc(uid);
    const live = db.collection('lives').doc(uid);
    await db.runTransaction(async tx => {
      const atual = await tx.get(canal);
      if (!atual.exists) falha('alterado');
      const desligar = a !== 'reativar';
      const evento = desligar ? await tx.get(live) : null;
      const status = desligar ? (a === 'banir' ? 'banido' : 'suspenso') : 'aprovado';
      tx.update(canal, {status, motivo: desligar ? String(motivo || '').slice(0,200) : '', atualizadoEm: ts});
      if (evento?.exists && evento.data().status === 'live') tx.update(live, {status:'off', fim:ts, motivo:status});
    });
  } else if (a === 'encerrar') await desliga(uid, 'encerrada_pelo_admin');
  else if (a === 'parar-todas') { for (const l of (dados?.aoVivo || []).filter(atual)) await desliga(l.uid, 'parado_pelo_admin'); }
  else falha('invalido');
  await log(a, uid || '', '');
}
function msg(t) { if (caixa) caixa.querySelector('.msg').textContent = t || ''; }
async function acao(a, el) {
  const uid = el.dataset.u, painel = caixa; let motivo = '';
  if (a === 'atualizar') {
    el.disabled = true;
    msg('');
    try { await carrega(true); } finally { el.disabled = false; }
    return;
  }
  if (a === 'assistir') {
    if (!dados?.aoVivo.some((l) => l.uid === uid && atual(l))) { msg('A live terminou.'); return; }
    window.open(location.pathname + '?live=' + encodeURIComponent('pc-' + uid), '_blank', 'noopener,noreferrer');
    return;
  }
  if (a === 'aprovar') { const l = prompt('Limite de espectadores deste organizador (1 a 200):', '20'); if (l == null) return; motivo = ''; el.dataset.lim = l; }
  if (a === 'recusar' || a === 'suspender' || a === 'banir') {
    const m = prompt(a === 'recusar' ? 'Motivo da recusa:' : 'Motivo (o organizador vê):', ''); if (m == null) return; motivo = m;
    if (a === 'banir' && !confirm('Banir de vez esta conta? Ela não poderá mais transmitir.')) return;
  } else if (a === 'parar-todas') { if (!confirm('Parar TODAS as lives agora?')) return; }
  else if (a === 'encerrar') { if (!confirm('Encerrar esta live agora?')) return; }
  el.disabled = true; msg('Enviando…');
  try { await faz(a, uid, motivo, el.dataset.lim); if (painel === caixa) msg('Feito.'); } catch (e) { if (painel === caixa) msg(publicarErro(e)); }
  if (painel === caixa) await carrega(true);
}
function fechar() {
  clearInterval(tim);
  clearInterval(validade);
  rodada++;
  if (sairAuth) sairAuth();
  sairAuth = consulta = dados = null;
  if (caixa) caixa.remove();
  caixa = null;
  document.removeEventListener('keydown', tecla);
  document.removeEventListener('visibilitychange', visibilidade);
}
function tecla(e) { if (e.key === 'Escape') fechar(); }
export function abrir(op) {
  iniciar(op); if (caixa || !eu) return;
  if (!document.getElementById('aplvAdmCss')) { const s = document.createElement('style'); s.id = 'aplvAdmCss'; s.textContent = CSS; document.head.appendChild(s); }
  caixa = document.createElement('div'); caixa.id = 'aplvAdm'; caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true'); caixa.setAttribute('aria-label', 'Lives — Admin');
  caixa.innerHTML = '<div class="ad"><div class="topo"><div><h2>🔴 Lives — Admin</h2><p>Só você vê este painel.</p></div><button data-a="atualizar">Atualizar</button><button data-a="fechar" aria-label="Fechar">✕</button></div><p class="msg" role="status"></p><div class="corpo"></div></div>';
  caixa.addEventListener('click', (e) => { if (e.target === caixa) return fechar(); const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'fechar') return fechar(); acao(b.dataset.a, b); });
  document.addEventListener('keydown', tecla);
  document.body.appendChild(caixa); caixa.querySelector('[data-a=fechar]').focus();
  document.addEventListener('visibilitychange', visibilidade);
  const auth = window.firebase?.auth?.();
  if (auth) sairAuth = auth.onAuthStateChanged((u) => { if (u?.uid !== eu) fechar(); });
  dados = null; desenha(); carrega();
  validade = setInterval(() => {
    if (!dados || !caixa || document.hidden) return;
    const ativas = dados.aoVivo.filter(atual);
    if (ativas.length !== dados.aoVivo.length) {
      dados.aoVivo = ativas;
      desenha();
    }
  }, 1000);
  tim = setInterval(() => carrega(), 30000);
}
