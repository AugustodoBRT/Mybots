package expo.modules.termuxbridge

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Base64
import expo.modules.termuxbridge.adb.WirelessAdb
import org.json.JSONObject
import java.io.BufferedReader
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * The app's side of the bots' own screen: it starts ScreenHelper (as Android's shell, through the phone's own wireless debugging), keeps
 * the connection to it and passes on the few things it does. Seeing, tapping and typing on that screen stay with the accessibility
 * service (MyBotsAccess), as on the person's screen. Without the helper everything works as before, on the person's screen.
 */
internal object BotScreen {
  /** How long the bots' apps stay open after a turn: enough for the person to help and hand back. */
  private const val KEEP_MS = 15 * 60_000L
  private class Link(val socket: Socket, val out: OutputStream) { val waiting = ConcurrentHashMap<Int, CompletableFuture<JSONObject>>() }

  @Volatile private var link: Link? = null
  @Volatile private var server: ServerSocket? = null
  @Volatile var display = -1; private set
  @Volatile var width = 0; private set
  @Volatile var height = 0; private set
  /** The bot's app is on the person's screen now ("Assumir"). */
  @Volatile var lent = false; private set
  /** This phone refused a key on the bots' screen; tried again at the next turn, in case the person turned the option on. */
  @Volatile var keysRefused = false
  private val ids = AtomicInteger()
  private val main = Handler(Looper.getMainLooper())
  private val starting = Any()

  val running: Boolean get() = link != null

  private fun prefs(context: Context) = context.getSharedPreferences("mybots_screen", Context.MODE_PRIVATE)
  fun enabled(context: Context) = prefs(context).getBoolean("enabled", false)
  private fun version(context: Context) = context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode.toString()

  @Synchronized private fun secret(context: Context): String = prefs(context).getString("secret", null) ?: ByteArray(32).also { SecureRandom().nextBytes(it) }
    .joinToString("") { "%02x".format(it) }.also { prefs(context).edit().putString("secret", it).commit() }

