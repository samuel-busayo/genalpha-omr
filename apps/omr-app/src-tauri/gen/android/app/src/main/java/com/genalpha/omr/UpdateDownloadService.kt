package com.genalpha.omr

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.MediaStore
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.max
import kotlin.math.min

/**
 * Background-safe ForegroundService for GenAlpha OMR APK updates:
 * - Survives screen lock & app minimize via dataSync ForegroundService + PARTIAL_WAKE_LOCK.
 * - Accelerates downloads with 4 parallel HTTP Range connections (with automatic fallback).
 * - Persists per-segment byte offsets (.part + .meta.json) so Pause/Resume, network drops,
 *   and even process restarts resume seamlessly from the exact saved bytes.
 * - Listens to ConnectivityManager.NetworkCallback to auto-resume the moment connectivity returns.
 */
class UpdateDownloadService : Service() {

  data class SegmentState(
    val start: Long,
    val end: Long,
    @Volatile var downloaded: Long = 0L
  ) {
    val length: Long get() = (end - start + 1L).coerceAtLeast(0L)
    val isComplete: Boolean get() = downloaded >= length
  }

  private val activeConnections = ConcurrentHashMap.newKeySet<HttpURLConnection>()
  private val workerRunning = AtomicBoolean(false)
  private val pauseRequested = AtomicBoolean(false)
  private val cancelRequested = AtomicBoolean(false)
  private val networkWaitLock = Object()
  private var wakeLock: PowerManager.WakeLock? = null
  private var networkCallback: ConnectivityManager.NetworkCallback? = null
  private var currentUrl: String = ""
  private var currentFileName: String = ""

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    ensureNotificationChannels(this)
    registerNetworkMonitor()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val action = intent?.action ?: ACTION_START
    val url = intent?.getStringExtra(EXTRA_URL)?.trim().orEmpty()
    val rawFileName = intent?.getStringExtra(EXTRA_FILENAME)?.trim().orEmpty()
    val safeName = sanitizeFileName(rawFileName.ifBlank { currentFileName.ifBlank { "genalpha-omr-update.apk" } })

    // Always satisfy Android's startForegroundService() contract immediately on entry.
    promoteToForeground(
      buildProgressNotification(
        title = "GenAlpha OMR Update",
        subtitle = if (action == ACTION_PAUSE) "Pausing download..." else "Preparing download...",
        percent = -1,
        ongoing = true,
        paused = false,
        url = url.ifBlank { currentUrl },
        fileName = safeName
      )
    )

