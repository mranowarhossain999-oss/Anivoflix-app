// Browser side of web push.
import { getApp } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { toast } from "sonner";
import { auth } from "./firebase";
import { firebaseConfig, VAPID_KEY, isPushConfigured } from "./firebaseConfig";

export async function canUsePush(): Promise<boolean> {
  if (!isPushConfigured || typeof window === "undefined") return false;
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return false;
  return isSupported().catch(() => false);
}

async function registerWorker() {
  const params = new URLSearchParams(firebaseConfig);
  const reg = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params}`, {
    scope: "/firebase-cloud-messaging-push-scope",
  });
  const worker = reg.installing ?? reg.waiting;
  if (!reg.active && worker) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("service worker timeout")), 10_000);
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
  }
  return reg;
}

/** Call only after permission is granted. Saves this device to the "new content" topic. */
export async function subscribeToPush(): Promise<void> {
  const serviceWorkerRegistration = await registerWorker();
  const token = await getToken(getMessaging(getApp()), { vapidKey: VAPID_KEY, serviceWorkerRegistration });
  if (!token) throw new Error("no push token");
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error(`subscribe failed (${res.status})`);
}

/** Shows an in-page toast when a message arrives while the site is open. */
export function listenForPush(): () => void {
  return onMessage(getMessaging(getApp()), ({ data }) => {
    if (!data?.title) return;
    toast(data.title, {
      description: data.body,
      action: { label: "দেখুন", onClick: () => window.location.assign(data.link || "/") },
    });
  });
}

/** Admin only: sends one notification to every subscriber. */
export async function sendContentNotification(content: {
  title: string;
  body: string;
  image: string;
  link: string;
}): Promise<void> {
  const idToken = await auth?.currentUser?.getIdToken();
  if (!idToken) throw new Error("not signed in");
  const res = await fetch("/api/push/notify", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${idToken}` },
    body: JSON.stringify(content),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
}
