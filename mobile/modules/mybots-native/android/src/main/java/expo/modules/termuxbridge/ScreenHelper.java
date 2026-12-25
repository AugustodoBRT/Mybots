package expo.modules.termuxbridge;

import android.annotation.SuppressLint;
import android.content.AttributionSource;
import android.content.ComponentName;
import android.content.Context;
import android.content.ContextWrapper;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.hardware.input.InputManager;
import android.media.Image;
import android.media.ImageReader;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.MotionEvent;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/**
 * The bots' own screen. This class does not run inside the app: Android's shell user starts it from the app's APK (BotScreen builds the
 * command, WirelessAdb runs it), because only the shell may create a trusted virtual display and open other apps on it.
 *
 * It obeys only MyBots: it connects to the app on 127.0.0.1 and both sides prove they know a secret that came through its standard
 * input. It has a short, fixed list of operations and never runs a command that came from the outside.
 */
public final class ScreenHelper {
  private static final int PUBLIC = 1, OWN_CONTENT_ONLY = 1 << 3, SUPPORTS_TOUCH = 1 << 6, DESTROY_CONTENT_ON_REMOVAL = 1 << 8, TRUSTED = 1 << 10,
    OWN_DISPLAY_GROUP = 1 << 11, ALWAYS_UNLOCKED = 1 << 12, TOUCH_FEEDBACK_DISABLED = 1 << 13, OWN_FOCUS = 1 << 14, STEAL_TOP_FOCUS_DISABLED = 1 << 16;
  /** Without STEAL_TOP_FOCUS_DISABLED (Android 14+) every action of the bot would close the person's keyboard. */
  private static final int FLAGS = PUBLIC | OWN_CONTENT_ONLY | SUPPORTS_TOUCH | DESTROY_CONTENT_ON_REMOVAL | TRUSTED | OWN_DISPLAY_GROUP | ALWAYS_UNLOCKED
    | TOUCH_FEEDBACK_DISABLED | OWN_FOCUS | STEAL_TOP_FOCUS_DISABLED;
  // The same apps BotScreen's caller refuses, checked again here: nothing a bot asks for may open them.
  private static final Set<String> NEVER = new HashSet<>(Arrays.asList("com.mybots.app", "com.android.packageinstaller", "com.google.android.packageinstaller",
    "com.android.permissioncontroller", "com.google.android.permissioncontroller", "com.android.shell"));

  private static Context context;
  private static Object input;
  private static Method inject, onDisplay;
  private static Object tasks;
  private static VirtualDisplay display;
  private static ImageReader reader;
  private static Image latest;
  private static int width, height;
  private static final Object PICTURE = new Object();
  private static final ExecutorService WORK = Executors.newCachedThreadPool();

  private ScreenHelper() {}

