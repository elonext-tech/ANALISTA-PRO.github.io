package com.analistapro.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import com.google.firebase.Timestamp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.firestore.CollectionReference;
import com.google.firebase.firestore.DocumentReference;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FieldValue;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.FirebaseFirestoreException;
import com.google.firebase.firestore.ListenerRegistration;
import com.google.firebase.firestore.MetadataChanges;
import com.google.firebase.firestore.Source;
import java.util.HashMap;
import java.util.Map;

/** Owns one consent grant. No screen capture or publishing after a service restart. */
public final class LiveService extends Service {
    static volatile boolean active;
    static volatile String status = "Pronto para transmitir";
    private static final String STOP = "com.analistapro.app.STOP_LIVE";
    private static final String CHANNEL = "analista_live";
    private static final long MAX_DURATION = 4L * 60 * 60 * 1000;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable timeout = () -> finishLive("Não foi possível iniciar a transmissão.");
    private final Runnable offline = () -> finishLive("Sem conexão com o servidor.");
    private FirebaseFirestore db;
    private FirebaseAuth auth;
    private FirebaseAuth.AuthStateListener account;
    private ListenerRegistration permission, session;
    private String uid, camp, title;
    private DocumentReference live;
    private Timestamp started;
    private Sender sender;
    private boolean closed, publishing, owner;
    private int limit = 8;

    @Override public IBinder onBind(Intent intent) { return null; }

