import shutil
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),args=['--no-sandbox','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns'])
 t=b.new_page(permissions=['camera','microphone'])
 t.route('https://example.org/', lambda route:route.fulfill(content_type='text/html',body='<div id="box"></div>'))
 t.goto('https://example.org/')
 t.evaluate("""async src=>{
 const api=await import(URL.createObjectURL(new Blob([src],{type:'text/javascript'})))
 api.ICE.splice(0)
 const pc=window.sender=new RTCPeerConnection(), c=document.createElement('canvas')
 c.width=1280;c.height=720
 const ctx=c.getContext('2d')
 window.timer=setInterval(()=>{ctx.fillStyle='hsl('+performance.now()%360+',80%,50%)';ctx.fillRect(0,0,1280,720)},33)
 const s=c.captureStream(30), track=s.getVideoTracks()[0]
 track.contentHint='detail'
 const tx=pc.addTrack(track,s), settings=tx.getParameters()
 settings.degradationPreference='maintain-resolution'
 await tx.setParameters(settings)
 window.capture=track.getSettings()
 await pc.setLocalDescription(await pc.createOffer());await api.esperaIce(pc)
 window.firebase={firestore:{FieldValue:{serverTimestamp:()=>1}}}
 const ref={collection:()=>ref,doc:()=>ref,set:async()=>{},delete:async()=>{},update:async x=>{if(x.answer)await pc.setRemoteDescription({type:'answer',sdp:x.answer})},onSnapshot:cb=>{cb({exists:true,data:()=>({offer:pc.localDescription.sdp})});return ()=>{}}}
 api.abrir(box,{dono:'local',db:ref,auth:{currentUser:{uid:'viewer'}}})
 }""",open('live-player.js').read())
 tag="document.querySelector('.aplv-tag').style.display"
 assert t.evaluate(tag)=='none'
 assert t.evaluate("[capture.width,capture.height,capture.frameRate]")==[1280,720,30]
 t.wait_for_timeout(5300)
 print('::notice::RTC '+str(t.evaluate("[sender.connectionState,sender.iceGatheringState,sender.localDescription.sdp.includes('a=candidate'),sender.remoteDescription?.sdp.includes('a=candidate'),document.querySelector('video').videoWidth,box.innerText]")).replace('\n',' '))
 t.wait_for_function(tag+"==''",timeout=12000)
 frames=t.evaluate("(()=>{clearInterval(timer);let v=document.querySelector('video');return [v.videoWidth,v.videoHeight,v.getVideoPlaybackQuality().totalVideoFrames]})()")
 print('::notice::Vídeo recebido '+str(frames))
 assert all(n>0 for n in frames)
 t.wait_for_function(tag+"=='none'",timeout=12000)
 print('::notice::Indicador oculto após parada dos quadros')
