package com.genalpha.omr

import android.annotation.SuppressLint
import android.app.Dialog
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.text.TextUtils
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.SslErrorHandler
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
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

  private fun openExternalUrl(url: String) {
    try {
      val clean = url.trim()
      if (!clean.startsWith("http://") && !clean.startsWith("https://")) return
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(clean)).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      startActivity(intent)
    } catch (ex: Exception) {
      runOnUiThread {
        Toast.makeText(this, "Could not open external browser: ${ex.message}", Toast.LENGTH_LONG).show()
      }
    }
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
          WindowCompat.setDecorFitsSystemWindows(win, false)
          win.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }

        val root = LinearLayout(this).apply {
          orientation = LinearLayout.VERTICAL
          setBackgroundColor(Color.WHITE)
          layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
        }

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
          val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
          v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
          insets
        }

        val toolbar = LinearLayout(this).apply {
          orientation = LinearLayout.HORIZONTAL
          gravity = Gravity.CENTER_VERTICAL
          setBackgroundColor(Color.parseColor("#141F52"))
          setPadding(20, 16, 20, 16)
        }

        val closeBtn = Button(this).apply {
          text = "Close"
          isAllCaps = false
          textSize = 12f
          setTextColor(Color.WHITE)
          setBackgroundColor(Color.parseColor("#1E293B"))
          setPadding(20, 6, 20, 6)
        }

        val titleWrap = LinearLayout(this).apply {
          orientation = LinearLayout.VERTICAL
          setPadding(16, 0, 12, 0)
          layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        val titleView = TextView(this).apply {
          text = title.ifBlank { "GenAlpha OMR Portal" }
          setTextColor(Color.WHITE)
          textSize = 13.5f
          setTypeface(typeface, Typeface.BOLD)
          maxLines = 1
          ellipsize = TextUtils.TruncateAt.END
        }

        val urlView = TextView(this).apply {
          text = url
          setTextColor(Color.parseColor("#CBD5E1"))
          textSize = 10.5f
          maxLines = 1
          ellipsize = TextUtils.TruncateAt.MIDDLE
        }

        val externalBtn = Button(this).apply {
          text = "Browser"
          isAllCaps = false
          textSize = 11.5f
          setTextColor(Color.parseColor("#93C5FD"))
          setBackgroundColor(Color.TRANSPARENT)
          setPadding(12, 6, 12, 6)
        }

        val reloadBtn = Button(this).apply {
          text = "Reload"
          isAllCaps = false
          textSize = 11.5f
          setTextColor(Color.parseColor("#F59E0B"))
          setBackgroundColor(Color.TRANSPARENT)
          setPadding(12, 6, 12, 6)
        }

        titleWrap.addView(titleView)
        titleWrap.addView(urlView)
        toolbar.addView(closeBtn)
        toolbar.addView(titleWrap)
        toolbar.addView(externalBtn)
        toolbar.addView(reloadBtn)

        val progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
          max = 100
          layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 8)
        }

        val contentFrame = FrameLayout(this).apply {
          layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            1f
          )
        }

        val wv = WebView(this).apply {
          layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
          setBackgroundColor(Color.WHITE)
          settings.javaScriptEnabled = true
          settings.domStorageEnabled = true
          settings.databaseEnabled = true
          settings.loadsImagesAutomatically = true
          settings.javaScriptCanOpenWindowsAutomatically = true
          settings.allowContentAccess = true
          settings.allowFileAccess = true
          settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
          settings.useWideViewPort = true
          settings.loadWithOverviewMode = true
          settings.builtInZoomControls = true
          settings.displayZoomControls = false
          CookieManager.getInstance().setAcceptCookie(true)
          CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        }

        val loadingOverlay = LinearLayout(this).apply {
          orientation = LinearLayout.VERTICAL
          gravity = Gravity.CENTER
          setBackgroundColor(Color.parseColor("#F8FAFC"))
          setPadding(48, 48, 48, 48)
          layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
        }
        val spinner = ProgressBar(this).apply {
          isIndeterminate = true
        }
        val loadingLabel = TextView(this).apply {
          text = "Connecting to your portal..."
          setTextColor(Color.parseColor("#1E293B"))
          textSize = 14f
          setTypeface(typeface, Typeface.BOLD)
          gravity = Gravity.CENTER
          setPadding(0, 24, 0, 8)
        }
        val loadingSub = TextView(this).apply {
          text = url
          setTextColor(Color.parseColor("#64748B"))
          textSize = 11f
          gravity = Gravity.CENTER
          setPadding(0, 0, 0, 28)
        }
        val loadingExtBtn = Button(this).apply {
          text = "Open in External Browser Instead"
          isAllCaps = false
          textSize = 12f
          setTextColor(Color.parseColor("#141F52"))
          setBackgroundColor(Color.parseColor("#E2E8F0"))
          setPadding(32, 16, 32, 16)
        }
        loadingOverlay.addView(spinner)
        loadingOverlay.addView(loadingLabel)
        loadingOverlay.addView(loadingSub)
        loadingOverlay.addView(loadingExtBtn)

        val errorOverlay = LinearLayout(this).apply {
          orientation = LinearLayout.VERTICAL
          gravity = Gravity.CENTER
          visibility = View.GONE
          setBackgroundColor(Color.parseColor("#FFF8FAFC"))
          setPadding(48, 48, 48, 48)
          layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
        }
        val errorTitle = TextView(this).apply {
          text = "Unable to Display Page In-App"
          setTextColor(Color.parseColor("#0F172A"))
          textSize = 16f
          setTypeface(typeface, Typeface.BOLD)
          gravity = Gravity.CENTER
        }
        val errorMsg = TextView(this).apply {
          text = "Check your connection or open the portal in your device browser."
          setTextColor(Color.parseColor("#475569"))
          textSize = 13f
          gravity = Gravity.CENTER
          setPadding(0, 16, 0, 32)
        }
        val retryBtn = Button(this).apply {
          text = "Retry In-App"
          isAllCaps = false
          setTextColor(Color.WHITE)
          setBackgroundColor(Color.parseColor("#141F52"))
          setPadding(36, 16, 36, 16)
        }
        val errorExtBtn = Button(this).apply {
          text = "Open in External Browser"
          isAllCaps = false
          setTextColor(Color.parseColor("#141F52"))
          setBackgroundColor(Color.parseColor("#E2E8F0"))
          setPadding(36, 16, 36, 16)
        }
        errorOverlay.addView(errorTitle)
        errorOverlay.addView(errorMsg)
        errorOverlay.addView(retryBtn)
        errorOverlay.addView(errorExtBtn)

        var currentUrl = url
        loadingExtBtn.setOnClickListener {
          openExternalUrl(currentUrl)
        }
        externalBtn.setOnClickListener {
          openExternalUrl(wv.url ?: currentUrl)
        }
        errorExtBtn.setOnClickListener {
          openExternalUrl(currentUrl)
        }
        retryBtn.setOnClickListener {
          errorOverlay.visibility = View.GONE
          loadingOverlay.visibility = View.VISIBLE
          wv.loadUrl(currentUrl)
        }
        closeBtn.setOnClickListener {
          dialog.dismiss()
        }
        reloadBtn.setOnClickListener {
          errorOverlay.visibility = View.GONE
          wv.reload()
        }

        wv.webChromeClient = object : WebChromeClient() {
          override fun onProgressChanged(view: WebView?, newProgress: Int) {
            progress.progress = newProgress
            progress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
            if (newProgress >= 85 && errorOverlay.visibility != View.VISIBLE) {
              loadingOverlay.visibility = View.GONE
            }
          }

          override fun onReceivedTitle(view: WebView?, pageTitle: String?) {
            if (!pageTitle.isNullOrBlank()) {
              titleView.text = pageTitle
            }
          }
        }

        wv.webViewClient = object : WebViewClient() {
          override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            val reqUrl = request?.url?.toString() ?: return false
            if (!reqUrl.startsWith("http://") && !reqUrl.startsWith("https://")) {
              try {
                startActivity(Intent(Intent.ACTION_VIEW, request.url))
              } catch (_: Exception) {}
              return true
            }
            currentUrl = reqUrl
            urlView.text = reqUrl
            return false
          }

          override fun onPageCommitVisible(view: WebView?, committedUrl: String?) {
            if (errorOverlay.visibility != View.VISIBLE) {
              loadingOverlay.visibility = View.GONE
            }
          }

          override fun onPageFinished(view: WebView?, loadedUrl: String?) {
            if (!loadedUrl.isNullOrBlank()) {
              currentUrl = loadedUrl
              urlView.text = loadedUrl
            }
            if (errorOverlay.visibility != View.VISIBLE) {
              loadingOverlay.visibility = View.GONE
            }
          }

          override fun onReceivedError(
            view: WebView?,
            request: WebResourceRequest?,
            error: WebResourceError?
          ) {
            if (request?.isForMainFrame == true) {
              loadingOverlay.visibility = View.GONE
              errorOverlay.visibility = View.VISIBLE
              val desc = error?.description?.toString()?.takeIf { it.isNotBlank() } ?: "Connection error"
              errorMsg.text = "$desc\n($currentUrl)"
            }
          }

          override fun onReceivedHttpError(
            view: WebView?,
            request: WebResourceRequest?,
            errorResponse: WebResourceResponse?
          ) {
            if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 200) >= 500) {
              loadingOverlay.visibility = View.GONE
              errorOverlay.visibility = View.VISIBLE
              errorMsg.text = "Server returned HTTP ${errorResponse?.statusCode}. Please try again or open externally."
            }
          }

          override fun onReceivedSslError(
            view: WebView?,
            handler: SslErrorHandler?,
            error: SslError?
          ) {
            handler?.cancel()
            loadingOverlay.visibility = View.GONE
            errorOverlay.visibility = View.VISIBLE
            errorMsg.text = "Secure SSL verification could not complete for this domain. You can open it in your external browser."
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

        contentFrame.addView(wv)
        contentFrame.addView(loadingOverlay)
        contentFrame.addView(errorOverlay)

        root.addView(toolbar)
        root.addView(progress)
        root.addView(contentFrame)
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
    fun openExternalBrowser(url: String) {
      if (url.startsWith("http://") || url.startsWith("https://")) {
        openExternalUrl(url)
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
