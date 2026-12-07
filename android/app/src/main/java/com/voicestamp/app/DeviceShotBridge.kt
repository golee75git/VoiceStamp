package com.voicestamp.app

import androidx.core.content.FileProvider
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import java.io.File

/** Our cache folder only. A direct FileProvider name is unreliable on some devices. */
class DeviceShotFiles : FileProvider()

/**
 * One in-flight device-camera request for this process.
 * The activity that opened the camera can be replaced; the waiting JS call stays here.
 */
internal object DeviceShotSession {
  @Volatile var promise: Promise? = null
  @Volatile var photo: File? = null
  @Volatile var opener: Int = 0
}

class DeviceShotModule(
  reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = NAME

  @ReactMethod
  fun open(promise: Promise) {
    val host = reactApplicationContext.currentActivity
    if (host !is MainActivity) {
      promise.reject("E_NO_SCREEN", "카메라 화면을 열 수 없습니다. 앱으로 돌아온 뒤 다시 촬영해 주세요.")
      return
    }
    host.runOnUiThread { host.beginDeviceShot(promise) }
  }

  companion object {
    const val NAME = "VoiceStampDeviceShot"
  }
}

class DeviceShotPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? {
    if (name == DeviceShotModule.NAME) {
      return DeviceShotModule(reactContext)
    }
    return null
  }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
    ReactModuleInfoProvider {
      mapOf(
        DeviceShotModule.NAME to
          ReactModuleInfo(
            DeviceShotModule.NAME,
            DeviceShotModule::class.java.name,
            false,
            false,
            false,
            false,
          ),
      )
    }
}
