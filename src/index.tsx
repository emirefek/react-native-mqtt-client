import { NativeEventEmitter, Platform } from 'react-native';
import MqttClient from './NativeMqttClient';

const MqttEventEmitter = new NativeEventEmitter(
  Platform.OS !== 'web' ? (MqttClient as any) : undefined
);

export type MqttEvent =
  | 'onMqttConnected'
  | 'onMqttDisconnected'
  | 'onMqttMessageReceived'
  | 'onMqttBinaryMessageReceived'
  | 'onMqttError'
  | 'onMqttSubscribed'
  | 'onMqttUnsubscribed';

export interface MqttMessage {
  topic: string;
  message: string;
}

/**
 * Payload shape for `onMqttBinaryMessageReceived`. `base64` is the exact raw
 * payload bytes, base64-encoded by the native side. Decode it in JS (e.g. with
 * `Buffer.from(base64, 'base64')` or a base64 lib) to recover the original
 * bytes without UTF-8 corruption.
 */
export interface MqttBinaryMessage {
  topic: string;
  base64: string;
}

/**
 * Last-Will-and-Testament (LWT) message. The broker publishes this message on
 * the device's behalf if the connection drops ungracefully (e.g. the network is
 * cut or the app is killed without a clean DISCONNECT). This is how a backend
 * can detect a device going offline instantly.
 */
export interface MqttWill {
  /** Topic the will message is published to. */
  topic: string;
  /** Will payload (sent as UTF-8 bytes). */
  payload: string;
  /** Quality of Service for the will message. Defaults to 0. */
  qos?: 0 | 1 | 2;
  /** Whether the broker retains the will message. Defaults to false. */
  retain?: boolean;
}

/**
 * Optional connection settings. All fields are optional and backward
 * compatible — omitting `options` entirely reproduces the previous behaviour.
 */
export interface ConnectOptions {
  /**
   * Client identifier presented to the broker. If omitted, a random
   * `ReactNativeMqtt_xxxxxxxx` id is generated. A stable clientId is required
   * for persistent (non-clean) sessions.
   */
  clientId?: string;
  /**
   * Keep-alive interval in seconds. The broker declares the client dead — and
   * fires the will — after roughly 1.5× this interval of silence. Defaults to 60.
   */
  keepAlive?: number;
  /**
   * Whether to start a clean session. `true` (default) discards any previous
   * session state; `false` resumes a persistent session keyed by `clientId`.
   */
  cleanSession?: boolean;
  /** Last-Will-and-Testament message to register for this connection. */
  will?: MqttWill;
}

/**
 * Establishes a connection to an MQTT broker using the provided credentials.
 *
 * @param brokerUrl - The URL of the MQTT broker to connect to (e.g. "tcp://broker.hivemq.com:1883").
 * @param username - The username for authenticating with the MQTT broker.
 * @param password - The password for authenticating with the MQTT broker.
 * @param options - Optional connection settings (clientId, keepAlive, cleanSession, will).
 * @returns A promise that resolves with a success message, or rejects with an error.
 */
const connect = async (
  brokerUrl: string,
  username: string,
  password: string,
  options: ConnectOptions = {}
): Promise<string> => {
  return MqttClient.connect(brokerUrl, username, password, options);
};

/**
 * Disconnects from the currently connected MQTT broker.
 *
 * @returns A promise that resolves with a success message, or rejects with an error.
 */
const disconnect = async (): Promise<string> => {
  return MqttClient.disconnect();
};

/**
 * Subscribes to an MQTT topic.
 *
 * @param topic - The MQTT topic to subscribe to.
 * @param qos - Quality of Service level (0, 1, or 2). Defaults to 1.
 * @returns A promise that resolves with a success message, or rejects with an error.
 */
const subscribe = async (topic: string, qos: number = 1): Promise<string> => {
  return MqttClient.subscribe(topic, qos);
};

/**
 * Unsubscribes from an MQTT topic.
 *
 * @param topic - The MQTT topic to unsubscribe from.
 * @returns A promise that resolves with a success message, or rejects with an error.
 */
const unsubscribe = async (topic: string): Promise<string> => {
  return MqttClient.unsubscribe(topic);
};

/**
 * Publishes a message to an MQTT topic.
 *
 * @param topic - The MQTT topic to publish the message to.
 * @param message - The message payload to publish.
 * @param qos - Quality of Service level (0, 1, or 2). Defaults to 1.
 * @returns A promise that resolves with a success message, or rejects with an error.
 */
const publish = async (
  topic: string,
  message: string,
  qos: number = 1
): Promise<string> => {
  return MqttClient.publish(topic, message, qos);
};

/**
 * Publishes a raw binary payload to an MQTT topic.
 *
 * Codegen can't pass `ArrayBuffer`/`Uint8Array` across the bridge, so the
 * payload is handed over as base64: encode your bytes to base64 in JS, and the
 * native side base64-decodes them and publishes the raw binary. The base64
 * encoding is only used for the JS↔native handoff — the MQTT wire carries the
 * exact bytes.
 *
 * @param topic - The MQTT topic to publish to.
 * @param base64Payload - The payload bytes, base64-encoded.
 * @param qos - Quality of Service level (0, 1, or 2). Defaults to 1.
 * @returns A promise that resolves with a success message, or rejects with an error.
 */
const publishBinary = async (
  topic: string,
  base64Payload: string,
  qos: number = 1
): Promise<string> => {
  return MqttClient.publishBinary(topic, base64Payload, qos);
};

/**
 * Adds a listener for MQTT events.
 *
 * @param eventName - The name of the event to listen for.
 * @param callback - The callback function to invoke when the event occurs.
 * @returns A subscription object that can be used to remove the listener.
 *
 * Available events:
 * - `onMqttConnected` - Fired when connected to the broker. Payload: `{ message: string }`
 * - `onMqttDisconnected` - Fired when disconnected from the broker. Payload: `{ message: string }`
 * - `onMqttMessageReceived` - Fired when a message is received (UTF-8 string). Payload: `{ topic: string, message: string }`
 * - `onMqttBinaryMessageReceived` - Fired for every received message with the raw bytes base64-encoded. Payload: `{ topic: string, base64: string }`
 * - `onMqttError` - Fired when an error occurs. Payload: `{ error: string }`
 * - `onMqttSubscribed` - Fired when subscribed to a topic. Payload: `{ topic: string }`
 * - `onMqttUnsubscribed` - Fired when unsubscribed from a topic. Payload: `{ topic: string }`
 */
const addListener = (eventName: MqttEvent, callback: (data: any) => void) => {
  return MqttEventEmitter.addListener(eventName, callback);
};

export const Mqtt = {
  connect,
  disconnect,
  subscribe,
  unsubscribe,
  publish,
  publishBinary,
  addListener,
};

export default Mqtt;