  private fun proof(secret: String, side: String, challenge: String): String {
    val mac = Mac.getInstance("HmacSHA256"); mac.init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
    return mac.doFinal("$side:$challenge".toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
  }

  /** Listens on 127.0.0.1, on the same port every time: a helper that outlived the app finds it again. */
  @Synchronized private fun listen(context: Context): Int {
    server?.takeIf { !it.isClosed }?.let { return it.localPort }
    val loopback = InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1)); val saved = prefs(context).getInt("port", 0)
    val open = (try { ServerSocket(saved, 4, loopback) } catch (_: Exception) { ServerSocket(0, 4, loopback) })
    prefs(context).edit().putInt("port", open.localPort).commit()
    server = open; val app = context.applicationContext
    Thread({ while (!open.isClosed) try { val socket = open.accept(); Thread({ meet(app, socket) }, "mybots-screen").apply { isDaemon = true; start() } } catch (_: Exception) { Thread.sleep(200) } }, "mybots-screen-door").apply { isDaemon = true; start() }
    return open.localPort
  }

  /** Any app may knock on this port: only who proves the secret gets in, and the app proves it back. */
  private fun meet(context: Context, socket: Socket) {
    var mine: Link? = null
    try {
      socket.soTimeout = 5000; socket.tcpNoDelay = true
      val input = socket.getInputStream().bufferedReader(Charsets.UTF_8); val out = socket.getOutputStream(); val secret = secret(context)
      val challenge = Base64.encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) }, Base64.NO_WRAP)
      send(out, JSONObject().put("challenge", challenge))
      val answer = JSONObject(line(input) ?: return)
      if (!MessageDigest.isEqual(proof(secret, "helper", challenge).toByteArray(), answer.optString("proof").toByteArray())) return
      val leave = answer.optString("version") != version(context) || !enabled(context)
      send(out, JSONObject().put("proof", proof(secret, "app", answer.getString("challenge"))).put("leave", leave))
      if (leave) return
      socket.soTimeout = 0
      val next = Link(socket, out); mine = next
      link?.let { try { it.socket.close() } catch (_: Exception) {} }
      link = next
      while (true) { val reply = JSONObject(input.readLine() ?: break); next.waiting.remove(reply.optInt("id"))?.complete(reply) }
    } catch (_: Exception) {
    } finally {
      try { socket.close() } catch (_: Exception) {}
      mine?.let { gone -> if (link === gone) { link = null; display = -1; lent = false }; gone.waiting.values.forEach { it.completeExceptionally(IllegalStateException(GONE)) } }
    }
  }
  /** One line of a stranger, never more than 4 KB. */
  private fun line(input: BufferedReader): String? { val text = StringBuilder(); while (text.length < 4096) { val c = input.read(); if (c < 0) return null; if (c == 10) return text.toString(); text.append(c.toChar()) }; return null }
  private fun send(out: OutputStream, message: JSONObject) { val bytes = "$message\n".toByteArray(Charsets.UTF_8); synchronized(out) { out.write(bytes); out.flush() } }

  private const val GONE = "A tela dos bots foi desligada. Veja a tela de novo com phone_screen."
  private fun ask(op: String, args: JSONObject = JSONObject(), seconds: Long = 6): JSONObject {
    val current = link ?: throw IllegalStateException(GONE); val id = ids.incrementAndGet(); val answer = CompletableFuture<JSONObject>()
    current.waiting[id] = answer
    try {
      send(current.out, args.put("id", id).put("op", op))
      val reply = answer.get(seconds, TimeUnit.SECONDS)
      if (reply.has("error")) throw IllegalStateException(reply.getString("error"))
      return reply.optJSONObject("value") ?: JSONObject()
    } catch (error: java.util.concurrent.ExecutionException) { throw IllegalStateException(GONE) }
    catch (_: java.util.concurrent.TimeoutException) { throw IllegalStateException("A tela dos bots demorou para responder. Tente de novo.") }
    catch (_: java.io.IOException) { throw IllegalStateException(GONE) }
    finally { current.waiting.remove(id) }
  }

  private fun quote(text: String) = "'" + text.replace("'", "'\\''") + "'"
  /** The secret goes by standard input, never in the command (other processes can read command lines). The stream closes only after the helper is in a session of its own. */
  fun command(context: Context): String = "read s; pkill -f '^com.mybots.app:tela'; (echo \"\$s\" | CLASSPATH=${quote(context.applicationInfo.sourceDir)} setsid app_process /system/bin --nice-name=com.mybots.app:tela " +
    "${ScreenHelper::class.java.name} ${listen(context)} ${version(context)} >/dev/null 2>&1 &); read _"

  /** Turns the bots' screen on (first time: after pairing). Blocks for some seconds; never call it on the main thread. */
  fun start(context: Context) {
    if (Build.VERSION.SDK_INT < 34) throw IllegalStateException("A tela dos bots precisa do Android 14 ou mais novo.")
    synchronized(starting) {
      val before = enabled(context)
      prefs(context).edit().putBoolean("enabled", true).commit()
      listen(context)
      // A helper left by a previous run of the app finds the port again by itself (it tries every 4 s): the bots' apps stay open.
      if (before) await(6000)
      try { launch(context) } catch (error: Exception) { if (!before) prefs(context).edit().putBoolean("enabled", false).commit(); throw error }
    }
  }
  private fun await(ms: Long): Boolean { val until = System.currentTimeMillis() + ms; while (!running && System.currentTimeMillis() < until) Thread.sleep(100); return running }

  private fun launch(context: Context) {
    if (!running) WirelessAdb.launch(context, command(context), (secret(context) + "\n").toByteArray(Charsets.UTF_8), 20_000) { running }
    if (!running) throw IllegalStateException("O Android não deixou ligar a tela dos bots. Confira se a Depuração sem fio está ligada e tente de novo.")
    if (context.checkSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS) != PackageManager.PERMISSION_GRANTED) try { ask("grant") } catch (_: Exception) {}
    allowControl(context)
  }

  /** Opens the door for a helper that is already running. */
  fun expect(context: Context) { if (enabled(context)) try { listen(context.applicationContext) } catch (_: Exception) {} }

  /** The bots see and touch through the accessibility service: turned on once, with this screen. If the person turns it off later, it stays off. */
  private fun allowControl(context: Context) {
    if (prefs(context).getBoolean("control_set", false) || MyBotsAccess.enabled(context)) return
    try {
      val resolver = context.contentResolver; val mine = ComponentName(context, MyBotsAccess::class.java).flattenToString()
      val others = Settings.Secure.getString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
      Settings.Secure.putString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, if (others.isEmpty()) mine else "$others:$mine")
      Settings.Secure.putInt(resolver, Settings.Secure.ACCESSIBILITY_ENABLED, 1)
      prefs(context).edit().putBoolean("control_set", true).apply()
    } catch (_: SecurityException) {}
  }

  fun stop(context: Context) {
    prefs(context).edit().putBoolean("enabled", false).commit()
    try { ask("quit") } catch (_: Exception) {}
    try { link?.socket?.close() } catch (_: Exception) {}
    display = -1; lent = false
  }

  private val close = Runnable { Thread { try { ask("close") } catch (_: Exception) {}; display = -1; lent = false }.start() }

  /** Prepares the screen for a turn: true when the bot has one of its own now. */
  fun take(context: Context): Boolean {
    if (!enabled(context)) return false
    keysRefused = false
    // Just after the app came back the helper may still be on its way: a few seconds, never the person's screen by mistake.
    if (!running) { BotScreenPairing.restore(context); if (!await(6000)) return false }
    main.removeCallbacks(close)
    return try {
      val metrics = context.resources.displayMetrics; val low = minOf(metrics.widthPixels, metrics.heightPixels); val high = maxOf(metrics.widthPixels, metrics.heightPixels)
      // The phone's own proportions, at most 1080 wide: apps look the same and each picture stays light.
      val scale = minOf(1f, 1080f / low); val w = (low * scale).toInt() and 1.inv(); val h = minOf((high * scale).toInt(), w * 5 / 2) and 1.inv()
      display = ask("create", JSONObject().put("width", w).put("height", h).put("dpi", (metrics.densityDpi * scale).toInt())).getInt("display")
      width = w; height = h; lent = false
      display > 0
    } catch (_: Exception) { display = -1; false }
  }

  fun leave(now: Boolean = false) { main.removeCallbacks(close); if (running) main.postDelayed(close, if (now) 0 else KEEP_MS) }

  @Volatile private var last = ""
  fun open(packageName: String, activity: String) {
    last = packageName
    if (ask("open", JSONObject().put("package", packageName).put("activity", activity), 15).optString("opened") == "in_use")
      throw IllegalStateException("A pessoa está usando esse app agora. Faça outra parte do pedido ou espere e tente de novo; se for urgente, peça a ela com phone_ask_user.")
  }
  fun front(): String = try { ask("front").optString("package") } catch (_: Exception) { "" }
  fun key(code: Int) { ask("key", JSONObject().put("code", code)) }
  fun touch(x: Float, y: Float, to: Pair<Float, Float>?, ms: Long) { ask("tap", JSONObject().put("x", x.toDouble()).put("y", y.toDouble()).put("toX", (to?.first ?: x).toDouble()).put("toY", (to?.second ?: y).toDouble()).put("ms", ms)) }
  fun frame(maxWidth: Int, quality: Int): JSONObject? = try { ask("frame", JSONObject().put("maxWidth", maxWidth).put("quality", quality)).takeIf { it.has("image") } } catch (_: Exception) { null }

  /** "Assumir": the bot's app comes to the person's screen. "Devolver": it goes back. */
  fun lend(context: Context, toPerson: Boolean) {
    if (lent == toPerson) return
    // The bot asked for help a while ago and its screen was already closed: the person gets the same app.
    if (display <= 0) { if (toPerson && last.isNotEmpty()) try { context.packageManager.getLaunchIntentForPackage(last)?.let { context.startActivity(it.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) } } catch (_: Exception) {}; return }
    main.removeCallbacks(close)
    lent = try { if (ask("move", JSONObject().put("toPerson", toPerson)).optBoolean("moved")) toPerson else false } catch (_: Exception) { false }
  }
}
