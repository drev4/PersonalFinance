# Finanzas mobile

iOS and Android app built with Expo SDK 54 and Expo Router. Screens live in `app/`, everything else in `src/`.

## Running it

Start the API first (see the root README), then:

```bash
cp .env.example .env
pnpm ios       # or: pnpm android
pnpm start     # only the bundler, once the app is installed
```

`EXPO_PUBLIC_API_URL` is the address of the API as seen from the device:

| Running on       | URL                                 |
| ---------------- | ----------------------------------- |
| iOS simulator    | `http://localhost:3001`             |
| Android emulator | `http://10.0.2.2:3001`              |
| Physical device  | `http://<IP of your computer>:3001` |

It can also be changed from the settings screen of the app, which takes precedence.

## Dependencies

Install native modules with `npx expo install <package>`, which picks the version that matches the SDK.
