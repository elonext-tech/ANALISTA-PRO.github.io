/* ANALISTA PRO Live — player de quem assiste (v12.18.0, 100% próprio). Carregado só quando a pessoa toca em "Assistir ao vivo".
 * Vídeo direto do transmissor (WebRTC P2P). O Firestore só faz a sinalização, em liveSinal/{dono}/espectadores/{id aleatório}:
 *   espectador cria {v, hz, criadoEm, vistoV} → transmissor grava {offer, estado:'ok'|'cheia'} → espectador grava {answer}.
 *   Sem ICE trickle: oferta e resposta já vão com os candidatos (só STUN, sem TURN).
 * Economia: desconecta ao fechar e quando a aba vai para segundo plano; volta sozinho ao reabrir. */
export const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
// v12.20.0: taxa da tela de quem assiste (60/90/120 Hz), medida com requestAnimationFrame — o transmissor manda 120 fps só para telas de 120 Hz
let hzMedido = 0;
export function medeHz(ms = 600) {
  if (hzMedido) return Promise.resolve(hzMedido);
  return new Promise((ok) => { let n = 0, t0 = 0; const f = (t) => { if (!t0) t0 = t; n++; if (t - t0 < ms) return requestAnimationFrame(f);
    const hz = Math.round((n - 1) * 1000 / (t - t0)); hzMedido = hz >= 110 ? 120 : hz >= 80 ? 90 : 60; ok(hzMedido); };
    requestAnimationFrame(f); setTimeout(() => ok(hzMedido || 60), ms + 400); });
}
const MSG = {
  conectando: 'Conectando…', cheia: 'Live cheia, tente em instantes.', off: 'A transmissão terminou.',
  rede: 'Sua rede não permite assistir. Tente no Wi-Fi.', caiu: 'A conexão caiu. Reconectando…',
  pausa: 'Pausado para economizar internet. Volte para esta aba para continuar.', erro: 'Não foi possível conectar. Tentando de novo…',
};
const idNovo = () => { const a = new Uint8Array(27); crypto.getRandomValues(a); return Array.from(a, (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join('') + 'v'; };
export function esperaIce(pc, ms = 3000) {
  return new Promise((ok) => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
}

export function abrir(box, { dono, ativa = () => true, titulo, fechar, db: dbOpc, auth: authOpc }) {
  const db = dbOpc || window.firebase.firestore(), FV = window.firebase.firestore.FieldValue;
  const au = authOpc || (window.firebase.auth && window.firebase.auth());
  // v12.20.0: quem assiste entra com login anônimo (sem nenhum dado pessoal), só para a sinalização; as regras deixam mexer só na própria conexão
  const quem = async () => { if (!au) return ''; if (!au.currentUser) await au.signInAnonymously(); return (au.currentUser && au.currentUser.uid) || ''; };
  box.innerHTML = `<div class="aplv-p"><video playsinline autoplay muted></video><div class="aplv-tag" style="display:none"><b>● AO VIVO</b><span class="aplv-q"></span></div><div class="aplv-msg" role="status" aria-live="polite"></div></div>
<div class="aplv-c"><button type="button" class="aplv-som">🔊 Ativar som</button><button type="button" class="aplv-tela">⛶ Tela cheia</button><button type="button" class="aplv-x" aria-label="Fechar a transmissão">✕ Fechar</button></div>`;
  const v = box.querySelector('video'), msg = box.querySelector('.aplv-msg'), som = box.querySelector('.aplv-som');
  // v12.18.2: abre ocupando a tela toda (camada fixa) e tenta a tela cheia de verdade, deitada no celular
  const html = document.documentElement, ovAntes = html.style.overflow;
  box.classList.add('aplv-cheio'); html.style.overflow = 'hidden';
  const cheia = () => { const el = box; const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
    if (p && p.then) p.then(() => { if (acabou) return; try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {}); };
  v.setAttribute('aria-label', 'Vídeo da transmissão' + (titulo ? ': ' + titulo : ''));
  let pc = null, ref = null, des = null, bate = null, prazo = null, volta = null, acabou = false, ligando = false, conectou = false;
  const mostra = (t) => { msg.textContent = t || ''; msg.hidden = !t; };
  const tag = box.querySelector('.aplv-tag');
  v.onpause = v.onwaiting = v.onended = () => {
    if (conectou && !acabou) { tag.style.display = 'none'; mostra('Aguardando vídeo…'); }
  };
  const col = () => db.collection('liveSinal').doc(dono).collection('espectadores');

  function desliga() {
    clearInterval(bate); clearTimeout(prazo); bate = prazo = null;
    if (des) { try { des(); } catch (e) {} des = null; }
    if (ref) { const old = ref; ref = null; old.delete().catch(() => {}); }
    if (pc) { pc.ontrack=pc.onconnectionstatechange=null; try { pc.close(); } catch (e) {} pc = null; }
    tag.style.display = 'none'; qTag.textContent = ''; ultQ = { t: 0, f: 0 };
    ligando = conectou = false; v.srcObject = null; clearInterval(qTimer);
  }
  function depois(t, ms) { if (acabou) return; desliga(); mostra(t); clearTimeout(volta); volta = setTimeout(liga, ms); }
  async function liga() {
    if (acabou || ref || ligando || document.hidden || !ativa()) return; ligando = true; conectou = false; mostra(MSG.conectando);
    let meu = null;
    try {
      meu = ref = col().doc(idNovo());
      const prazoF = async p => {
        let timer;
        try { return await Promise.race([p,new Promise((_,n)=>{timer=setTimeout(()=>n(Error('lento')),12000)})]); }
        finally { clearTimeout(timer); }
      };
      const [uidV, hz] = await prazoF(Promise.all([quem(), medeHz()]));
      if (ref !== meu) return;
      if (!ativa() || !uidV) return fim(MSG.off);
      const base = { criadoEm: FV.serverTimestamp(), vistoV: FV.serverTimestamp() };
      await prazoF(meu.set({ v: uidV, hz, ...base }));
      if (!ativa()||ref!==meu) { await meu.delete().catch(()=>{}); return; }
      if (ref !== meu) return;
    } catch (e) { if (ref === meu) depois(MSG.erro, 20000); return; }
    prazo = setTimeout(() => { if (!conectou && ref === meu) depois(MSG.rede, 20000); }, 15000);   // 15 s sem conectar
    bate = setInterval(() => { if (ref === meu) meu.update({ vistoV: FV.serverTimestamp() }).catch(e=>{if(ref===meu&&e.code==='permission-denied')fim(MSG.off)}); }, 30000);
    let respondeu = false;
    des = meu.onSnapshot(async (d) => {
      if (ref !== meu) return;
      if (!d.exists) { if (conectou || respondeu) depois(MSG.caiu, 2000); return; }   // o transmissor limpou: reconecta
      const x = d.data();
      if (!ativa()) return fim(MSG.off);
      if (x.estado === 'cheia') return depois(MSG.cheia, 20000);
      if (!x.offer || respondeu) return; respondeu = true;
      try {
        pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
        const fluxo = new MediaStream(); v.srcObject = fluxo;
        pc.ontrack = (e) => { if (ref !== meu) return; fluxo.addTrack(e.track); try { e.receiver.jitterBufferTarget = 40; } catch (er) {} v.play().catch(() => {}); };   // v12.20.0: menos atraso, sem engasgo
        pc.onconnectionstatechange = () => {
          if (ref !== meu) return;
          const s = pc && pc.connectionState;
          if (s === 'connected') { conectou = true; clearTimeout(prazo); mostra('Aguardando vídeo…'); qualidade(); }
          if (s === 'failed' || (s === 'disconnected' && conectou)) depois(conectou ? MSG.caiu : MSG.rede, conectou ? 3000 : 20000);
        };
        const canal = pc;
        await canal.setRemoteDescription({ type: 'offer', sdp: x.offer });
        if (ref !== meu) return;
        const answer = await canal.createAnswer();
        if (ref !== meu) return;
        await canal.setLocalDescription(answer);
        if (ref !== meu) return;
        await esperaIce(canal);
        if (ref === meu && ativa()) await meu.update({ answer: canal.localDescription.sdp, vistoV: FV.serverTimestamp() });
      } catch (e) { if (ref === meu) depois(MSG.erro, 5000); }
    }, () => { if (ref === meu) depois(MSG.erro, 8000); });
    ligando = false;
  }
  function fim(t) { if (!acabou) { fechar1(); mostra(t || MSG.off); } }
  // v12.20.0: indicador de qualidade real (1080p60, 720p30…) e sem barras pretas quando a tela tem quase o mesmo formato do vídeo
  const qTag = box.querySelector('.aplv-q'); let qTimer = 0; let ultQ = { t: 0, f: 0 };
  function qualidade() {
    clearInterval(qTimer);
    const canal = pc;
    let ultimo = performance.now(), lendo = false;
    qTimer = setInterval(async () => {
      if (canal !== pc) return;
      if (!ativa()) return fim(MSG.off);
      // O relógio de expiração também avança se getStats não responder.
      const atraso = performance.now() - ultimo;
      if (atraso >= 15000) return depois(MSG.caiu, 3000);
      if (atraso >= 6000 || v.paused || !v.videoWidth) {
        tag.style.display = 'none';
        mostra('Aguardando vídeo…');
      }
      if (lendo) return;
      lendo = true;
      let alt = 0, fps = 0, quadros = 0;
      try {
        const stats = await canal.getStats();
        if (canal !== pc || !ativa()) return;
        stats.forEach(r => {
          if (r.type !== 'inbound-rtp' || (r.kind || r.mediaType) !== 'video') return;
          alt = r.frameHeight || 0;
          fps = r.framesPerSecond || 0;
          quadros += r.framesDecoded || 0;
        });
      } catch { return; }
      finally { lendo = false; }
      const agora = performance.now();
      if (quadros > ultQ.f && v.videoWidth && !v.paused && !v.ended) {
        ultimo = agora;
        tag.style.display = '';
        mostra('');
      }
      if (!fps && ultQ.t && agora>ultQ.t) fps = Math.max(0,quadros - ultQ.f) * 1000 / (agora - ultQ.t);
      ultQ = { t: agora, f: quadros };
      if (alt) qTag.textContent = ' · ' + (alt >= 2000 ? '4K' : alt + 'p') + Math.round(Math.max(0, fps));
      box.dataset.fps = Math.round(fps); box.dataset.alt = alt;
      const r = box.querySelector('.aplv-p').getBoundingClientRect(), arV = v.videoWidth / (v.videoHeight || 1), arB = r.width / (r.height || 1);
      v.style.objectFit = v.videoWidth && Math.abs(arV - arB) / arB < 0.12 ? 'cover' : 'contain';
    }, 2000);
  }
  const oculta = () => { if (acabou) return; if (document.hidden) { clearTimeout(volta); desliga(); mostra(MSG.pausa); } else liga(); };
  const sai = () => { fechar1(); fechar?.(); };
  document.addEventListener('visibilitychange', oculta);
  addEventListener('pagehide', sai);
  som.onclick = () => { v.muted = !v.muted; som.textContent = v.muted ? '🔊 Ativar som' : '🔇 Tirar som'; som.classList.toggle('on', !v.muted); if (!v.muted) v.play().catch(() => {}); };
  box.querySelector('.aplv-tela').onclick = () => { if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; } if (box.requestFullscreen) cheia(); else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); };
  box.querySelector('.aplv-x').onclick = () => { fechar1(); fechar && fechar(); };
  function fechar1() {
    if (acabou) return;
    acabou = true;
    clearTimeout(volta);
    desliga();
    document.removeEventListener('visibilitychange', oculta);
    removeEventListener('pagehide', sai);
    box.classList.remove('aplv-cheio');
    html.style.overflow = ovAntes;
    if (document.fullscreenElement === box || document.fullscreenElement === v)
      document.exitFullscreen().catch(() => {});
    try { screen.orientation.unlock(); } catch {}
  }
  cheia();
  liga();
  return { fim, fechar: fechar1, _estado: () => ({ conectou, pc: pc && pc.connectionState }) };
}
