import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const expoHost = Constants.expoConfig?.hostUri?.split(':')[0];
const configuredApi = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiBaseUrl;
const developmentApi = typeof __DEV__ !== 'undefined' && __DEV__ ? `http://${expoHost || '127.0.0.1'}:3333/api` : '';
const API_BASE = (configuredApi || developmentApi).replace(/\/$/, '');
const TOKEN_KEY = 'taskly_session_token';
export async function getLocalSetting(key) { const k=`taskly_setting_${key}`; return Platform.OS==='web'?globalThis.localStorage?.getItem(k):SecureStore.getItemAsync(k); }
export async function setLocalSetting(key,value) { const k=`taskly_setting_${key}`; if(Platform.OS==='web')globalThis.localStorage?.setItem(k,value);else await SecureStore.setItemAsync(k,value); }

export async function getToken() {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(TOKEN_KEY) || null;
  return SecureStore.getItemAsync(TOKEN_KEY);
}
export async function saveToken(token) {
  if (Platform.OS === 'web') { globalThis.localStorage?.setItem(TOKEN_KEY, token); return; }
  await SecureStore.setItemAsync(TOKEN_KEY, token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}
export async function clearToken() {
  if (Platform.OS === 'web') { globalThis.localStorage?.removeItem(TOKEN_KEY); return; }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
export async function api(path, { method = 'GET', body, token, ...options } = {}) {
  if (!API_BASE) throw new Error('Taskly is not connected to its hosted backend. Add EXPO_PUBLIC_API_URL and rebuild the app.');
  const sessionToken = token ?? await getToken();
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...options,
    });
  } catch {
    throw new Error(`Could not reach Taskly API at ${API_BASE}. Start the app with npm start so the API is running.`);
  }
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch {}
  if (!response.ok) {
    const message = data.error || (method === 'DELETE' && response.status === 404
      ? 'The task deletion route is not loaded. Restart Taskly with npm start, then try again.'
      : `Taskly server returned HTTP ${response.status}. Please try again.`);
    throw new Error(message);
  }
  return data;
}
export const apiUrl = API_BASE;
