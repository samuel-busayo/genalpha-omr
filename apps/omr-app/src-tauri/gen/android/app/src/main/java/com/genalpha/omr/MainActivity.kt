package com.genalpha.omr

import android.annotation.SuppressLint
import android.app.Dialog
import android.content.ContentValues
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.text.TextUtils
import android.util.Base64
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : TauriActivity() {
  private var activeBrowserDialog: Dialog? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  @SuppressLint("JavascriptInterface")
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(GenAlphaAndroidBridge(), "GenAlphaNative")
  }

  private fun sanitizeFileName(rawName: String?): String {
    val clean = (rawName ?: "genalpha-omr-file.pdf")
      .substringAfterLast('/')
      .substringAfterLast('\\')
      .replace(Regex("[^a-zA-Z0-9._ -]"), "_")
      .trim()
    return if (clean.isEmpty()) "genalpha-omr-file.pdf" else clean
  }

  private fun saveBytesToPublicDownloads(
    rawFileName: String?,
    mimeType: String?,
    bytes: ByteArray
  ): String {
    val safeName = sanitizeFileName(rawFileName)
    val safeMime = mimeType?.takeIf { it.isNotBlank() } ?: "application/octet-stream"

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val values = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
        put(MediaStore.Downloads.MIME_TYPE, safeMime)
        put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/GenAlphaOMR")
        put(MediaStore.Downloads.IS_PENDING, 1)
      }
      val resolver = contentResolver
      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
        ?: throw IllegalStateException("Could not create Downloads MediaStore entry")

      resolver.openOutputStream(uri)?.use { stream ->
        stream.write(bytes)
        stream.flush()
      }
      values.clear()
      values.put(MediaStore.Downloads.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
      return "Downloads/GenAlphaOMR/$safeName"
    }

    @Suppress("DEPRECATION")
    val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
    val suiteDir = File(downloadsDir, "GenAlphaOMR")
    if (!suiteDir.exists()) suiteDir.mkdirs()
    var target = File(suiteDir, safeName)
    var suffix = 1
    while (target.exists() && suffix < 500) {
      val base = safeName.substringBeforeLast('.')
      val ext = if (safeName.contains('.')) ".${safeName.substringAfterLast('.')}" else ""
      target = File(suiteDir, "$base ($suffix)$ext")
      suffix += 1
    }
    FileOutputStream(target).use { out ->
      out.write(bytes)
      out.flush()
    }
    return target.absolutePath
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun launchInAppBrowserDialog(url: String, title: String) {
    runOnUiThread {
      try {
        activeBrowserDialog?.dismiss()

        val dialog = Dialog(this, android.R.style.Theme_DeviceDefault_Light_NoActionBar)
        dialog.window?.let { win ->
          WindowCompat.setDecorFitsSystemWindows(win, true)
          win.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }

        val root = LinearLayout(this).apply {
          orientation = LinearLayout.VERTICAL
          fitsSystemWindows = true
          setBackgroundColor(Color.WHITE)
          layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
        }

        val toolbar = LinearLayout(this).apply {
          orientation = LinearLayout.HORIZONTAL
          gravity = Gravity.CENTER_VERTICAL
          setBackgroundColor(Color.parseColor("#141F52"))
          setPadding(24, 18, 24, 18)
        }

        val closeBtn = Button(this).apply {
          text = "Close"
          isAllCaps = false
          setTextColor(Color.WHITE)
          setBackgroundColor(Color.parseColor("#1E293B"))
          setPadding(24, 8, 24, 8)
        }

        val titleWrap = LinearLayout(this).apply {
          orientation = LinearLayout.VERTICAL
          setPadding(20, 0, 20, 0)
          layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        val titleView = TextView(this).apply {
          text = title.ifBlank { "GenAlpha OMR Portal" }
          setTextColor(Color.WHITE)
          textSize = 14f
          setTypeface(typeface, Typeface.BOLD)
          maxLines = 1
          ellipsize = TextUtils.TruncateAt.END
        }

        val urlView = TextView(this).apply {
          text = url
          setTextColor(Color.parseColor("#CBD5E1"))
          textSize = 11f
          maxLines = 1
          ellipsize = TextUtils.TruncateAt.MIDDLE
        }

        val reloadBtn = Button(this).apply {
          text = "Reload"
          isAllCaps = false
          setTextColor(Color.parseColor("#F59E0B"))
          setBackgroundColor(Color.TRANSPARENT)
          setPadding(16, 8, 16, 8)
        }

        titleWrap.addView(titleView)
        titleWrap.addView(urlView)
        toolbar.addView(closeBtn)
        toolbar.addView(titleWrap)
        toolbar.addView(reloadBtn)

        val progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
          max = 100
          layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 8)
        }

        val wv = WebView(this).apply {
          layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            1f
          )
          settings.javaScriptEnabled = true
          settings.domStorageEnabled = true
          settings.useWideViewPort = true
          settings.loadWithOverviewMode = true
          settings.builtInZoomControls = true
          settings.displayZoomControls = false
          CookieManager.getInstance().setAcceptCookie(true)
          CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        }

        closeBtn.setOnClickListener {
          dialog.dismiss()
        }
        reloadBtn.setOnClickListener {
          wv.reload()
        }

        wv.webChromeClient = object : WebChromeClient() {
          override fun onProgressChanged(view: WebView?, newProgress: Int) {
            progress.progress = newProgress
            progress.visibility = if (newProgress in 1..99) android.view.View.VISIBLE else android.view.View.GONE
          }

          override fun onReceivedTitle(view: WebView?, pageTitle: String?) {
            if (!pageTitle.isNullOrBlank()) {
              titleView.text = pageTitle
            }
          }
        }

        wv.webViewClient = object : WebViewClient() {
          override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            return false
          }

          override fun onPageFinished(view: WebView?, loadedUrl: String?) {
            if (!loadedUrl.isNullOrBlank()) {
              urlView.text = loadedUrl
            }
          }
        }

        wv.setDownloadListener { dlUrl, _, contentDisposition, mimeType, _ ->
          if (dlUrl.startsWith("data:")) {
            try {
              val b64 = dlUrl.substringAfter("base64,", "")
              val bytes = Base64.decode(b64, Base64.DEFAULT)
              val guessed = URLUtil.guessFileName("download", contentDisposition, mimeType)
              val saved = saveBytesToPublicDownloads(guessed, mimeType, bytes)
              Toast.makeText(this, "Saved in app to $saved", Toast.LENGTH_LONG).show()
            } catch (ex: Exception) {
              Toast.makeText(this, "Download failed: ${ex.message}", Toast.LENGTH_LONG).show()
            }
            return@setDownloadListener
          }

          Thread {
            try {
              val conn = (URL(dlUrl).openConnection() as HttpURLConnection).apply {
                val cookies = CookieManager.getInstance().getCookie(dlUrl)
                if (!cookies.isNullOrBlank()) setRequestProperty("Cookie", cookies)
                connectTimeout = 15000
                readTimeout = 30000
              }
              conn.connect()
              val bytes = conn.inputStream.use { it.readBytes() }
              val cdHeader = conn.getHeaderField("Content-Disposition") ?: contentDisposition
              val resolvedMime = conn.contentType ?: mimeType
              val guessed = URLUtil.guessFileName(dlUrl, cdHeader, resolvedMime)
              val saved = saveBytesToPublicDownloads(guessed, resolvedMime, bytes)
              runOnUiThread {
                Toast.makeText(this, "Saved in app to $saved", Toast.LENGTH_LONG).show()
              }
            } catch (ex: Exception) {
              runOnUiThread {
                Toast.makeText(this, "Download error: ${ex.message}", Toast.LENGTH_LONG).show()
              }
            }
          }.start()
        }

        dialog.setOnDismissListener {
          try {
            wv.destroy()
          } catch (_: Exception) {}
          activeBrowserDialog = null
        }

        root.addView(toolbar)
        root.addView(progress)
        root.addView(wv)
        dialog.setContentView(root)
        activeBrowserDialog = dialog
        dialog.show()
        wv.loadUrl(url)
      } catch (ex: Exception) {
        Toast.makeText(this, "Unable to open in-app browser: ${ex.message}", Toast.LENGTH_LONG).show()
      }
    }
  }

  inner class GenAlphaAndroidBridge {
    @JavascriptInterface
    fun openInAppBrowser(url: String, title: String) {
      if (url.startsWith("http://") || url.startsWith("https://")) {
        launchInAppBrowserDialog(url, title)
      }
    }

    @JavascriptInterface
    fun saveBase64ToDownloads(filename: String, mimeType: String, base64Data: String): String {
      return try {
        val cleanB64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
        val bytes = Base64.decode(cleanB64, Base64.DEFAULT)
        val savedPath = saveBytesToPublicDownloads(filename, mimeType, bytes)
        runOnUiThread {
          Toast.makeText(this@MainActivity, "Saved to $savedPath", Toast.LENGTH_LONG).show()
        }
        savedPath
      } catch (ex: Exception) {
        runOnUiThread {
          Toast.makeText(this@MainActivity, "Save failed: ${ex.message}", Toast.LENGTH_LONG).show()
        }
        ""
      }
    }
  }
}
