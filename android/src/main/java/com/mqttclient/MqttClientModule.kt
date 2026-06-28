package com.mqttclient

import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.eclipse.paho.client.mqttv3.IMqttActionListener
import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken
import org.eclipse.paho.client.mqttv3.IMqttToken
import org.eclipse.paho.client.mqttv3.MqttCallback
import org.eclipse.paho.client.mqttv3.MqttAsyncClient
import org.eclipse.paho.client.mqttv3.MqttConnectOptions
import org.eclipse.paho.client.mqttv3.MqttException
import org.eclipse.paho.client.mqttv3.MqttMessage
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence
import java.util.UUID

class MqttClientModule(private val reactContext: ReactApplicationContext) :
  NativeMqttClientSpec(reactContext) {

  private var mqttClient: MqttAsyncClient? = null
  private var listenerCount = 0

  companion object {
    const val NAME = NativeMqttClientSpec.NAME
  }

  private fun sendEvent(eventName: String, params: WritableMap?) {
    if (listenerCount > 0) {
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(eventName, params)
    }
  }

  override fun addListener(eventName: String?) {
    listenerCount++
  }

  override fun removeListeners(count: Double) {
    listenerCount -= count.toInt()
    if (listenerCount < 0) {
      listenerCount = 0
    }
  }

  override fun connect(
    brokerUrl: String,
    username: String,
    password: String,
    options: ReadableMap,
    promise: Promise
  ) {
    try {
      val clientId =
        if (options.hasKey("clientId") && !options.isNull("clientId") &&
          !options.getString("clientId").isNullOrEmpty()
        ) {
          options.getString("clientId")!!
        } else {
          "ReactNativeMqtt_" + UUID.randomUUID().toString().substring(0, 8)
        }
      val persistence = MemoryPersistence()

      mqttClient = MqttAsyncClient(brokerUrl, clientId, persistence)

      val connectOptions = MqttConnectOptions().apply {
        isCleanSession =
          if (options.hasKey("cleanSession") && !options.isNull("cleanSession")) {
            options.getBoolean("cleanSession")
          } else {
            true
          }
        connectionTimeout = 30
        keepAliveInterval =
          if (options.hasKey("keepAlive") && !options.isNull("keepAlive")) {
            options.getDouble("keepAlive").toInt()
          } else {
            60
          }
        isAutomaticReconnect = true
        if (username.isNotEmpty()) {
          userName = username
        }
        if (password.isNotEmpty()) {
          setPassword(password.toCharArray())
        }

        // Last-Will-and-Testament: registered with the broker at CONNECT time and
        // published by the broker if this client disconnects ungracefully.
        if (options.hasKey("will") && !options.isNull("will")) {
          val will = options.getMap("will")
          val willTopic = will?.getString("topic")
          if (will != null && !willTopic.isNullOrEmpty()) {
            val willPayload = will.getString("payload") ?: ""
            val willQos =
              if (will.hasKey("qos") && !will.isNull("qos")) {
                will.getDouble("qos").toInt()
              } else {
                0
              }
            val willRetain =
              if (will.hasKey("retain") && !will.isNull("retain")) {
                will.getBoolean("retain")
              } else {
                false
              }
            setWill(willTopic, willPayload.toByteArray(), willQos, willRetain)
          }
        }
      }

      mqttClient?.setCallback(object : MqttCallback {
        override fun connectionLost(cause: Throwable?) {
          val params = Arguments.createMap().apply {
            putString("message", cause?.message ?: "Connection lost")
          }
          sendEvent("onMqttDisconnected", params)
        }

        override fun messageArrived(topic: String?, message: MqttMessage?) {
          // String event (UTF-8) - existing behaviour.
          val params = Arguments.createMap().apply {
            putString("topic", topic ?: "")
            putString("message", message?.toString() ?: "")
          }
          sendEvent("onMqttMessageReceived", params)

          // Binary event - the exact raw bytes, base64-encoded so JS can
          // recover them without UTF-8 corruption.
          val payload = message?.payload ?: ByteArray(0)
          val binParams = Arguments.createMap().apply {
            putString("topic", topic ?: "")
            putString("base64", Base64.encodeToString(payload, Base64.NO_WRAP))
          }
          sendEvent("onMqttBinaryMessageReceived", binParams)
        }

        override fun deliveryComplete(token: IMqttDeliveryToken?) {
          // Delivery complete - no action needed
        }
      })

      mqttClient?.connect(connectOptions, null, object : IMqttActionListener {
        override fun onSuccess(asyncActionToken: IMqttToken?) {
          val params = Arguments.createMap().apply {
            putString("message", "Connected to $brokerUrl")
          }
          sendEvent("onMqttConnected", params)
          promise.resolve("Connected to $brokerUrl")
        }

        override fun onFailure(asyncActionToken: IMqttToken?, exception: Throwable?) {
          val errorMsg = exception?.message ?: "Connection failed"
          val params = Arguments.createMap().apply {
            putString("error", errorMsg)
          }
          sendEvent("onMqttError", params)
          promise.reject("MQTT_CONNECT_ERROR", errorMsg, exception)
        }
      })
    } catch (e: MqttException) {
      val params = Arguments.createMap().apply {
        putString("error", e.message ?: "Connection error")
      }
      sendEvent("onMqttError", params)
      promise.reject("MQTT_CONNECT_ERROR", e.message, e)
    }
  }

  override fun disconnect(promise: Promise) {
    try {
      if (mqttClient == null || !mqttClient!!.isConnected) {
        promise.reject("MQTT_DISCONNECT_ERROR", "Client is not connected")
        return
      }

      mqttClient?.disconnect(null, object : IMqttActionListener {
        override fun onSuccess(asyncActionToken: IMqttToken?) {
          val params = Arguments.createMap().apply {
            putString("message", "Disconnected successfully")
          }
          sendEvent("onMqttDisconnected", params)
          mqttClient?.close()
          mqttClient = null
          promise.resolve("Disconnected successfully")
        }

        override fun onFailure(asyncActionToken: IMqttToken?, exception: Throwable?) {
          val errorMsg = exception?.message ?: "Disconnect failed"
          promise.reject("MQTT_DISCONNECT_ERROR", errorMsg, exception)
        }
      })
    } catch (e: MqttException) {
      promise.reject("MQTT_DISCONNECT_ERROR", e.message, e)
    }
  }

  override fun subscribe(topic: String, qos: Double, promise: Promise) {
    try {
      if (mqttClient == null || !mqttClient!!.isConnected) {
        promise.reject("MQTT_SUBSCRIBE_ERROR", "Client is not connected")
        return
      }

      mqttClient?.subscribe(topic, qos.toInt(), null, object : IMqttActionListener {
        override fun onSuccess(asyncActionToken: IMqttToken?) {
          val params = Arguments.createMap().apply {
            putString("topic", topic)
          }
          sendEvent("onMqttSubscribed", params)
          promise.resolve("Subscribed to $topic")
        }

        override fun onFailure(asyncActionToken: IMqttToken?, exception: Throwable?) {
          val errorMsg = exception?.message ?: "Subscribe failed"
          promise.reject("MQTT_SUBSCRIBE_ERROR", errorMsg, exception)
        }
      })
    } catch (e: MqttException) {
      promise.reject("MQTT_SUBSCRIBE_ERROR", e.message, e)
    }
  }

  override fun unsubscribe(topic: String, promise: Promise) {
    try {
      if (mqttClient == null || !mqttClient!!.isConnected) {
        promise.reject("MQTT_UNSUBSCRIBE_ERROR", "Client is not connected")
        return
      }

      mqttClient?.unsubscribe(topic, null, object : IMqttActionListener {
        override fun onSuccess(asyncActionToken: IMqttToken?) {
          val params = Arguments.createMap().apply {
            putString("topic", topic)
          }
          sendEvent("onMqttUnsubscribed", params)
          promise.resolve("Unsubscribed from $topic")
        }

        override fun onFailure(asyncActionToken: IMqttToken?, exception: Throwable?) {
          val errorMsg = exception?.message ?: "Unsubscribe failed"
          promise.reject("MQTT_UNSUBSCRIBE_ERROR", errorMsg, exception)
        }
      })
    } catch (e: MqttException) {
      promise.reject("MQTT_UNSUBSCRIBE_ERROR", e.message, e)
    }
  }

  override fun publish(topic: String, message: String, qos: Double, promise: Promise) {
    try {
      if (mqttClient == null || !mqttClient!!.isConnected) {
        promise.reject("MQTT_PUBLISH_ERROR", "Client is not connected")
        return
      }

      val mqttMessage = MqttMessage().apply {
        payload = message.toByteArray()
        this.qos = qos.toInt()
        isRetained = false
      }

      mqttClient?.publish(topic, mqttMessage, null, object : IMqttActionListener {
        override fun onSuccess(asyncActionToken: IMqttToken?) {
          promise.resolve("Message published to $topic")
        }

        override fun onFailure(asyncActionToken: IMqttToken?, exception: Throwable?) {
          val errorMsg = exception?.message ?: "Publish failed"
          promise.reject("MQTT_PUBLISH_ERROR", errorMsg, exception)
        }
      })
    } catch (e: MqttException) {
      promise.reject("MQTT_PUBLISH_ERROR", e.message, e)
    }
  }

  override fun publishBinary(topic: String, base64Payload: String, qos: Double, promise: Promise) {
    try {
      if (mqttClient == null || !mqttClient!!.isConnected) {
        promise.reject("MQTT_PUBLISH_ERROR", "Client is not connected")
        return
      }

      // base64 is only the JS->native transport; the wire carries raw bytes.
      val bytes = Base64.decode(base64Payload, Base64.NO_WRAP)

      val mqttMessage = MqttMessage().apply {
        payload = bytes
        this.qos = qos.toInt()
        isRetained = false
      }

      mqttClient?.publish(topic, mqttMessage, null, object : IMqttActionListener {
        override fun onSuccess(asyncActionToken: IMqttToken?) {
          promise.resolve("Message published to $topic")
        }

        override fun onFailure(asyncActionToken: IMqttToken?, exception: Throwable?) {
          val errorMsg = exception?.message ?: "Publish failed"
          promise.reject("MQTT_PUBLISH_ERROR", errorMsg, exception)
        }
      })
    } catch (e: IllegalArgumentException) {
      promise.reject("MQTT_PUBLISH_ERROR", "Invalid base64 payload: ${e.message}", e)
    } catch (e: MqttException) {
      promise.reject("MQTT_PUBLISH_ERROR", e.message, e)
    }
  }
}
