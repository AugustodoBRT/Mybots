package teste;

import android.accessibilityservice.*;
import android.graphics.*;
import android.os.Bundle;
import android.util.SparseArray;
import android.view.accessibility.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

/** O mesmo tipo de serviço que o MyBots já usa (acessibilidade), agora olhando para outra tela. */
public class Maos extends AccessibilityService {
  static volatile Maos eu;
  @Override protected void onServiceConnected() { eu = this; }
  @Override public void onAccessibilityEvent(AccessibilityEvent e) {}
  @Override public void onInterrupt() {}

  static void junta(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> todos) { if (n == null) return; todos.add(n); for (int i = 0; i < n.getChildCount(); i++) junta(n.getChild(i), todos); }
  static List<AccessibilityNodeInfo> nos(int d) {
    List<AccessibilityNodeInfo> todos = new ArrayList<>(); SparseArray<List<AccessibilityWindowInfo>> telas = eu.getWindowsOnAllDisplays();
    if (telas.get(d) != null) for (AccessibilityWindowInfo w : telas.get(d)) junta(w.getRoot(), todos);
    return todos;
  }
  static AccessibilityNodeInfo acha(int d, boolean campo) { for (AccessibilityNodeInfo n : nos(d)) if (campo ? n.isEditable() : "android.widget.Button".contentEquals(n.getClassName() == null ? "" : n.getClassName())) return n; return null; }

  static String faz(String op, int d) throws Exception {
    if (eu == null) return "ERRO serviço desligado";
    if (op.equals("listar")) {
      StringBuilder s = new StringBuilder(); int n = 0; SparseArray<List<AccessibilityWindowInfo>> telas = eu.getWindowsOnAllDisplays();
      for (int i = 0; i < telas.size(); i++) s.append("tela ").append(telas.keyAt(i)).append(": ").append(telas.valueAt(i).size()).append(" janelas; ");
      for (AccessibilityNodeInfo no : nos(d)) { n++; if (no.getText() != null && s.length() < 300) s.append('<').append(no.getText()).append("> "); }
      return n + " elementos; " + s;
    }
    if (op.equals("escrever")) { AccessibilityNodeInfo n = acha(d, true); if (n == null) return "ERRO sem campo"; Bundle b = new Bundle(); b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, "Olá, ação não é só teste"); return "" + n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b); }
    if (op.equals("clicar")) { AccessibilityNodeInfo n = acha(d, false); return n == null ? "ERRO sem botão" : "" + n.performAction(AccessibilityNodeInfo.ACTION_CLICK); }
    final CountDownLatch fim = new CountDownLatch(1); final String[] r = {"ERRO sem resposta"};
    if (op.equals("gesto")) {
      AccessibilityNodeInfo n = acha(d, false); if (n == null) return "ERRO sem botão"; Rect q = new Rect(); n.getBoundsInScreen(q); Path p = new Path(); p.moveTo(q.centerX(), q.centerY());
      boolean foi = eu.dispatchGesture(new GestureDescription.Builder().setDisplayId(d).addStroke(new GestureDescription.StrokeDescription(p, 0, 60)).build(), new GestureResultCallback() {
        @Override public void onCompleted(GestureDescription g) { r[0] = "true"; fim.countDown(); }
        @Override public void onCancelled(GestureDescription g) { r[0] = "ERRO gesto cancelado"; fim.countDown(); }
      }, null);
      if (!foi) return "ERRO gesto recusado"; fim.await(4, TimeUnit.SECONDS); return r[0];
    }
    if (op.equals("foto")) {
      eu.takeScreenshot(d, Executors.newSingleThreadExecutor(), new TakeScreenshotCallback() {
        @Override public void onSuccess(ScreenshotResult s) {
          try (FileOutputStream o = new FileOutputStream(new File(eu.getExternalFilesDir(null), "foto.png"))) {
            Bitmap b = Bitmap.wrapHardwareBuffer(s.getHardwareBuffer(), s.getColorSpace()).copy(Bitmap.Config.ARGB_8888, false);
            b.compress(Bitmap.CompressFormat.PNG, 100, o); r[0] = "true " + b.getWidth() + "x" + b.getHeight();
          } catch (Exception e) { r[0] = "ERRO " + e; }
          fim.countDown();
        }
        @Override public void onFailure(int codigo) { r[0] = "ERRO foto recusada, código " + codigo; fim.countDown(); }
      });
      fim.await(4, TimeUnit.SECONDS); return r[0];
    }
    return "ERRO op";
  }
}
