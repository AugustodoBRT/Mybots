package teste;

import android.app.Instrumentation;
import android.content.Context;
import android.os.Bundle;
import java.io.*;
import java.lang.reflect.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * Só para teste: roda dentro do processo do MyBots (o Android só aceita porque os dois têm a mesma assinatura de teste) e entrega ao
 * código de verdade os comandos que o supervisor mandaria. Uma linha JSON por pedido, em 127.0.0.1:43301.
 */
public class Ponte extends Instrumentation {
  @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
  @Override public void onStart() {
    try (ServerSocket porta = new ServerSocket(43301, 8, InetAddress.getByAddress(new byte[]{127, 0, 0, 1}))) {
      while (true) { Socket s = porta.accept(); new Thread(() -> atende(s)).start(); }
    } catch (IOException e) { finish(1, new Bundle()); }
  }
  private void atende(Socket s) {
    try (s) {
      JSONObject pedido = new JSONObject(new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8)).readLine()), r = new JSONObject();
      try { r.put("valor", faz(pedido)); }
      catch (InvocationTargetException e) { r.put("erro", String.valueOf(e.getCause().getMessage())).put("tipo", e.getCause().getClass().getSimpleName()); }
      catch (Throwable e) { r.put("erro", e.toString()).put("tipo", "ponte"); }
      s.getOutputStream().write((r + "\n").getBytes(StandardCharsets.UTF_8));
    } catch (Exception ignored) { }
  }
  private Object objeto(String nome) throws Exception { return Class.forName("expo.modules.termuxbridge." + nome, true, getTargetContext().getClassLoader()).getField("INSTANCE").get(null); }
  private Object chama(Object o, String nome, Class<?>[] tipos, Object... args) throws Exception { Method m = o.getClass().getDeclaredMethod(nome, tipos); m.setAccessible(true); return m.invoke(o, args); }
  private Object faz(JSONObject p) throws Exception {
    Context c = getTargetContext().getApplicationContext(); Class<?>[] so = {Context.class};
    if (p.has("celular")) {
      JSONObject comando = p.getJSONObject("celular"); String op = comando.getString("op");
      boolean ja = op.equals("phoneStop") || op.equals("phoneEnd") || op.equals("phoneControl") || op.equals("phoneFrame");
      return chama(objeto("PhoneControl"), ja ? "immediate" : "run", new Class<?>[]{Context.class, JSONObject.class}, c, comando);
    }
    if (p.has("parear")) {
      Object parear = objeto("BotScreenPairing");
      switch (p.getString("parear")) {
        case "comeca": chama(parear, "begin", so, c); return true;
        case "estado": return new JSONObject((java.util.Map<?, ?>) chama(parear, "status", so, c));
        default: throw new IllegalArgumentException();
      }
    }
    Object tela = objeto("BotScreen");
    switch (p.getString("tela")) {
      case "comando": c.getSharedPreferences("mybots_screen", 0).edit().putBoolean("enabled", true).commit(); return new JSONObject().put("comando", chama(tela, "command", so, c)).put("segredo", chama(tela, "secret", so, c));
      case "semTeclas": chama(tela, "setKeysRefused", new Class<?>[]{boolean.class}, true); return true;
      case "liga": chama(tela, "start", so, c); return true;
      case "volta": chama(tela, "expect", so, c); return true;
      case "desliga": chama(tela, "stop", so, c); return true;
      case "estado": return new JSONObject().put("ligada", chama(tela, "getRunning", new Class<?>[0])).put("display", chama(tela, "getDisplay", new Class<?>[0])).put("porta", c.getSharedPreferences("mybots_screen", 0).getInt("port", 0))
        .put("permissao", c.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == 0);
      default: throw new IllegalArgumentException();
    }
  }
}
