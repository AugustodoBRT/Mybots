package expo.modules.termuxbridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.provider.Settings
import expo.modules.termuxbridge.adb.AdbDiscovery
import expo.modules.termuxbridge.adb.AdbServiceTypes
import expo.modules.termuxbridge.adb.WirelessAdb
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit

internal object BotScreenPairing {
    private const val CHANNEL = "mybots_screen_pairing"
    /** One notice from the first step to the result: Android groups several and hides the button that takes the code. */
    const val NOTICE_ID = 6216
    private const val WAIT_CHANNEL = "mybots_screen_wait"
    private const val REPLY = "pairing-code"
    private const val SESSION = "pairing-session"
    private const val NO_CODE = "Não encontrei a janela do código. Volte ao MyBots e toque em Parear de novo."
    private const val WAIT_MS = 300_000L
    private val stateLock = Any()
    private val screenLock = Any()
    private val discovery = Executors.newSingleThreadExecutor()
    private val timer = Executors.newSingleThreadScheduledExecutor()
    private val worker = Executors.newSingleThreadExecutor()
    private var session: Session? = null
    private var message: String? = null
    private var watchingWifi = false
    private var nextAutomaticAttempt = 0L

    private class Session {
        val id = UUID.randomUUID().toString()
        val deadline = SystemClock.elapsedRealtime() + WAIT_MS
        var port = 0
        var submitted = false
        var search: Future<*>? = null
        var timeout: Future<*>? = null
        var reply: PendingIntent? = null
    }

