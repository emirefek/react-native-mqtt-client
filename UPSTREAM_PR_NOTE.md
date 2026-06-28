# Upstream PR note — add Last-Will (LWT) + connection options to `connect`

> **Status: DO NOT OPEN YET.** This documents the PR we *would* raise against
> [`cmcWebCode40/react-native-mqtt-client`](https://github.com/cmcWebCode40/react-native-mqtt-client)
> once the change has been validated in a downstream app. It is recorded here so
> the eventual PR can be assembled quickly.

## Title

`feat(connect): support Last-Will, clientId, keepAlive and cleanSession options`

## Summary

`connect` currently exposes only `connect(brokerUrl, username, password)`. Both
native libraries the wrapper sits on top of (Eclipse **Paho** on Android,
**MQTT-Client-Framework** on iOS) already support Last-Will-and-Testament and the
related session knobs; they were simply not surfaced through the TurboModule.

This change adds an **optional** fourth `options` argument:

```ts
connect(brokerUrl: string, username: string, password: string, options?: {
  clientId?: string;
  keepAlive?: number;        // seconds; the will fires after ~1.5× this of silence
  cleanSession?: boolean;
  will?: { topic: string; payload: string; qos?: 0 | 1 | 2; retain?: boolean };
}): Promise<string>
```

It is fully **backward compatible**: existing 3-argument calls behave exactly as
before (the JS wrapper defaults `options` to `{}`, and every field falls back to
the prior default — random `clientId`, `keepAlive` 60s, `cleanSession` true, no
will).

## Why

Last-Will lets a broker detect an ungraceful client disconnect (app killed,
network lost, crash) and publish a message on the client's behalf — the standard
way to flag a device offline in near real time. It is a core MQTT 3.1.1 feature
and the most-requested missing capability for this library.

## Changes

| File | Change |
| --- | --- |
| `src/NativeMqttClient.ts` | Add `options` param to the Codegen `connect` spec, typed `CodegenTypes.UnsafeObject` |
| `src/index.tsx` | Add `ConnectOptions` / `MqttWill` public types; `connect` accepts `options?` and forwards `options ?? {}` |
| `android/src/main/java/com/mqttclient/MqttClientModule.kt` | Read `ReadableMap` options; apply `clientId`, `keepAliveInterval`, `isCleanSession`, and `setWill(topic, payload, qos, retained)` |
| `ios/MqttClient.mm` | Read `NSDictionary` options; set `clientId`, `keepAliveInterval`, `cleanSessionFlag`, and `willFlag`/`willTopic`/`willMsg`/`willQoS`/`willRetainFlag` |
| `README.md` | Document the new options and Last-Will behaviour |
| `example/src/App.tsx` | Keep-alive + Will inputs, and an opt-in auto-connect LWT test harness |
| `package.json` | Add `"./app.plugin.js"` to `exports` so Expo can resolve the config plugin under strict `exports` enforcement (otherwise `expo prebuild` silently skips the plugin) |

### Binary payloads (follow-up addendum)

Codegen has no `ArrayBuffer` param support, so raw bytes cross the JS↔native
boundary as **base64** (decoded/encoded natively; the MQTT wire stays binary):

| File | Change |
| --- | --- |
| `src/NativeMqttClient.ts` / `src/index.tsx` | Add `publishBinary(topic, base64Payload, qos)` and the `onMqttBinaryMessageReceived` event (`{ topic, base64 }`) + `MqttBinaryMessage` type |
| `MqttClientModule.kt` | `publishBinary` → `Base64.decode(NO_WRAP)` → `MqttMessage`; `messageArrived` also emits `onMqttBinaryMessageReceived` with `Base64.encodeToString(payload, NO_WRAP)` |
| `MqttClient.mm` | `publishBinary` → `initWithBase64EncodedString` → `publishData`; `newMessage` also emits the binary event with `base64EncodedStringWithOptions`; event added to `supportedEvents` |
| `README.md`, `example/src/App.tsx` | Docs + an opt-in binary round-trip harness |

Existing string `publish` / `onMqttMessageReceived` are untouched; the binary
event fires alongside the string one for every message.

## Design note (the one non-obvious decision)

The Codegen spec types `options` as `CodegenTypes.UnsafeObject` rather than an
explicit object struct. Codegen maps `UnsafeObject` to a raw `ReadableMap`
(Android) / `NSDictionary` (iOS), so the native side parses a plain map and we
avoid generating — and depending on the exact accessor names of — a C++ struct
on iOS. The rich, fully-typed surface (`ConnectOptions`, `MqttWill`) lives in
`src/index.tsx`, so app developers still get autocomplete and type-checking.

Under React Native's strict type API the spec imports the type as
`import { type CodegenTypes } from 'react-native'` and references
`CodegenTypes.UnsafeObject` (the deep `Libraries/Types/CodegenTypes` path is not
resolvable there). Codegen's TS parser reads the qualified name's right-hand side
(`UnsafeObject`), so the mapping still applies.

## Validation

- `yarn typecheck` and `yarn prepare` (bob build) pass.
- **Android** (arm64-v8a emulator, New Architecture): connecting with `keepAlive: 5`
  and a will, then **force-stopping** the app, makes the broker publish the will
  to the configured topic — verified with a separate subscriber. Broker logged the
  session as `(p4, c1, k5)`, confirming MQTT 3.1.1 and that the `keepAlive` option
  reached native. Reproduced on both RN 0.83 and RN 0.85.3.
- **iOS** (iPhone 17 simulator, New Architecture, RN 0.85.3): same result —
  `xcrun simctl terminate` fired the will in ~1s; broker logged `(p4, c1, k5)`.
- The library code is identical across RN 0.83 and 0.85.3 — no version-specific
  changes were needed.
- **Binary payloads** (both platforms, RN 0.85.3): `publishBinary` of a blob
  containing `0x00 0x01 0x02 0x7F 0x80 0xFF 0xAA 0x55` arrives byte-exact at a raw
  `mosquitto_sub -F %x`; and a raw client publishing the same blob is delivered
  via `onMqttBinaryMessageReceived`, base64-decoded and re-published byte-exact
  (round-trip echo). Verified `0x00` and high bytes survive intact.
- Jest unit tests cover the JS wrapper forwarding (connect options + publishBinary).

> Note for the example app: validating iOS on Xcode 26.5 required bumping the
> **example** to RN 0.85.3, because RN 0.83's bundled `fmt 11.0.2` pod doesn't
> compile under that Clang. RN 0.85 ships prebuilt React dependencies, so it
> builds cleanly. This is purely an example/test-app concern — the library is
> unaffected.

## Checklist before opening upstream

- [ ] Validate inside the downstream app against the target broker.
- [x] Smoke-test iOS on a simulator. (iPhone 17, RN 0.85.3 — will fires.)
- [ ] Decide whether to also bump the example to RN 0.85.3 in the PR, or keep it on
      the upstream baseline and document the Xcode/fmt caveat.
- [ ] Set the example's `AUTO_LWT_TEST` back to `false` (left `true` only for the demo).
- [ ] Squash to a single `feat` commit referencing this note.
