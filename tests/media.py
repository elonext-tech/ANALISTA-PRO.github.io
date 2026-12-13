"""Chromium local. Fonte sintética, RTP real, sem Firebase ou STUN externo."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

html = Path("transmitir.html").read_text()
capture = html[html.index("function contaQuadros("):html.index("async function pulsa(")]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=shutil.which("chromium"), args=["--disable-background-networking"])
    page = b.new_page()
    page.route("http://localhost/**", lambda r: r.fulfill(status=200, content_type="text/html",body="<html></html>"))
    page.goto("http://localhost/")
    page.on("console",lambda m:print(m.text))
    page.set_content('<video id="prev" muted autoplay playsinline></video><video id="out" muted autoplay playsinline></video>')
    result = page.evaluate("""async () => {
    const $=id=>document.getElementById(id), autorizado='test', auth={currentUser:{uid:autorizado}};
    let quadros=0;
    """ + capture + """
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    canvas.width=1280; canvas.height=720;
    let n=0;
    const timer=setInterval(()=>{ctx.fillStyle='hsl('+(n++*5%360)+' 80% 40%)';ctx.fillRect(0,0,1280,720)},33);
    const stream=canvas.captureStream(30), track=stream.getVideoTracks()[0], sessao={uid:autorizado,track,frames:0,quadro:0};
    $('prev').srcObject=stream;contaQuadros(sessao);
    const a=new RTCPeerConnection(),b=new RTCPeerConnection();
    const ice=pc=>new Promise(resolve=>{pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve()};setTimeout(resolve,2000)});
    try {
      b.ontrack=e=>$('out').srcObject=e.streams[0];
      a.addTrack(track,stream);
      const i=ice(a);await a.setLocalDescription(await a.createOffer());await i;
      await b.setRemoteDescription(a.localDescription);
      const j=ice(b);await b.setLocalDescription(await b.createAnswer());await j;
      await a.setRemoteDescription(b.localDescription);
      if(!a.localDescription.sdp.includes("candidate:") || !b.localDescription.sdp.includes("candidate:")){
        await new Promise(r=>setTimeout(r,2000));
        const active=capturando(sessao);track.stop();
        return {blocked:'ICE',quadros,active,stopped:!capturando(sessao)};
      }
      for(let k=0;k<80;k++){
        await new Promise(r=>setTimeout(r,100));
        const recv=[...(await b.getStats()).values()].find(s=>s.type==='inbound-rtp');
        if(k%20===0) console.log(a.connectionState,b.connectionState,recv?.framesDecoded,quadros,track.readyState,capturando(sessao));
        if(recv?.framesDecoded>=30 && $('out').videoWidth===1280 && capturando(sessao)){
          const send=[...(await a.getStats()).values()].find(s=>s.type==='outbound-rtp');
          track.stop();
          return {sent:send.framesSent,decoded:recv.framesDecoded,rendered:$('out').getVideoPlaybackQuality().totalVideoFrames,stopped:!capturando(sessao)};
        }
      }
    }finally{track.stop();clearInterval(timer);a.close();b.close()}
    }""")
    print(result)
    if result and result.get("blocked"):
        assert result['quadros']>0 and result['active'] and result['stopped']
        print('BLOQUEADO: sem candidatos ICE, transporte e decodificação pendentes')
        b.close()
        raise SystemExit(77)
    assert result and result['sent'] >= 30 and result['rendered'] > 0 and result['stopped']
    b.close()
