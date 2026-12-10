import { initializeApp, getApps } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, type User } from "firebase/auth";
import { firebaseConfig, ADMIN_EMAIL } from "./firebaseConfig";

export { ADMIN_EMAIL };

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const db = getFirestore(app);
// Auth only exists in the browser (the server render has no signed-in user).
export const auth = typeof window !== "undefined" ? getAuth(app) : null;

export const isAdminUser = (user: User | null | undefined): boolean =>
  Boolean(user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase());
