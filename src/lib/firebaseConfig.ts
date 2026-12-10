// Copy these from Firebase Console > Project settings > General > Your apps (Web).
export const firebaseConfig = {
  apiKey: "AIzaSyDc1rooAJUFTESaK5skv2xpzsr1t-riyRY",
  authDomain: "anivoflix.firebaseapp.com",
  projectId: "anivoflix",
  storageBucket: "anivoflix.firebasestorage.app",
  messagingSenderId: "647958233698",
  appId: "1:647958233698:web:881a504f707d14c30f873b",
};

// Project settings > Cloud Messaging > Web Push certificates > Key pair (public key).
export const VAPID_KEY = "BAFR-C5dG6UVWdmOGwAhzS4phDj09r3jKvr1hkR19ImGmfFsc-2xCKhxRAzc5CrNbe6kKWokGbNXegjfTaUHlGU";

export const isPushConfigured = ![
  firebaseConfig.messagingSenderId,
  firebaseConfig.appId,
  VAPID_KEY,
].some((v) => v.startsWith("PASTE"));

// The only Google account allowed into the admin panel.
// Must be the same email that is written in firestore.rules.
export const ADMIN_EMAIL = "mranowarhossain999@gmail.com";
