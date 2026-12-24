/**
 * @file notifications.ts
 * @description Notifications in the caregiver's browser.  Once turned on, the
 * server can reach this browser even when Sahay+ isn't open (public/sw.js).
 */

import { authFetch } from "./auth-fetch";

/** needs_install: iPhones and iPads only allow it for a site on the home screen. */
export type PushState = "on" | "off" | "blocked" | "unsupported" | "needs_install" | "not_configured";

const supported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function serverKey(): Promise<string | null> {
  const res = await fetch("/api/push");
  if (!res.ok) throw new Error("Could not reach Sahay+. Try again.");
  return (await res.json()).key ?? null;
}

async function save(subscription: PushSubscription) {
  const res = await authFetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "web", subscription: subscription.toJSON() }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Could not turn on notifications.");
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return /iPhone|iPad/.test(navigator.userAgent) ? "needs_install" : "unsupported";
  if (!(await serverKey())) return "not_configured";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await currentSubscription()) ? "on" : "off";
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Asks for permission and registers this browser. Call it from a click. */
export async function turnOnPush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  const key = await serverKey();
  if (!key) return "not_configured";
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(key),
    }));
  await save(subscription);
  return "on";
}

/** Stops notifications in this browser. */
export async function turnOffPush(): Promise<void> {
  if (!supported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await authFetch("/api/push", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: subscription.endpoint }),
  });
}

/**
 * Shows a notification that arrived while a tab is open.  It has the same tag
 * as the pushed one, so the two never appear twice.
 */
export async function showNotification(n: { id: string; type: string; title: string; body: string }) {
  if (!supported() || Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  await registration?.showNotification(n.title, {
    body: n.body,
    tag: n.id,
    data: { url: n.type === "message" ? "/caregiver/messages" : "/dashboard" },
  });
}
