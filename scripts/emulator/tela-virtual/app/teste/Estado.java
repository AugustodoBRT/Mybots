package teste;

import android.content.*;
import org.json.JSONObject;

/** O que cada app de teste viveu, lido pelo ajudante por broadcast. */
public class Estado extends BroadcastReceiver {
  static final StringBuffer eventos = new StringBuffer();
  static Campo tela; static int cliques, teclas; static int[] tecla = {0, 0}; static android.view.View botao; static volatile boolean mostrando;
  static void anota(String texto) { eventos.append(texto).append(' '); }
  static int[] centro(android.view.View v) { int[] p = new int[2]; v.getLocationOnScreen(p); return new int[]{p[0] + v.getWidth() / 2, p[1] + v.getHeight() / 2}; }

  @Override public void onReceive(Context c, Intent i) {
    final String op = i.getStringExtra("op");
    if ("zerar".equals(op)) { if (tela != null) tela.campo.setText(""); cliques = 0; teclas = 0; eventos.setLength(0); setResultData("{}"); return; }
    if ("ler".equals(op)) {
      try {
        JSONObject o = new JSONObject().put("cliques", cliques).put("teclas", teclas).put("teclaX", tecla[0]).put("teclaY", tecla[1]).put("eventos", eventos.toString()).put("teclado", mostrando && botao != null && botao.isShown());
        if (tela != null) {
          int[] a = centro(tela.campo), b = centro(tela.enviar);
          o.put("texto", tela.campo.getText().toString()).put("foco", tela.hasWindowFocus()).put("display", tela.getDisplay().getDisplayId())
            .put("campoX", a[0]).put("campoY", a[1]).put("enviarX", b[0]).put("enviarY", b[1]);
        }
        setResultData(o.toString());
      } catch (Exception e) { setResultData("{\"erro\":1}"); }
      return;
    }
    final int d = Integer.parseInt(i.getStringExtra("d")); final PendingResult r = goAsync();
    new Thread(() -> { String s; try { s = Maos.faz(op, d); } catch (Throwable e) { s = "ERRO " + e; } r.setResultData(s); r.finish(); }).start();
  }
}
