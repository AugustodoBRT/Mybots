package expo.modules.termuxbridge.adb

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.SystemClock
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.util.concurrent.CompletableFuture
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

@Suppress("DEPRECATION")
internal object AdbDiscovery {
    /**
     * Android answers first with what it has kept, such as a code window that was already closed, and does not always
     * report the next one: the search starts over every few seconds until onPort accepts a port.
     */
    fun find(context: Context, type: String, timeoutMs: Long, onPort: (Int) -> Boolean): Boolean {
        val end = SystemClock.elapsedRealtime() + timeoutMs
        while (true) {
            val left = end - SystemClock.elapsedRealtime()
            if (left <= 0) return false
            if (round(context, type, minOf(left, 3_000), onPort)) return true
            Thread.sleep(200)
        }
    }

    /** Whether something on this phone is listening on the port. Never connects: Android counts pairing attempts. */
    fun listening(port: Int): Boolean = try {
        ServerSocket().use { it.reuseAddress = true; it.bind(InetSocketAddress(AdbHosts.LOOPBACK, port)) }
        false
    } catch (_: java.io.IOException) { true }

    private fun round(context: Context, type: String, timeoutMs: Long, onPort: (Int) -> Boolean): Boolean {
        val manager = context.getSystemService(NsdManager::class.java) ?: return false
        val queue = LinkedBlockingQueue<NsdServiceInfo>(64)
        val deadline = SystemClock.elapsedRealtime() + timeoutMs
        val listener = object : NsdManager.DiscoveryListener {
            override fun onServiceFound(info: NsdServiceInfo) { queue.offer(info) }
            override fun onServiceLost(info: NsdServiceInfo) { queue.remove(info) }
            override fun onDiscoveryStarted(type: String) {}
            override fun onDiscoveryStopped(type: String) {}
            override fun onStartDiscoveryFailed(type: String, error: Int) { queue.offer(NsdServiceInfo()) }
            override fun onStopDiscoveryFailed(type: String, error: Int) {}
        }
        manager.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, listener)
        try {
            while (SystemClock.elapsedRealtime() < deadline) {
                val info = queue.poll(deadline - SystemClock.elapsedRealtime(), TimeUnit.MILLISECONDS) ?: return false
                if (info.serviceName.isNullOrBlank()) return false
                val port = resolve(manager, info, (deadline - SystemClock.elapsedRealtime()).coerceIn(1, 1500))
                if (port != null && onPort(port)) return true
            }
            return false
        } finally {
            runCatching { manager.stopServiceDiscovery(listener) }
        }
    }

    private fun resolve(manager: NsdManager, info: NsdServiceInfo, timeoutMs: Long): Int? {
        val result = CompletableFuture<Int?>()
        val listener = object : NsdManager.ResolveListener {
            override fun onResolveFailed(info: NsdServiceInfo, error: Int) { result.complete(null) }
            override fun onServiceResolved(info: NsdServiceInfo) {
                result.complete(info.port.takeIf { it in 1..65535 && local(info.host) })
            }
        }
        manager.resolveService(info, listener)
        return try {
            result.get(timeoutMs, TimeUnit.MILLISECONDS)
        } catch (_: TimeoutException) {
            null
        } finally {
            if (!result.isDone) runCatching { manager.stopServiceResolution(listener) }
        }
    }

    private fun local(address: InetAddress?): Boolean {
        if (address == null) return false
        if (address.isLoopbackAddress) return true
        return runCatching {
            NetworkInterface.getNetworkInterfaces().asSequence().any { address in it.inetAddresses.asSequence() }
        }.getOrDefault(false)
    }
}
