package com.ichunetckd.ichuchat

import android.Manifest
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.ContactsContract
import android.webkit.JavascriptInterface
import com.google.firebase.messaging.FirebaseMessaging
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var pendingWebPermission: PermissionRequest? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null

    companion object {
        private const val CONTACTS_PERMISSION_REQUEST = 4101
        private const val MEDIA_PERMISSION_REQUEST = 4102
        private const val FILE_CHOOSER_REQUEST = 4103
        private const val APP_ASSET_HOST = "appassets.androidplatform.net"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.databaseEnabled = true
        webView.settings.mediaPlaybackRequiresUserGesture = false
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = true
        webView.settings.setSupportMultipleWindows(false)
        webView.addJavascriptInterface(ContactsBridge(), "AndroidContacts")
        webView.addJavascriptInterface(PushBridge(), "AndroidPush")
        webView.addJavascriptInterface(CallAudioBridge(), "AndroidCallAudio")
        createNotificationChannel()
        requestNotificationPermission()

        webView.webViewClient = object : WebViewClient() {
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

        setContentView(webView)
        webView.loadUrl("https://$APP_ASSET_HOST/assets/public/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                "ichu_calls",
                "ICHU CHAT Calls and Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Incoming calls and important ICHU CHAT alerts"
                enableVibration(true)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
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
        if (::webView.isInitialized) dispatchToPage("ichuNativeAppResume")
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

    inner class CallAudioBridge {
        private fun audioManager(): AudioManager =
            getSystemService(AUDIO_SERVICE) as AudioManager

        @JavascriptInterface
        fun startCallAudio(): Boolean {
            return try {
                runOnUiThread {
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
                        if (preferred != null) manager.setCommunicationDevice(preferred)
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
                runOnUiThread {
                    val manager = audioManager()
                    manager.mode = AudioManager.MODE_IN_COMMUNICATION
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val wantedType = if (enabled) {
                            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                        } else {
                            AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
                        }
                        val device = manager.availableCommunicationDevices.firstOrNull {
                            it.type == wantedType
                        }
                        if (device != null) {
                            manager.setCommunicationDevice(device)
                        } else {
                            @Suppress("DEPRECATION")
                            manager.isSpeakerphoneOn = enabled
                        }
                    } else {
                        @Suppress("DEPRECATION")
                        manager.isSpeakerphoneOn = enabled
                    }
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
                runOnUiThread {
                    val manager = audioManager()
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        manager.clearCommunicationDevice()
                    } else {
                        @Suppress("DEPRECATION")
                        manager.isSpeakerphoneOn = false
                    }
                    manager.mode = AudioManager.MODE_NORMAL
                }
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
