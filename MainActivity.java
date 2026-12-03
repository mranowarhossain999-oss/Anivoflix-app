package com.anivoflix.app;

import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    WebView webView = getBridge().getWebView();
    WebSettings s = webView.getSettings();

    // Many video hosts refuse or blank out when the user agent says "wv" (WebView).
    String ua = s.getUserAgentString();
    if (ua != null) s.setUserAgentString(ua.replace("; wv", ""));

    // Embedded players often need to start playback and keep cookies by themselves.
    s.setMediaPlaybackRequiresUserGesture(false);
    CookieManager cm = CookieManager.getInstance();
    cm.setAcceptCookie(true);
    cm.setAcceptThirdPartyCookies(webView, true);
  }
}