    private void foreground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Transmissão de tela",
                NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 1,
                new Intent(this, LiveService.class).setAction(STOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification notification = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.presence_video_online)
                .setContentTitle("Analista Pro Live")
                .setContentText("Compartilhamento de tela • Toque para encerrar")
                .setContentIntent(stop).setOngoing(true)
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_media_pause, "Encerrar", stop).build())
                .build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(1218, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else startForeground(1218, notification);
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent == null || STOP.equals(intent.getAction())) {
            finishLive("Transmissão encerrada.");
            return START_NOT_STICKY;
        }
        if (closed || active) return START_NOT_STICKY;
        active = true;
        status = "Conferindo autorização…";
        try {
            foreground();
            auth = FirebaseAuth.getInstance();
            db = FirebaseFirestore.getInstance();
            FirebaseUser user = auth.getCurrentUser();
            Intent projection = intent.getParcelableExtra("projection");
            camp = intent.getStringExtra("camp");
            String name = intent.getStringExtra("nome");
            if (user == null || user.isAnonymous() || projection == null ||
                    !owns(user.getUid(), camp)) {
                finishLive("Abra a live pelo campeonato da sua conta.");
                return START_NOT_STICKY;
            }
            uid = user.getUid();
            title = name == null || name.trim().isEmpty() ? "X-Treino ao vivo" : name.trim();
            if (title.length() > 80) {
                title = title.substring(0, Character.isHighSurrogate(title.charAt(79)) ? 79 : 80);
            }
            live = db.collection("lives").document(uid);
            account = a -> {
                FirebaseUser current = a.getCurrentUser();
                if (current == null || current.isAnonymous() || !uid.equals(current.getUid()))
                    finishLive("A conta mudou. Transmissão encerrada.");
            };
            auth.addAuthStateListener(account);
            main.postDelayed(timeout, 45000);
            authorize(projection);
        } catch (RuntimeException e) {
            finishLive("Não foi possível compartilhar a tela. Confira as permissões.");
        }
        return START_NOT_STICKY;
    }

    static boolean owns(String uid, String camp) {
        if (uid == null || uid.isEmpty() || camp == null || camp.length() > 120) return false;
        String base = "pc-" + uid;
        return camp.equals(base) || (camp.startsWith(base + "__") &&
                camp.substring(base.length() + 2).matches("[a-zA-Z0-9_-]{1,40}"));
    }

    private void authorize(Intent projection) {
        CollectionReference grants = db.collection("liveTransmissores");
        // Only the application owner can list grants under the production rules.
        grants.limit(1).get(Source.SERVER).addOnCompleteListener(result -> {
            if (closed) return;
            owner = result.isSuccessful();
            if (owner) {
                capture(projection);
                return;
            }
            Exception error = result.getException();
            if (!(error instanceof FirebaseFirestoreException) ||
                    ((FirebaseFirestoreException) error).getCode() !=
                            FirebaseFirestoreException.Code.PERMISSION_DENIED) {
                finishLive("Falha ao consultar a autorização.");
                return;
            }
            permission = grants.document(uid).addSnapshotListener(MetadataChanges.INCLUDE, (doc, ex) -> {
                if (closed) return;
                if (ex != null || doc == null) {
                    finishLive("Falha ao consultar a autorização.");
                    return;
                }
                if (doc.getMetadata().isFromCache() || doc.getMetadata().hasPendingWrites()) return;
                if (!"aprovado".equals(doc.get("status")) || !(doc.get("aceiteEm") instanceof Timestamp)) {
                    finishLive("Conta sem autorização para transmitir.");
                    return;
                }
                Object value = doc.get("limite");
                int next = value instanceof Long ? (int) Math.min(8L, (Long) value) : 8;
                if (next < 1 || (sender != null && next < limit)) {
                    finishLive("Limite alterado. Inicie a live novamente.");
                    return;
                }
                if (sender == null) {
                    limit = next;
                    capture(projection);
                }
            });
        });
    }

    private void capture(Intent projection) {
        status = "Aguardando imagem da tela…";
        try {
            sender = new Sender(this, projection, () -> main.post(this::publish),
                    () -> main.post(() -> finishLive("Captura de tela encerrada.")));
            sender.start();
        } catch (Exception e) {
            finishLive("Falha ao iniciar a captura. Autorize a tela novamente.");
        }
    }

    private void publish() {
        if (closed || publishing) return;
        publishing = true;
        status = "Conectando ao campeonato…";
        Map<String, Object> data = new HashMap<>();
        data.put("status", "live");
        data.put("titulo", title);
        data.put("campeonatoId", camp);
        data.put("inicio", FieldValue.serverTimestamp());
        // A transaction cannot queue an offline start for a later reconnect.
        db.runTransaction(tx -> {
            DocumentSnapshot previous = tx.get(live);
            Object time = previous.get("inicio");
            if ("live".equals(previous.get("status")) && time instanceof Timestamp &&
                    System.currentTimeMillis() - ((Timestamp) time).toDate().getTime() < MAX_DURATION)
                return false;
            tx.set(live, data);
            return true;
        }).addOnCompleteListener(result -> {
            if (!result.isSuccessful() || !Boolean.TRUE.equals(result.getResult())) {
                finishLive(result.isSuccessful() ? "Encerre a live anterior antes de começar." :
                        "Não foi possível publicar a live. Confira a conexão e a autorização.");
                return;
            }
            live.get(Source.SERVER).addOnSuccessListener(doc -> {
                if (!matches(doc) || !(doc.get("inicio") instanceof Timestamp)) {
                    finishLive("A sessão foi encerrada.");
                    return;
                }
                started = doc.getTimestamp("inicio");
                if (closed) { unpublish(); return; }
                main.removeCallbacks(timeout);
                main.postDelayed(() -> finishLive("Limite de quatro horas atingido."), MAX_DURATION);
                session = live.addSnapshotListener(MetadataChanges.INCLUDE, (current, error) -> {
                    if (closed) return;
                    if (error != null || current == null || !matches(current) ||
                            !started.equals(current.get("inicio"))) {
                        finishLive("Sessão encerrada ou substituída.");
                        return;
                    }
                    main.removeCallbacks(offline);
                    if (current.getMetadata().isFromCache()) main.postDelayed(offline, 60000);
                });
                sender.listen(db.collection("liveSinal").document(uid).collection("espectadores"), limit);
                updateStatus();
            }).addOnFailureListener(e -> finishLive("Falha ao confirmar a live no servidor."));
        });
    }

    private boolean matches(DocumentSnapshot doc) {
        return "live".equals(doc.get("status")) && camp.equals(doc.get("campeonatoId"))
                && title.equals(doc.get("titulo"));
    }

    private void updateStatus() {
        if (closed) return;
        status = "Ao vivo • " + sender.count() + "/" + limit + " espectadores";
        main.postDelayed(this::updateStatus, 2000);
    }

    private void unpublish() {
        Timestamp expected = started;
        if (expected == null) return;
        db.runTransaction(tx -> {
            DocumentSnapshot doc = tx.get(live);
            if (matches(doc) && expected.equals(doc.get("inicio")))
                tx.update(live, "status", "off", "fim", FieldValue.serverTimestamp(), "motivo", "parou");
            return null;
        });
    }

    private void finishLive(String message) {
        if (closed) return;
        closed = true;
        active = false;
        status = message;
        main.removeCallbacksAndMessages(null);
        if (permission != null) permission.remove();
        if (session != null) session.remove();
        if (account != null) auth.removeAuthStateListener(account);
        if (sender != null) sender.close();
        unpublish();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        finishLive("Transmissão encerrada.");
        super.onDestroy();
    }
}
