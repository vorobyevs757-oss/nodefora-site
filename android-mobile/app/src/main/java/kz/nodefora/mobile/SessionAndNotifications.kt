package kz.nodefora.mobile

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.security.KeyStore
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal class AndroidSessionStore(context:Context):SessionStore {
 private val prefs=context.getSharedPreferences("nodefora_encrypted_session",Context.MODE_PRIVATE)
 private val alias="nodefora_mobile_session_aes_v1"
 private val keyStore=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
 private fun key():SecretKey=(keyStore.getKey(alias,null) as? SecretKey)?:KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").run{
  init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
   .setKeySize(256).setRandomizedEncryptionRequired(true).build());generateKey()
 }
 override fun load():Session? {
  val encrypted=prefs.getString("cipher",null)?:return null
  val iv=prefs.getString("iv",null)?:return null
  return try {
   val c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,Base64.decode(iv,Base64.NO_WRAP)))
   Session.fromJson(JSONObject(String(c.doFinal(Base64.decode(encrypted,Base64.NO_WRAP)),Charsets.UTF_8)))
  }catch(_:Exception){clear();null}
 }
 override fun save(session:Session){
  val c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key())
  val encrypted=c.doFinal(session.encode().toString().toByteArray(Charsets.UTF_8))
  check(prefs.edit().putString("cipher",Base64.encodeToString(encrypted,Base64.NO_WRAP)).putString("iv",Base64.encodeToString(c.iv,Base64.NO_WRAP)).commit()){"Не удалось безопасно сохранить сеанс"}
 }
 override fun clear(){prefs.edit().clear().commit()}
}
internal object Services {
 @Volatile private var backend:NodeforaApi?=null
 fun api(context:Context):NodeforaApi=backend?:synchronized(this){backend?:NodeforaApi(HttpsTransport(),AndroidSessionStore(context.applicationContext)).also{backend=it}}
 fun prefs(context:Context)=context.getSharedPreferences("nodefora_ui",Context.MODE_PRIVATE)
}
internal object Notices {
 private const val NAME="nodefora-unread-poll"
 private const val CHANNEL="nodefora_team_updates"
 fun enabled(context:Context)=Services.prefs(context).getBoolean("notices",false)
 fun configure(context:Context,enabled:Boolean){
  Services.prefs(context).edit().putBoolean("notices",enabled).apply()
  if(enabled){val request=PeriodicWorkRequestBuilder<UnreadWorker>(15,TimeUnit.MINUTES)
   .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
   WorkManager.getInstance(context).enqueueUniquePeriodicWork(NAME,ExistingPeriodicWorkPolicy.KEEP,request)
  }else cancel(context)
 }
 fun cancel(context:Context){
  WorkManager.getInstance(context).cancelUniqueWork(NAME)
  Services.prefs(context).edit().remove("lastUnread").apply()
  (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(103)
 }
 fun update(context:Context,count:Long,initial:Boolean=false) {
  val p=Services.prefs(context);val previous=p.getLong("lastUnread",0)
  p.edit().putLong("lastUnread",count).apply()
  val mgr=context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  if(count==0L){mgr.cancel(103);return}
  if(initial||count<=previous||!enabled(context))return
  if(Build.VERSION.SDK_INT>=33 && ContextCompat.checkSelfPermission(context,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return
  mgr.createNotificationChannel(NotificationChannel(CHANNEL,"Командные сообщения",NotificationManager.IMPORTANCE_DEFAULT))
  val open=PendingIntent.getActivity(context,0,Intent(context,MainActivity::class.java).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
   PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  val notification=NotificationCompat.Builder(context,CHANNEL).setSmallIcon(R.drawable.ic_nodefora).setContentTitle("NODEFORA")
   .setContentText("Новые непрочитанные сообщения: "+count).setAutoCancel(true).setContentIntent(open).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).build()
  mgr.notify(103,notification)
 }
}
class UnreadWorker(context:Context,params:WorkerParameters):CoroutineWorker(context,params){
 override suspend fun doWork():Result=withContext(Dispatchers.IO){
  val api=Services.api(applicationContext)
  if(!Notices.enabled(applicationContext)||!api.hasSession())return@withContext Result.success()
  try { Notices.update(applicationContext,api.unread().values.sum());Result.success() }
  catch(_:LoginRequired){Notices.cancel(applicationContext);Result.success()}catch(_:Exception){Result.retry()}
 }
}
