import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { APP_VERSION } from './config';
import type { DeviceInfo } from './contract';

const KEY = 'netlink.installationId';

let installationId: string | null = null;

/**
 * Stable for the life of the install. Identifies the entry in Profile → My
 * Devices, and lets the server drop the right session on "sign out this
 * device". Not in SecureStore on purpose — it is not a secret, and it should
 * survive a keystore reset so the device list does not fill with ghosts.
 */
export async function getInstallationId(): Promise<string> {
  if (installationId) return installationId;
  const existing = await AsyncStorage.getItem(KEY);
  if (existing) {
    installationId = existing;
    return existing;
  }
  const fresh = `inst_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  await AsyncStorage.setItem(KEY, fresh);
  installationId = fresh;
  return fresh;
}

/** Sent with every sign-in and OTP verification. */
export async function describeDevice(pushToken?: string): Promise<DeviceInfo> {
  return {
    installationId: await getInstallationId(),
    name: Constants.deviceName ?? `${Platform.OS} device`,
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
    osVersion: String(Platform.Version),
    appVersion: APP_VERSION,
    pushToken,
  };
}
