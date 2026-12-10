package expo.modules.termuxbridge

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import org.json.JSONObject

/**
 * Renders the bot's mascot from bundled WebP assets (for notifications and the home-screen widget),
 * with the plain cube fallback where only a procedural spec exists.
 */
internal object BotStill {
  private val COLORS = setOf("34c9a8", "8fa6ff", "b58cff", "ffb27a", "ff8fb1", "b7c86a", "f2c14e", "ff7b67")
  private val LEGACY = mapOf("green" to "34c9a8", "blue" to "8fa6ff", "purple" to "b58cff", "orange" to "ffb27a")
  private val POSES = setOf("parado", "trabalhando", "pensando", "dormindo", "acenando", "comemorando")
  private val HEAD = mapOf(
    "parado" to floatArrayOf(0.5f, 0.365f, 0.299f),
    "trabalhando" to floatArrayOf(0.474f, 0.374f, 0.308f),
    "pensando" to floatArrayOf(0.499f, 0.354f, 0.288f),
    "dormindo" to floatArrayOf(0.499f, 0.376f, 0.31f),
    "acenando" to floatArrayOf(0.485f, 0.364f, 0.298f),
    "comemorando" to floatArrayOf(0.502f, 0.363f, 0.297f)
  )

  fun normalizeColor(raw: String?): String {
    val clean = raw.orEmpty().trim().removePrefix("#").lowercase()
    return when {
      clean in COLORS -> clean
      clean in LEGACY -> LEGACY.getValue(clean)
      else -> "34c9a8"
    }
  }

  fun normalizePose(raw: String?): String {
    val clean = raw.orEmpty().trim().lowercase()
    return if (clean in POSES) clean else "parado"
  }

  fun mascotFull(context: Context, colorKey: String?, pose: String?, px: Int): Bitmap? {
    val color = normalizeColor(colorKey)
    val safePose = normalizePose(pose)
    val decoded = try {
      context.assets.open("mascot/$color-$safePose.webp").use { BitmapFactory.decodeStream(it) }
    } catch (_: Exception) { null } ?: return null
    if (decoded.width == px && decoded.height == px) return decoded
    val scaled = Bitmap.createScaledBitmap(decoded, px, px, true)
    if (scaled !== decoded) decoded.recycle()
    return scaled
  }

  fun mascotHead(context: Context, colorKey: String?, pose: String?, px: Int): Bitmap? {
    val color = normalizeColor(colorKey)
    val safePose = normalizePose(pose)
    val raw = try {
      context.assets.open("mascot/$color-$safePose.webp").use { BitmapFactory.decodeStream(it) }
    } catch (_: Exception) { null } ?: return null
    val head = HEAD[safePose] ?: HEAD.getValue("parado")
    val out = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    val clip = Path().apply { addCircle(px / 2f, px / 2f, px / 2f, Path.Direction.CW) }
    canvas.clipPath(clip)
    canvas.drawColor(Color.rgb(18, 19, 22))
    val imgSize = px * 0.4f / head[2]
    val left = px / 2f - head[0] * imgSize
    val top = px * 0.47f - head[1] * imgSize
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    canvas.drawBitmap(raw, null, RectF(left, top, left + imgSize, top + imgSize), paint)
    raw.recycle()
    return out
  }

  fun bitmap(@Suppress("UNUSED_PARAMETER") context: Context, specJson: String, @Suppress("UNUSED_PARAMETER") mood: String, @Suppress("UNUSED_PARAMETER") count: Int, px: Int, @Suppress("UNUSED_PARAMETER") dp: Double, @Suppress("UNUSED_PARAMETER") light: Boolean): Bitmap {
    val bitmap = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888); val canvas = Canvas(bitmap)
    val spec = try { JSONObject(specJson) } catch (_: Exception) { JSONObject() }
    val hue = ((spec.optDouble("hue", 30.0) % 360 + 360) % 360).toFloat(); val eyes = if (spec.optInt("eyes", 2) == 1) 1 else 2
    val size = px.toFloat(); val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    val body = RectF(size * 0.11f, size * 0.14f, size * 0.89f, size * 0.86f); val radius = size * 0.24f
    // the shadow on the ground, then the body with a lighter top
    paint.color = Color.argb(46, 0, 0, 0); canvas.drawOval(RectF(size * 0.2f, size * 0.84f, size * 0.8f, size * 0.95f), paint)
    paint.shader = LinearGradient(0f, body.top, 0f, body.bottom, Color.HSVToColor(floatArrayOf(hue, 0.38f, 1f)), Color.HSVToColor(floatArrayOf(hue, 0.58f, 0.82f)), Shader.TileMode.CLAMP)
    canvas.drawRoundRect(body, radius, radius, paint); paint.shader = null
    paint.color = Color.rgb(16, 19, 26); val eyeW = size * 0.075f; val eyeH = size * 0.115f; val y = size * 0.5f
    val centers = if (eyes == 1) listOf(size * 0.5f) else listOf(size * 0.37f, size * 0.63f)
    for (x in centers) canvas.drawOval(RectF(x - eyeW, y - eyeH, x + eyeW, y + eyeH), paint)
    canvas.drawRoundRect(RectF(size * 0.46f, size * 0.64f, size * 0.54f, size * 0.665f), size * 0.012f, size * 0.012f, paint)
    return bitmap
  }
}
