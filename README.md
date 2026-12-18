# Taskly

Taskly is an Expo marketplace for local jobs in Matinkylä. The app talks to a Node API backed by SQLite.

## Local development

Use Node.js 24.22.1 (see `.node-version`) and run:

```bash
npm install
npm start
```

This starts the API on port `3333` and Expo. The Expo app discovers the development host automatically. Set `EXPO_PUBLIC_API_URL` only when overriding that address.

## Hosted API

`render.yaml` defines a Render web service in Frankfurt with a persistent disk at `/var/data`, a health check, and the production API command. The API reads `DATABASE_PATH`; the persistent disk is required because the service filesystem is otherwise temporary. The SQLite configuration is for one service instance; do not scale it horizontally.

To deploy:

1. Put this project in a Git repository and connect that repository to Render.
2. Create the service from `render.yaml`. The Render plan must support a persistent disk.
3. Note the service's HTTPS URL, such as `https://taskly-api.onrender.com`.
4. If you also host the web app, set `CORS_ORIGINS` to its exact HTTPS origin(s), comma-separated.
5. Link an Expo account with `npx eas-cli login` and `npx eas-cli init`, then configure the EAS environment variables below.

This workspace currently has no Git remote, so the Render service has not been created or deployed. The local database currently contains one user and two tasks; copy it to the hosted volume only if those records should be retained.

## Standalone mobile builds

`app.config.js` adds the Maps and Notifications config plugins. EAS builds stop with a clear error if required values are missing. Configure these EAS variables in the `development`, `preview`, and `production` environments:

- `EXPO_PUBLIC_API_URL`: hosted API URL ending in `/api`, for example `https://taskly-api.onrender.com/api`. Preview and production require HTTPS; development can use the local API.
- `GOOGLE_MAPS_ANDROID_API_KEY`: Google Maps Android key. Restrict it to package `fi.taskly.matinkyla` and the release signing certificate SHA-1.
- `EAS_PROJECT_ID`: UUID for the linked Expo project.

Then use `npx eas-cli build --profile production --platform android` or `--platform ios`. Android Maps configuration is embedded at build time, so install a new standalone binary after changing its key. Push notifications require a development/production build (not Expo Go) and platform credentials: FCM v1 for Android and APNs for iOS. The app registers device tokens with the backend; the backend sends job and booking updates through Expo Push Service and checks delivery receipts.

For Android, `npm run android:apk` creates an installable internal-test APK and `npm run android:store` creates a Play Store AAB. Before the first release build, run `npx eas-cli credentials --platform android` to create/check the signing keystore and retrieve its SHA-1 fingerprint. In Google Cloud, enable billing and Maps SDK for Android, create a key, restrict it to Android apps with package `fi.taskly.matinkyla` plus that signing SHA-1, and restrict API use to Maps SDK for Android. Configure the FCM v1 service-account credential for the linked EAS project to deliver Android push notifications. The app includes the Taskly launcher and notification icons; the Maps key is embedded at build time, so install a new standalone binary after changing it.

## Current features

- Customer and worker registration, login, and profiles.
- Passwords hashed with Node `scrypt`; random session tokens are stored as SHA-256 hashes and expire after 30 days.
- Job creation with Matinkylä GPS validation, category, price, schedule, and estimated duration.
- Worker availability/radius, accept/reject, booking status and cancellation.
- In-app notifications and two-way post-completion ratings.
- Push-token registration and Expo push delivery for task and booking updates.

## Environment files

Copy `.env.example` only as a reference. Keep real API keys out of source control. Configure release values in EAS and server values in the hosting provider's environment settings.
