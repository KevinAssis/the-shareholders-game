package br.malhaderendas.companion;

import android.content.Context;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.Map;

final class GamePage {
    final WebView view;
    final String server;
    final GameWebUpdate updates;
    private final Uri root;

    GamePage(Context context, String server, Object controls) {
        this.server = server;
        root = Uri.parse(server + "/_android/");
        String assetPrefix = root.getEncodedPath();
        String apiPrefix = Uri.parse(server).getEncodedPath() + "/api/";
        String websocket = server.replaceFirst("^http", "ws");
        Map<String, String> headers = new java.util.HashMap<>();
        headers.put("Content-Security-Policy",
            "default-src 'none'; script-src " + root + "; style-src " + root + " 'unsafe-inline'; "
                + "img-src " + root + " " + server + "/api/jogadores/ data: blob:; font-src " + root + "; worker-src " + root + "; "
                + "connect-src blob: " + server + "/api/ " + websocket + "/api/; form-action 'none'; base-uri 'none'");
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", "no-store");

        view = new WebView(context);
        updates = new GameWebUpdate(context, server, view::reload, this::apkChecked);
        view.setWebChromeClient(new WebChromeClient());
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
                return !request.isForMainFrame() || !sameOrigin(request.getUrl())
                    || !assetPrefix.equals(request.getUrl().getEncodedPath());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest request) {
                Uri url = request.getUrl();
                String path = url.getEncodedPath();
                if (sameOrigin(url) && path != null) {
                    // A WebView serve a interface instalada. A API continua na origem do servidor.
                    if (path.startsWith(assetPrefix)) {
                        String asset = path.substring(assetPrefix.length());
                        if (asset.isEmpty()) asset = "index.html";
                        if ((!request.isForMainFrame() || asset.equals("index.html")) &&
                            asset.matches("[a-zA-Z0-9_./-]+") && !asset.contains("..") && !asset.toUpperCase(Locale.ROOT).startsWith("META-INF/")) {
                            String extension = asset.substring(asset.lastIndexOf('.') + 1);
                            String mime = "js".equals(extension) ? "application/javascript"
                                : MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
                            if (mime != null) {
                                try {
                                    return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers,
                                        updates.open(asset));
                                } catch (IOException ignored) { }
                            }
                        }
                    }
                    if (!request.isForMainFrame() && path.startsWith(apiPrefix)) return null;
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    headers, new ByteArrayInputStream(new byte[0]));
            }
        });
        view.addJavascriptInterface(controls, "BancoAndroid");
    }

    private boolean sameOrigin(Uri url) {
        return root.getScheme().equals(url.getScheme()) && root.getEncodedAuthority().equals(url.getEncodedAuthority());
    }

    void apkChecked() {
        view.evaluateJavascript("window.dispatchEvent(new Event('android-apk-update'))", null);
    }

    void show(String game, String spectator) {
        Uri.Builder url = root.buildUpon();
        if (game != null) url.appendQueryParameter("jogo", game);
        if (spectator != null) url.appendQueryParameter("assistir", spectator);
        view.loadUrl(url.build().toString());
    }
}