    when (action) {
      ACTION_PAUSE -> {
        triggerPauseInternal()
        if (!workerRunning.get()) {
          stopForegroundSafely(removeNotification = false)
          stopSelf()
        }
        return START_NOT_STICKY
      }

      ACTION_CANCEL -> {
        triggerCancelInternal(safeName)
        if (!workerRunning.get()) {
          stopForegroundSafely(removeNotification = true)
          stopSelf()
        }
        return START_NOT_STICKY
      }

      else -> {
        val targetUrl = url.ifBlank { currentUrl }
        if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
          emitState(
            stage = "error",
            percent = 0,
            receivedBytes = 0,
            totalBytes = 0,
            fileName = safeName,
            url = targetUrl,
            error = "Invalid update download URL."
          )
          stopForegroundSafely(removeNotification = true)
          stopSelf()
          return START_NOT_STICKY
        }

        if (workerRunning.get() && targetUrl == currentUrl && safeName == currentFileName) {
          // Already actively downloading this exact artifact; re-emit live state.
          lastStateJson.get()?.let { notifyJsListener(it) }
          return START_NOT_STICKY
        }

        // If another download was running, signal it to pause and disconnect sockets first.
        val hadPrevious = workerRunning.get()
        if (hadPrevious) {
          pauseRequested.set(true)
          disconnectAllActive()
        }

        currentUrl = targetUrl
        currentFileName = safeName

        Thread {
          if (hadPrevious) {
            val waitEnd = System.currentTimeMillis() + 3_000L
            while (workerRunning.get() && System.currentTimeMillis() < waitEnd) {
              try { Thread.sleep(30) } catch (_: InterruptedException) { break }
            }
          }
          pauseRequested.set(false)
          cancelRequested.set(false)
          runDownloadPipeline(targetUrl, safeName)
        }.start()
        return START_NOT_STICKY
      }
    }
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    // Android 15+ dataSync FGS timeout guard: preserve partial progress cleanly instead of crashing.
    triggerPauseInternal()
    stopForegroundSafely(removeNotification = false)
    stopSelf()
  }

  override fun onDestroy() {
    unregisterNetworkMonitor()
    releaseWakeLock()
    disconnectAllActive()
    if (instance === this) {
      instance = null
    }
    super.onDestroy()
  }

  private fun acquireWakeLock() {
    try {
      if (wakeLock == null) {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GenAlphaOMR:UpdateDownload").apply {
          setReferenceCounted(false)
        }
      }
      if (wakeLock?.isHeld == false) {
        // Max 45 minutes safeguard; released automatically on pause/finish/error.
        wakeLock?.acquire(45 * 60 * 1000L)
      }
    } catch (_: Exception) {}
  }

  private fun releaseWakeLock() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Exception) {}
  }

  private fun registerNetworkMonitor() {
    try {
      val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      val cb = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
          synchronized(networkWaitLock) {
            networkWaitLock.notifyAll()
          }
        }
      }
      val req = NetworkRequest.Builder()
        .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        .build()
      cm.registerNetworkCallback(req, cb)
      networkCallback = cb
    } catch (_: Exception) {}
  }

  private fun unregisterNetworkMonitor() {
    try {
      val cb = networkCallback ?: return
      val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      cm.unregisterNetworkCallback(cb)
      networkCallback = null
    } catch (_: Exception) {}
  }

  private fun isNetworkAvailable(): Boolean {
    return try {
      val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      val net = cm.activeNetwork ?: return false
      val caps = cm.getNetworkCapabilities(net) ?: return false
      caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    } catch (_: Exception) {
      true
    }
  }

  private fun disconnectAllActive() {
    for (conn in activeConnections) {
      try {
        conn.disconnect()
      } catch (_: Exception) {}
    }
    activeConnections.clear()
    synchronized(networkWaitLock) {
      networkWaitLock.notifyAll()
    }
  }

  private fun triggerPauseInternal() {
    pauseRequested.set(true)
    disconnectAllActive()
  }

  private fun triggerCancelInternal(fileName: String) {
    cancelRequested.set(true)
    pauseRequested.set(false)
    disconnectAllActive()
    if (!workerRunning.get()) {
      deletePartialFiles(this, fileName)
      emitState(
        stage = "idle",
        percent = 0,
        receivedBytes = 0,
        totalBytes = 0,
        fileName = fileName,
        url = currentUrl,
        resumable = false
      )
    }
  }

  private fun promoteToForeground(notification: Notification) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTIF_ID_PROGRESS, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      } else {
        startForeground(NOTIF_ID_PROGRESS, notification)
      }
    } catch (_: Exception) {
      try {
        startForeground(NOTIF_ID_PROGRESS, notification)
      } catch (_: Exception) {}
    }
  }

  private fun stopForegroundSafely(removeNotification: Boolean) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        stopForeground(if (removeNotification) STOP_FOREGROUND_REMOVE else STOP_FOREGROUND_DETACH)
      } else {
        @Suppress("DEPRECATION")
        stopForeground(removeNotification)
      }
    } catch (_: Exception) {}
  }

  private fun updateNotification(notification: Notification) {
    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.notify(NOTIF_ID_PROGRESS, notification)
    } catch (_: Exception) {}
  }

  private fun postCompletionNotification(apkFile: File) {
    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val contentUri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", apkFile)
      val installIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      val installPi = PendingIntent.getActivity(
        this,
        301,
        installIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      val notif = NotificationCompat.Builder(this, CHANNEL_READY)
        .setSmallIcon(R.mipmap.ic_launcher)
        .setContentTitle("GenAlpha OMR Update Ready")
        .setContentText("Tap here to install ${apkFile.name}")
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setContentIntent(installPi)
        .build()
      nm.notify(NOTIF_ID_READY, notif)
    } catch (_: Exception) {}
  }

  private fun buildProgressNotification(
    title: String,
    subtitle: String,
    percent: Int,
    ongoing: Boolean,
    paused: Boolean,
    url: String,
    fileName: String
  ): Notification {
    val openAppIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    val openAppPi = if (openAppIntent != null) {
      PendingIntent.getActivity(
        this,
        200,
        openAppIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    } else null

    val builder = NotificationCompat.Builder(this, CHANNEL_PROGRESS)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle(title)
      .setContentText(subtitle)
      .setOnlyAlertOnce(true)
      .setOngoing(ongoing)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)

    if (openAppPi != null) {
      builder.setContentIntent(openAppPi)
    }

    if (percent in 0..100) {
      builder.setProgress(100, percent, false)
    } else if (ongoing) {
      builder.setProgress(0, 0, true)
    }

    if (paused) {
      val resumeIntent = Intent(this, UpdateDownloadService::class.java).apply {
        action = ACTION_START
        putExtra(EXTRA_URL, url)
        putExtra(EXTRA_FILENAME, fileName)
      }
      val resumePi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        PendingIntent.getForegroundService(
          this,
          201,
          resumeIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      } else {
        PendingIntent.getService(
          this,
          201,
          resumeIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      }
      builder.addAction(0, "Resume", resumePi)
    } else if (ongoing) {
      val pauseIntent = Intent(this, UpdateDownloadService::class.java).apply {
        action = ACTION_PAUSE
        putExtra(EXTRA_URL, url)
        putExtra(EXTRA_FILENAME, fileName)
      }
      val pausePi = PendingIntent.getService(
        this,
        202,
        pauseIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      builder.addAction(0, "Pause", pausePi)
    }

    val cancelIntent = Intent(this, UpdateDownloadService::class.java).apply {
      action = ACTION_CANCEL
      putExtra(EXTRA_URL, url)
      putExtra(EXTRA_FILENAME, fileName)
    }
    val cancelPi = PendingIntent.getService(
      this,
      203,
      cancelIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    builder.addAction(0, "Cancel", cancelPi)

    return builder.build()
  }

  private data class ProbeResult(
    val finalUrl: String,
    val totalBytes: Long,
    val acceptsRanges: Boolean,
    val etag: String,
    val lastModified: String
  )

  private fun openConnectionFollowingRedirects(
    initialUrl: String,
    method: String = "GET",
    rangeHeader: String? = null,
    ifRange: String? = null,
    maxRedirects: Int = 8
  ): Pair<HttpURLConnection, String> {
    var urlStr = initialUrl
    var redirects = 0
    while (true) {
      val parsed = URL(urlStr)
      val conn = (parsed.openConnection() as HttpURLConnection).apply {
        requestMethod = method
        instanceFollowRedirects = false
        connectTimeout = 15_000
        readTimeout = 25_000
        setRequestProperty("User-Agent", "GenAlphaOMR-Android/1.5")
        setRequestProperty("Accept-Encoding", "identity")
        setRequestProperty("Connection", "keep-alive")
        if (!rangeHeader.isNullOrBlank()) {
          setRequestProperty("Range", rangeHeader)
        }
        if (!ifRange.isNullOrBlank()) {
          setRequestProperty("If-Range", ifRange)
        }
      }
      activeConnections.add(conn)
      try {
        conn.connect()
        val code = conn.responseCode
        if (code in listOf(301, 302, 303, 307, 308)) {
          val loc = conn.getHeaderField("Location")
          activeConnections.remove(conn)
          conn.disconnect()
          if (loc.isNullOrBlank() || redirects >= maxRedirects) {
            throw IOException("Too many redirects while connecting to update server.")
          }
          urlStr = URL(parsed, loc).toString()
          redirects += 1
          continue
        }
        return Pair(conn, urlStr)
      } catch (ex: Exception) {
        activeConnections.remove(conn)
        try { conn.disconnect() } catch (_: Exception) {}
        throw ex
      }
    }
  }

  private fun probeRemoteFile(initialUrl: String): ProbeResult {
    // Primary: fast HEAD probe
    try {
      val (conn, finalUrl) = openConnectionFollowingRedirects(initialUrl, method = "HEAD")
      try {
        val code = conn.responseCode
        if (code in 200..299) {
          val total = conn.contentLengthLong
          val acceptRanges = conn.getHeaderField("Accept-Ranges")
            ?.contains("bytes", ignoreCase = true) == true
          val etag = conn.getHeaderField("ETag")?.trim().orEmpty()
          val lastMod = conn.getHeaderField("Last-Modified")?.trim().orEmpty()
          if (total > 0) {
            return ProbeResult(finalUrl, total, acceptRanges, etag, lastMod)
          }
        }
      } finally {
        activeConnections.remove(conn)
        conn.disconnect()
      }
    } catch (_: Exception) {
      // Fall through to 1-byte Range probe
    }

    // Fallback: 1-byte Range GET probe (works even when HEAD is blocked)
    val (conn, finalUrl) = openConnectionFollowingRedirects(
      initialUrl,
      method = "GET",
      rangeHeader = "bytes=0-0"
    )
    try {
      val code = conn.responseCode
      if (code >= 400) {
        throw IOException("Update server returned HTTP $code.")
      }
      val etag = conn.getHeaderField("ETag")?.trim().orEmpty()
      val lastMod = conn.getHeaderField("Last-Modified")?.trim().orEmpty()
      if (code == 206) {
        val cr = conn.getHeaderField("Content-Range").orEmpty()
        val total = cr.substringAfter('/', "").trim().toLongOrNull() ?: -1L
        return ProbeResult(finalUrl, total, true, etag, lastMod)
      }
      val total = conn.contentLengthLong
      val acceptRanges = conn.getHeaderField("Accept-Ranges")
        ?.contains("bytes", ignoreCase = true) == true
      return ProbeResult(finalUrl, total, acceptRanges, etag, lastMod)
    } finally {
      activeConnections.remove(conn)
      conn.disconnect()
    }
  }

  private fun runDownloadPipeline(url: String, safeName: String) {
    if (!workerRunning.compareAndSet(false, true)) return
    acquireWakeLock()

    val updatesDir = getUpdatesDir(this)
    val finalFile = File(updatesDir, safeName)
    val partFile = File(updatesDir, "$safeName.part")
    val metaFile = File(updatesDir, "$safeName.meta.json")
    val etagFile = File(updatesDir, "$safeName.etag")

    // Emit initial state (including any already-saved partial bytes right away so UI never flashes 0%)
    val existingSnapshot = readMetaSnapshot(metaFile, partFile)
    emitState(
      stage = "downloading",
      percent = existingSnapshot.percent,
      receivedBytes = existingSnapshot.receivedBytes,
      totalBytes = existingSnapshot.totalBytes,
      fileName = safeName,
      url = url,
      resumable = existingSnapshot.receivedBytes > 0
    )

    try {
      // Wait briefly if offline when user tapped Resume
      var probe: ProbeResult? = null
      var probeAttempt = 0
      while (probe == null) {
        if (cancelRequested.get() || pauseRequested.get()) break
        try {
          probe = probeRemoteFile(url)
        } catch (ex: Exception) {
          if (cancelRequested.get() || pauseRequested.get()) break
          probeAttempt += 1
          if (!isNetworkAvailable()) {
            waitForNetworkOrAbort(
              url = url,
              fileName = safeName,
              receivedBytes = existingSnapshot.receivedBytes,
              totalBytes = existingSnapshot.totalBytes
            )
            continue
          }
          if (probeAttempt >= 6) throw ex
          emitState(
            stage = "reconnecting",
            percent = existingSnapshot.percent,
            receivedBytes = existingSnapshot.receivedBytes,
            totalBytes = existingSnapshot.totalBytes,
            fileName = safeName,
            url = url,
            resumable = existingSnapshot.receivedBytes > 0,
            error = "Connection issue, retrying ($probeAttempt/6)..."
          )
          sleepInterruptible(min(12_000L, 1_000L * probeAttempt))
        }
      }

      if (cancelRequested.get()) {
        deletePartialFiles(this, safeName)
        emitState("idle", 0, 0, 0, fileName = safeName, url = url, resumable = false)
        stopForegroundSafely(removeNotification = true)
        stopSelf()
        return
      }
      if (pauseRequested.get() || probe == null) {
        emitPausedState(url, safeName, existingSnapshot.receivedBytes, existingSnapshot.totalBytes)
        stopForegroundSafely(removeNotification = false)
        stopSelf()
        return
      }

      // Already downloaded & exact size/ETag matches? Launch installer immediately!
      val savedEtag = if (etagFile.exists()) etagFile.readText().trim() else ""
      if (
        finalFile.exists() &&
        probe.totalBytes > 0 &&
        finalFile.length() == probe.totalBytes &&
        (probe.etag.isEmpty() || savedEtag.isEmpty() || savedEtag == probe.etag)
      ) {
        finishAndLaunchInstaller(finalFile, url, probe.totalBytes)
        return
      }

      val totalBytes = probe.totalBytes
      val useParallel = probe.acceptsRanges && totalBytes >= MIN_PARALLEL_BYTES

      val segments: List<SegmentState> = if (useParallel) {
        loadOrCreateParallelSegments(
          url = url,
          probe = probe,
          partFile = partFile,
          metaFile = metaFile
        )
      } else {
        val resumeOffset = if (probe.acceptsRanges && partFile.exists() && (totalBytes <= 0 || partFile.length() <= totalBytes)) {
          val savedMeta = readMetaJson(metaFile)
          val sameEtag = savedMeta == null ||
            probe.etag.isEmpty() ||
            savedMeta.optString("etag").isEmpty() ||
            savedMeta.optString("etag") == probe.etag
          if (sameEtag) partFile.length() else 0L
        } else 0L
        if (resumeOffset == 0L && partFile.exists()) {
          partFile.delete()
        }
        val end = if (totalBytes > 0) totalBytes - 1L else Long.MAX_VALUE / 2
        listOf(SegmentState(0L, end, resumeOffset))
      }

      saveMetaFile(metaFile, url, probe, useParallel, segments)

      val totalReceivedAtomic = AtomicLong(segments.sumOf { it.downloaded })
      val lastSpeedBytes = AtomicLong(totalReceivedAtomic.get())
      val lastSpeedTime = AtomicLong(System.currentTimeMillis())
      val currentSpeedBps = AtomicLong(0L)
      val doneFlag = AtomicBoolean(false)
      val workerError = AtomicReference<String?>(null)

      // Smooth progress + notification + periodic .meta.json persistence loop
      val tickerThread = Thread {
        var lastNotifTime = 0L
        var lastMetaSaveTime = 0L
        while (!doneFlag.get()) {
          try {
            Thread.sleep(250)
          } catch (_: InterruptedException) {
            break
          }
          if (doneFlag.get()) break
          val now = System.currentTimeMillis()
          val recv = totalReceivedAtomic.get()
          val dtMs = (now - lastSpeedTime.get()).coerceAtLeast(1L)
          if (dtMs >= 1000L) {
            val deltaBytes = (recv - lastSpeedBytes.get()).coerceAtLeast(0L)
            val instSpeed = (deltaBytes * 1000L) / dtMs
            val prev = currentSpeedBps.get()
            val smoothed = if (prev == 0L) instSpeed else (prev * 3 + instSpeed * 7) / 10
            currentSpeedBps.set(smoothed)
            lastSpeedBytes.set(recv)
            lastSpeedTime.set(now)
          }
          val speed = currentSpeedBps.get()
          val pct = if (totalBytes > 0) ((recv * 100L) / totalBytes).toInt().coerceIn(0, 98) else 0
          val eta = if (totalBytes > 0 && speed > 0) ((totalBytes - recv).coerceAtLeast(0L) / speed) else -1L
          val stage = if (!isNetworkAvailable()) "reconnecting" else "downloading"

          emitState(
            stage = stage,
            percent = pct,
            receivedBytes = recv,
            totalBytes = totalBytes,
            speedBps = speed,
            etaSeconds = eta,
            fileName = safeName,
            url = url,
            resumable = true,
            message = if (stage == "reconnecting") {
              "Waiting for network ($pct% saved)..."
            } else {
              "Downloading GenAlpha OMR APK..."
            }
          )

          if (now - lastNotifTime >= 750L) {
            lastNotifTime = now
            val sub = formatProgressLine(recv, totalBytes, speed, stage == "reconnecting")
            updateNotification(
              buildProgressNotification(
                title = if (stage == "reconnecting") "Waiting for Network ($pct%)" else "Downloading GenAlpha OMR ($pct%)",
                subtitle = sub,
                percent = pct,
                ongoing = true,
                paused = false,
                url = url,
                fileName = safeName
              )
            )
          }

          if (now - lastMetaSaveTime >= 1500L) {
            lastMetaSaveTime = now
            saveMetaFile(metaFile, url, probe, useParallel, segments)
          }
        }
      }.apply {
        isDaemon = true
        start()
      }

      if (useParallel) {
        RandomAccessFile(partFile, "rw").use { raf ->
          if (raf.length() != totalBytes) {
            raf.setLength(totalBytes)
          }
          val channel = raf.channel
          val activeSegs = segments.filter { !it.isComplete }
          if (activeSegs.isNotEmpty()) {
            val pool = Executors.newFixedThreadPool(activeSegs.size.coerceIn(1, NUM_CONNECTIONS))
            val latch = CountDownLatch(activeSegs.size)
            for (seg in activeSegs) {
              pool.execute {
                try {
                  downloadSegmentWithRetries(
                    probe = probe,
                    seg = seg,
                    channel = channel,
                    totalReceivedAtomic = totalReceivedAtomic,
                    totalBytes = totalBytes,
                    url = url,
                    safeName = safeName,
                    metaFile = metaFile,
                    allSegments = segments
                  )
                } catch (ex: Exception) {
                  workerError.compareAndSet(null, ex.message ?: "Download interrupted.")
                } finally {
                  latch.countDown()
                }
              }
            }
            latch.await()
            pool.shutdownNow()
          }
          try {
            channel.force(false)
          } catch (_: Exception) {}
        }
      } else {
        downloadSingleStreamWithRetries(
          probe = probe,
          seg = segments[0],
          partFile = partFile,
          totalReceivedAtomic = totalReceivedAtomic,
          totalBytes = totalBytes,
          url = url,
          safeName = safeName,
          metaFile = metaFile,
          allSegments = segments
        )
      }

      doneFlag.set(true)
      tickerThread.interrupt()
      saveMetaFile(metaFile, url, probe, useParallel, segments)

      if (cancelRequested.get()) {
        deletePartialFiles(this, safeName)
        emitState("idle", 0, 0, 0, fileName = safeName, url = url, resumable = false)
        stopForegroundSafely(removeNotification = true)
        stopSelf()
        return
      }

      val finalReceived = totalReceivedAtomic.get()
      if (pauseRequested.get()) {
        emitPausedState(url, safeName, finalReceived, totalBytes)
        stopForegroundSafely(removeNotification = false)
        stopSelf()
        return
      }

      val err = workerError.get()
      val allDone = if (totalBytes > 0) {
        segments.all { it.isComplete } && partFile.length() == totalBytes
      } else {
        err == null && partFile.exists() && partFile.length() > 0
      }

      if (!allDone) {
        val pct = if (totalBytes > 0) ((finalReceived * 100L) / totalBytes).toInt().coerceIn(0, 100) else 0
        emitState(
          stage = "error",
          percent = pct,
          receivedBytes = finalReceived,
          totalBytes = totalBytes,
          fileName = safeName,
          url = url,
          resumable = finalReceived > 0,
          error = err ?: "Download interrupted at $pct%. Tap Resume to continue without losing progress."
        )
        updateNotification(
          buildProgressNotification(
            title = "Download Paused ($pct% saved)",
            subtitle = "Network failed — tap Resume when back online",
            percent = pct,
            ongoing = false,
            paused = true,
            url = url,
            fileName = safeName
          )
        )
        stopForegroundSafely(removeNotification = false)
        stopSelf()
        return
      }

      // Verify downloaded APK ZIP/package header before finalizing
      emitState(
        stage = "verifying",
        percent = 99,
        receivedBytes = finalReceived,
        totalBytes = if (totalBytes > 0) totalBytes else finalReceived,
        fileName = safeName,
        url = url,
        resumable = false,
        message = "Verifying downloaded APK package..."
      )
      if (!isValidApkFile(partFile)) {
        deletePartialFiles(this, safeName)
        emitState(
          stage = "error",
          percent = 0,
          receivedBytes = 0,
          totalBytes = 0,
          fileName = safeName,
          url = url,
          resumable = false,
          error = "Downloaded APK appears corrupted or incomplete. Please try again."
        )
        stopForegroundSafely(removeNotification = true)
        stopSelf()
        return
      }

      // Atomically finalize .part -> .apk
      if (finalFile.exists()) finalFile.delete()
      if (!partFile.renameTo(finalFile)) {
        FileInputStream(partFile).use { input ->
          FileOutputStream(finalFile).use { out ->
            input.copyTo(out, IO_BUFFER_SIZE)
            out.flush()
          }
        }
        partFile.delete()
      }
      metaFile.delete()
      if (probe.etag.isNotEmpty()) {
        try { etagFile.writeText(probe.etag) } catch (_: Exception) {}
      }

      finishAndLaunchInstaller(finalFile, url, finalFile.length())
    } catch (ex: Exception) {
      val snap = readMetaSnapshot(metaFile, partFile)
      emitState(
        stage = "error",
        percent = snap.percent,
        receivedBytes = snap.receivedBytes,
        totalBytes = snap.totalBytes,
        fileName = safeName,
        url = url,
        resumable = snap.receivedBytes > 0,
        error = ex.message ?: "Download interrupted. Tap Resume to continue."
      )
      stopForegroundSafely(removeNotification = false)
      stopSelf()
    } finally {
      workerRunning.set(false)
      releaseWakeLock()
    }
  }

  private fun finishAndLaunchInstaller(finalFile: File, url: String, totalBytes: Long) {
    emitState(
      stage = "ready",
      percent = 100,
      receivedBytes = totalBytes,
      totalBytes = totalBytes,
      filePath = "Downloads/GenAlphaOMR/${finalFile.name}",
      fileName = finalFile.name,
      url = url,
      resumable = false,
      message = "Ready to install update"
    )

    postCompletionNotification(finalFile)
    stopForegroundSafely(removeNotification = true)

    // Launch APK installer immediately if the app is visible; otherwise the completion notification installs on tap.
    val isAppForeground = try {
      ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
    } catch (_: Exception) {
      true
    }
    if (isAppForeground) {
      launchApkInstaller(this, finalFile)
    }

    // Copy a user-accessible backup to Downloads/GenAlphaOMR asynchronously without delaying install.
    Thread {
      try {
        copyApkToPublicDownloads(applicationContext, finalFile)
      } catch (_: Exception) {}
    }.start()

    stopSelf()
  }

  private fun downloadSegmentWithRetries(
    probe: ProbeResult,
    seg: SegmentState,
    channel: java.nio.channels.FileChannel,
    totalReceivedAtomic: AtomicLong,
    totalBytes: Long,
    url: String,
    safeName: String,
    metaFile: File,
    allSegments: List<SegmentState>
  ) {
    var consecutiveErrors = 0
    val buf = ByteArray(IO_BUFFER_SIZE)

    while (!seg.isComplete && !pauseRequested.get() && !cancelRequested.get()) {
      val offset = seg.start + seg.downloaded
      val expectedRemaining = seg.end - offset + 1L
      var conn: HttpURLConnection? = null
      try {
        val pair = openConnectionFollowingRedirects(
          initialUrl = probe.finalUrl,
          method = "GET",
          rangeHeader = "bytes=$offset-${seg.end}",
          ifRange = probe.etag.takeIf { it.isNotEmpty() }
        )
        conn = pair.first
        val code = conn.responseCode
        if (code != 206) {
          throw IOException("Server responded HTTP $code instead of 206 Partial Content.")
        }

        conn.inputStream.use { input ->
          var segBytesThisConn = 0L
          while (segBytesThisConn < expectedRemaining && !pauseRequested.get() && !cancelRequested.get()) {
            val maxRead = min(buf.size.toLong(), expectedRemaining - segBytesThisConn).toInt()
            val n = input.read(buf, 0, maxRead)
            if (n <= 0) break
            var written = 0
            val bb = ByteBuffer.wrap(buf, 0, n)
            while (bb.hasRemaining()) {
              val w = channel.write(bb, offset + segBytesThisConn + written)
              if (w <= 0) throw IOException("Failed writing bytes to disk.")
              written += w
            }
            segBytesThisConn += n
            seg.downloaded += n
            totalReceivedAtomic.addAndGet(n.toLong())
            consecutiveErrors = 0
          }
        }
      } catch (ex: Exception) {
        if (pauseRequested.get() || cancelRequested.get()) return
        saveMetaFile(metaFile, url, probe, true, allSegments)
        if (!isNetworkAvailable()) {
          val resumed = waitForNetworkOrAbort(url, safeName, totalReceivedAtomic.get(), totalBytes)
          if (!resumed) return
          consecutiveErrors = 0
          continue
        }
        consecutiveErrors += 1
        if (consecutiveErrors > MAX_SEGMENT_RETRIES) {
          throw IOException("Network dropped repeatedly (${ex.message ?: "connection reset"}). Progress saved — tap Resume.")
        }
        val backoffMs = min(15_000L, 1_000L * (1 shl min(consecutiveErrors - 1, 4)))
        sleepInterruptible(backoffMs)
      } finally {
        if (conn != null) {
          activeConnections.remove(conn)
          try { conn.disconnect() } catch (_: Exception) {}
        }
      }
    }
  }

  private fun downloadSingleStreamWithRetries(
    probe: ProbeResult,
    seg: SegmentState,
    partFile: File,
    totalReceivedAtomic: AtomicLong,
    totalBytes: Long,
    url: String,
    safeName: String,
    metaFile: File,
    allSegments: List<SegmentState>
  ) {
    var consecutiveErrors = 0
    val buf = ByteArray(IO_BUFFER_SIZE)

    while (!pauseRequested.get() && !cancelRequested.get()) {
      if (totalBytes > 0 && seg.downloaded >= totalBytes) break
      val offset = if (probe.acceptsRanges) seg.downloaded else 0L
      var conn: HttpURLConnection? = null
      try {
        val pair = openConnectionFollowingRedirects(
          initialUrl = probe.finalUrl,
          method = "GET",
          rangeHeader = if (offset > 0) "bytes=$offset-" else null,
          ifRange = if (offset > 0) probe.etag.takeIf { it.isNotEmpty() } else null
        )
        conn = pair.first
        val code = conn.responseCode
        if (code !in listOf(200, 206)) {
          throw IOException("Update server returned HTTP $code.")
        }
        val append = (code == 206 && offset > 0)
        if (!append && offset > 0) {
          seg.downloaded = 0L
          totalReceivedAtomic.set(0L)
        }
        FileOutputStream(partFile, append).use { fos ->
          conn.inputStream.use { input ->
            while (!pauseRequested.get() && !cancelRequested.get()) {
              val n = input.read(buf)
              if (n <= 0) break
              fos.write(buf, 0, n)
              seg.downloaded += n
              totalReceivedAtomic.addAndGet(n.toLong())
              consecutiveErrors = 0
            }
          }
          fos.flush()
        }
        if (totalBytes <= 0 || seg.downloaded >= totalBytes) {
          if (totalBytes <= 0) {
            seg.downloaded = partFile.length()
          }
          break
        }
      } catch (ex: Exception) {
        if (pauseRequested.get() || cancelRequested.get()) return
        saveMetaFile(metaFile, url, probe, false, allSegments)
        if (!isNetworkAvailable()) {
          val resumed = waitForNetworkOrAbort(url, safeName, totalReceivedAtomic.get(), totalBytes)
          if (!resumed) return
          consecutiveErrors = 0
          continue
        }
        consecutiveErrors += 1
        if (consecutiveErrors > MAX_SEGMENT_RETRIES) {
          throw IOException("Network dropped (${ex.message ?: "connection reset"}). Progress saved — tap Resume.")
        }
        sleepInterruptible(min(15_000L, 1_000L * (1 shl min(consecutiveErrors - 1, 4))))
      } finally {
        if (conn != null) {
          activeConnections.remove(conn)
          try { conn.disconnect() } catch (_: Exception) {}
        }
      }
    }
  }

  private fun waitForNetworkOrAbort(
    url: String,
    fileName: String,
    receivedBytes: Long,
    totalBytes: Long
  ): Boolean {
    val pct = if (totalBytes > 0) ((receivedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100) else 0
    emitState(
      stage = "reconnecting",
      percent = pct,
      receivedBytes = receivedBytes,
      totalBytes = totalBytes,
      fileName = fileName,
      url = url,
      resumable = receivedBytes > 0,
      error = "Waiting for internet connection ($pct% saved)..."
    )
    updateNotification(
      buildProgressNotification(
        title = "Waiting for Network ($pct% saved)",
        subtitle = "Will resume automatically when online",
        percent = pct,
        ongoing = true,
        paused = false,
        url = url,
        fileName = fileName
      )
    )
    val deadline = System.currentTimeMillis() + 30 * 60 * 1000L
    while (!isNetworkAvailable() && !pauseRequested.get() && !cancelRequested.get()) {
      val remaining = deadline - System.currentTimeMillis()
      if (remaining <= 0) {
        pauseRequested.set(true)
        return false
      }
      synchronized(networkWaitLock) {
        try {
          networkWaitLock.wait(min(3_000L, remaining))
        } catch (_: InterruptedException) {
          return false
        }
      }
    }
    return !pauseRequested.get() && !cancelRequested.get()
  }

  private fun sleepInterruptible(ms: Long) {
    val end = System.currentTimeMillis() + ms
    while (!pauseRequested.get() && !cancelRequested.get()) {
      val rem = end - System.currentTimeMillis()
      if (rem <= 0) break
      synchronized(networkWaitLock) {
        try {
          networkWaitLock.wait(min(250L, rem))
        } catch (_: InterruptedException) {
          break
        }
      }
    }
  }

  private fun emitPausedState(url: String, fileName: String, receivedBytes: Long, totalBytes: Long) {
    val pct = if (totalBytes > 0) ((receivedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100) else 0
    emitState(
      stage = "paused",
      percent = pct,
      receivedBytes = receivedBytes,
      totalBytes = totalBytes,
      fileName = fileName,
      url = url,
      resumable = receivedBytes > 0
    )
    updateNotification(
      buildProgressNotification(
        title = "Update Download Paused ($pct%)",
        subtitle = "${formatMb(receivedBytes)} / ${formatMb(totalBytes)} saved — tap Resume",
        percent = pct,
        ongoing = false,
        paused = true,
        url = url,
        fileName = fileName
      )
    )
  }

  private fun loadOrCreateParallelSegments(
    url: String,
    probe: ProbeResult,
    partFile: File,
    metaFile: File
  ): List<SegmentState> {
    val total = probe.totalBytes
    if (partFile.exists() && metaFile.exists()) {
      val meta = readMetaJson(metaFile)
      if (
        meta != null &&
        meta.optBoolean("parallel", false) &&
        meta.optLong("totalBytes", -1L) == total &&
        (probe.etag.isEmpty() || meta.optString("etag").isEmpty() || meta.optString("etag") == probe.etag) &&
        partFile.length() == total
      ) {
        val arr = meta.optJSONArray("segments")
        if (arr != null && arr.length() > 0) {
          val restored = ArrayList<SegmentState>(arr.length())
          var valid = true
          for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: run { valid = false; break }
            val s = obj.optLong("start", -1L)
            val e = obj.optLong("end", -1L)
            val d = obj.optLong("downloaded", 0L).coerceIn(0L, (e - s + 1L).coerceAtLeast(0L))
            if (s < 0 || e < s || e >= total) {
              valid = false
              break
            }
            restored.add(SegmentState(s, e, d))
          }
          if (valid && restored.isNotEmpty()) {
            return restored
          }
        }
      }
    }

    // Create fresh 4-way split
    val count = NUM_CONNECTIONS
    val chunkSize = total / count
    val segments = ArrayList<SegmentState>(count)
    var pos = 0L
    for (i in 0 until count) {
      val end = if (i == count - 1) total - 1L else (pos + chunkSize - 1L)
      segments.add(SegmentState(pos, end, 0L))
      pos = end + 1L
    }
    return segments
  }

  private fun saveMetaFile(
    metaFile: File,
    url: String,
    probe: ProbeResult,
    parallel: Boolean,
    segments: List<SegmentState>
  ) {
    try {
      val arr = JSONArray()
      for (seg in segments) {
        arr.put(JSONObject().apply {
          put("start", seg.start)
          put("end", seg.end)
          put("downloaded", seg.downloaded)
        })
      }
      val obj = JSONObject().apply {
        put("url", url)
        put("finalUrl", probe.finalUrl)
        put("etag", probe.etag)
        put("lastModified", probe.lastModified)
        put("totalBytes", probe.totalBytes)
        put("parallel", parallel)
        put("segments", arr)
      }
      val tmp = File(metaFile.parentFile, "${metaFile.name}.tmp")
      tmp.writeText(obj.toString())
      if (!tmp.renameTo(metaFile)) {
        metaFile.writeText(obj.toString())
        tmp.delete()
      }
    } catch (_: Exception) {}
  }

  private fun emitState(
    stage: String,
    percent: Int,
    receivedBytes: Long,
    totalBytes: Long,
    speedBps: Long = 0L,
    etaSeconds: Long = -1L,
    filePath: String? = null,
    fileName: String? = null,
    url: String? = null,
    resumable: Boolean = false,
    message: String? = null,
    error: String? = null
  ) {
    val payload = JSONObject().apply {
      put("stage", stage)
      put("percent", percent)
      put("receivedBytes", receivedBytes)
      put("totalBytes", totalBytes)
      put("speedBps", speedBps)
      if (etaSeconds >= 0) put("etaSeconds", etaSeconds)
      if (!filePath.isNullOrBlank()) put("filePath", filePath)
      if (!fileName.isNullOrBlank()) put("fileName", fileName)
      if (!url.isNullOrBlank()) put("url", url)
      put("resumable", resumable)
      if (!message.isNullOrBlank()) put("message", message)
      if (!error.isNullOrBlank()) put("error", error)
    }
    val jsonStr = payload.toString()
    lastStateJson.set(jsonStr)
    notifyJsListener(jsonStr)
  }

  companion object {
    const val ACTION_START = "com.genalpha.omr.action.START_UPDATE_DOWNLOAD"
    const val ACTION_PAUSE = "com.genalpha.omr.action.PAUSE_UPDATE_DOWNLOAD"
    const val ACTION_CANCEL = "com.genalpha.omr.action.CANCEL_UPDATE_DOWNLOAD"
    const val EXTRA_URL = "url"
    const val EXTRA_FILENAME = "filename"

    private const val CHANNEL_PROGRESS = "genalpha_omr_updates_progress"
    private const val CHANNEL_READY = "genalpha_omr_updates_ready"
    private const val NOTIF_ID_PROGRESS = 4101
    private const val NOTIF_ID_READY = 4102
    private const val NUM_CONNECTIONS = 4
    private const val MIN_PARALLEL_BYTES = 1_048_576L // 1 MB
    private const val IO_BUFFER_SIZE = 131_072 // 128 KB
    private const val MAX_SEGMENT_RETRIES = 12

    @Volatile
    private var instance: UpdateDownloadService? = null

    @Volatile
    private var jsEventSink: ((String) -> Unit)? = null

    private val lastStateJson = AtomicReference<String?>(null)

    fun setJsEventSink(sink: ((String) -> Unit)?) {
      jsEventSink = sink
    }

    fun getLatestStateJson(): String? = lastStateJson.get()

    private fun notifyJsListener(jsonStr: String) {
      try {
        jsEventSink?.invoke(jsonStr)
      } catch (_: Exception) {}
    }

    fun startOrResume(context: Context, url: String, filename: String) {
      val safeName = sanitizeFileName(filename.ifBlank { "genalpha-omr-update.apk" })
      val intent = Intent(context, UpdateDownloadService::class.java).apply {
        action = ACTION_START
        putExtra(EXTRA_URL, url)
        putExtra(EXTRA_FILENAME, safeName)
      }
      ContextCompat.startForegroundService(context, intent)
    }

    fun requestPause(context: Context) {
      val svc = instance
      if (svc != null) {
        svc.triggerPauseInternal()
      } else {
        // Service not running; ensure state reflects paused if partial exists
        val cur = lastStateJson.get() ?: return
        try {
          val obj = JSONObject(cur)
          if (obj.optString("stage") == "downloading" || obj.optString("stage") == "reconnecting") {
            obj.put("stage", "paused")
            val updated = obj.toString()
            lastStateJson.set(updated)
            notifyJsListener(updated)
          }
        } catch (_: Exception) {}
      }
    }

    fun requestCancel(context: Context, filename: String?) {
      val safeName = sanitizeFileName(filename ?: instance?.currentFileName ?: "genalpha-omr-update.apk")
      val svc = instance
      if (svc != null) {
        svc.triggerCancelInternal(safeName)
      } else {
        deletePartialFiles(context, safeName)
        val cleared = JSONObject().apply {
          put("stage", "idle")
          put("percent", 0)
          put("receivedBytes", 0)
          put("totalBytes", 0)
          put("fileName", safeName)
          put("resumable", false)
        }.toString()
        lastStateJson.set(cleared)
        notifyJsListener(cleared)
        try {
          val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
          nm.cancel(NOTIF_ID_PROGRESS)
        } catch (_: Exception) {}
      }
    }

    fun inspectStateJson(context: Context, url: String?, filename: String?): String {
      val safeName = sanitizeFileName(filename ?: "genalpha-omr-update.apk")
      // If active service is currently downloading this exact file, return its live state.
      val svc = instance
      if (svc != null && svc.workerRunning.get() && (filename.isNullOrBlank() || svc.currentFileName == safeName)) {
        lastStateJson.get()?.let { return it }
      }

      val updatesDir = getUpdatesDir(context)
      val finalFile = File(updatesDir, safeName)
      val partFile = File(updatesDir, "$safeName.part")
      val metaFile = File(updatesDir, "$safeName.meta.json")

      if (finalFile.exists() && isValidApkFile(finalFile) && !partFile.exists()) {
        val size = finalFile.length()
        return JSONObject().apply {
          put("stage", "ready")
          put("percent", 100)
          put("receivedBytes", size)
          put("totalBytes", size)
          put("filePath", "Downloads/GenAlphaOMR/${finalFile.name}")
          put("fileName", finalFile.name)
          put("url", url ?: "")
          put("resumable", false)
          put("message", "Ready to install update")
        }.toString()
      }

      val snap = readMetaSnapshot(metaFile, partFile)
      if (snap.receivedBytes > 0) {
        return JSONObject().apply {
          put("stage", "paused")
          put("percent", snap.percent)
          put("receivedBytes", snap.receivedBytes)
          put("totalBytes", snap.totalBytes)
          put("fileName", safeName)
          put("url", url ?: snap.url)
          put("resumable", true)
          put("message", "Download paused at ${snap.percent}% (progress saved)")
        }.toString()
      }

      return JSONObject().apply {
        put("stage", "idle")
        put("percent", 0)
        put("receivedBytes", 0)
        put("totalBytes", 0)
        put("fileName", safeName)
        put("url", url ?: "")
        put("resumable", false)
      }.toString()
    }

    private fun isValidApkFile(file: File): Boolean {
      if (!file.exists() || file.length() < 1_000_000L) return false
      return try {
        FileInputStream(file).use { input ->
          val b0 = input.read()
          val b1 = input.read()
          b0 == 0x50 && b1 == 0x4B // 'P', 'K' (ZIP/APK signature)
        }
      } catch (_: Exception) {
        false
      }
    }

    fun launchApkInstallerByName(context: Context, filename: String): Boolean {
      val safeName = sanitizeFileName(filename)
      val apkFile = File(getUpdatesDir(context), safeName)
      if (!apkFile.exists() || apkFile.length() <= 0L) return false
      return launchApkInstaller(context, apkFile)
    }

    fun launchApkInstaller(context: Context, apkFile: File): Boolean {
      return try {
        val contentUri = FileProvider.getUriForFile(
          context,
          "${context.packageName}.fileprovider",
          apkFile
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(contentUri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        Handler(Looper.getMainLooper()).post {
          try {
            Toast.makeText(
              context.applicationContext,
              "APK ready in Downloads/GenAlphaOMR (${apkFile.name}). Tap to install.",
              Toast.LENGTH_LONG
            ).show()
          } catch (_: Exception) {}
        }
        false
      }
    }

    private fun extractSemverFromName(name: String?): String? {
      if (name.isNullOrBlank()) return null
      val m = Regex("""(?:^|[^0-9])(\d+\.\d+\.\d+)(?:$|[^0-9])""").find(name)
      return m?.groupValues?.getOrNull(1)
    }

    private fun isNewerSemver(candidate: String, current: String): Boolean {
      fun parse(v: String): Triple<Int, Int, Int> {
        val parts = v.trim().removePrefix("v").removePrefix("V").split(".")
        return Triple(
          parts.getOrNull(0)?.toIntOrNull() ?: 0,
          parts.getOrNull(1)?.toIntOrNull() ?: 0,
          parts.getOrNull(2)?.toIntOrNull() ?: 0
        )
      }
      val (ca, cb, cc) = parse(candidate)
      val (xa, xb, xc) = parse(current)
      if (ca != xa) return ca > xa
      if (cb != xb) return cb > xb
      return cc > xc
    }

    fun cleanupStaleUpdates(context: Context, currentVersion: String) {
      if (currentVersion.isBlank()) return
      val updatesDir = getUpdatesDir(context)
      var deletedReadyApk = false
      updatesDir.listFiles()?.forEach { f ->
        if (!f.isFile) return@forEach
        val ver = extractSemverFromName(f.name) ?: return@forEach
        if (!isNewerSemver(ver, currentVersion)) {
          val wasReadyApk = f.name.endsWith(".apk", ignoreCase = true)
          if (f.delete() && wasReadyApk) {
            deletedReadyApk = true
          }
        }
      }

      val svc = instance
      val activeRunning = svc?.workerRunning?.get() == true
      if (!activeRunning) {
        val cur = lastStateJson.get()
        if (cur != null) {
          try {
            val obj = JSONObject(cur)
            val stage = obj.optString("stage", "idle")
            val isActivelyRunning = stage == "downloading" || stage == "reconnecting" ||
              stage == "verifying" || stage == "installing"
            val fileVer = extractSemverFromName(obj.optString("fileName", ""))
            if (!isActivelyRunning && (fileVer == null || !isNewerSemver(fileVer, currentVersion))) {
              lastStateJson.set(null)
              deletedReadyApk = true
            }
          } catch (_: Exception) {
            lastStateJson.set(null)
          }
        }
      }

      if (deletedReadyApk) {
        try {
          val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
          nm.cancel(NOTIF_ID_READY)
        } catch (_: Exception) {}
      }
    }

    fun getUpdatesDir(context: Context): File =
      File(context.filesDir, "updates").apply { mkdirs() }

    private fun deletePartialFiles(context: Context, safeName: String) {
      val dir = getUpdatesDir(context)
      try { File(dir, "$safeName.part").delete() } catch (_: Exception) {}
      try { File(dir, "$safeName.meta.json").delete() } catch (_: Exception) {}
      try { File(dir, "$safeName.meta.json.tmp").delete() } catch (_: Exception) {}
    }

    private data class MetaSnapshot(
      val url: String,
      val receivedBytes: Long,
      val totalBytes: Long,
      val percent: Int
    )

    private fun readMetaJson(metaFile: File): JSONObject? {
      return try {
        if (!metaFile.exists()) null else JSONObject(metaFile.readText())
      } catch (_: Exception) {
        null
      }
    }

    private fun readMetaSnapshot(metaFile: File, partFile: File): MetaSnapshot {
      if (!partFile.exists()) return MetaSnapshot("", 0L, 0L, 0)
      val meta = readMetaJson(metaFile)
      if (meta != null) {
        val total = meta.optLong("totalBytes", 0L)
        val arr = meta.optJSONArray("segments")
        var recv = 0L
        if (arr != null) {
          for (i in 0 until arr.length()) {
            recv += arr.optJSONObject(i)?.optLong("downloaded", 0L) ?: 0L
          }
        } else {
          recv = partFile.length()
        }
        val pct = if (total > 0) ((recv * 100L) / total).toInt().coerceIn(0, 100) else 0
        return MetaSnapshot(meta.optString("url", ""), recv, total, pct)
      }
      return MetaSnapshot("", partFile.length(), 0L, 0)
    }

    private fun sanitizeFileName(rawName: String?): String {
      val clean = (rawName ?: "genalpha-omr-update.apk")
        .substringAfterLast('/')
        .substringAfterLast('\\')
        .replace(Regex("[^a-zA-Z0-9._ -]"), "_")
        .trim()
      return if (clean.isEmpty()) "genalpha-omr-update.apk" else clean
    }

    private fun ensureNotificationChannels(context: Context) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val progressCh = NotificationChannel(
          CHANNEL_PROGRESS,
          "App Update Downloads",
          NotificationManager.IMPORTANCE_LOW
        ).apply {
          description = "Shows progress for resumable background GenAlpha OMR updates"
          setShowBadge(false)
        }
        val readyCh = NotificationChannel(
          CHANNEL_READY,
          "App Updates Ready",
          NotificationManager.IMPORTANCE_HIGH
        ).apply {
          description = "Notifies when a downloaded GenAlpha OMR update is ready to install"
        }
        nm.createNotificationChannel(progressCh)
        nm.createNotificationChannel(readyCh)
      }
    }

    private fun formatMb(bytes: Long): String =
      String.format("%.1f MB", max(0L, bytes) / 1_048_576.0)

    private fun formatProgressLine(
      received: Long,
      total: Long,
      speedBps: Long,
      reconnecting: Boolean
    ): String {
      if (reconnecting) {
        return "${formatMb(received)} / ${formatMb(total)} saved — waiting for network"
      }
      val speedStr = when {
        speedBps >= 1_048_576L -> String.format("%.1f MB/s", speedBps / 1_048_576.0)
        speedBps >= 1_024L -> "${speedBps / 1_024L} KB/s"
        else -> ""
      }
      val sizeStr = if (total > 0) "${formatMb(received)} / ${formatMb(total)}" else formatMb(received)
      return if (speedStr.isNotEmpty()) "$sizeStr • $speedStr" else sizeStr
    }

    private fun copyApkToPublicDownloads(context: Context, sourceFile: File) {
      val safeName = sourceFile.name
      val safeMime = "application/vnd.android.package-archive"
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val values = ContentValues().apply {
          put(MediaStore.Downloads.DISPLAY_NAME, safeName)
          put(MediaStore.Downloads.MIME_TYPE, safeMime)
          put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/GenAlphaOMR")
          put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val resolver = context.contentResolver
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return
        resolver.openOutputStream(uri)?.use { out ->
          FileInputStream(sourceFile).use { input ->
            input.copyTo(out, IO_BUFFER_SIZE)
            out.flush()
          }
        }
        values.clear()
        values.put(MediaStore.Downloads.IS_PENDING, 0)
        resolver.update(uri, values, null, null)
      } else {
        @Suppress("DEPRECATION")
        val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        val suiteDir = File(downloadsDir, "GenAlphaOMR").apply { mkdirs() }
        val target = File(suiteDir, safeName)
        FileInputStream(sourceFile).use { input ->
          FileOutputStream(target).use { out ->
            input.copyTo(out, IO_BUFFER_SIZE)
            out.flush()
          }
        }
      }
    }
  }
}
