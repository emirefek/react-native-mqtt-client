# Using this fork directly (no npm publish, no PR merge)

This fork of `@ecodevstack/react-native-mqtt-client` adds **Last-Will connect
options** and **binary payloads** (`publishBinary` / `onMqttBinaryMessageReceived`),
plus an Expo `exports` fix. It is published as a **GitHub Release on the fork**, so
another app can consume it directly — pinned to a tag — without waiting for any
upstream PR to merge.

Fork: <https://github.com/emirefek/react-native-mqtt-client>

## ✅ Recommended: install the release tarball (prebuilt)

Each release attaches a **prebuilt** tarball (`lib/` already compiled), so the
install needs no build step, no `yarn`, and no pnpm build-script allowlist.

```bash
pnpm add https://github.com/emirefek/react-native-mqtt-client/releases/download/v0.3.3-lwt.3/ecodevstack-react-native-mqtt-client-0.3.3-lwt.3.tgz
```

- Pin by tag (`v0.3.3-lwt.3`) for reproducibility; bump the URL for each new release.
- The package name stays `@ecodevstack/react-native-mqtt-client`, so imports are unchanged.
- Works with pnpm `node-linker=hoisted`. Verified end-to-end.

### Expo (dev build, New Architecture)

```jsonc
// app.json
{ "expo": { "plugins": ["@ecodevstack/react-native-mqtt-client"] } }
```

```bash
npx expo prebuild --clean
pnpm expo run:android   # and/or run:ios
```

## Alternatives

- **Vendored tarball file.** Download the release `.tgz` into your app repo (e.g.
  `vendor/`) and `pnpm add ./vendor/ecodevstack-react-native-mqtt-client-0.3.3-lwt.3.tgz`.
  Fully offline and reproducible.

- **Raw git install is NOT recommended for this repo.**
  `pnpm add github:emirefek/react-native-mqtt-client#v0.3.3-lwt.3` fails because
  (1) pnpm v10 blocks git-dependency build scripts unless the package is added to
  `onlyBuiltDependencies`, **and** (2) the repo declares `packageManager: yarn@4`,
  so pnpm invokes `yarn install` to build `lib/` and errors when `yarn` isn't on
  PATH. The prebuilt release tarball sidesteps both.

## Cutting a new fork release (maintainer)

```bash
corepack yarn prepare                      # build lib/ + the Expo plugin
npm pack --ignore-scripts                  # -> ecodevstack-...-lwt.N.tgz
git tag -a v0.3.3-lwt.N -m "<summary>" && git push fork v0.3.3-lwt.N
gh release create v0.3.3-lwt.N ecodevstack-react-native-mqtt-client-0.3.3-lwt.N.tgz \
  --repo emirefek/react-native-mqtt-client --title "v0.3.3-lwt.N" --notes "<notes>"
```

Then bump the install URL in the consuming app and re-run `expo prebuild --clean`.
