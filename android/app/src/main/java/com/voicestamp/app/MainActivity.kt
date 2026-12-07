package com.voicestamp.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper
import java.io.File
import java.util.UUID

class MainActivity : ReactActivity() {
  private val selfId = System.identityHashCode(this)

  /**
   * Registered on this activity before it starts, so a recreated screen can open the
   * device camera again. The photo file stays in our cache until JS copies it.
   */
  private val deviceShotLauncher =
    registerForActivityResult(ActivityResultContracts.TakePicture()) { wrote ->
      val pending = DeviceShotSession.promise
      val photo = DeviceShotSession.photo
      DeviceShotSession.promise = null
      DeviceShotSession.photo = null
      DeviceShotSession.opener = 0
      if (pending == null) {
        if (wrote != true) {
          photo?.delete()
        }
        return@registerForActivityResult
      }
      if (wrote == true && photo != null && photo.isFile && photo.length() > 0L) {
        pending.resolve(photo.toURI().toString())
      } else {
        photo?.delete()
        pending.resolve(null)
      }
    }

  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme);
    super.onCreate(null)
    val pending = DeviceShotSession.promise
    val opener = DeviceShotSession.opener
    if (pending != null && opener != selfId) {
      window.decorView.post {
        if (DeviceShotSession.promise === pending && DeviceShotSession.opener == opener) {
          DeviceShotSession.promise = null
          DeviceShotSession.photo?.delete()
          DeviceShotSession.photo = null
          DeviceShotSession.opener = 0
          pending.resolve(null)
        }
      }
    }
  }

  fun beginDeviceShot(promise: Promise) {
    val previous = DeviceShotSession.promise
    if (previous != null && previous !== promise) {
      DeviceShotSession.promise = null
      DeviceShotSession.photo = null
      DeviceShotSession.opener = 0
      previous.resolve(null)
    }
    if (
      ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) !=
        PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("E_CAMERA_PERMISSION", "카메라 접근 권한이 필요합니다.")
      return
    }
    val dir = File(cacheDir, "device-shots")
    if (!dir.isDirectory && !dir.mkdirs()) {
      promise.reject("E_CACHE", "사진을 둘 임시 공간을 만들지 못했습니다.")
      return
    }
    trimDeviceShotCache(dir)
    val photo = File(dir, "${UUID.randomUUID()}.jpg")
    try {
      if (!photo.createNewFile()) {
        promise.reject("E_CACHE", "임시 사진 파일을 만들지 못했습니다.")
        return
      }
    } catch (_: Exception) {
      promise.reject("E_CACHE", "임시 사진 파일을 만들지 못했습니다.")
      return
    }
    val target =
      try {
        FileProvider.getUriForFile(this, "$packageName.device-shot", photo)
      } catch (_: Exception) {
        photo.delete()
        promise.reject("E_CACHE", "카메라에 넘길 사진 주소를 만들지 못했습니다.")
        return
      }
    DeviceShotSession.promise = promise
    DeviceShotSession.photo = photo
    DeviceShotSession.opener = selfId
    try {
      deviceShotLauncher.launch(target)
    } catch (_: Exception) {
      DeviceShotSession.promise = null
      DeviceShotSession.photo = null
      DeviceShotSession.opener = 0
      photo.delete()
      promise.reject("E_CAMERA", "기기 카메라 앱을 열지 못했습니다.")
    }
  }

  private fun trimDeviceShotCache(dir: File) {
    val files = dir.listFiles()?.filter { it.isFile } ?: return
    if (files.size <= 12) {
      return
    }
    files.sortedBy { it.lastModified() }.dropLast(12).forEach { it.delete() }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }
}
