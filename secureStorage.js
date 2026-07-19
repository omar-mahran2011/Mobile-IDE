import * as SecureStore from 'expo-secure-store';

const KEY = 'github_pat';

export async function saveToken(token) {
  await SecureStore.setItemAsync(KEY, token);
}

export async function loadToken() {
  return SecureStore.getItemAsync(KEY);
}

export async function clearToken() {
  await SecureStore.deleteItemAsync(KEY);
}
