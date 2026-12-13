package com.analistapro.app;

import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjection;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import com.google.firebase.Timestamp;
import com.google.firebase.firestore.*;
import java.util.*;
import org.webrtc.*;
import org.webrtc.PeerConnection.*;

final class Sender {
    private final Context context;
    private final Intent projection;
    private final Runnable firstFrame, stopped;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, Peer> peers = new HashMap<>();
    private ListenerRegistration listener;
    private PeerConnectionFactory factory;
    private EglBase egl;
    private SurfaceTextureHelper helper;
    private ScreenCapturerAndroid capture;
    private VideoSource source;
    private VideoTrack track;
    private boolean closed, announced;
    private volatile long lastFrame;
    private long started;
    private final VideoSink monitor = frame -> {
        boolean first = lastFrame == 0;
        lastFrame = SystemClock.elapsedRealtime();
        if (first) main.post(this::announce);
    };

    Sender(Context context, Intent projection, Runnable firstFrame, Runnable stopped) {
        this.context = context.getApplicationContext();
        this.projection = projection;
        this.firstFrame = firstFrame;
        this.stopped = stopped;
    }

    private void announce() {
        if (!closed && !announced) {
            announced = true;
            firstFrame.run();
        }
    }

    void start() {
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions
            .builder(context).createInitializationOptions());
        egl = EglBase.create();
        factory = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(new DefaultVideoEncoderFactory(egl.getEglBaseContext(), true, true))
            .setVideoDecoderFactory(new DefaultVideoDecoderFactory(egl.getEglBaseContext()))
            .createPeerConnectionFactory();
        helper = SurfaceTextureHelper.create("LiveCapture", egl.getEglBaseContext());
        source = factory.createVideoSource(true);
        track = factory.createVideoTrack("screen", source);
        track.addSink(monitor);
        capture = new ScreenCapturerAndroid(projection, new MediaProjection.Callback() {
            @Override public void onStop() { main.post(Sender.this::finish); }
        });
        capture.initialize(helper, context, source.getCapturerObserver());
        DisplayMetrics metrics = context.getResources().getDisplayMetrics();
        boolean portrait = metrics.heightPixels > metrics.widthPixels;
        int w = portrait ? 720 : 1280, h = portrait ? 1280 : 720;
        source.adaptOutputFormat(w, h, 30);
        started = SystemClock.elapsedRealtime();
        capture.startCapture(w, h, 30);
        main.postDelayed(this::watch, 1000);
    }

    private void watch() {
        if (closed) return;
        long now = SystemClock.elapsedRealtime();
        if (now - Math.max(lastFrame, started) > 12000) { finish(); return; }
        for (Peer p : new ArrayList<>(peers.values())) {
            if (now - p.seen > 90000 || (!p.answered && now - p.created > 20000)) p.drop(true);
        }
        main.postDelayed(this::watch, 1000);
    }

    void listen(CollectionReference viewers, int limit) {
        if (closed || listener != null) return;
        listener = viewers.addSnapshotListener(MetadataChanges.INCLUDE, (snapshot, error) -> {
            if (closed) return;
            if (error != null || snapshot == null) { finish(); return; }
            for (DocumentChange change : snapshot.getDocumentChanges(MetadataChanges.INCLUDE)) {
                DocumentSnapshot d = change.getDocument();
                Peer p = peers.get(d.getId());
                if (change.getType() == DocumentChange.Type.REMOVED) {
                    if (p != null) p.drop(false);
                    continue;
                }
                if (d.getMetadata().isFromCache() || d.getMetadata().hasPendingWrites()) continue;
                if (p == null) {
                    if (d.contains("offer") || d.contains("estado")) continue;
                    if (!(d.get("criadoEm") instanceof Timestamp)
                            || System.currentTimeMillis() - d.getTimestamp("criadoEm").toDate().getTime() > 30000) continue;
                    if (peers.size() >= limit) {
                        d.getReference().update("estado", "cheia", "vistoT", FieldValue.serverTimestamp());
                        continue;
                    }
                    p = new Peer(d.getReference());
                    peers.put(d.getId(), p);
                    try { p.open(); } catch (RuntimeException ex) { p.drop(true); }
                } else {
                    p.seen = SystemClock.elapsedRealtime();
                    Object answer = d.get("answer");
                    if (p.sent && !p.answered && answer instanceof String && ((String) answer).length() <= 20000) {
                        p.answered = true;
                        p.pc.setRemoteDescription(p, new SessionDescription(SessionDescription.Type.ANSWER, (String) answer));
                    }
                }
            }
        });
    }

    int count() {
        int n = 0;
        for (Peer p : peers.values()) if (p.connected) n++;
        return n;
    }

    private void finish() {
        if (closed) return;
        close();
        stopped.run();
    }

    void close() {
        if (closed) return;
        closed = true;
        main.removeCallbacksAndMessages(null);
        if (listener != null) listener.remove();
        for (Peer p : new ArrayList<>(peers.values())) p.drop(true);
        if (capture != null) {
            try { capture.stopCapture(); } catch (RuntimeException ignored) { }
            capture.dispose();
        }
        if (track != null) { track.removeSink(monitor); track.dispose(); }
        if (source != null) source.dispose();
        if (helper != null) helper.dispose();
        if (factory != null) factory.dispose();
        if (egl != null) egl.release();
    }

    private final class Peer implements PeerConnection.Observer, SdpObserver {
        final DocumentReference ref;
        final long created = SystemClock.elapsedRealtime();
        long seen = created;
        PeerConnection pc;
        boolean sent, answered, connected;

        Peer(DocumentReference ref) { this.ref = ref; }

        void open() {
            RTCConfiguration cfg = new RTCConfiguration(Collections.singletonList(
                IceServer.builder("stun:stun.l.google.com:19302").createIceServer()));
            cfg.sdpSemantics = SdpSemantics.UNIFIED_PLAN;
            cfg.bundlePolicy = BundlePolicy.MAXBUNDLE;
            pc = factory.createPeerConnection(cfg, this);
            if (pc == null) { drop(true); return; }
            pc.addTransceiver(track, new RtpTransceiver.RtpTransceiverInit(
                RtpTransceiver.RtpTransceiverDirection.SEND_ONLY, Collections.singletonList("live")));
            pc.createOffer(this, new MediaConstraints());
        }

        // Browser expects one SDP containing ICE candidates, without trickle messages.
        void publish() {
            if (pc == null || sent) return;
            SessionDescription local = pc.getLocalDescription();
            if (local == null || local.description.length() > 20000 || !local.description.contains("a=candidate:")) {
                drop(true);
                return;
            }
            sent = true;
            ref.update("offer", local.description, "estado", "ok", "vistoT", FieldValue.serverTimestamp())
                .addOnFailureListener(error -> drop(true));
        }

        void drop(boolean remove) {
            if (peers.get(ref.getId()) != this) return;
            peers.remove(ref.getId());
            if (pc != null) { pc.dispose(); pc = null; }
            if (remove) ref.delete();
        }

        public void onCreateSuccess(SessionDescription offer) {
            main.post(() -> { if (pc != null) pc.setLocalDescription(this, offer); });
        }
        public void onSetSuccess() {
            main.post(() -> { if (pc != null && !sent) main.postDelayed(this::publish, 4000); });
        }
        public void onCreateFailure(String error) { main.post(() -> drop(true)); }
        public void onSetFailure(String error) { main.post(() -> drop(true)); }
        public void onIceGatheringChange(IceGatheringState state) {
            if (state == IceGatheringState.COMPLETE) main.post(this::publish);
        }
        public void onConnectionChange(PeerConnectionState state) {
            main.post(() -> {
                connected = state == PeerConnectionState.CONNECTED;
                if (state == PeerConnectionState.FAILED || state == PeerConnectionState.CLOSED) drop(true);
            });
        }
        public void onSignalingChange(SignalingState s) {}
        public void onIceConnectionChange(IceConnectionState s) {}
        public void onIceConnectionReceivingChange(boolean value) {}
        public void onIceCandidate(IceCandidate c) {}
        public void onIceCandidatesRemoved(IceCandidate[] cs) {}
        public void onAddStream(MediaStream s) {}
        public void onRemoveStream(MediaStream s) {}
        public void onDataChannel(DataChannel channel) { main.post(() -> drop(true)); }
        public void onRenegotiationNeeded() {}
    }
}
