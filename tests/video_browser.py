import shutil
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),args=['--no-sandbox','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns'])
 t=b.new_page()
 t.route('https://example.org/', lambda route:route.fulfill(content_type='text/html',body='<div id="box"></div>'))
 t.goto('https://example.org/')
 t.evaluate("""async src=>{
 const api=await import(URL.createObjectURL(new Blob([src],{type:'text/javascript'})))
 api.ICE.splice(0)
 c.width=1280;c.height=720
 const ctx=c.getContext('2d')
 window.timer=setInterval(()=>{ctx.fillStyle='hsl('+performance.now()%360+',80%,50%)';ctx.fillRect(0,0,1280,720)},33)
 window.keep=[pc,c];const s=c.captureStream(30);pc.addTrack(s.getVideoTracks()[0],s)
 window.firebase={firestore:{FieldValue:{serverTimestamp:()=>1}}}
 api.abrir(box,{dono:'local',db:ref,auth:{currentUser:{uid:'viewer'}}})
 }""",open('live-player.js').read())
 tag="document.querySelector('.aplv-tag').style.display"
 assert t.evaluate(tag)=='none'
 print(t.evaluate("(()=>{clearInterval(timer);let v=document.querySelector('video');return [v.videoWidth,v.videoHeight,v.getVideoPlaybackQuality().totalVideoFrames]})()"))
 print('oculto após parada')
