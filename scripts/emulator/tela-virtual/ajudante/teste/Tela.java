package teste;

import android.content.*;
import android.graphics.*;
import android.hardware.display.*;
import android.hardware.input.InputManager;
import android.media.*;
import android.os.*;
import android.view.*;
import java.io.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.*;
import org.json.JSONObject;

/**
 * Roda como o usuário "shell" (o que a depuração sem fio dá, no estilo do Shizuku): cria a tela virtual, abre um app nela, toca,
 * digita e tira print, enquanto uma "pessoa" digita na tela principal. Diz o que funcionou e o que a pessoa sentiu.
 */
public class Tela {
  static final int L = 1080, A = 1920, DPI = 420; static final String SAIDA = "/data/local/tmp/saida/";
  static final int API = Build.VERSION.SDK_INT;

  // ---- contexto do shell, como o scrcpy faz
  static Context contexto() throws Exception {
    Class<?> at = Class.forName("android.app.ActivityThread"); Constructor<?> k = at.getDeclaredConstructor(); k.setAccessible(true); Object t = k.newInstance();
    Field f = at.getDeclaredField("sCurrentActivityThread"); f.setAccessible(true); f.set(null, t);
    f = at.getDeclaredField("mSystemThread"); f.setAccessible(true); f.setBoolean(t, true);
    if (API >= 31) try {
      Constructor<?> cc = Class.forName("android.app.ConfigurationController").getDeclaredConstructor(Class.forName("android.app.ActivityThreadInternal")); cc.setAccessible(true);
      f = at.getDeclaredField("mConfigurationController"); f.setAccessible(true); f.set(t, cc.newInstance(t));
    } catch (Throwable e) { System.out.println("(sem ConfigurationController: " + e + ")"); }
    Method g = at.getDeclaredMethod("getSystemContext"); g.setAccessible(true); final Context base = (Context) g.invoke(t);
    return new ContextWrapper(base) {
      @Override public String getPackageName() { return "com.android.shell"; }
      @Override public String getOpPackageName() { return "com.android.shell"; }
      @Override public Context getApplicationContext() { return this; }
      @Override public AttributionSource getAttributionSource() { return new AttributionSource.Builder(2000).setPackageName("com.android.shell").build(); }
    };
  }
  // ---- toques e teclas numa tela escolhida
  static Object entrada; static Method injeta, naTela;
  static void preparaEntrada(Context c) throws Exception {
    try { entrada = InputManager.class.getMethod("getInstance").invoke(null); } catch (Throwable e) { entrada = c.getSystemService(Context.INPUT_SERVICE); }
    injeta = entrada.getClass().getMethod("injectInputEvent", InputEvent.class, int.class); naTela = InputEvent.class.getMethod("setDisplayId", int.class);
  }
  static boolean manda(InputEvent e, int d) { try { naTela.invoke(e, d); return (Boolean) injeta.invoke(entrada, e, 0); } catch (Throwable x) { erroEntrada = String.valueOf(x.getCause() == null ? x : x.getCause()); return false; } }
  static volatile String erroEntrada = "";
  static boolean toca(int d, float x, float y) {
    long t = SystemClock.uptimeMillis(); boolean ok = true;
    for (int acao : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
      MotionEvent e = MotionEvent.obtain(t, SystemClock.uptimeMillis(), acao, x, y, acao == MotionEvent.ACTION_DOWN ? 1f : 0f, 1f, 0, 1f, 1f, 0, 0); e.setSource(InputDevice.SOURCE_TOUCHSCREEN);
      ok &= manda(e, d); e.recycle(); SystemClock.sleep(30);
    }
    return ok;
  }
  static boolean tecla(int d, int codigo) { boolean ok = true; for (int a : new int[]{0, 1}) { long t = SystemClock.uptimeMillis(); ok &= manda(new KeyEvent(t, t, a, codigo, 0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD), d); } return ok; }
  static boolean digita(int d, String texto) {
    KeyEvent[] teclas = KeyCharacterMap.load(KeyCharacterMap.VIRTUAL_KEYBOARD).getEvents(texto.toCharArray()); if (teclas == null) return false; boolean ok = true;
    for (KeyEvent e : teclas) { ok &= manda(KeyEvent.changeTimeRepeat(e, SystemClock.uptimeMillis(), 0), d); SystemClock.sleep(15); }
    return ok;
  }
  // ---- comandos e estado dos apps de teste
  static String sh(String... comando) {
    try { java.lang.Process p = new ProcessBuilder(comando).redirectErrorStream(true).start(); p.getOutputStream().close(); ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n; while ((n = p.getInputStream().read(b)) > 0) o.write(b, 0, n); p.waitFor(); return new String(o.toByteArray(), StandardCharsets.UTF_8).trim(); }
    catch (Exception e) { return "ERRO " + e; }
  }
  static String pede(String app, String op, int d) {
    String r = sh("cmd", "activity", "broadcast", "--receiver-foreground", "-n", "teste." + app + "/teste.Estado", "--es", "op", op, "--es", "d", "" + d);
    int i = r.indexOf("data=\""); return i < 0 ? "ERRO " + r : r.substring(i + 6, r.lastIndexOf('"'));
  }
  static JSONObject le(String app) { String s = pede(app, "ler", 0); try { return new JSONObject(s); } catch (Exception e) { return new JSONObject(); } }
  static String abre(int d, String... alvo) { List<String> c = new ArrayList<>(Arrays.asList("cmd", "activity", "start-activity", "-W", "--display", "" + d, "-f", "0x18000000")); c.addAll(Arrays.asList(alvo)); return sh(c.toArray(new String[0])).replace('\n', ' '); }
  /** Os apps à frente em cada tela, pelo próprio Android. */
  static String aFrente(int d) {
    int atual = -1; for (String l : sh("dumpsys", "activity", "activities").split("\n")) { l = l.trim();
      if (l.startsWith("Display #")) atual = Integer.parseInt(l.replaceAll("^Display #(\\d+).*", "$1"));
      if (atual == d && l.matches("(mResumedActivity|topResumedActivity|ResumedActivity)[:=].*")) return l.replaceAll(".* u\\d+ (\\S+).*", "$1"); }
    return "nenhum";
  }
  static void sai(String nome, boolean ok, String detalhe) { System.out.println("CHECK|" + API + "|" + (ok ? "ok" : "FALHOU") + "|" + nome + "|" + detalhe); }
  static void info(String nome, String detalhe) { System.out.println("CHECK|" + API + "|info|" + nome + "|" + detalhe); }
  static void dorme(long ms) { SystemClock.sleep(ms); }

