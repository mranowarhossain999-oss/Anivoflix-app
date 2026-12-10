package com.anivoflix.app;

import android.app.Dialog;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.widget.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Shows your ads and links on a screen inside the app, with a close button. */
@CapacitorPlugin(name = "AnivoAds")
public class AnivoAdsPlugin extends Plugin {
  private Dialog open;

  @PluginMethod
  public void open(PluginCall call) {
    String url = call.getString("url", "");
    getActivity().runOnUiThread(() -> show(url));
    call.resolve();
  }

  private void external(String url) {
    try { getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
    catch (Exception ignored) {}
  }

  private void show(String url) {
    if (!url.startsWith("http")) { external(url); return; }
    if (open != null && open.isShowing()) return;
    Dialog d = new Dialog(getActivity(), android.R.style.Theme_Black_NoTitleBar);
    LinearLayout box = new LinearLayout(getActivity());
    box.setOrientation(LinearLayout.VERTICAL);
    box.setFitsSystemWindows(true);
    Button close = new Button(getActivity());
    close.setText("✕ Close");
    WebView w = new WebView(getActivity());
    w.getSettings().setJavaScriptEnabled(true);
    w.getSettings().setDomStorageEnabled(true);
    w.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (r.getUrl().toString().startsWith("http")) return false;
        external(r.getUrl().toString());
        return true;
      }
    });
    w.setDownloadListener((u, a, c, m, l) -> external(u));
    close.setOnClickListener(x -> d.dismiss());
    box.addView(close);
    box.addView(w, new LinearLayout.LayoutParams(-1, 0, 1));
    d.setContentView(box);
    d.setOnDismissListener(x -> w.destroy());
    open = d;
    d.show();
    w.loadUrl(url);
  }
}
