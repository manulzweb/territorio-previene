/**
 * Browser side of Web Push. Nothing here asks for permission by itself: `subscribeThisDevice` is only called from a
 * click handler, because browsers (and people) distrust pages that ask for notifications on load.
 */

export type PushSupport = 'ready' | 'needs-install' | 'unsupported';

const hasPushApis = () =>
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  typeof window !== 'undefined' &&
  'PushManager' in window &&
  'Notification' in window;

export const isIos = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** True when PrevIA was opened from the home screen icon (the only place iOS allows Web Push). */
export const isInstalledApp = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

/**
 * Can this browser receive push? iPhone and iPad (iOS 16.4+) only expose the push APIs to an installed home screen
 * app, so on iOS without the install the answer is `needs-install`, not `unsupported`.
 */
export function pushSupport(): PushSupport {
  if (hasPushApis()) return 'ready';
  return isIos() && !isInstalledApp() ? 'needs-install' : 'unsupported';
}

export const notificationPermission = (): NotificationPermission | 'unsupported' =>
  typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;

export function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = value + '='.repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.register('/sw.js');
}

export class PushPermissionDenied extends Error {
  constructor() {
    super('Notification permission denied');
    this.name = 'PushPermissionDenied';
  }
}

/** Asks the browser for permission (must run inside a click) and subscribes this device with the server's VAPID key. */
export async function subscribeThisDevice(publicKey: string): Promise<PushSubscriptionJSON> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new PushPermissionDenied();
  const registration = (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  return subscription.toJSON();
}

/** Removes this browser's push subscription and returns its endpoint so the server can forget it too. */
export async function unsubscribeThisDevice(): Promise<string | null> {
  if (!hasPushApis()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  return endpoint;
}

export async function hasDeviceSubscription(): Promise<boolean> {
  if (!hasPushApis()) return false;
  const registration = await navigator.serviceWorker.getRegistration();
  return Boolean(await registration?.pushManager.getSubscription());
}
