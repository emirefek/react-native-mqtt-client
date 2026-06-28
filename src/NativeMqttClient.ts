import {
  TurboModuleRegistry,
  type TurboModule,
  type CodegenTypes,
} from 'react-native';

export interface Spec extends TurboModule {
  /**
   * Connect to an MQTT broker.
   *
   * `options` is an optional bag of connection settings. It is typed as
   * `UnsafeObject` so TurboModule Codegen passes it through as a plain
   * `ReadableMap` (Android) / `NSDictionary` (iOS) instead of generating a
   * struct — this keeps the native side simple and the JS surface fully typed
   * (see `ConnectOptions` in `index.tsx`). The wrapper always passes at least
   * `{}`, so the native signature is stable and backward compatible.
   *
   * Recognised keys:
   *  - clientId?: string
   *  - keepAlive?: number   (seconds)
   *  - cleanSession?: boolean
   *  - will?: { topic: string; payload: string; qos?: number; retain?: boolean }
   */
  connect(
    brokerUrl: string,
    username: string,
    password: string,
    options: CodegenTypes.UnsafeObject
  ): Promise<string>;
  disconnect(): Promise<string>;
  subscribe(topic: string, qos: number): Promise<string>;
  unsubscribe(topic: string): Promise<string>;
  publish(topic: string, message: string, qos: number): Promise<string>;
  /**
   * Publish a raw binary payload. Codegen has no ArrayBuffer support, so the
   * payload crosses the JS↔native boundary as base64: native base64-DECODES it
   * to bytes and publishes the raw binary (base64 never touches the wire).
   */
  publishBinary(
    topic: string,
    base64Payload: string,
    qos: number
  ): Promise<string>;

  // Event emitter support
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('MqttClient');
