package com.ichunetckd.ichuchat

import android.app.PendingIntent
import android.content.Intent
import android.media.RingtoneManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class IchuFirebaseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        getSharedPreferences("ichu_fcm", MODE_PRIVATE)
            .edit().putString("fcm_token", token).apply()
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        val title = message.notification?.title
            ?: data["title"] ?: data["caller_name"] ?: "ICHU CHAT"
        val isIncomingCall = data["type"] == "call" || data["signal_type"] == "offer"
        val callerName = data["caller_name"]?.takeIf { it.isNotBlank() } ?: "ICHU CHAT അംഗം"
        val callMode = if (data["mode"] == "video") "വീഡിയോ കോൾ" else "വോയ്സ് കോൾ"
        val defaultBody = if (isIncomingCall) "$callerName നിങ്ങളെ $callMode ചെയ്യുന്നു"
            else "നിങ്ങൾക്ക് ഒരു പുതിയ അറിയിപ്പുണ്ട്"
        val body = message.notification?.body
            ?: data["body"] ?: data["message"] ?: defaultBody
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            data.forEach { (key, value) -> putExtra(key, value) }
        }
        // Keep each call/message notification linked to its own intent.
        // A fixed request code can overwrite extras on older notifications.
        val notificationKey = data["call_id"]
            ?: data["message_id"]
            ?: data["status_id"]
            ?: (data["sender_id"].orEmpty() + "-" + System.currentTimeMillis())
        val pendingRequestCode = notificationKey.hashCode() and 0x7fffffff
        val pending = PendingIntent.getActivity(
            this, pendingRequestCode, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, if (isIncomingCall) "ichu_calls_ringtone" else "ichu_messages")
            .setSmallIcon(if (isIncomingCall) android.R.drawable.sym_action_call else android.R.drawable.sym_action_chat)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(if (isIncomingCall)
                NotificationCompat.CATEGORY_CALL else NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setVibrate(longArrayOf(0, 500, 250, 500))
            .build()
        if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.O && isIncomingCall) {
            notification.sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        }
        try {
            NotificationManagerCompat.from(this).notify(
                (System.currentTimeMillis() % Int.MAX_VALUE).toInt(),
                notification
            )
        } catch (security: SecurityException) {
            android.util.Log.w("ICHU_FCM", "Notification permission not granted", security)
        }
    }
}