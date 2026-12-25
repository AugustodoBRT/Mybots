// Adapted from Mika (https://github.com/wangzan101/Mika), Copyright 2026 wangzan101, Apache License 2.0. Changed for MyBots.
package expo.modules.termuxbridge.adb

import java.net.InetAddress
import java.net.InetSocketAddress

internal object AdbHosts {
    const val LOOPBACK = "127.0.0.1"
    private val address = InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1))

    fun ownSocketAddress(host: String, port: Int): InetSocketAddress? =
        if (host == LOOPBACK && port in 1..65535) InetSocketAddress(address, port) else null
}
