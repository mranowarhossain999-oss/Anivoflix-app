package com.anivoflix.app;

import android.os.Bundle;
import android.os.Message;
import android.webkit.*;
import com.getcapacitor.*;
import java.io.ByteArrayInputStream;

public class MainActivity extends BridgeActivity {
  // Ad/pop-up hosts to block. Never add your own ad network here.
  private static final String[] BLOCK = {
    "doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com",
    "popads.net", "popcash.net", "propellerads.com", "adsterra.com", "exoclick.com", "exosrv.com",
    "juicyads.com", "trafficjunky.net", "hilltopads.net", "clickadu.com", "admaven.com",
    "ad-maven.com", "mgid.com", "taboola.com", "outbrain.com", "adnxs.com", "bidvertiser.com"
  };

  @Override
  public void onCreate(Bundle state) {
    registerPlugin(AnivoAdsPlugin.class);
    super.onCreate(state);
    WebView web = getBridge().getWebView();
    WebSettings s = web.getSettings();
    String ua = s.getUserAgentString();
    if (ua != null) s.setUserAgentString(ua.replace("; wv", ""));
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setSupportMultipleWindows(true);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

    web.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
      @Override
      public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, Message msg) {
        return false; // pop-ups from embedded players
      }
    });
    web.setWebViewClient(new BridgeWebViewClient(getBridge()) {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        String h = r.getUrl().getHost();
        if (h != null)
          for (String d : BLOCK)
            if (h.equals(d) || h.endsWith("." + d))
              return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
        return super.shouldInterceptRequest(v, r);
      }

      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        // A page or iframe may never take over the app screen.
        if (r.isForMainFrame() && !"anivoflix.com".equals(r.getUrl().getHost())) return true;
        return super.shouldOverrideUrlLoading(v, r);
      }
    });
  }
}
