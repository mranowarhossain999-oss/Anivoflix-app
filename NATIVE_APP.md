# AnivoFlix — Android অ্যাপ (Capacitor)

ওয়েবসাইটের কোড যেমন ছিল তেমনই আছে। অ্যাপ আলাদা বিল্ড (`vite.config.native.ts`) থেকে তৈরি হয়।

## সবচেয়ে সহজ: GitHub দিয়ে APK
1. এই প্রজেক্ট GitHub-এ push করুন (`main` ব্রাঞ্চ)।
2. Actions ট্যাব → **Build Android APK** → Run workflow।
3. শেষ হলে নিচের Artifacts থেকে `AnivoFlix-debug-apk` নামান, ফোনে install করুন।

## কম্পিউটারে
```sh
npm install --legacy-peer-deps
npm run build:native
npx cap add android
npx cap sync android
npx cap open android   # Android Studio থেকে Run / Build APK
```

## অ্যাপে যা আলাদা
- অ্যাডমিন প্যানেল ও sitemap অ্যাপে নেই।
- Popunder/Direct-link বিজ্ঞাপন বন্ধ (এগুলো অ্যাপকেই বিজ্ঞাপনের পেজে নিয়ে যেত)।
- ব্রাউজার ওয়েব-পুশ বন্ধ (WebView-তে ক্র্যাশ করত)।
- হার্ডওয়্যার ব্যাক বাটন, স্ট্যাটাস বার, আইকন ও স্প্ল্যাশ স্ক্রিন যোগ হয়েছে।

## Play Store-এর জন্য বাকি কাজ
- নিজের keystore দিয়ে signed release/AAB বানাতে হবে।
- `src/lib/firebase.ts`-এ `messagingSenderId`, `appId`, `vapidKey` ডামি মান — আসল মান বসান।
- নোটিফিকেশন চাইলে `google-services.json` + `@capacitor/push-notifications` লাগবে।
- AdMob বিজ্ঞাপন চাইলে আলাদা প্লাগিন লাগবে।
