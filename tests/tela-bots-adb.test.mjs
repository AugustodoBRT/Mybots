// Adapted from Mika (https://github.com/wangzan101/Mika), Copyright 2026 wangzan101, Apache License 2.0. Changed for MyBots.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const compiler = '/opt/intellij-idea-ultimate-edition/plugins/Kotlin/kotlinc/bin/kotlinc';
const source = fileURLToPath(new URL('../mobile/modules/mybots-native/android/src/main/java/expo/modules/termuxbridge/adb/', import.meta.url));

const main = String.raw`
package expo.modules.termuxbridge.adb

import java.io.DataInputStream
import java.io.ByteArrayInputStream
import java.net.ServerSocket
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Base64
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import javax.crypto.AEADBadTagException
import kotlin.concurrent.thread

fun hex(value: String) = EdPoint.hex(value)

fun vectors() {
    check(Spake2.M.encode().contentEquals(hex("5ada7e4bf6ddd9adb6626d32131c6b5c51a1e347a3478f53cfcf441b88eed12e")))
    check(Spake2.N.encode().contentEquals(hex("10e3df0ae37d8e7a99b5fe74b44672103dbddcbd06af680d71329a11693bc778")))
    check(Spake2.derivePoint(Spake2.SEED_M).encode().contentEquals(Spake2.M.encode()))
    check(Spake2.derivePoint(Spake2.SEED_N).encode().contentEquals(Spake2.N.encode()))
    val alice = Spake2(Spake2.Role.ALICE, PairingAuth.CLIENT_NAME, PairingAuth.SERVER_NAME)
    val bob = Spake2(Spake2.Role.BOB, PairingAuth.SERVER_NAME, PairingAuth.CLIENT_NAME)
    val password = hex("32363532333543c733885a3d925d056813df66ca344f584bfd964293f3df5a0b9167052474dde398d060254abcf40d4839936842d7c75fb5540a9107b7d9f04540dde3d2ebc2")
    val a = alice.generateMessage(password, hex("ae27b884a0b2f1809bb7f294f5ab3d5287be454dc3b45a0547c5b32645f0d33a3118ef09d0e950cf9a9afbb627a5ec990ab98c2e02d63ca5ad15a7225346fcc8"))
    val b = bob.generateMessage(password, hex("b7470a72677f6482601496d8f22da450253077416d848bd67505d2b0301e8f7896f03c4b053ecd9228a5cb5174eedc295a76138da1385d295e72b909a4c99da2"))
    check(a.contentEquals(hex("507f1708d35b116d592f2f9b20613cbd0bad6ba31057e90f648cd1a484bb6f33")))
    check(b.contentEquals(hex("98848b90a5e5b6da50385722057ab92674dcea0a616af47f5aedf1f7450fe3cb")))
    val key = alice.processMessage(b)
    val peer = bob.processMessage(a)
    check(key.contentEquals(peer))
    check(key.contentEquals(hex("4ae40a2626a62343b5dfe7f814cb8ae9ff46864fe8f6bd43abe38931d5cfe1567189d56eef2bfe3ac47ce09e892d74183728fd4c5b06aaa211995ae8daebd8e9")))
    val enc = PairingCipher(key)
    val dec = PairingCipher(peer)
    val plain = hex("f9086b7b081ca7800d42e4f26954c59008c849903dd990c6187241da1bf14f5d1f13e150b4")
    val first = enc.encrypt(plain)
    val second = enc.encrypt(plain)
    check(first.contentEquals(hex("99add9c6d77865c60c8affc3e635d8fcbb7fae6b1fe6cca32c9a58fb1cd2d2b77a0466f1cb050db0a8f42302fce2d052b632db7366")))
    check(second.contentEquals(hex("24526d8f32bd49e777e97621b1b2bbc709a717b4fba8751cd93455a85ae77195fdb5d8601334949126e18cd2723817ec15a16bf43b")))
    check(dec.decrypt(first).contentEquals(plain))
    check(dec.decrypt(second).contentEquals(plain))
}

fun keyAndMessages(identity: AdbIdentity) {
    val serialized = Base64.getDecoder().decode(identity.adbPublicKey.substringBefore(' '))
    val key = ByteBuffer.wrap(serialized).order(ByteOrder.LITTLE_ENDIAN)
    check(key.remaining() == 524 && key.int == 64)
    val n0 = key.int
    val modulus = ByteArray(256).also { key.get(it) }.let { EdPoint.fromLe(it) }
    val rr = ByteArray(256).also { key.get(it) }.let { EdPoint.fromLe(it) }
    check(modulus == identity.publicKey.modulus && (modulus.toInt() * n0) == -1)
    check(rr == java.math.BigInteger.ONE.shiftLeft(4096).mod(modulus))
    check(key.int == 65537)
    val restored = AdbIdentity.fromPkcs8(identity.keyPair.private.encoded, identity.name)
    check(restored.adbPublicKey == identity.adbPublicKey)
    identity.certificate.verify(identity.publicKey)

    val message = AdbMessage(AdbMessage.WRTE, 2, 3, byteArrayOf(1, 2, -1))
    val bytes = message.encode()
    check(bytes.copyOfRange(0, 4).decodeToString() == "WRTE")
    fun read(wire: ByteArray) = AdbMessage.read(DataInputStream(ByteArrayInputStream(wire)), verifyChecksum = true)
    val decoded = checkNotNull(read(bytes))
    check(decoded.command == message.command && decoded.arg0 == 2 && decoded.arg1 == 3 && decoded.data.contentEquals(message.data))
    check(runCatching { read(bytes.copyOf().also { it[20] = 0 }) }.isFailure)
    check(runCatching { read(bytes.copyOf().also { it[26] = 0 }) }.isFailure)
    check(AdbHosts.ownSocketAddress("localhost", 5555) == null)
    check(AdbHosts.ownSocketAddress("127.0.0.2", 5555) == null)
}

// JSSE has no public TLS exporter. The fixture supplies matching bytes on both TLS sockets.
private val export = KeyingMaterialExporter { _, label, length ->
    check(label == "adb-label\u0000" && length == 64)
    ByteArray(length) { it.toByte() }
}

fun pair(client: AdbIdentity, device: AdbIdentity, correct: Boolean) {
    val address = checkNotNull(AdbHosts.ownSocketAddress("127.0.0.1", 1)).address
    ServerSocket(0, 1, address).use { listener ->
        listener.soTimeout = 5000
        val result = CompletableFuture<String?>()
        thread(isDaemon = true) {
            try {
                listener.accept().use { plain ->
                    plain.soTimeout = 5000
                    val endpoint = checkNotNull(AdbHosts.ownSocketAddress("127.0.0.1", listener.localPort))
                    AdbTls(device, export).wrap(plain, endpoint, client = false).use { socket ->
                        check(socket.session.peerCertificates[0].publicKey.encoded.contentEquals(client.publicKey.encoded))
                        val input = DataInputStream(socket.inputStream)
                        val auth = PairingAuth.server("123456".encodeToByteArray() + export.export(socket, AdbPairing.EXPORT_LABEL, 64))
                        auth.initCipher(checkNotNull(AdbPairing.readPacket(input, AdbPairing.TYPE_SPAKE2)))
                        AdbPairing.writePacket(socket.outputStream, AdbPairing.TYPE_SPAKE2, auth.message)
                        val received = checkNotNull(AdbPairing.readPacket(input, AdbPairing.TYPE_PEER_INFO))
                        val publicKey = auth.decrypt(received)
                        check(publicKey.size == 8192 && publicKey[0] == AdbPairing.PEER_RSA_PUB_KEY)
                        val guid = ByteArray(8192).apply {
                            this[0] = AdbPairing.PEER_DEVICE_GUID
                            "fake-android".encodeToByteArray().copyInto(this, 1)
                        }
                        AdbPairing.writePacket(socket.outputStream, AdbPairing.TYPE_PEER_INFO, auth.encrypt(guid))
                        result.complete(publicKey.decodeToString(1).substringBefore('\u0000'))
                    }
                }
            } catch (_: AEADBadTagException) {
                result.complete(null)
            } catch (error: Throwable) {
                result.completeExceptionally(error)
            }
        }
        val pairing = AdbPairing(AdbTls(client, export))
        if (correct) {
            val peer = pairing.pair("127.0.0.1", listener.localPort, "123456", 5000)
            check(peer.type == 1 && peer.data == "fake-android")
            check(result.get(5, TimeUnit.SECONDS) == client.adbPublicKey)
        } else {
            val error = runCatching { pairing.pair("127.0.0.1", listener.localPort, "654321", 5000) }.exceptionOrNull()
            check(error is AdbPairingException && error.reason == AdbPairingException.Reason.WRONG_CODE)
            check(result.get(5, TimeUnit.SECONDS) == null)
        }
    }
}

fun main(args: Array<String>) {
    val client = AdbIdentity.generate("MyBots")
    if (args.single() == "vectors") {
        vectors()
        keyAndMessages(client)
        println("ADB vectors OK")
        return
    }
    // A sandbox can deny creating even a loopback listener.
    val probe = try {
        ServerSocket(0, 1, checkNotNull(AdbHosts.ownSocketAddress("127.0.0.1", 1)).address)
    } catch (error: java.net.SocketException) {
        if (error.message != "Operation not permitted" && error.message != "Permission denied") throw error
        println("LOOPBACK DENIED")
        return
    }
    probe.close()
    val device = AdbIdentity.generate("Android")
    pair(client, device, true)
    pair(client, device, false)
    println("ADB pairing OK")
}
`;

