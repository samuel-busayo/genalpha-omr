package com.genalpha.omr

import android.Manifest
import android.annotation.SuppressLint
import android.app.Dialog
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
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
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : TauriActivity() {
  private var activeBrowserDialog: Dialog? = null
  private var tauriWebView: WebView? = null
  private val mainHandler = Handler(Looper.getMainLooper())
  private var lastSafeTopPx: Int = 0
  private var lastSafeBottomPx: Int = 0
  private var lastSafeLeftPx: Int = 0
  private var lastSafeRightPx: Int = 0
  private var lastImeBottomPx: Int = 0
  private var lastImeOpen: Boolean = false

  private fun getInstalledVersionName(): String {
    return try {
      packageManager.getPackageInfo(packageName, 0)?.versionName ?: ""
    } catch (_: Exception) {
      ""
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    val nightFlags =
      resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
    updateSystemBarsAppearance(nightFlags == android.content.res.Configuration.UI_MODE_NIGHT_YES)
    attachWindowInsetsBridge()
    UpdateDownloadService.cleanupStaleUpdates(this, getInstalledVersionName())
  }

  override fun onResume() {
    super.onResume()
    ViewCompat.requestApplyInsets(window.decorView)
    applySafeAreaCssVars(imeJustOpened = false)
    UpdateDownloadService.cleanupStaleUpdates(this, getInstalledVersionName())
    UpdateDownloadService.getLatestStateJson()?.let { emitRawJsUpdateEvent(it) }
  }

  override fun onDestroy() {
    UpdateDownloadService.setJsEventSink(null)
    super.onDestroy()
  }

  @SuppressLint("JavascriptInterface")
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    tauriWebView = webView
    webView.addJavascriptInterface(GenAlphaAndroidBridge(), "GenAlphaNative")
    UpdateDownloadService.setJsEventSink { jsonStr ->
      emitRawJsUpdateEvent(jsonStr)
    }
    ViewCompat.requestApplyInsets(window.decorView)
    applySafeAreaCssVars(imeJustOpened = false)
    mainHandler.postDelayed({ applySafeAreaCssVars(imeJustOpened = false) }, 180)
    mainHandler.postDelayed({ applySafeAreaCssVars(imeJustOpened = false) }, 700)
    UpdateDownloadService.cleanupStaleUpdates(this, getInstalledVersionName())
    UpdateDownloadService.getLatestStateJson()?.let { emitRawJsUpdateEvent(it) }
  }

  private fun attachWindowInsetsBridge() {
    ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { _, windowInsets ->
      val sys = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
      lastSafeTopPx = sys.top.coerceAtLeast(0)
      lastSafeBottomPx = sys.bottom.coerceAtLeast(0)
      lastSafeLeftPx = sys.left.coerceAtLeast(0)
      lastSafeRightPx = sys.right.coerceAtLeast(0)
      lastImeBottomPx = ime.bottom.coerceAtLeast(0)
      val isImeOpenNow = lastImeBottomPx > lastSafeBottomPx
      val imeJustOpened = isImeOpenNow && !lastImeOpen
      lastImeOpen = isImeOpenNow
      applySafeAreaCssVars(imeJustOpened = imeJustOpened)
      windowInsets
    }
    ViewCompat.requestApplyInsets(window.decorView)
  }

  private fun updateSystemBarsAppearance(isDark: Boolean) {
    runOnUiThread {
      try {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !isDark
        controller.isAppearanceLightNavigationBars = !isDark
      } catch (_: Exception) {}
    }
  }

  private fun applySafeAreaCssVars(imeJustOpened: Boolean) {
    val webView = tauriWebView ?: return
    val fallbackDensity = resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
    val topPx = lastSafeTopPx
    val bottomPx = lastSafeBottomPx
    val leftPx = lastSafeLeftPx
    val rightPx = lastSafeRightPx
    val imePx = lastImeBottomPx
    val scrollFlag = if (imeJustOpened) "true" else "false"
    val script = """
      (function() {
        var r = document && document.documentElement;
        if (!r || !r.style) return;
        var dpr = (window.devicePixelRatio && window.devicePixelRatio > 0) ? window.devicePixelRatio : $fallbackDensity;
        var toCss = function(px) { return Math.round((px / dpr) * 100) / 100; };
        r.style.setProperty('--omr-safe-top', toCss($topPx) + 'px');
        r.style.setProperty('--omr-safe-bottom', toCss($bottomPx) + 'px');
        r.style.setProperty('--omr-safe-left', toCss($leftPx) + 'px');
        r.style.setProperty('--omr-safe-right', toCss($rightPx) + 'px');
        r.style.setProperty('--omr-ime-bottom', toCss($imePx) + 'px');
        if ($scrollFlag) {
          setTimeout(function() {
            var el = document.activeElement;
            if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
              try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
            }
          }, 90);
        }
      })();
    """.trimIndent()
    mainHandler.post {
      try {
        webView.evaluateJavascript(script, null)
      } catch (_: Exception) {}
    }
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

  private fun openHttpFollowingRedirects(
    initialUrl: String,
    cookies: String? = null,
    maxRedirects: Int = 8
  ): Pair<HttpURLConnection, String> {
    var currentUrl = initialUrl
    var redirects = 0
    while (true) {
      val parsed = URL(currentUrl)
      val conn = (parsed.openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = false
        connectTimeout = 20000
        readTimeout = 60000
        setRequestProperty("User-Agent", "GenAlphaOMR-Android/1.5")
        setRequestProperty("Accept-Encoding", "identity")
        val cookieHeader = cookies?.takeIf { it.isNotBlank() }
          ?: CookieManager.getInstance().getCookie(currentUrl)
        if (!cookieHeader.isNullOrBlank()) {
          setRequestProperty("Cookie", cookieHeader)
        }
      }
      conn.connect()
      val status = conn.responseCode
      if (status in listOf(301, 302, 303, 307, 308)) {
        val location = conn.getHeaderField("Location")
        conn.disconnect()
        if (location.isNullOrBlank() || redirects >= maxRedirects) {
          throw IllegalStateException("Too many redirects while downloading file.")
        }
        currentUrl = URL(parsed, location).toString()
        redirects += 1
        continue
      }
      if (status >= 400) {
        conn.disconnect()
        throw IllegalStateException("Download failed (HTTP $status).")
      }
      return Pair(conn, currentUrl)
    }
  }

  private fun copyFileToPublicDownloads(
    sourceFile: File,
    safeName: String,
    mimeType: String?
  ): String {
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

      resolver.openOutputStream(uri)?.use { out ->
        FileInputStream(sourceFile).use { input ->
          input.copyTo(out, 32768)
          out.flush()
        }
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
    FileInputStream(sourceFile).use { input ->
      FileOutputStream(target).use { out ->
        input.copyTo(out, 32768)
        out.flush()
      }
    }
    return target.absolutePath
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

  private fun launchApkInstaller(apkFile: File): Boolean {
    return try {
      val contentUri = FileProvider.getUriForFile(
        this,
        "${packageName}.fileprovider",
        apkFile
      )
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      startActivity(intent)
      true
    } catch (ex: Exception) {
      runOnUiThread {
        Toast.makeText(
          this,
          "APK downloaded to Downloads/GenAlphaOMR (${apkFile.name}). Tap it there if installer prompt was blocked.",
          Toast.LENGTH_LONG
        ).show()
      }
      false
    }
  }

  private fun streamUrlDownload(
    dlUrl: String,
    suggestedFileName: String? = null,
    contentDisposition: String? = null,
    mimeType: String? = null,
    cookies: String? = null,
    onProgress: (receivedBytes: Long, totalBytes: Long) -> Unit
  ): Triple<File, String, String> {
    val (conn, finalUrl) = openHttpFollowingRedirects(dlUrl, cookies)
    try {
      val cdHeader = conn.getHeaderField("Content-Disposition") ?: contentDisposition
      val resolvedMime = conn.contentType?.substringBefore(';')?.trim()?.takeIf { it.isNotBlank() }
        ?: mimeType
        ?: if (finalUrl.endsWith(".apk", ignoreCase = true)) "application/vnd.android.package-archive" else "application/octet-stream"
      val guessed = sanitizeFileName(
        suggestedFileName?.takeIf { it.isNotBlank() }
          ?: URLUtil.guessFileName(finalUrl, cdHeader, resolvedMime)
      )
      val updatesDir = File(filesDir, "updates").apply { mkdirs() }
      val localFile = File(updatesDir, guessed)
      val totalBytes = conn.contentLengthLong
      var receivedBytes = 0L
      var lastEmitTime = 0L

      conn.inputStream.use { input ->
        BufferedOutputStream(FileOutputStream(localFile), 131072).use { output ->
          val buf = ByteArray(131072)
          while (true) {
            val read = input.read(buf)
            if (read <= 0) break
            output.write(buf, 0, read)
            receivedBytes += read
            val now = System.currentTimeMillis()
            if (now - lastEmitTime >= 150) {
              lastEmitTime = now
              onProgress(receivedBytes, totalBytes)
            }
          }
          output.flush()
        }
      }
      onProgress(receivedBytes, if (totalBytes > 0) totalBytes else receivedBytes)

      val publicPath = copyFileToPublicDownloads(localFile, guessed, resolvedMime)
      return Triple(localFile, publicPath, resolvedMime)
    } finally {
      conn.disconnect()
    }
  }

  private fun emitRawJsUpdateEvent(jsonPayload: String) {
    val webView = tauriWebView ?: return
    val script = "window.dispatchEvent(new CustomEvent('omr:update-progress', { detail: $jsonPayload }));"
    mainHandler.post {
      try {
        webView.evaluateJavascript(script, null)
      } catch (_: Exception) {}
    }
  }

  private fun emitJsUpdateEvent(payload: JSONObject) {
    emitRawJsUpdateEvent(payload.toString())
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun launchInAppBrowserDialog(url: String, title: String) {
    runOnUiThread {
      try {
        activeBrowserDialog?.dismiss()

        val dialog = Dialog(this, android.R.style.Theme_DeviceDefault_Light_NoActionBar)
        dialog.window?.let { win ->
          WindowCompat.setDecorFitsSystemWindows(win, false)
          win.setBackgroundDrawable(ColorDrawable(Color.WHITE))
          @Suppress("DEPRECATION")
          win.statusBarColor = Color.parseColor("#141F52")
          WindowInsetsControllerCompat(win, win.decorView).isAppearanceLightStatusBars = false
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
          setBackgroundColor(Color.WHITE)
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
          @Suppress("DEPRECATION")
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            settings.forceDark = WebSettings.FORCE_DARK_OFF
          }
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            settings.isAlgorithmicDarkeningAllowed = false
          }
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
          text = "Connecting..."
          setTextColor(Color.parseColor("#1E293B"))
          textSize = 15f
          setTypeface(typeface, Typeface.BOLD)
          gravity = Gravity.CENTER
          setPadding(0, 24, 0, 8)
        }
        val loadingSub = TextView(this).apply {
          text = url
          setTextColor(Color.parseColor("#64748B"))
          textSize = 11.5f
          gravity = Gravity.CENTER
          setPadding(0, 0, 0, 28)
        }
        val loadingActionBtn = Button(this).apply {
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
        loadingOverlay.addView(loadingActionBtn)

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
          text = "Check your connection or open the page in your device browser."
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
        var hasCommittedPage = false
        var downloadInProgress = false
        var downloadedApkFile: File? = null

        val stalledWatchdog = Runnable {
          if (!hasCommittedPage && !downloadInProgress && errorOverlay.visibility != View.VISIBLE) {
            loadingLabel.text = "Page is taking longer to display"
            loadingSub.text = "Tap Open in External Browser if this link starts a background download."
          }
        }
        mainHandler.postDelayed(stalledWatchdog, 9000)

        loadingActionBtn.setOnClickListener {
          val apkReady = downloadedApkFile
          if (apkReady != null && apkReady.exists()) {
            launchApkInstaller(apkReady)
          } else {
            openExternalUrl(currentUrl)
          }
        }
        externalBtn.setOnClickListener {
          openExternalUrl(wv.url ?: currentUrl)
        }
        errorExtBtn.setOnClickListener {
          openExternalUrl(currentUrl)
        }
        retryBtn.setOnClickListener {
          hasCommittedPage = false
          downloadInProgress = false
          downloadedApkFile = null
          spinner.visibility = View.VISIBLE
          loadingLabel.text = "Connecting..."
          loadingSub.text = currentUrl
          loadingActionBtn.text = "Open in External Browser Instead"
          errorOverlay.visibility = View.GONE
          loadingOverlay.visibility = View.VISIBLE
          wv.loadUrl(currentUrl)
        }
        closeBtn.setOnClickListener {
          dialog.dismiss()
        }
        reloadBtn.setOnClickListener {
          hasCommittedPage = false
          downloadInProgress = false
          errorOverlay.visibility = View.GONE
          loadingOverlay.visibility = View.VISIBLE
          wv.reload()
        }

        wv.webChromeClient = object : WebChromeClient() {
          override fun onProgressChanged(view: WebView?, newProgress: Int) {
            progress.progress = newProgress
            progress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
            if (!downloadInProgress && hasCommittedPage && newProgress >= 95 && errorOverlay.visibility != View.VISIBLE) {
              loadingOverlay.visibility = View.GONE
            }
          }

          override fun onReceivedTitle(view: WebView?, pageTitle: String?) {
            if (!pageTitle.isNullOrBlank() && pageTitle != "about:blank") {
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
            hasCommittedPage = false
            currentUrl = reqUrl
            urlView.text = reqUrl
            return false
          }

          override fun onPageCommitVisible(view: WebView?, committedUrl: String?) {
            if (!downloadInProgress && !committedUrl.isNullOrBlank() && committedUrl != "about:blank") {
              hasCommittedPage = true
              if (errorOverlay.visibility != View.VISIBLE) {
                loadingOverlay.visibility = View.GONE
              }
            }
          }

          override fun onPageFinished(view: WebView?, loadedUrl: String?) {
            if (!downloadInProgress && !loadedUrl.isNullOrBlank() && loadedUrl != "about:blank") {
              hasCommittedPage = true
              currentUrl = loadedUrl
              urlView.text = loadedUrl
              if (errorOverlay.visibility != View.VISIBLE) {
                loadingOverlay.visibility = View.GONE
              }
            }
          }

          override fun onReceivedError(
            view: WebView?,
            request: WebResourceRequest?,
            error: WebResourceError?
          ) {
            if (request?.isForMainFrame == true && !downloadInProgress) {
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
            if (request?.isForMainFrame == true && !downloadInProgress && (errorResponse?.statusCode ?: 200) >= 400) {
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
          downloadInProgress = true
          mainHandler.removeCallbacks(stalledWatchdog)
          loadingOverlay.visibility = View.VISIBLE
          errorOverlay.visibility = View.GONE
          spinner.visibility = View.VISIBLE
          loadingLabel.text = "Downloading file..."
          loadingSub.text = dlUrl

          if (dlUrl.startsWith("data:")) {
            try {
              val b64 = dlUrl.substringAfter("base64,", "")
              val bytes = Base64.decode(b64, Base64.DEFAULT)
              val guessed = URLUtil.guessFileName("download", contentDisposition, mimeType)
              val saved = saveBytesToPublicDownloads(guessed, mimeType, bytes)
              spinner.visibility = View.GONE
              loadingLabel.text = "Download Complete"
              loadingSub.text = "Saved to $saved"
              Toast.makeText(this, "Saved in app to $saved", Toast.LENGTH_LONG).show()
            } catch (ex: Exception) {
              spinner.visibility = View.GONE
              loadingLabel.text = "Download Failed"
              loadingSub.text = ex.message ?: "Could not save file."
            }
            return@setDownloadListener
          }

          Thread {
            try {
              val (localFile, savedPath, resolvedMime) = streamUrlDownload(
                dlUrl = dlUrl,
                contentDisposition = contentDisposition,
                mimeType = mimeType,
                onProgress = { received, total ->
                  val pct = if (total > 0) ((received * 100) / total).toInt().coerceIn(0, 100) else -1
                  val mbRecv = String.format("%.1f", received / 1048576.0)
                  val statusText = if (pct >= 0) {
                    val mbTotal = String.format("%.1f", total / 1048576.0)
                    "$pct% ($mbRecv / $mbTotal MB)"
                  } else {
                    "$mbRecv MB downloaded..."
                  }
                  runOnUiThread {
                    loadingLabel.text = "Downloading Update / File..."
                    loadingSub.text = statusText
                  }
                }
              )

              val isApk = localFile.name.endsWith(".apk", ignoreCase = true) ||
                resolvedMime.contains("android.package-archive", ignoreCase = true)

              runOnUiThread {
                spinner.visibility = View.GONE
                loadingLabel.text = if (isApk) "Update Ready to Install" else "Download Complete"
                loadingSub.text = "Saved to $savedPath"
                if (isApk) {
                  downloadedApkFile = localFile
                  loadingActionBtn.text = "Install Update Now"
                  launchApkInstaller(localFile)
                }
                Toast.makeText(this, "Saved to $savedPath", Toast.LENGTH_LONG).show()
              }
            } catch (ex: Exception) {
              runOnUiThread {
                spinner.visibility = View.GONE
                loadingLabel.text = "Download Error"
                loadingSub.text = ex.message ?: "Could not download file."
                Toast.makeText(this, "Download error: ${ex.message}", Toast.LENGTH_LONG).show()
              }
            }
          }.start()
        }

        dialog.setOnDismissListener {
          mainHandler.removeCallbacks(stalledWatchdog)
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
    fun downloadAndInstallUpdate(url: String, filename: String) {
      if (!url.startsWith("http://") && !url.startsWith("https://")) {
        emitJsUpdateEvent(JSONObject().apply {
          put("stage", "error")
          put("error", "Invalid update download URL.")
        })
        return
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val granted = ContextCompat.checkSelfPermission(
          this@MainActivity,
          Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
          runOnUiThread {
            try {
              ActivityCompat.requestPermissions(
                this@MainActivity,
                arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                9101
              )
            } catch (_: Exception) {}
          }
        }
      }

      UpdateDownloadService.startOrResume(this@MainActivity, url, filename)
    }

    @JavascriptInterface
    fun pauseUpdateDownload() {
      UpdateDownloadService.requestPause(this@MainActivity)
    }

    @JavascriptInterface
    fun cancelUpdateDownload(url: String, filename: String) {
      UpdateDownloadService.requestCancel(this@MainActivity, filename)
    }

    @JavascriptInterface
    fun getUpdateDownloadState(url: String, filename: String): String {
      return UpdateDownloadService.inspectStateJson(this@MainActivity, url, filename)
    }

    @JavascriptInterface
    fun installDownloadedUpdate(filename: String): Boolean {
      return UpdateDownloadService.launchApkInstallerByName(this@MainActivity, filename)
    }

    @JavascriptInterface
    fun cleanupStaleUpdates(currentVersion: String) {
      UpdateDownloadService.cleanupStaleUpdates(this@MainActivity, currentVersion)
    }

    @JavascriptInterface
    fun syncWindowInsets() {
      mainHandler.post {
        ViewCompat.requestApplyInsets(window.decorView)
        applySafeAreaCssVars(imeJustOpened = false)
      }
    }

    @JavascriptInterface
    fun setSystemBarsTheme(isDark: Boolean) {
      updateSystemBarsAppearance(isDark)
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
