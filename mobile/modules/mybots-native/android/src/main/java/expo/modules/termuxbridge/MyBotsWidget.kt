package expo.modules.termuxbridge

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Widget da tela inicial com o bichinho do Chefe, o estado escrito ("Esperando você", "Trabalhando em…",
 * "Tudo em dia") e dois botões: abrir a conversa e falar por voz. Atualizado quando o estado do Chefe muda
 * via long-poll em /device/widget.
 */
class MyBotsWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    WidgetSync.render(context, ids)
    WidgetSync.start(context)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    WidgetSync.render(context, intArrayOf(id))
  }

  override fun onEnabled(context: Context) {
    WidgetSync.start(context)
  }

  override fun onDisabled(context: Context) {
    WidgetSync.stop()
  }
}

internal object WidgetSync {
  @Volatile private var thread: Thread? = null

  fun ids(context: Context): IntArray =
    AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, MyBotsWidget::class.java))

  private fun prefs(context: Context) = context.getSharedPreferences("mybots_widget", Context.MODE_PRIVATE)

  /** Acompanha o supervisor enquanto houver pelo menos um widget na tela inicial. */
  fun start(context: Context) {
    val app = context.applicationContext
    if (ids(app).isEmpty() || thread?.isAlive == true) return
    thread = Thread({ loop(app) }, "mybots-widget").apply { isDaemon = true; start() }
  }

  fun stop() {
    thread?.interrupt()
    thread = null
  }

  private fun loop(context: Context) {
    while (!Thread.currentThread().isInterrupted && ids(context).isNotEmpty()) {
      try {
        val saved = pairingPreferences(context)
        val token = saved.getString("token", null)
        if (token == null) { Thread.sleep(15_000); continue }
        val version = prefs(context).getString("version", "") ?: ""
        val connection = URL("http://127.0.0.1:${saved.getInt("port", 3219)}/device/widget?v=$version").openConnection() as HttpURLConnection
        connection.connectTimeout = 3000
        connection.readTimeout = 35_000
        connection.setRequestProperty("Authorization", "Bearer $token")
        val body = if (connection.responseCode == 200) connection.inputStream.bufferedReader().use { it.readText() } else null
        connection.disconnect()
        if (body == null) { Thread.sleep(10_000); continue }
        val summary = JSONObject(body)
        if (summary.optString("version") != version) {
          prefs(context).edit().putString("version", summary.optString("version")).putString("summary", body).apply()
          render(context, ids(context))
        }
      } catch (_: InterruptedException) {
        return
      } catch (_: Exception) {
        try { Thread.sleep(10_000) } catch (_: InterruptedException) { return }
      }
    }
  }

  private fun open(context: Context, botId: String?, action: String?, code: Int): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP) ?: return null
    if (!botId.isNullOrEmpty()) launch.putExtra("mybotsBotId", botId)
    if (!action.isNullOrEmpty()) launch.putExtra("mybotsAction", action)
    return PendingIntent.getActivity(context, code, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun summary(context: Context) = try {
    JSONObject(prefs(context).getString("summary", null) ?: "{}")
  } catch (_: Exception) {
    JSONObject()
  }

  private fun bindLayout(context: Context, layoutId: Int, data: JSONObject, px: Int): RemoteViews {
    val views = RemoteViews(context.packageName, layoutId)
    val chief = data.optJSONObject("chief") ?: data.optJSONArray("bots")?.optJSONObject(0)
    val chiefId = chief?.optString("id")?.takeIf { it.isNotEmpty() }
    val name = chief?.optString("name")?.takeIf { it.isNotEmpty() } ?: "MyBots"
    val state = chief?.optString("state").orEmpty()
    val statusText = when {
      chief == null -> "Abra para conectar"
      chief.optString("statusText").isNotEmpty() -> chief.optString("statusText")
      state == "waiting" -> "Esperando você"
      state == "working" -> "Trabalhando em…"
      state == "sleeping" -> "Dormindo"
      else -> "Tudo em dia"
    }
    val statusColor = when (state) {
      "waiting" -> 0xFFFFB347.toInt()
      "working" -> 0xFF34C9A8.toInt()
      else -> 0xFFC4C6CA.toInt()
    }
    val pose = chief?.optString("pose")?.takeIf { it.isNotEmpty() } ?: when (state) {
      "waiting" -> "acenando"
      "working" -> "trabalhando"
      "sleeping" -> "dormindo"
      else -> "parado"
    }
    val color = chief?.optString("color").orEmpty()
    val mascotBitmap = BotStill.mascotFull(context, color, pose, px)
      ?: BotStill.bitmap(context, "{}", "normal", 2000, px, 52.0, false)

    views.setImageViewBitmap(R.id.mybots_widget_mascot, mascotBitmap)
    views.setTextViewText(R.id.mybots_widget_name, name)
    views.setTextViewText(R.id.mybots_widget_status, statusText)
    views.setTextColor(R.id.mybots_widget_status, statusColor)

    open(context, chiefId, null, 1)?.let { chatIntent ->
      views.setOnClickPendingIntent(R.id.mybots_widget_root, chatIntent)
      views.setOnClickPendingIntent(R.id.mybots_widget_btn_chat, chatIntent)
    }
    open(context, chiefId, "voice", 2)?.let { voiceIntent ->
      views.setOnClickPendingIntent(R.id.mybots_widget_btn_voice, voiceIntent)
    }
    return views
  }

  /** Atualiza todos os widgets com o último resumo do Chefe; Android 12+ escolhe o tamanho certo. */
  fun render(context: Context, ids: IntArray) {
    if (ids.isEmpty()) return
    val manager = AppWidgetManager.getInstance(context)
    val data = summary(context)
    for (id in ids) {
      val views = if (Build.VERSION.SDK_INT >= 31) {
        RemoteViews(mapOf(
          SizeF(110f, 110f) to bindLayout(context, R.layout.mybots_widget_small, data, 144),
          SizeF(220f, 110f) to bindLayout(context, R.layout.mybots_widget, data, 160)
        ))
      } else {
        val options = manager.getAppWidgetOptions(id)
        val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
        if (width in 1..219) bindLayout(context, R.layout.mybots_widget_small, data, 144)
        else bindLayout(context, R.layout.mybots_widget, data, 160)
      }
      try {
        manager.updateAppWidget(id, views)
      } catch (_: Exception) {
        /* Launcher que recusa atualização nunca deve derrubar o app. */
      }
    }
  }
}
