# Local Testing Guide

Use `@ecodevstack/react-native-mqtt-client` locally (without publishing to npm).
Two options: a **tarball** (recommended for Expo apps using pnpm) or **yalc**.

---

## Option A — tarball (recommended for Expo + pnpm)

This is the simplest way to drop the package into another Expo app.

### 1. Build the tarball (in this repo)

```bash
corepack yarn install        # first time only
corepack yarn prepare        # builds lib/ + the Expo config plugin
npm pack --ignore-scripts     # -> ecodevstack-react-native-mqtt-client-<version>.tgz
```

A prebuilt tarball already lives at the repo root:
`ecodevstack-react-native-mqtt-client-0.3.3-lwt.2.tgz`.

### 2. Install it in your Expo app

```bash
cd /path/to/your-expo-app
pnpm add /abs/path/to/ecodevstack-react-native-mqtt-client-0.3.3-lwt.2.tgz
```

> Works with `node-linker=hoisted`. The package name is unchanged,
> so imports stay `@ecodevstack/react-native-mqtt-client`.

### 3. Register the config plugin (Expo)

In `app.json` / `app.config.js`:

```json
{ "expo": { "plugins": ["@ecodevstack/react-native-mqtt-client"] } }
```

The plugin adds Android `INTERNET` / `ACCESS_NETWORK_STATE` / `WAKE_LOCK` and the
iOS ATS exception needed for plaintext `tcp://` brokers on `:1883`.

### 4. Prebuild + run (dev build — New Architecture)

```bash
npx expo prebuild --clean
pnpm expo run:android     # and / or
pnpm expo run:ios
```

### Updating the package

After changing the library, re-run step 1, then in the app bump to the new tarball
(the `-lwt.N` suffix changes), e.g. `pnpm add /abs/path/...-lwt.3.tgz`, and
`npx expo prebuild --clean` again.

---

## Option B — yalc (live updates while developing)

Requires [yalc](https://github.com/wclr/yalc):

```bash
npm install -g yalc
```

## 1. Publish Locally

From the library root directory:

```bash
cd /path/to/react-native-mqtt-client
yalc publish
```

This runs the `prepare` script (builds JS + plugin) and stores the package in your local yalc store (`~/.yalc`).

## 2. Install in Your Project

In your React Native / Expo app:

```bash
cd /path/to/your-app
yalc add @ecodevstack/react-native-mqtt-client
```

Then install dependencies and rebuild:

```bash
# Install deps
yarn install  # or npm install

# For Expo projects
npx expo prebuild --clean
npx expo run:ios
# or
npx expo run:android

# For bare React Native projects
cd ios && pod install && cd ..
npx react-native run-ios
```

## 3. Push Updates

When you make changes to the library and want to test again:

```bash
# In the library directory
cd /path/to/react-native-mqtt-client
yalc publish --push
```

The `--push` flag automatically updates all projects that have added this package. Then rebuild your app:

```bash
# In your app directory
npx expo prebuild --clean && npx expo run:ios
```

## 4. Remove After Testing

When you're done testing, clean up in your app project:

```bash
cd /path/to/your-app
yalc remove @ecodevstack/react-native-mqtt-client
yarn install  # or npm install (restores original state)
```

To remove all yalc packages at once:

```bash
yalc remove --all
```

## Notes

- `yalc publish` respects the `"files"` field in `package.json`, so the local package mirrors what npm would contain.
- Yalc modifies your app's `package.json` temporarily — don't commit the yalc changes (`yalc.lock`, `.yalc/`). Add them to `.gitignore`:

```gitignore
.yalc/
yalc.lock
```
