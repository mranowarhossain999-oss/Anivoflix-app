/**
 * true only in the Capacitor (Android/iOS) build — see vite.config.native.ts.
 * In the normal website build this is always false, so web behaviour is unchanged.
 */
export const isNativeApp: boolean = import.meta.env.VITE_NATIVE_APP === "true";