    private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)!!

    private fun notifications(context: Context): Boolean = manager(context).run {
        areNotificationsEnabled() && getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
    }

    fun status(context: Context): Map<String, Any?> {
        val (pairing, note) = synchronized(stateLock) { (session != null) to message }
        return mapOf(
            "supported" to (Build.VERSION.SDK_INT >= 34),
            "developer" to WirelessAdb.developer(context),
            "wifi" to WirelessAdb.wifi(context),
            "wireless" to WirelessAdb.wireless(context),
            "paired" to WirelessAdb.paired(context),
            "running" to BotScreen.running,
            "pairing" to pairing,
            "notices" to notifications(context),
            "message" to (note ?: WirelessAdb.pairingMessage(context)),
            "xiaomi" to (Build.MANUFACTURER.lowercase() in setOf("xiaomi", "redmi", "poco")),
        )
    }

    private fun notification(context: Context, text: String): Notification.Builder {
        manager(context).createNotificationChannel(NotificationChannel(CHANNEL, "Pareamento da tela dos bots", NotificationManager.IMPORTANCE_HIGH))
        return Notification.Builder(context, CHANNEL).setSmallIcon(android.R.drawable.stat_notify_more)
            .setContentTitle(text).setVisibility(Notification.VISIBILITY_PRIVATE)
    }

    private fun prompt(context: Context, active: Session, text: String) {
        val intent = Intent(context, BotScreenPairingReceiver::class.java)
            .setData(Uri.parse("mybots://bot-screen-pairing/${active.id}")).putExtra(SESSION, active.id)
        val reply = PendingIntent.getBroadcast(context, NOTICE_ID, intent, PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        active.reply = reply
        val action = Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(context, android.R.drawable.ic_menu_edit), "Digitar código", reply)
            .addRemoteInput(RemoteInput.Builder(REPLY).setLabel("Código de 6 números").build())
            .setAllowGeneratedReplies(false).build()
        manager(context).notify(NOTICE_ID, notification(context, text)
            .setContentText("Toque em Digitar código (ou na setinha)")
            .setOngoing(true)
            .addAction(action).build())
    }

    fun waitNotice(context: Context): Notification {
        manager(context).createNotificationChannel(NotificationChannel(WAIT_CHANNEL, "Preparação da tela dos bots", NotificationManager.IMPORTANCE_LOW))
        return Notification.Builder(context, WAIT_CHANNEL).setSmallIcon(android.R.drawable.stat_notify_more)
            .setContentTitle("Abra a janela do código").setContentText("Em Depuração sem fio, toque em Parear o dispositivo com um código.").setOngoing(true).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE).build()
    }

    fun begin(context: Context) {
        check(Build.VERSION.SDK_INT >= 34) { "A tela dos bots está disponível a partir do Android 14." }
        val app = context.applicationContext
        check(WirelessAdb.wifi(app)) { "Conecte o celular ao Wi-Fi." }
        check(WirelessAdb.wireless(app)) { "Ligue a Depuração sem fio nas Opções do desenvolvedor." }
        check(notifications(app)) { "Libere as notificações do MyBots para digitar o código." }
        synchronized(stateLock) {
            if (session != null) return
            val active = Session()
            session = active
            try {
                app.startForegroundService(Intent(app, BotScreenPairingService::class.java))
            } catch (error: Exception) {
                session = null
                throw IllegalStateException("Não consegui preparar o pareamento. Volte ao MyBots e tente de novo.", error)
            }
            message = null
            active.timeout = timer.schedule({ finish(app, active, NO_CODE, waitingOnly = true) }, WAIT_MS, TimeUnit.MILLISECONDS)
        }
    }

    fun search(context: Context): Boolean {
        val app = context.applicationContext
        synchronized(stateLock) {
            val active = session ?: return false
            if (active.search != null) return true
            active.search = discovery.submit {
                try {
                    var found = true
                    // The person may close the window and open another code: the same notice then answers the new one.
                    while (found && synchronized(stateLock) { session === active && !active.submitted }) {
                        if (active.port == 0 || !AdbDiscovery.listening(active.port)) {
                            found = AdbDiscovery.find(app, AdbServiceTypes.PAIRING, active.deadline - SystemClock.elapsedRealtime()) { port ->
                                AdbDiscovery.listening(port) && synchronized(stateLock) {
                                    val first = active.port == 0
                                    active.port = port
                                    if (first && session === active) prompt(app, active, "Digite aqui o código de 6 números")
                                    true
                                }
                            }
                        } else Thread.sleep(700)
                    }
                    if (!found) finish(app, active, NO_CODE, waitingOnly = true)
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                } catch (_: Exception) {
                    finish(app, active, "Não consegui procurar a janela do código. Confira o Wi-Fi e tente de novo.", waitingOnly = true)
                }
            }
            return true
        }
    }

    fun serviceFailed(context: Context) {
        synchronized(stateLock) {
            session?.let { finish(context, it, "Não consegui preparar o pareamento. Volte ao MyBots e tente de novo.") }
        }
    }

    fun reply(context: Context, intent: Intent) {
        val app = context.applicationContext
        val code = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(REPLY)?.toString()?.trim() ?: return
        synchronized(stateLock) {
            val active = session ?: return
            if (active.id != intent.getStringExtra(SESSION) || active.submitted || active.port == 0 ||
                SystemClock.elapsedRealtime() >= active.deadline) return
            if (!code.matches(Regex("[0-9]{6}"))) {
                prompt(app, active, "Digite os seis números do código")
                return
            }
            active.submitted = true
            active.reply?.cancel()
            manager(app).notify(NOTICE_ID, notification(app, "Pareando a tela dos bots…").setOngoing(true).setOnlyAlertOnce(true).build())
            worker.execute {
                try {
                    synchronized(screenLock) {
                        if (synchronized(stateLock) { session !== active }) return@execute
                        WirelessAdb.pair(app, active.port, code)
                        start(app)
                    }
                    finish(app, active, "Pronto! Pode voltar ao MyBots.")
                } catch (error: IllegalStateException) {
                    finish(app, active, error.message ?: "Não consegui parear. Volte ao MyBots e tente de novo.")
                } catch (_: Exception) {
                    finish(app, active, "Não consegui parear. Volte ao MyBots e tente de novo.")
                }
            }
        }
    }

    private fun clear(context: Context, active: Session) {
        session = null
        active.timeout?.cancel(false)
        active.search?.cancel(true)
        active.reply?.cancel()
        BotScreenPairingService.stop(context)
    }

    private fun finish(context: Context, active: Session, text: String, waitingOnly: Boolean = false) {
        synchronized(stateLock) {
            if (session !== active || waitingOnly && active.submitted) return
            clear(context, active)
            message = text
            val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
                PendingIntent.getActivity(context, NOTICE_ID, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            }
            manager(context).notify(NOTICE_ID, notification(context, text)
                .setStyle(Notification.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build())
        }
    }

    fun start(context: Context) {
        synchronized(screenLock) {
            BotScreen.start(context)
            synchronized(stateLock) { message = null }
        }
        restore(context)
    }

    fun stop(context: Context, forget: Boolean = false) {
        synchronized(screenLock) {
            synchronized(stateLock) {
                session?.let { clear(context, it) }
                message = null
                manager(context).cancel(NOTICE_ID)
            }
            BotScreen.stop(context)
            if (forget) WirelessAdb.forget(context)
        }
    }

    fun restore(context: Context) {
        val app = context.applicationContext
        synchronized(stateLock) {
            if (!BotScreen.enabled(app)) return
            if (!watchingWifi) {
                val manager = app.getSystemService(ConnectivityManager::class.java) ?: return
                val request = NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build()
                watchingWifi = runCatching {
                    manager.registerNetworkCallback(request, object : ConnectivityManager.NetworkCallback() {
                        override fun onAvailable(network: Network) { resume(app) }
                    })
                }.isSuccess
            }
        }
        resume(app)
    }

    private fun resume(app: Context) {
        if (!BotScreen.enabled(app) || BotScreen.running) return
        // A helper that outlived the app needs no Wi-Fi to find it again: only the open door.
        BotScreen.expect(app)
        worker.execute {
            synchronized(screenLock) {
                if (!BotScreen.enabled(app) || BotScreen.running || !WirelessAdb.wifi(app)) return@execute
                val now = SystemClock.elapsedRealtime()
                if (now < nextAutomaticAttempt) return@execute
                nextAutomaticAttempt = now + 60_000
                runCatching { BotScreen.start(app) }
            }
        }
    }

    fun open(context: Context, target: String) {
        val intents = when (target) {
            "about" -> listOf(Intent(Settings.ACTION_DEVICE_INFO_SETTINGS), Intent(Settings.ACTION_SETTINGS))
            "developer" -> listOf(
                Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)
                    .putExtra(":settings:fragment_args_key", "toggle_adb_wireless")
                    .putExtra(":settings:show_fragment_args", android.os.Bundle().apply { putString(":settings:fragment_args_key", "toggle_adb_wireless") }),
                Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS), Intent(Settings.ACTION_SETTINGS),
            )
            "wifi" -> listOf(Intent(Settings.ACTION_WIFI_SETTINGS), Intent(Settings.ACTION_SETTINGS))
            "notices" -> listOf(
                Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    .putExtra(Settings.EXTRA_CHANNEL_ID, CHANNEL),
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName),
            )
            else -> error("Essa configuração não está disponível.")
        }
        if (target == "notices") notification(context, "Pareamento da tela dos bots")
        for (intent in intents) {
            if (runCatching { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return
        }
        error("Não consegui abrir as configurações do Android. Abra pelo ícone de Configurações.")
    }
}

class BotScreenPairingReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = BotScreenPairing.reply(context, intent)
}

// The app is in the background while Android Settings shows the code.
class BotScreenPairingService : Service() {
    companion object {
        @Volatile private var live: BotScreenPairingService? = null

        /** Ends the search and leaves its notice on screen, for the result to take its place. */
        fun stop(context: Context) {
            live?.let { runCatching { it.stopForeground(STOP_FOREGROUND_DETACH) } }
            context.stopService(Intent(context, BotScreenPairingService::class.java))
        }
    }

    override fun onCreate() { super.onCreate(); live = this }
    override fun onDestroy() { if (live === this) live = null; super.onDestroy() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            val notification = BotScreenPairing.waitNotice(this)
            startForeground(BotScreenPairing.NOTICE_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            if (!BotScreenPairing.search(this)) stopSelf(startId)
        } catch (_: Exception) {
            BotScreenPairing.serviceFailed(this)
            stopSelf(startId)
        }
        return START_NOT_STICKY
    }
}