  // ---- a imagem da tela virtual, sem passar pela tela principal
  static Image ultima; static int quadros;
  static String salva(String nome) {
    synchronized (Tela.class) {
      if (ultima == null) return "sem imagem";
      try (FileOutputStream o = new FileOutputStream(SAIDA + nome + ".png")) {
        Image.Plane p = ultima.getPlanes()[0]; Bitmap b = Bitmap.createBitmap(p.getRowStride() / p.getPixelStride(), A, Bitmap.Config.ARGB_8888); p.getBuffer().rewind(); b.copyPixelsFromBuffer(p.getBuffer());
        Set<Integer> cores = new HashSet<>(); for (int x = 20; x < L; x += 40) for (int y = 20; y < A; y += 40) cores.add(b.getPixel(x, y));
        b.compress(Bitmap.CompressFormat.PNG, 100, o); return cores.size() + " cores, " + quadros + " quadros";
      } catch (Exception e) { return "ERRO " + e; }
    }
  }
  static void principal(String nome) { sh("screencap", "-p", SAIDA + nome + ".png"); }

  // ---- a pessoa digitando na tela principal
  static class Pessoa extends Thread {
    final AtomicInteger toques = new AtomicInteger(); volatile boolean fim; final int x, y; Pessoa(int x, int y) { this.x = x; this.y = y; }
    @Override public void run() { while (!fim) { toca(0, x, y); toques.incrementAndGet(); dorme(120); } }
  }
  interface Trabalho { String faz(); }
  /** Roda o trabalho do bot enquanto a pessoa digita e compara as letras dela com os toques. */
  static void junto(String nome, Trabalho t) {
    boolean pronto = pessoaNaFrente(); pede("pessoa", "zerar", 0); JSONObject antes = le("pessoa"); if (!pronto) { System.out.println("CHECK|" + API + "|INVÁLIDO|" + nome + "|o teclado da pessoa não apareceu antes de começar"); } Pessoa p = new Pessoa(antes.optInt("teclaX"), antes.optInt("teclaY")); p.start(); dorme(800);
    String bot; try { bot = t.faz(); } catch (Throwable e) { bot = "ERRO " + e; }
    dorme(800); p.fim = true; try { p.join(); } catch (InterruptedException e) {} dorme(300);
    JSONObject d = le("pessoa"); int letras = d.optString("texto").length(), toques = p.toques.get(); String eventos = d.optString("eventos").trim();
    sai(nome + ": bot", !bot.contains("ERRO"), bot);
    sai(nome + ": pessoa", letras == toques && toques > 5 && !eventos.matches(".*(SEM_FOCO|SEM_TOPO|PAUSA|PAROU|SOME).*"), "letras " + letras + " de " + toques + "; foco=" + d.optBoolean("foco") + "; " + (eventos.isEmpty() ? "nada mudou" : eventos));
  }
  /** Põe o app da pessoa na frente, com o teclado aberto: sem isso a medida não vale. */
  static boolean pessoaNaFrente() {
    for (int i = 0; i < 4; i++) {
      sh("cmd", "activity", "start-activity", "-W", "--display", "0", "-f", "0x10000000", "-n", "teste.pessoa/teste.Campo"); dorme(500);
      JSONObject o = le("pessoa"); if (!o.optBoolean("teclado") || !o.optBoolean("foco")) { toca(0, o.optInt("campoX"), o.optInt("campoY")); dorme(700); o = le("pessoa"); }
      if (o.optBoolean("teclado") && o.optInt("teclaX") > 0) return true;
    }
    return false;
  }