  /** Arguments: the app's port on 127.0.0.1 and its version. Standard input: one line with the secret. */
  public static void main(String[] args) {
    try {
      if (android.os.Process.myUid() != 2000 || Build.VERSION.SDK_INT < 34) { System.exit(2); return; }
      Looper.prepareMainLooper();
      String secret = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)).readLine();
      if (secret == null || secret.length() < 32) { System.exit(2); return; }
      context = shellContext();
      prepareInput();
      int port = Integer.parseInt(args[0]); String version = args[1]; String apk = System.getenv("CLASSPATH");
      Thread link = new Thread(() -> stayConnected(port, version, apk, secret), "mybots-screen");
      link.start();
      Looper.loop();
    } catch (Throwable error) { error.printStackTrace(); System.exit(1); }
  }

  /** The app may be closed by Android and come back: the screen waits for it. After an update or an uninstall this copy is over. */
  private static void stayConnected(int port, String version, String apk, String secret) {
    long wait = 500;
    while (apk == null || new File(apk).exists()) {
      try (Socket socket = new Socket()) {
        socket.connect(new InetSocketAddress(InetAddress.getByAddress(new byte[]{127, 0, 0, 1}), port), 3000);
        socket.setTcpNoDelay(true);
        if (serve(socket, version, secret)) wait = 500;
      } catch (Exception ignored) { }
      SystemClock.sleep(wait); wait = Math.min(wait * 2, 30_000);
    }
    close(); System.exit(0);
  }

  private static String proof(String secret, String side, String challenge) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
    StringBuilder hex = new StringBuilder(); for (byte b : mac.doFinal((side + ":" + challenge).getBytes(StandardCharsets.UTF_8))) hex.append(String.format("%02x", b));
    return hex.toString();
  }

  private static boolean serve(Socket socket, String version, String secret) throws Exception {
    socket.setSoTimeout(5000);
    BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8)); OutputStream out = socket.getOutputStream();
    String first = in.readLine(); if (first == null) return false;
    byte[] random = new byte[32]; new SecureRandom().nextBytes(random); String mine = Base64.encodeToString(random, Base64.NO_WRAP);
    send(out, new JSONObject().put("proof", proof(secret, "helper", new JSONObject(first).getString("challenge"))).put("challenge", mine).put("version", version).put("pid", android.os.Process.myPid()));
    String second = in.readLine(); if (second == null) return false;
    JSONObject answer = new JSONObject(second);
    if (!MessageDigest.isEqual(proof(secret, "app", mine).getBytes(StandardCharsets.UTF_8), answer.optString("proof").getBytes(StandardCharsets.UTF_8))) return false;
    // The app was updated: it starts a helper of its own version.
    if (answer.optBoolean("leave")) { close(); System.exit(0); }
    socket.setSoTimeout(0);
    String line;
    while ((line = in.readLine()) != null) {
      JSONObject request = new JSONObject(line);
      WORK.execute(() -> {
        JSONObject reply = new JSONObject();
        try {
          reply.put("id", request.optInt("id"));
          try { reply.put("value", run(request)); } catch (Throwable error) { Throwable cause = error.getCause() == null ? error : error.getCause(); reply.put("error", cause.getMessage() == null ? cause.toString() : cause.getMessage()); }
          send(out, reply);
        } catch (Exception ignored) { try { socket.close(); } catch (Exception closed) { } }
      });
    }
    return true;
  }
  private static void send(OutputStream out, JSONObject message) throws Exception { byte[] bytes = (message + "\n").getBytes(StandardCharsets.UTF_8); synchronized (out) { out.write(bytes); out.flush(); } }

  private static JSONObject run(JSONObject request) throws Exception {
    JSONObject result = new JSONObject();
    switch (request.optString("op")) {
      case "ping": return result.put("display", id());
      case "create": create(request.getInt("width"), request.getInt("height"), request.getInt("dpi")); return result.put("display", id());
      case "open": return result.put("opened", open(request.getString("package"), request.getString("activity")));
      case "front": return result.put("package", front(request.optInt("display", id()))).put("person", front(0));
      case "move": return result.put("moved", move(request.optBoolean("toPerson")));
      case "key": return result.put("sent", key(request.getInt("code")));
      case "tap": return result.put("sent", swipe((float) request.getDouble("x"), (float) request.getDouble("y"), (float) request.optDouble("toX", request.getDouble("x")), (float) request.optDouble("toY", request.getDouble("y")), request.optLong("ms", 60)));
      case "frame": return frame(request.optInt("maxWidth", 480), request.optInt("quality", 60));
      case "grant": return result.put("granted", grant());
      case "close": close(); return result.put("closed", true);
      case "quit": close(); new Handler(Looper.getMainLooper()).postDelayed(() -> System.exit(0), 200); return result.put("closed", true);
      default: throw new IllegalArgumentException("unknown operation");
    }
  }

  // ---- the display

  private static synchronized int id() { return display == null ? -1 : display.getDisplay().getDisplayId(); }

  private static synchronized void create(int w, int h, int dpi) throws Exception {
    if (display != null && w == width && h == height) return;
    close();
    if (w < 320 || h < 480 || w > 2000 || h > 4000 || dpi < 120 || dpi > 640) throw new IllegalArgumentException("invalid size");
    width = w; height = h;
    HandlerThread frames = new HandlerThread("frames"); frames.start();
    reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 3);
    reader.setOnImageAvailableListener(source -> { synchronized (PICTURE) { try { Image next = source.acquireLatestImage(); if (next != null) { if (latest != null) latest.close(); latest = next; } } catch (IllegalStateException ignored) { } } }, new Handler(frames.getLooper()));
    Constructor<DisplayManager> constructor = DisplayManager.class.getDeclaredConstructor(Context.class); constructor.setAccessible(true);
    display = constructor.newInstance(context).createVirtualDisplay("MyBots", w, h, dpi, reader.getSurface(), FLAGS);
    if (display == null) throw new IllegalStateException("no display");
    // The bot writes straight into the fields: the keyboard would only cover the screen.
    try {
      Object windows = service("window", "android.view.IWindowManager$Stub");
      windows.getClass().getMethod("setDisplayImePolicy", int.class, int.class).invoke(windows, id(), 2);
    } catch (Throwable ignored) { }
  }

  private static synchronized void close() {
    if (display != null) { display.release(); display = null; }
    synchronized (PICTURE) { if (latest != null) { latest.close(); latest = null; } }
    if (reader != null) { reader.close(); reader = null; }
  }

  private static JSONObject frame(int maxWidth, int quality) throws Exception {
    JSONObject result = new JSONObject(); Bitmap full;
    synchronized (PICTURE) {
      if (latest == null) return result;
      Image.Plane plane = latest.getPlanes()[0]; int stride = plane.getRowStride() / plane.getPixelStride();
      Bitmap raw = Bitmap.createBitmap(stride, latest.getHeight(), Bitmap.Config.ARGB_8888); plane.getBuffer().rewind(); raw.copyPixelsFromBuffer(plane.getBuffer());
      full = stride == width ? raw : Bitmap.createBitmap(raw, 0, 0, width, latest.getHeight());
    }
    float scale = Math.min(1f, (float) Math.max(120, Math.min(maxWidth, 1080)) / full.getWidth());
    Bitmap small = scale < 1f ? Bitmap.createScaledBitmap(full, Math.round(full.getWidth() * scale), Math.round(full.getHeight() * scale), true) : full;
    ByteArrayOutputStream bytes = new ByteArrayOutputStream(); small.compress(Bitmap.CompressFormat.JPEG, Math.max(20, Math.min(quality, 90)), bytes);
    return result.put("image", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)).put("width", small.getWidth()).put("height", small.getHeight());
  }

  // ---- other apps

  /** Opens an app on the bots' screen. The one the person is looking at is never pulled away from them. */
  private static String open(String packageName, String activity) throws Exception {
    if (id() < 0) throw new IllegalStateException("no display");
    if (NEVER.contains(packageName)) throw new SecurityException("refused");
    if (packageName.equals(front(0))) return "in_use";
    String said = command("cmd", "activity", "start-activity", "-W", "--display", String.valueOf(id()), "-f", "0x10200000", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER",
      "-n", new ComponentName(packageName, activity).flattenToString());
    if (said.contains("Error") || said.contains("Exception")) throw new IllegalStateException(said.length() > 200 ? said.substring(0, 200) : said);
    return "ok";
  }

  /** Only the fixed programs above run here, each argument on its own: nothing goes through a command line. */
  private static String command(String... parts) throws Exception {
    Process process = new ProcessBuilder(parts).redirectErrorStream(true).start(); process.getOutputStream().close();
    StringBuilder out = new StringBuilder();
    Thread copy = new Thread(() -> { try (BufferedReader lines = new BufferedReader(new InputStreamReader(process.getInputStream()))) { String line; while ((line = lines.readLine()) != null) synchronized (out) { if (out.length() < 100_000) out.append(line).append('\n'); } } catch (Exception ignored) { } });
    copy.start();
    if (!process.waitFor(12, TimeUnit.SECONDS)) process.destroyForcibly();
    copy.join(500); synchronized (out) { return out.toString(); }
  }

  @SuppressLint("PrivateApi")
  private static Object service(String name, String stub) throws Exception {
    IBinder binder = (IBinder) Class.forName("android.os.ServiceManager").getMethod("getService", String.class).invoke(null, name);
    return Class.forName(stub).getMethod("asInterface", IBinder.class).invoke(null, binder);
  }
  private static synchronized Object tasks() throws Exception { if (tasks == null) tasks = service("activity_task", "android.app.IActivityTaskManager$Stub"); return tasks; }

  /** What is on top of a display: the visible task's id and app, or null. */
  private static Object top(int displayId) throws Exception {
    List<?> all = (List<?>) tasks().getClass().getMethod("getAllRootTaskInfosOnDisplay", int.class).invoke(tasks(), displayId);
    for (Object task : all) if (field(task, "visible") == Boolean.TRUE && field(task, "topActivity") != null) return task;
    return null;
  }
  private static Object field(Object source, String name) throws Exception { return source.getClass().getField(name).get(source); }
  private static String front(int displayId) throws Exception { Object task = displayId < 0 ? null : top(displayId); return task == null ? "" : ((ComponentName) field(task, "topActivity")).getPackageName(); }

  private static int lent = -1;
  /** "Assumir" brings the bot's app to the person's screen; "Devolver" takes that same app back. */
  private static synchronized boolean move(boolean toPerson) throws Exception {
    if (id() < 0) return false;
    if (toPerson) { Object task = top(id()); if (task == null) return false; lent = (Integer) field(task, "taskId"); }
    if (lent < 0) return false;
    tasks().getClass().getMethod("moveRootTaskToDisplay", int.class, int.class).invoke(tasks(), lent, toPerson ? 0 : id());
    if (toPerson) tasks().getClass().getMethod("setFocusedRootTask", int.class).invoke(tasks(), lent); else lent = -1;
    return true;
  }

  /** Lets MyBots turn wireless debugging and its own accessibility service back on after a restart. */
  private static boolean grant() throws Exception {
    String said = command("pm", "grant", "com.mybots.app", "android.permission.WRITE_SECURE_SETTINGS");
    if (!said.trim().isEmpty()) throw new IllegalStateException(said.length() > 200 ? said.substring(0, 200) : said);
    return true;
  }

  // ---- touches and keys, always on the bots' display

  private static void prepareInput() throws Exception {
    try { input = InputManager.class.getMethod("getInstance").invoke(null); } catch (Throwable missing) { input = context.getSystemService(Context.INPUT_SERVICE); }
    inject = input.getClass().getMethod("injectInputEvent", InputEvent.class, int.class); onDisplay = InputEvent.class.getMethod("setDisplayId", int.class);
  }
  private static boolean send(InputEvent event) throws Exception { int target = id(); if (target <= 0) throw new IllegalStateException("no display"); onDisplay.invoke(event, target); return (Boolean) inject.invoke(input, event, 0); }
  private static boolean key(int code) throws Exception {
    if (code != KeyEvent.KEYCODE_BACK && code != KeyEvent.KEYCODE_ENTER) throw new SecurityException("refused");
    boolean ok = true;
    for (int action : new int[]{KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP}) { long at = SystemClock.uptimeMillis(); ok &= send(new KeyEvent(at, at, action, code, 0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD)); }
    return ok;
  }
  private static boolean swipe(float x, float y, float toX, float toY, long ms) throws Exception {
    long start = SystemClock.uptimeMillis(), length = Math.max(30, Math.min(ms, 2000)); boolean ok = touch(start, MotionEvent.ACTION_DOWN, x, y);
    while (SystemClock.uptimeMillis() - start < length) { float done = (SystemClock.uptimeMillis() - start) / (float) length; if (x != toX || y != toY) ok &= touch(start, MotionEvent.ACTION_MOVE, x + (toX - x) * done, y + (toY - y) * done); SystemClock.sleep(16); }
    return ok & touch(start, MotionEvent.ACTION_UP, toX, toY);
  }
  private static boolean touch(long start, int action, float x, float y) throws Exception {
    MotionEvent event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, x, y, action == MotionEvent.ACTION_UP ? 0f : 1f, 1f, 0, 1f, 1f, 0, 0); event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
    try { return send(event); } finally { event.recycle(); }
  }

  /** The system context a plain shell process lacks, named as the shell (the same approach as scrcpy). */
  @SuppressLint({"PrivateApi", "DiscouragedPrivateApi"})
  private static Context shellContext() throws Exception {
    Class<?> type = Class.forName("android.app.ActivityThread"); Constructor<?> constructor = type.getDeclaredConstructor(); constructor.setAccessible(true); Object thread = constructor.newInstance();
    Field field = type.getDeclaredField("sCurrentActivityThread"); field.setAccessible(true); field.set(null, thread);
    field = type.getDeclaredField("mSystemThread"); field.setAccessible(true); field.setBoolean(thread, true);
    try {
      Constructor<?> configuration = Class.forName("android.app.ConfigurationController").getDeclaredConstructor(Class.forName("android.app.ActivityThreadInternal")); configuration.setAccessible(true);
      field = type.getDeclaredField("mConfigurationController"); field.setAccessible(true); field.set(thread, configuration.newInstance(thread));
    } catch (Throwable ignored) { }
    Method system = type.getDeclaredMethod("getSystemContext"); system.setAccessible(true);
    return new ContextWrapper((Context) system.invoke(thread)) {
      @Override public String getPackageName() { return "com.android.shell"; }
      @Override public String getOpPackageName() { return "com.android.shell"; }
      @Override public Context getApplicationContext() { return this; }
      @Override public AttributionSource getAttributionSource() { return new AttributionSource.Builder(2000).setPackageName("com.android.shell").build(); }
    };
  }
}
