package com.ichunetckd.ichuchat

import android.Manifest
import android.media.AudioDeviceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.app.Activity
import android.app.DownloadManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.database.Cursor
import android.provider.OpenableColumns
import android.util.Base64
import java.io.ByteArrayOutputStream
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.ContactsContract
import android.provider.Settings
import android.webkit.JavascriptInterface
import com.google.firebase.messaging.FirebaseMessaging
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.widget.FrameLayout
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var pendingWebPermission: PermissionRequest? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingNativeShareScript: String? = null
    private var pendingNativeNotificationScript: String? = null
    private var webPageReady = false
    private var activeUpdateDownloadId = -1L
    private var completedUpdateUri: Uri? = null
    private var updateReceiverRegistered = false
    private val updateDownloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (id != activeUpdateDownloadId) return
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            completedUpdateUri = manager.getUriForDownloadedFile(id)
            if (completedUpdateUri == null) dispatchToPage("ichuNativeUpdateFailed")
            else openDownloadedUpdateIfAllowed()
        }
    }

    companion object {
        private const val CONTACTS_PERMISSION_REQUEST = 4101
        private const val MEDIA_PERMISSION_REQUEST = 4102
        private const val FILE_CHOOSER_REQUEST = 4103
        private const val APP_ASSET_HOST = "appassets.androidplatform.net"
        private const val MAX_SHARED_FILE_BYTES = 20 * 1024 * 1024
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        ContextCompat.registerReceiver(this, updateDownloadReceiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), ContextCompat.RECEIVER_EXPORTED)
        updateReceiverRegistered = true
        // Draw edge-to-edge, then apply the real device safe insets to the WebView.
        // This keeps the home header below the camera/status-bar cutout on Android APKs.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = android.graphics.Color.rgb(18, 34, 58)
        window.navigationBarColor = android.graphics.Color.rgb(18, 34, 58)

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this)
        // Keep the WebView viewport itself inside the safe display area.
        // Padding on WebView does not reliably move position:fixed page headers
        // on all Android WebView versions, so use real container margins.
        val appRoot = FrameLayout(this)
        appRoot.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        ViewCompat.setOnApplyWindowInsetsListener(appRoot) { _, insets ->
            val safe = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val params = webView.layoutParams as FrameLayout.LayoutParams
            params.topMargin = safe.top
            params.bottomMargin = safe.bottom
            webView.layoutParams = params
            insets
        }
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.databaseEnabled = true
        webView.settings.mediaPlaybackRequiresUserGesture = false
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = true
        webView.settings.setSupportMultipleWindows(false)
        webView.addJavascriptInterface(ContactsBridge(), "AndroidContacts")
        webView.addJavascriptInterface(PushBridge(), "AndroidPush")
        webView.addJavascriptInterface(UpdateBridge(), "AndroidUpdateBridge")
        webView.addJavascriptInterface(CallAudioBridge(), "AndroidCallAudio")
        createNotificationChannel()
        requestNotificationPermission()

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                view?.evaluateJavascript("document.documentElement.classList.add('android-native-app')", null)
                webPageReady = true
                deliverPendingNativeShare()
                deliverPendingNativeNotification()
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest
            ) = assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && uri.host == APP_ASSET_HOST) return false
                if (uri.scheme == "http" || uri.scheme == "https" ||
                    uri.scheme == "tel" || uri.scheme == "mailto") {
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (_: Exception) {
                        true
                    }
                }
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val needed = mutableListOf<String>()
                    if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                        !hasPermission(Manifest.permission.RECORD_AUDIO)) {
                        needed.add(Manifest.permission.RECORD_AUDIO)
                    }
                    if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                        !hasPermission(Manifest.permission.CAMERA)) {
                        needed.add(Manifest.permission.CAMERA)
                    }
                    if (needed.isEmpty()) {
                        request.grant(request.resources)
                    } else {
                        pendingWebPermission = request
                        ActivityCompat.requestPermissions(
                            this@MainActivity,
                            needed.distinct().toTypedArray(),
                            MEDIA_PERMISSION_REQUEST
                        )
                    }
                }
            }

            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = callback
                return try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSER_REQUEST)
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    callback.onReceiveValue(null)
                    false
                }
            }
        }

        setContentView(appRoot)
        webView.loadUrl("https://$APP_ASSET_HOST/assets/public/index.html")
        handleIncomingNotificationIntent(intent)
        handleIncomingShareIntent(intent)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingNotificationIntent(intent)
        handleIncomingShareIntent(intent)
    }

    private fun handleIncomingShareIntent(intent: Intent?) {
        if (intent == null || (intent.action != Intent.ACTION_SEND && intent.action != Intent.ACTION_SEND_MULTIPLE)) return
        val payload = JSONObject()
            .put("title", intent.getStringExtra(Intent.EXTRA_TITLE).orEmpty())
            .put("text", intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty())
            .put("url", "")
        val uris = linkedSetOf<Uri>()
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
                    intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)?.let { uris.addAll(it) }
                } else {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)?.let { uris.add(it) }
                }
            } else {
                @Suppress("DEPRECATION")
                if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
                    intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.addAll(it) }
                } else {
                    intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.add(it) }
                }
            }
            intent.clipData?.let { clip ->
                for (index in 0 until clip.itemCount) clip.getItemAt(index).uri?.let { uris.add(it) }
            }
        } catch (error: Exception) {
            android.util.Log.w("ICHU_SHARE", "Could not read shared URI list", error)
        }

        val files = JSONArray()
        uris.forEach { uri ->
            try {
                val mime = contentResolver.getType(uri) ?: intent.type ?: "application/octet-stream"
                val name = queryDisplayName(uri) ?: "shared-file"
                val bytes = contentResolver.openInputStream(uri)?.use { input ->
                    val output = ByteArrayOutputStream()
                    val buffer = ByteArray(8192)
                    var total = 0
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        total += count
                        if (total > MAX_SHARED_FILE_BYTES) throw IllegalArgumentException("Shared file exceeds 20 MB")
                        output.write(buffer, 0, count)
                    }
                    output.toByteArray()
                } ?: return@forEach
                if (bytes.isNotEmpty()) {
                    files.put(JSONObject()
                        .put("name", name)
                        .put("type", mime)
                        .put("size", bytes.size)
                        .put("data", Base64.encodeToString(bytes, Base64.NO_WRAP)))
                }
            } catch (error: Exception) {
                android.util.Log.w("ICHU_SHARE", "Could not import shared file: $uri", error)
            }
        }
        payload.put("files", files)
        pendingNativeShareScript = "window.ichuHandleNativeShare && window.ichuHandleNativeShare($payload)"
        deliverPendingNativeShare()
    }

    private fun queryDisplayName(uri: Uri): String? {
        var cursor: Cursor? = null
        return try {
            cursor = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            if (cursor != null && cursor.moveToFirst()) {
                val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (index >= 0) cursor.getString(index) else null
            } else null
        } catch (_: Exception) {
            null
        } finally {
            cursor?.close()
        }
    }

    private fun deliverPendingNativeShare() {
        val script = pendingNativeShareScript ?: return
        if (!::webView.isInitialized) return
        pendingNativeShareScript = null
        webView.post { webView.evaluateJavascript(script, null) }
    }

    private fun handleIncomingNotificationIntent(intent: Intent?) {
        if (intent == null || intent.action == Intent.ACTION_SEND ||
            intent.action == Intent.ACTION_SEND_MULTIPLE) return
        val keys = listOf("type", "signal_type", "call_id", "chat_id", "message_id", "status_id")
        val payload = JSONObject()
        var found = false
        keys.forEach { key ->
            val value = intent.getStringExtra(key)
            if (!value.isNullOrBlank()) {
                payload.put(key, value)
                found = true
            }
        }
        if (!found) return
        pendingNativeNotificationScript =
            "window.ichuHandleNativeNotification && window.ichuHandleNativeNotification($payload);"
        deliverPendingNativeNotification()
    }

    private fun deliverPendingNativeNotification() {
        val script = pendingNativeNotificationScript ?: return
        if (!::webView.isInitialized || !webPageReady) return
        pendingNativeNotificationScript = null
        webView.post { webView.evaluateJavascript(script, null) }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            val ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val callAudioAttributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            val calls = NotificationChannel(
                "ichu_calls_ringtone",
                "ICHU CHAT Incoming Calls",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Incoming voice and video calls · ringtone and vibration"
                setSound(ringtoneUri, callAudioAttributes)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 250, 500)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            }
            val messages = NotificationChannel(
                "ichu_messages",
                "ICHU CHAT Messages",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "New private and group messages"
                enableVibration(true)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
            }
            manager.createNotificationChannels(listOf(calls, messages))
        }
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 &&
            !hasPermission(Manifest.permission.POST_NOTIFICATIONS)) {
            ActivityCompat.requestPermissions(
                this,
                arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                4104
            )
        }
    }

    private fun hasPermission(permission: String): Boolean =
        ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

    private fun dispatchToPage(eventName: String) {
        if (::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new Event('$eventName'))",
                    null
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (completedUpdateUri != null && canInstallPackages()) openDownloadedUpdateIfAllowed()
        if (::webView.isInitialized) dispatchToPage("ichuNativeAppResume")
    }

    override fun onDestroy() {
        if (updateReceiverRegistered) {
            unregisterReceiver(updateDownloadReceiver)
            updateReceiverRegistered = false
        }
        super.onDestroy()
    }

    private fun canInstallPackages(): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()

    private fun openDownloadedUpdateIfAllowed() {
        val apkUri = completedUpdateUri ?: return
        if (!canInstallPackages()) {
            try {
                startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            } catch (error: Exception) {
                android.util.Log.e("ICHU_UPDATE", "Could not open install permission settings", error)
                dispatchToPage("ichuNativeUpdateFailed")
            }
            return
        }
        try {
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(installIntent)
            completedUpdateUri = null
        } catch (error: Exception) {
            android.util.Log.e("ICHU_UPDATE", "Could not open APK installer", error)
            dispatchToPage("ichuNativeUpdateFailed")
        }
    }

    @Deprecated("Deprecated by Android; retained for WebView file chooser compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == FILE_CHOOSER_REQUEST) {
            val result = if (resultCode == Activity.RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            } else null
            fileChooserCallback?.onReceiveValue(result)
            fileChooserCallback = null
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)

        if (requestCode == CONTACTS_PERMISSION_REQUEST) {
            dispatchToPage("ichuNativeContactsPermissionResult")
        }

        if (requestCode == MEDIA_PERMISSION_REQUEST) {
            val request = pendingWebPermission
            pendingWebPermission = null
            if (request != null) {
                val audioOkay =
                    !request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) ||
                    hasPermission(Manifest.permission.RECORD_AUDIO)
                val videoOkay =
                    !request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) ||
                    hasPermission(Manifest.permission.CAMERA)
                if (audioOkay && videoOkay) request.grant(request.resources) else request.deny()
            }
        }
    }

    inner class UpdateBridge {
        @JavascriptInterface
        fun downloadAndInstall(url: String): String {
            return try {
                val apkUrl = Uri.parse(url)
                if (apkUrl.scheme != "https" || apkUrl.host != "github.com") return "invalid_url"
                if (!canInstallPackages()) {
                    runOnUiThread {
                        try { startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) }
                        catch (error: Exception) { android.util.Log.e("ICHU_UPDATE", "Could not request install permission", error) }
                    }
                    return "permission_required"
                }
                val request = DownloadManager.Request(apkUrl)
                    .setTitle("ICHU CHAT update")
                    .setDescription("Downloading the latest ICHU CHAT version")
                    .setMimeType("application/vnd.android.package-archive")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalFilesDir(this@MainActivity, Environment.DIRECTORY_DOWNLOADS, "ichu-chat-update.apk")
                activeUpdateDownloadId = (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
                "downloading"
            } catch (error: Exception) {
                android.util.Log.e("ICHU_UPDATE", "Could not start APK download", error)
                "failed"
            }
        }
    }
    inner class CallAudioBridge {
        @Volatile private var incomingRingtone: Ringtone? = null

        @JavascriptInterface
        fun startIncomingRingtone(): Boolean {
            return try {
                runOnUiThread {
                    try {
                        if (incomingRingtone?.isPlaying == true) return@runOnUiThread
                        val ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                        if (ringtoneUri != null) {
                            incomingRingtone = RingtoneManager.getRingtone(this@MainActivity, ringtoneUri)
                            incomingRingtone?.play()
                        }
                    } catch (error: Exception) {
                        android.util.Log.e("ICHU_CALL_AUDIO", "Could not play system ringtone", error)
                    }
                }
                true
            } catch (error: Exception) {
                android.util.Log.e("ICHU_CALL_AUDIO", "System ringtone unavailable", error)
                false
            }
        }

        @JavascriptInterface
        fun stopIncomingRingtone(): Boolean {
            return try {
                runOnUiThread {
                    try { incomingRingtone?.stop() } catch (_: Exception) {}
                    incomingRingtone = null
                }
                true
            } catch (error: Exception) {
                android.util.Log.e("ICHU_CALL_AUDIO", "Could not stop system ringtone", error)
                false
            }
        }

        private fun audioManager(): AudioManager =
            getSystemService(AUDIO_SERVICE) as AudioManager

        @JavascriptInterface
        fun startCallAudio(): Boolean {
            return try {
                val manager = audioManager()
                manager.mode = AudioManager.MODE_IN_COMMUNICATION
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                    @Suppress("DEPRECATION")
                    manager.isSpeakerphoneOn = false
                } else {
                    val preferred = manager.availableCommunicationDevices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                        it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                        it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                        it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
                        it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
                    }
                    if (preferred != null && !manager.setCommunicationDevice(preferred)) {
                        throw IllegalStateException("Could not select call audio output")
                    }
                }
                true
            } catch (error: Exception) {
                android.util.Log.e("ICHU_CALL_AUDIO", "Could not start call audio", error)
                false
            }
        }

        @JavascriptInterface
        fun setSpeakerphone(enabled: Boolean): Boolean {
            return try {
                val manager = audioManager()
                manager.mode = AudioManager.MODE_IN_COMMUNICATION
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val device = if (enabled) {
                        manager.availableCommunicationDevices.firstOrNull {
                            it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                        }
                    } else {
                        // Restore a connected headset when present; otherwise use the earpiece.
                        manager.availableCommunicationDevices.firstOrNull {
                            it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
                        }
                    }
                    if (device != null) {
                        if (!manager.setCommunicationDevice(device)) {
                            throw IllegalStateException("Android rejected the requested audio output")
                        }
                    } else {
                        @Suppress("DEPRECATION")
                        manager.isSpeakerphoneOn = enabled
                    }
                } else {
                    @Suppress("DEPRECATION")
                    manager.isSpeakerphoneOn = enabled
                }
                true
            } catch (error: Exception) {
                android.util.Log.e("ICHU_CALL_AUDIO", "Could not change speaker route", error)
                false
            }
        }

        @JavascriptInterface
        fun endCallAudio(): Boolean {
            return try {
                val manager = audioManager()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    manager.clearCommunicationDevice()
                } else {
                    @Suppress("DEPRECATION")
                    manager.isSpeakerphoneOn = false
                }
                manager.mode = AudioManager.MODE_NORMAL
                true
            } catch (error: Exception) {
                android.util.Log.e("ICHU_CALL_AUDIO", "Could not reset call audio", error)
                false
            }
        }
    }

    inner class PushBridge {
        @JavascriptInterface
        fun requestToken() {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token ->
                    val quoted = JSONObject.quote(token)
                    webView.post {
                        webView.evaluateJavascript(
                            "window.ichuOnNativeFcmToken && window.ichuOnNativeFcmToken($quoted)",
                            null
                        )
                    }
                }
                .addOnFailureListener { error ->
                    android.util.Log.e("ICHU_FCM", "Token retrieval failed", error)
                }
        }
    }

    inner class ContactsBridge {
        @JavascriptInterface
        fun hasPermission(): Boolean = hasPermission(Manifest.permission.READ_CONTACTS)

        @JavascriptInterface
        fun requestPermission() {
            runOnUiThread {
                if (hasPermission(Manifest.permission.READ_CONTACTS)) {
                    dispatchToPage("ichuNativeContactsPermissionResult")
                } else {
                    ActivityCompat.requestPermissions(
                        this@MainActivity,
                        arrayOf(Manifest.permission.READ_CONTACTS),
                        CONTACTS_PERMISSION_REQUEST
                    )
                }
            }
        }

        @JavascriptInterface
        fun getContacts(): String {
            if (!hasPermission(Manifest.permission.READ_CONTACTS)) return "[]"
            val result = JSONArray()
            val projection = arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            )
            val sortOrder = ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE LOCALIZED ASC"

            try {
                contentResolver.query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    projection,
                    null,
                    null,
                    sortOrder
                )?.use { cursor ->
                    val nameIndex = cursor.getColumnIndex(
                        ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME
                    )
                    val numberIndex = cursor.getColumnIndex(
                        ContactsContract.CommonDataKinds.Phone.NUMBER
                    )
                    while (cursor.moveToNext()) {
                        val name = if (nameIndex >= 0) cursor.getString(nameIndex).orEmpty() else ""
                        val number = if (numberIndex >= 0) cursor.getString(numberIndex).orEmpty() else ""
                        if (name.isNotBlank() && number.isNotBlank()) {
                            result.put(JSONObject().put("name", name).put("phone", number))
                        }
                    }
                }
            } catch (_: Exception) {
                return "[]"
            }
            return result.toString()
        }
    }
}