  static int flags(int modo) {                                                  // 0 simples, 1 foco próprio, 2 foco próprio e sem roubar o da pessoa
    boolean propria = modo > 0;
    int f = 1 | 1 << 3 | 1 << 6 | 1 << 8;                                     // pública, só o conteúdo dela, com toque, apaga o conteúdo ao sair
    if (API >= 33) f |= 1 << 10 | 1 << 12 | 1 << 13 | (propria ? 1 << 11 : 0); // confiável, sempre desbloqueada, sem marca de toque, grupo próprio
    if (API >= 34 && propria) f |= 1 << 14;                                     // foco próprio
    if (API >= 34 && modo == 2) f |= 1 << 16;                                  // nunca rouba o foco da tela principal
    return f;
  }
  static void teclado(int d, int politica) throws Exception {
    Object wm = Class.forName("android.view.IWindowManager$Stub").getMethod("asInterface", IBinder.class).invoke(null, Class.forName("android.os.ServiceManager").getMethod("getService", String.class).invoke(null, "window"));
    if (API >= 31) wm.getClass().getMethod("setDisplayImePolicy", int.class, int.class).invoke(wm, d, politica); else wm.getClass().getMethod("setShouldShowIme", int.class, boolean.class).invoke(wm, d, politica == 0);
  }
  static VirtualDisplay cria(DisplayManager dm, ImageReader leitor, int flags) {
    try { return dm.createVirtualDisplay("mybots-teste", L, A, DPI, leitor.getSurface(), flags); } catch (Throwable e) { sai("criar a tela virtual", false, String.valueOf(e)); return null; }
  }
  static String toqueETeclas(int d) {
    pede("alvo", "zerar", 0); JSONObject o = le("alvo"); toca(d, o.optInt("campoX"), o.optInt("campoY")); dorme(700); boolean k = digita(d, "ola bot"); dorme(300); toca(d, o.optInt("enviarX"), o.optInt("enviarY")); dorme(500);
    JSONObject f = le("alvo"); boolean ok = f.optString("texto").equals("ola bot") && f.optInt("cliques") == 1; return (ok ? "" : "ERRO ") + "campo='" + f.optString("texto") + "' cliques=" + f.optInt("cliques") + (k ? "" : " " + erroEntrada);
  }
  static String acessibilidade(int d) {
    pede("alvo", "zerar", 0); String w = pede("alvo", "escrever", d); dorme(200); String c = pede("alvo", "clicar", d); dorme(200); String g = pede("alvo", "gesto", d); dorme(400);
    JSONObject f = le("alvo"); boolean ok = f.optString("texto").startsWith("Olá, ação") && f.optInt("cliques") == 2; return (ok ? "" : "ERRO ") + "campo='" + f.optString("texto") + "' cliques=" + f.optInt("cliques") + " (escrever " + w + ", clicar " + c + ", gesto " + g + ")";
  }

