import { renameSync, existsSync } from "node:fs";

// Capacitor expects <webDir>/index.html
if (existsSync("dist-native/native.html")) {
  renameSync("dist-native/native.html", "dist-native/index.html");
  console.log("dist-native/native.html -> dist-native/index.html");
} else if (!existsSync("dist-native/index.html")) {
  console.error("Native build output not found in dist-native/");
  process.exit(1);
}
