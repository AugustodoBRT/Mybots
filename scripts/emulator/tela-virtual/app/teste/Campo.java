package teste;

import android.app.Activity;
import android.os.Bundle;
import android.view.*;
import android.widget.*;

/** Um campo de texto e um botão: faz o papel do app da pessoa (tela principal) e do app do bot (tela virtual). */
public class Campo extends Activity {
  EditText campo; Button enviar;
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); Estado.tela = this;
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(40, 260, 40, 40);
    TextView t = new TextView(this); t.setTextSize(24); t.setText(getPackageName()); l.addView(t);
    campo = new EditText(this); campo.setContentDescription("campo"); campo.setTextSize(20); campo.setSingleLine(true); l.addView(campo, new LinearLayout.LayoutParams(-1, 220));
    enviar = new Button(this); enviar.setText("Enviar"); enviar.setOnClickListener(v -> { Estado.cliques++; enviar.setText("Enviado " + Estado.cliques); }); l.addView(enviar, new LinearLayout.LayoutParams(-1, 200));
    setContentView(l);
    if (getPackageName().endsWith("pessoa")) { getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING); campo.requestFocus(); }
  }
  @Override protected void onResume() { super.onResume(); Estado.anota("volta"); }
  @Override protected void onPause() { Estado.anota("PAUSA"); super.onPause(); }
  @Override protected void onStop() { Estado.anota("PAROU"); super.onStop(); }
  @Override protected void onDestroy() { Estado.anota("FIM"); super.onDestroy(); }
  @Override public void onTopResumedActivityChanged(boolean topo) { Estado.anota(topo ? "topo" : "SEM_TOPO"); }
  @Override public void onWindowFocusChanged(boolean foco) { Estado.anota(foco ? "foco" : "SEM_FOCO"); }
}