  public static void main(String[] args) {
    Looper.prepareMainLooper(); int saida = 0;
    try { tudo(contexto()); } catch (Throwable e) { e.printStackTrace(System.out); saida = 1; }
    System.out.flush(); System.exit(saida);
  }
  static void tudo(Context c) throws Exception {
    new File(SAIDA).mkdirs(); preparaEntrada(c);
    Constructor<?> k = DisplayManager.class.getDeclaredConstructor(Context.class); k.setAccessible(true); DisplayManager dm = (DisplayManager) k.newInstance(c);
    HandlerThread fio = new HandlerThread("quadros"); fio.start(); ImageReader leitor = ImageReader.newInstance(L, A, PixelFormat.RGBA_8888, 4);
    leitor.setOnImageAvailableListener(r -> { synchronized (Tela.class) { Image i = r.acquireLatestImage(); if (i != null) { if (ultima != null) ultima.close(); ultima = i; quadros++; } } }, new Handler(fio.getLooper()));

    pessoaNaFrente(); info("usuário", "uid " + android.os.Process.myUid()); JSONObject eu = le("pessoa"); principal("01-principal-antes");
    info("estado da pessoa", eu.toString()); junto("sem bot (controle)", () -> { dorme(2500); return "parado"; });

    for (int m : API >= 34 ? new int[]{1, 2} : new int[]{0, 1}) {
      final String modo = new String[]{"simples", "foco próprio", "não rouba foco"}[m], arq = "modo" + m + "-"; final VirtualDisplay v = cria(dm, leitor, flags(m)); if (v == null) continue; final int d = v.getDisplay().getDisplayId();
      sai(modo + ": criar", true, "tela " + d + ", flags " + Integer.toHexString(v.getDisplay().getFlags()));
      try { teclado(d, 2); info(modo + ": esconder o teclado dela", "aceito"); } catch (Throwable e) { info(modo + ": esconder o teclado dela", "" + (e.getCause() == null ? e : e.getCause())); }
      junto(modo + ": abrir app", () -> { String r = abre(d, "-n", "teste.alvo/teste.Campo"); dorme(1000); return (le("alvo").optInt("display", -1) == d ? "" : "ERRO ") + "na tela " + le("alvo").optInt("display", -1) + " " + (r.contains("Error") ? r : ""); });
      info(modo + ": ler por acessibilidade", pede("alvo", "listar", d)); info(modo + ": foto por acessibilidade", pede("alvo", "foto", d)); sh("cp", "/sdcard/Android/data/teste.alvo/files/foto.png", SAIDA + arq + "foto-acessibilidade.png");
      junto(modo + ": acessibilidade", () -> acessibilidade(d));
      junto(modo + ": só texto e clique por acessibilidade", () -> { pede("alvo", "zerar", 0); pede("alvo", "escrever", d); dorme(300); pede("alvo", "clicar", d); dorme(300); JSONObject f = le("alvo"); return (f.optInt("cliques") == 1 && f.optString("texto").startsWith("Olá") ? "" : "ERRO ") + f.optString("texto") + " " + f.optInt("cliques"); });
      junto(modo + ": toque e teclas", () -> toqueETeclas(d)); principal(arq + "principal"); String s = salva(arq + "virtual"); sai(modo + ": print", s.contains("cores") && !s.startsWith("1 "), s);
      if (m > 0) extras(d);
      v.release(); dorme(1200); String resta = sh("sh", "-c", "dumpsys activity activities | grep -c 'ActivityRecord.*teste.alvo'"); sai(modo + ": fechar a tela", aFrente(0).contains("teste.pessoa"), "à frente: " + aFrente(0) + "; registros do app do bot que restaram: " + resta);
    }
  }
  static String energia() { return sh("sh", "-c", "dumpsys power | grep -iE 'wakefulness' | grep -viE 'changing|lock|reason' | tr -s ' \\n' ' '; dumpsys display | grep -oE 'mScreenState=[A-Z]+|mGlobalDisplayState=[A-Z]+' | tr '\\n' ' '"); }
  static void extras(int d) {
    // Um app de verdade, com a pessoa digitando.
    junto("app real (Ajustes)", () -> { abre(d, "-a", "android.settings.SETTINGS"); dorme(1500); String f = aFrente(d); return (f.contains("settings") ? "" : "ERRO ") + "à frente na virtual: " + f; }); salva("app-real-virtual");
    // O mesmo app aberto nas duas: a pessoa já está nele e o bot o abre.
    abre(d, "-n", "teste.alvo/teste.Campo"); dorme(500); sh("am", "force-stop", "com.android.settings"); sh("cmd", "activity", "start-activity", "-W", "--display", "0", "-a", "android.settings.SETTINGS"); dorme(1000); String antes = aFrente(0);
    abre(d, "-a", "android.settings.SETTINGS"); dorme(1200); sai("mesmo app nas duas telas", aFrente(0).contains("settings") && aFrente(d).contains("settings"), "principal antes: " + antes + "; principal: " + aFrente(0) + "; virtual: " + aFrente(d)); principal("mesmo-app-principal");
    // Celular apagado e depois com senha.
    abre(d, "-n", "teste.alvo/teste.Campo"); dorme(500);
    sh("input", "keyevent", "223"); dorme(1500); String acordado = energia(); String r = toqueETeclas(d); String a = acessibilidade(d); sai("celular apagado: toque e teclas", !r.contains("ERRO"), acordado.trim() + "; " + r); sai("celular apagado: acessibilidade", !a.contains("ERRO"), a); info("celular apagado: print", salva("apagado-virtual"));
    info("depois disso", energia());
    sh("input", "keyevent", "224"); sh("wm", "dismiss-keyguard"); dorme(500); sh("locksettings", "set-pin", "1234"); sh("input", "keyevent", "223"); dorme(1500);
    r = toqueETeclas(d); a = acessibilidade(d); sai("bloqueado com senha: toque e teclas", !r.contains("ERRO"), r); sai("bloqueado com senha: acessibilidade", !a.contains("ERRO"), a); info("bloqueado com senha: abrir app", abre(d, "-a", "android.settings.SETTINGS") + " → " + aFrente(d)); info("bloqueado com senha: print", salva("bloqueado-virtual"));
    sh("input", "keyevent", "224"); dorme(500); principal("bloqueado-principal"); info("tirar a senha", sh("locksettings", "clear", "--old", "1234")); sh("wm", "dismiss-keyguard"); dorme(800); pessoaNaFrente();
  }
}
