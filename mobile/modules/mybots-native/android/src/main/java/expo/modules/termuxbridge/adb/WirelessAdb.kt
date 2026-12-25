package expo.modules.termuxbridge.adb

import android.content.Context

/** Placeholder until the wireless debugging client is joined (rodada 16). */
internal object WirelessAdb {
  fun launch(context: Context, command: String, stdin: ByteArray, timeoutMs: Long, done: () -> Boolean) { val until = System.currentTimeMillis() + timeoutMs; while (!done() && System.currentTimeMillis() < until) Thread.sleep(100) }
}
