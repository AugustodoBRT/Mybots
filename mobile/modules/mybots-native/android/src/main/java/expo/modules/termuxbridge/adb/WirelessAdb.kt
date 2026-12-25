package expo.modules.termuxbridge.adb

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.ssl.SSLSockets
import android.os.SystemClock
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.security.KeyStore
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.SSLException

internal object WirelessAdb {
    const val WIRELESS_SETTING = "adb_wifi_enabled"
    private const val KEYSTORE = "AndroidKeyStore"
    private const val ALIAS = "mybots_wireless_adb"
    private const val KEY_NAME = "MyBots"
    private const val LAST_PORT = "port"
    private const val OFFLINE = "Conecte o celular ao Wi-Fi."
    private const val LOST_KEY = "O MyBots não conseguiu abrir a chave salva. Pareie de novo."
    private val identityLock = Any()
    private val pairingLock = Any()
    private var cached: AdbIdentity? = null
    private val deadlines = Executors.newSingleThreadScheduledExecutor { task ->
        Thread(task, "mybots-adb-deadline").apply { isDaemon = true }
    }

    private fun prefs(context: Context) = context.getSharedPreferences("mybots_screen_adb", Context.MODE_PRIVATE)
    private fun keyFile(context: Context): AtomicFile {
        val dir = File(context.noBackupFilesDir, "screen-adb")
        return AtomicFile(File(dir, "identity"))
    }

