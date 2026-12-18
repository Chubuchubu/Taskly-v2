import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const base = require('./app.json').expo;

export default ({ config }) => {
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  const easProjectId = process.env.EAS_PROJECT_ID?.trim() || base.extra?.eas?.projectId;
  const buildProfile = process.env.EAS_BUILD_PROFILE;
  const easBuild = Boolean(buildProfile);
  const releaseBuild = Boolean(buildProfile && buildProfile !== 'development');

  if (releaseBuild && !apiBaseUrl) throw new Error('Preview and production builds require EXPO_PUBLIC_API_URL.');
  if (releaseBuild && !apiBaseUrl.startsWith('https://')) throw new Error('Preview and production builds require an HTTPS EXPO_PUBLIC_API_URL.');
  if (easBuild && !mapsKey) throw new Error('EAS builds require GOOGLE_MAPS_ANDROID_API_KEY for Android Maps.');
  if (easBuild && !easProjectId) throw new Error('EAS builds require EAS_PROJECT_ID for push notifications.');

  const plugins = (base.plugins || []).filter(plugin => !Array.isArray(plugin) || plugin[0] !== 'react-native-maps');
  plugins.push(['expo-notifications', { icon: './assets/taskly-notification.png', color: '#285b48', defaultChannel: 'task-updates' }]);
  if (mapsKey) plugins.push(['react-native-maps', { androidGoogleMapsApiKey: mapsKey }]);

  return {
    ...config,
    ...base,
    ios: { ...base.ios, bundleIdentifier: 'fi.taskly.matinkyla' },
    android: { ...base.android, package: 'fi.taskly.matinkyla' },
    plugins,
    extra: {
      ...base.extra,
      ...(apiBaseUrl ? { apiBaseUrl } : {}),
      eas: { ...base.extra?.eas, ...(easProjectId ? { projectId: easProjectId } : {}) },
    },
  };
};
