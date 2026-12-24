package teste;

import android.inputmethodservice.InputMethodService;
import android.view.*;
import android.view.inputmethod.*;
import android.widget.*;

/** Teclado de uma tecla só, com a posição conhecida: cada toque nele é uma letra que a pessoa digitou de verdade. */
public class Teclado extends InputMethodService {
  @Override public View onCreateInputView() {
    Button b = new Button(this); b.setText("a"); b.setMinimumHeight(500); b.setHeight(500);
    b.setOnTouchListener((v, e) -> { if (e.getAction() == MotionEvent.ACTION_DOWN) { Estado.teclas++; InputConnection c = getCurrentInputConnection(); if (c != null) c.commitText("a", 1); } return true; });
    b.getViewTreeObserver().addOnGlobalLayoutListener(() -> { if (b.getWidth() > 0) Estado.tecla = Estado.centro(b); });
    Estado.botao = b; return b;
  }
  @Override public boolean onEvaluateInputViewShown() { super.onEvaluateInputViewShown(); return true; }
  @Override public boolean onEvaluateFullscreenMode() { return false; }
  @Override public void onStartInput(EditorInfo e, boolean de_novo) { super.onStartInput(e, de_novo); Estado.anota("[teclado:" + e.packageName + "]"); }
  @Override public void onWindowShown() { super.onWindowShown(); Estado.mostrando = true; Estado.anota("[teclado aparece]"); }
  @Override public void onWindowHidden() { super.onWindowHidden(); Estado.mostrando = false; Estado.anota("[TECLADO SOME]"); }
}
