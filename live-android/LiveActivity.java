package com.analistapro.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.os.*;
import android.view.*;
import android.widget.*;
import com.google.android.gms.auth.api.signin.*;
import com.google.android.gms.common.api.ApiException;
import com.google.firebase.auth.*;
import com.google.firebase.firestore.*;
import static com.google.firebase.firestore.Source.SERVER;

public final class LiveActivity extends Activity {
    private String camp, title;
    private TextView message;
    private Button action;
    private boolean busy, running;
    private final Handler timer = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        public void run() {
            if (LiveService.active || running) {
                running = LiveService.active;
                message.setText(LiveService.status);
                action.setEnabled(true);
                action.setText(running ? "Encerrar transmissão" : "Preparar transmissão");
            }
            timer.postDelayed(this, 800);
        }
    };

    private TextView label(LinearLayout root, String text, int size) {
        TextView v = new TextView(this);
        v.setText(text);
        v.setTextColor(Color.WHITE);
        v.setTextSize(size);
        v.setGravity(Gravity.CENTER);
        v.setPadding(0,24,0,24);
        root.addView(v);
        return v;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (getIntent().getData() == null) { finish(); return; }
        camp = getIntent().getData().getQueryParameter("camp");
        title = getIntent().getData().getQueryParameter("nome");
        if (camp == null || title == null) { finish(); return; }
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(0xff071524);
        LinearLayout root = new LinearLayout(this);
        root.setPadding(48,80,48,80);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        scroll.addView(root);
        label(root,"ANALISTA PRO  •  LIVE",22).setTextColor(0xff55d9ff);
        label(root,title,26);
        label(root,"720p  •  30 fps  •  Sem áudio",15);
        message = label(root,"Use a conta Google do organizador. Ative Não perturbe e compartilhe apenas o jogo quando possível. A tela pode mostrar dados privados.",16);
        action = new Button(this);
        action.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff55d9ff));
        action.setTextColor(0xff061321);
        action.setText("Preparar transmissão");
        action.setOnClickListener(v -> {
            if (LiveService.active) {
                stopService(new Intent(this, LiveService.class));
            } else if (!busy) {
                busy = true;
                action.setEnabled(false);
                message.setText("Confirmando a conta…");
                GoogleSignInOptions opt = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                    .requestIdToken(getString(R.string.google_web_client_id)).requestEmail().build();
                startActivityForResult(GoogleSignIn.getClient(this,opt).getSignInIntent(),1);
            }
        });
        root.addView(action, -1, -2);
        label(root,"Voltar ao aplicativo",16).setOnClickListener(v -> finish());
        setContentView(scroll);
        if (state == null && Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},3);
        }
    }

    private void fail(String reason) {
        busy = false;
        action.setEnabled(true);
        message.setText(reason);
    }

    private void authorize(FirebaseUser user) {
        String uid = user.getUid();
        if (!LiveService.owns(uid, camp)) {
            fail("Entre com a conta Google do dono deste campeonato.");
            return;
        }
        CollectionReference auth = FirebaseFirestore.getInstance().collection("liveTransmissores");
        auth.document(uid).get(SERVER).addOnCompleteListener(this,t -> {
            if (t.isSuccessful() && "aprovado".equals(t.getResult().get("status"))
                    && t.getResult().get("aceiteEm") instanceof com.google.firebase.Timestamp) {
                capture();
            } else {
                auth.limit(1).get(SERVER).addOnCompleteListener(this,a -> {
                    if (a.isSuccessful()) capture();
                    else fail("Não foi possível confirmar a autorização. Confira a conexão e a aprovação do administrador.");
                });
            }
        });
    }

    private void capture() {
        message.setText("Confirme no Android o que deseja compartilhar.");
        startActivityForResult(getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(),2);
    }

    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        if (code == 1) {
            try {
                String token = GoogleSignIn.getSignedInAccountFromIntent(data).getResult(ApiException.class).getIdToken();
                if (token == null) { fail("Google não retornou uma credencial."); return; }
                FirebaseAuth.getInstance().signInWithCredential(GoogleAuthProvider.getCredential(token,null))
                    .addOnCompleteListener(this,t -> {
                        if (t.isSuccessful()) authorize(t.getResult().getUser());
                        else fail("Falha ao confirmar a conta no Firebase.");
                    });
            } catch (ApiException e) { fail("Login Google cancelado ou indisponível ("+e.getStatusCode()+")."); }
        } else if (code == 2) {
            if (result != RESULT_OK || data == null) { fail("Compartilhamento cancelado."); return; }
            busy = false;
            try {
                startForegroundService(new Intent(this,LiveService.class).putExtra("camp",camp)
                    .putExtra("nome",title).putExtra("projection",data));
                running = true;
            } catch (RuntimeException e) { fail("O Android bloqueou a captura. Tente com o aplicativo aberto."); }
        }
    }

    @Override protected void onResume() { super.onResume(); timer.post(refresh); }
    @Override protected void onPause() { timer.removeCallbacks(refresh); super.onPause(); }
}
