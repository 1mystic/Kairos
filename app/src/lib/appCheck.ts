import type { FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

let started = false;

/**
 * Bot protection: attaches an App Check token (reCAPTCHA v3) to Firestore/Auth requests. OFF unless a site key is given and
 * never with emulators. Must run right after initializeApp, before auth/firestore are used. Never throws: guests must work.
 */
export function initAppCheck(app: FirebaseApp, siteKey: string | undefined, emulators: boolean): boolean {
  if (started) return true;
  if (!siteKey || emulators) return false;
  try {
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: true });
    started = true;
  } catch {
    // App Check is an extra layer: if it fails to start, the app keeps working
  }
  return started;
}

/** True when App Check was requested at build time (used to keep the privacy page truthful). */
export const appCheckEnabled = (): boolean => !!import.meta.env.VITE_RECAPTCHA_SITE_KEY && !(import.meta.env.VITE_USE_EMULATORS === 'true' && !import.meta.env.PROD);