    fun developer(context: Context) =
        Settings.Global.getInt(context.contentResolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1

    fun wireless(context: Context) = Settings.Global.getInt(context.contentResolver, WIRELESS_SETTING, 0) == 1

    @Suppress("DEPRECATION")
    fun wifi(context: Context): Boolean {
        val manager = context.getSystemService(ConnectivityManager::class.java) ?: return false
        return manager.allNetworks.any {
            manager.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
        }
    }

    private fun keyStore() = KeyStore.getInstance(KEYSTORE).apply { load(null) }

    private fun wrappingKey(create: Boolean): SecretKey {
        (keyStore().getKey(ALIAS, null) as? SecretKey)?.let { return it }
        check(create) { "Wrapping key missing" }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE).apply {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build())
        }.generateKey()
    }

    private fun load(context: Context): AdbIdentity? {
        cached?.let { return it }
        val bytes = try {
            keyFile(context).readFully()
        } catch (_: FileNotFoundException) {
            return null
        } catch (error: Exception) {
            throw IllegalStateException(LOST_KEY, error)
        }
        try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, wrappingKey(false), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
            val key = cipher.doFinal(bytes, 12, bytes.size - 12)
            return AdbIdentity.fromPkcs8(key, KEY_NAME).also { cached = it }
        } catch (error: Exception) {
            throw IllegalStateException(LOST_KEY, error)
        }
    }

    private fun save(context: Context, identity: AdbIdentity, replace: Boolean) {
        if (replace) keyStore().deleteEntry(ALIAS)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, wrappingKey(true))
        check(cipher.iv.size == 12)
        val bytes = cipher.iv + cipher.doFinal(identity.keyPair.private.encoded)
        val file = keyFile(context)
        val stream = file.startWrite()
        try {
            stream.write(bytes)
            file.finishWrite(stream)
        } catch (error: Exception) {
            file.failWrite(stream)
            throw error
        }
        cached = identity
    }

    private fun tls(identity: AdbIdentity) = AdbTls(identity, KeyingMaterialExporter { socket, label, length ->
        SSLSockets.exportKeyingMaterial(socket, label, ByteArray(0), length)
            ?: throw SSLException("TLS keying material unavailable")
    })

    fun paired(context: Context): Boolean = synchronized(identityLock) {
        runCatching { load(context) != null }.getOrDefault(false)
    }

    fun pairingMessage(context: Context): String? = synchronized(identityLock) {
        try { load(context); null } catch (error: IllegalStateException) { error.message }
    }

    fun pair(context: Context, port: Int, code: String): Unit = synchronized(pairingLock) {
        check(code.matches(Regex("[0-9]{6}"))) { "Digite os seis números que aparecem no Android." }
        check(wifi(context)) { OFFLINE }
        var replace = false
        try {
            val saved = try { synchronized(identityLock) { load(context) } } catch (_: IllegalStateException) { replace = true; null }
            val identity = saved ?: AdbIdentity.generate(KEY_NAME)
            val peer = AdbPairing(tls(identity)).pair(AdbHosts.LOOPBACK, port, code, 4_000)
            check(peer.type == AdbPairing.PEER_DEVICE_GUID.toInt() && peer.data.isNotBlank()) {
                "O Android não confirmou o pareamento. Abra um novo código e tente de novo."
            }
            if (saved == null) synchronized(identityLock) { save(context, identity, replace) }
        } catch (error: AdbPairingException) {
            val message = if (error.reason == AdbPairingException.Reason.WRONG_CODE)
                "O código está errado ou expirou. Abra um novo código e tente de novo."
            else "Abra a janela do código no Android e mantenha-a aberta até concluir."
            throw IllegalStateException(message, error)
        } catch (error: IllegalStateException) {
            throw error
        } catch (error: Exception) {
            throw IllegalStateException("Não consegui salvar ou concluir o pareamento. Abra um novo código e tente de novo.", error)
        }
    }

    fun forget(context: Context) = synchronized(pairingLock) { forgetIdentity(context) }

    private fun forgetIdentity(context: Context) = synchronized(identityLock) {
        try {
            keyStore().deleteEntry(ALIAS)
            keyFile(context).delete()
            cached = null
            prefs(context).edit().remove(LAST_PORT).apply()
        } catch (error: Exception) {
            throw IllegalStateException("Não consegui apagar o pareamento. Tente de novo.", error)
        }
    }

    private fun propertyPort(): Int? = runCatching {
        Class.forName("android.os.SystemProperties").getMethod("get", String::class.java)
            .invoke(null, "service.adb.tls.port")?.toString()?.toIntOrNull()
    }.getOrNull()

    private fun connect(context: Context, tls: AdbTls): AdbConnection {
        check(wifi(context)) { OFFLINE }
        check(developer(context)) { "Ligue as Opções do desenvolvedor no Android." }
        if (!wireless(context)) {
            check(context.checkSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS) == PackageManager.PERMISSION_GRANTED) {
                "Ligue a Depuração sem fio nas Opções do desenvolvedor."
            }
            check(Settings.Global.putInt(context.contentResolver, WIRELESS_SETTING, 1)) {
                "Ligue a Depuração sem fio nas Opções do desenvolvedor."
            }
        }
        val tried = mutableSetOf<Int>()
        var unauthorized = false
        fun tryPort(candidate: Int?): AdbConnection? {
            val port = candidate?.takeIf { it in 1..65535 && tried.add(it) } ?: return null
            repeat(2) { attempt ->
                try {
                    return AdbConnection.open(AdbHosts.LOOPBACK, port, tls, 1_500).also {
                        prefs(context).edit().putInt(LAST_PORT, port).apply()
                    }
                } catch (error: IOException) {
                    if ((error as? AdbConnectionException)?.reason != AdbConnectionException.Reason.UNAUTHORIZED) return null
                    if (attempt == 0) Thread.sleep(300) else unauthorized = true
                }
            }
            return null
        }
        tryPort(prefs(context).getInt(LAST_PORT, 0))?.let { return it }
        tryPort(propertyPort())?.let { return it }
        var discovered: AdbConnection? = null
        AdbDiscovery.find(context, AdbServiceTypes.CONNECT, 10_000) { port ->
            discovered = tryPort(port)
            discovered != null
        }
        discovered?.let { return it }
        tryPort(propertyPort())?.let { return it }
        error(if (unauthorized) "O Android recusou a chave do MyBots. Pareie de novo."
        else "Não encontrei a Depuração sem fio. Confira se ela está ligada e permita esta rede Wi-Fi no Android.")
    }

    /** Runs the helper over exec and keeps stdin open until the caller is ready. */
    fun launch(context: Context, command: String, stdin: ByteArray, timeoutMs: Long, done: () -> Boolean) {
        val identity = synchronized(identityLock) { load(context) } ?: error("Pareie a tela dos bots primeiro.")
        try {
            connect(context, tls(identity)).use { connection ->
                val end = SystemClock.elapsedRealtime() + timeoutMs
                val timeout = deadlines.schedule({ connection.close() }, timeoutMs, TimeUnit.MILLISECONDS)
                try {
                    connection.exec(command).use { stream ->
                        stream.write(stdin)
                        while (!done()) {
                            check(SystemClock.elapsedRealtime() < end) { "A tela dos bots demorou para ligar. Tente de novo." }
                            check(!stream.isClosed && !connection.isClosed) { "A tela dos bots perdeu a conexão. Tente de novo." }
                            Thread.sleep(30)
                        }
                    }
                } finally {
                    timeout.cancel(false)
                }
            }
        } catch (error: IllegalStateException) {
            throw error
        } catch (error: Exception) {
            throw IllegalStateException("Não consegui ligar a tela dos bots. Confira a Depuração sem fio e tente de novo.", error)
        }
    }
}