test('vetores do Mika e pareamento via TLS local com código certo e errado', { skip: !existsSync(compiler), timeout: 65_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'mybots-adb-test-'));
  try {
    const runner = join(dir, 'Main.kt');
    const jar = join(dir, 'adb.jar');
    writeFileSync(runner, main);
    const files = ['Ed25519', 'Spake2', 'PairingAuth', 'AdbTls', 'AdbPairing', 'AdbMessage', 'AdbConnection', 'AdbIdentity', 'AdbHosts'];
    await exec(compiler, [...files.map(name => join(source, name + '.kt')), runner, '-include-runtime', '-d', jar], { timeout: 55_000 });
    await t.test('pontos M/N, SPAKE2, cifra, chave RSA e quadros ADB', async () => {
      const result = await exec('java', ['-jar', jar, 'vectors'], { timeout: 8000 });
      assert.match(result.stdout, /ADB vectors OK/);
    });
    await t.test('troca completa com código certo e errado', async pairing => {
      const result = await exec('java', ['-jar', jar, 'pairing'], { timeout: 12_000 });
      if (result.stdout.trim() === 'LOOPBACK DENIED') return pairing.skip('O ambiente bloqueia sockets em 127.0.0.1.');
      assert.match(result.stdout, /ADB pairing OK/);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
