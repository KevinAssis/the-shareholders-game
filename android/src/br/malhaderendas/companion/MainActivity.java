package br.malhaderendas.companion;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    static final String OPEN_NOTIFICATIONS = "br.malhaderendas.companion.OPEN_NOTIFICATIONS";
    private FrameLayout content;
    private LinearLayout layout;
    private LocalPage options;
    private GamePage game;
    private WebView visible;
    private boolean resumed;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        content = new FrameLayout(this);
        layout.addView(content, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        if (Build.VERSION.SDK_INT >= 35) {
            layout.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        setContentView(layout);
        AppUpdatesJob.schedule(this);
        openIntent(getIntent(), saved);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openIntent(intent, null);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (game != null && game.view.getUrl() != null) {
            Uri url = Uri.parse(game.view.getUrl());
            state.putString("game", url.getQueryParameter("jogo"));
            state.putString("spectator", url.getQueryParameter("assistir"));
        }
        state.putBoolean("options", options != null && visible == options.view);
    }

    private JSONObject settings() throws Exception {
        return new JSONObject(Vault.read(this));
    }

    private String server() throws Exception {
        return approvedServer(this);
    }

    static String approvedServer(android.content.Context context) throws Exception {
        JSONObject config = new JSONObject(Vault.read(context));
        String server = LocalPage.origin(config.optString("server"));
        if (!LocalPage.canConnect(server, config)) throw new IllegalStateException("Confirme o servidor HTTP.");
        return server;
    }

    private void openIntent(Intent intent, Bundle saved) {
        if (OPEN_NOTIFICATIONS.equals(intent.getAction())) {
            showOptions();
            setIntent(new Intent(this, MainActivity.class));
            return;
        }
        try {
            String server = server();
            Uri target = intent.getData();
            String id = saved == null ? null : saved.getString("game");
            String spectator = saved == null ? null : saved.getString("spectator");
            boolean fromNotification = target != null && target.isHierarchical()
                && server.equals(target.buildUpon().clearQuery().fragment(null).build().toString());
            if (fromNotification) id = target.getQueryParameter("jogo");
            showGame(server, gameId(id), gameId(spectator), fromNotification);
            if (target != null) setIntent(new Intent(this, MainActivity.class));
            if (saved != null && saved.getBoolean("options")) showOptions();
        } catch (Exception error) {
            showOptions();
        }
    }

    private static String gameId(String value) {
        return value != null && value.matches("[1-9][0-9]{0,15}") ? value : null;
    }

    private void showGame(String server, String id, String spectator, boolean navigate) {
        if (game != null && !game.server.equals(server)) {
            destroyGame();
        }
        if (game == null) {
            game = new GamePage(this, server, new GameControls(server));
            layout.addView(game.updates.bar, 0);
            game.show(id, spectator);
        } else if (navigate) {
            game.show(id, spectator);
        }
        reveal(game.view);
    }

    private void showOptions() {
        if (options == null) options = new LocalPage(this, new Controls(), false);
        reveal(options.view);
        options.show("ui.html");
    }

    private void reveal(WebView view) {
        if (visible == view) return;
        if (game != null) game.updates.visible(view == game.view);
        if (visible != null) {
            visible.onPause();
            visible.setVisibility(View.GONE);
        }
        if (view.getParent() == null) {
            content.addView(view, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        visible = view;
        view.setVisibility(View.VISIBLE);
        view.onResume();
    }

    private void destroyGame() {
        if (game == null) return;
        game.updates.close();
        layout.removeView(game.updates.bar);
        destroy(game.view);
        game = null;
    }

    private void destroy(WebView view) {
        if (visible == view) visible = null;
        content.removeView(view);
        view.destroy();
    }

    @Override protected void onPause() {
        if (visible != null) visible.onPause();
        if (game != null) game.updates.visible(false);
        resumed = false;
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        // Deixe a WebView visível entrar na fila antes de iniciar a do monitor.
        content.post(() -> {
            if (!resumed) return;
            MonitorSchedule.reconcile(this, false);
            requestMonitorNotifications();
            DailyJob.schedule(this, false);
        });
        if (game != null) game.updates.visible(visible == game.view);
        if (visible != null) visible.onResume();
    }

    @Override public void onBackPressed() {
        if (options != null && visible == options.view && returnToGame()) return;
        if (game != null && visible == game.view && game.view.canGoBack()) {
            game.view.goBack();
        } else {
            moveTaskToBack(true);
        }
    }

    private boolean returnToGame() {
        try {
            showGame(server(), null, null, false);
            return true;
        } catch (Exception error) {
            return false;
        }
    }

    private void settingsChanged() {
        runOnUiThread(() -> {
            MonitorSchedule.reconcile(this, true);
            requestMonitorNotifications();
            DailyJob.schedule(this, false);
        });
    }

    private void requestMonitorNotifications() {
        if (!resumed || !MonitorSchedule.accountAvailable) return;
        android.content.SharedPreferences prefs = getSharedPreferences("monitor", MODE_PRIVATE);
        if (Build.VERSION.SDK_INT >= 33 && MonitorSchedule.enabled(this)
            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            && !prefs.getBoolean("askedNotifications", false)) {
            prefs.edit().putBoolean("askedNotifications", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
        }
    }

    private final class GameControls {
        private final String server;
        GameControls(String server) { this.server = server; }

        @JavascriptInterface public String server() { return server; }
        @JavascriptInterface public String accountToken() {
            synchronized (MainActivity.this) {
                try {
                    if (!LocalPage.canConnect(server, settings())) return "";
                    return Vault.accountToken(MainActivity.this, server);
                } catch (Exception error) {
                    return null;
                }
            }
        }

        @JavascriptInterface public boolean saveAccountToken(String token) {
            synchronized (MainActivity.this) {
                try {
                    if (!LocalPage.canConnect(server, settings())) return false;
                    if (token == null || (!token.isEmpty() && !token.matches("[a-f0-9-]{36}\\.[a-f0-9]{64}"))) return false;
                    String previous = Vault.accountToken(MainActivity.this, server);
                    if (previous.equals(token)) return true;
                    JSONObject account = token.isEmpty() ? new JSONObject()
                        : new JSONObject().put("server", server).put("token", token);
                    Vault.save(MainActivity.this, "account", account.toString());
                    if (!Vault.accountId(previous).equals(Vault.accountId(token))) MonitorService.clearAlerts(MainActivity.this);
                    settingsChanged();
                    return true;
                } catch (Exception error) {
                    return false;
                }
            }
        }

        @JavascriptInterface public String availableApk() { return ApkUpdate.available(MainActivity.this, server); }

        @JavascriptInterface public void installApk() {
            runOnUiThread(() -> {
                if (game != null && visible == game.view && server.equals(game.server)) installLatestApk();
            });
        }

        @JavascriptInterface public void openOptions() { runOnUiThread(MainActivity.this::showOptions); }

    }

    private void installLatestApk() {
        GamePage page = game;
        ApkUpdate.install(this, page.server, () -> {
            if (page == game) page.apkChecked();
        });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == ApkUpdate.INSTALL_PERMISSION && getPackageManager().canRequestPackageInstalls()
            && game != null && visible == game.view) installLatestApk();
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) DailyJob.schedule(this, false);
    }

    @Override protected void onDestroy() {
        if (options != null) destroy(options.view);
        destroyGame();
        super.onDestroy();
    }

    private final class Controls {
        @JavascriptInterface public String settings() {
            try { return Vault.read(MainActivity.this); }
            catch (Exception error) { return "{\"vaultError\":true}"; }
        }
        @JavascriptInterface public String accountId() {
            try { return Vault.accountId(MainActivity.this); }
            catch (Exception error) { return ""; }
        }
        @JavascriptInterface public String save(String json) {
            synchronized (MainActivity.this) {
                try {
                    String previous = MainActivity.this.settings().optString("server");
                    JSONObject next = new JSONObject(json);
                    Vault.save(MainActivity.this, json);
                    if (!previous.equals(next.optString("server"))) MonitorService.clearAlerts(MainActivity.this);
                    settingsChanged();
                    return "";
                } catch (Exception error) { return "Falha ao salvar no armazenamento protegido."; }
            }
        }
        @JavascriptInterface public String origin(String url) {
            try { return LocalPage.origin(url); }
            catch (Exception error) { return ""; }
        }
        @JavascriptInterface public boolean openGame() {
            try {
                server();
                runOnUiThread(MainActivity.this::returnToGame);
                return true;
            } catch (Exception error) { return false; }
        }
        @JavascriptInterface public String state() {
            if (!MonitorSchedule.enabled(MainActivity.this)) return "Monitoramento desativado";
            if (!MonitorSchedule.accountAvailable) return "O monitoramento inicia após o login";
            if (MonitorService.instance != null) return MonitorService.status;
            java.time.ZonedDateTime until = MonitorSchedule.pauseEndsAt(MainActivity.this, java.time.ZonedDateTime.now());
            if (until != null) return "Monitoramento pausado até " + until.format(java.time.format.DateTimeFormatter.ofPattern("HH:mm"));
            return "Monitoramento aguardando início";
        }
        @JavascriptInterface public boolean monitorEnabled() { return MonitorSchedule.enabled(MainActivity.this); }
        @JavascriptInterface public boolean nightEnabled() { return MonitorSchedule.nightEnabled(MainActivity.this); }
        @JavascriptInterface public String nightStart() { return MonitorSchedule.nightStart(MainActivity.this); }
        @JavascriptInterface public String nightEnd() { return MonitorSchedule.nightEnd(MainActivity.this); }
        @JavascriptInterface public boolean canScheduleNight() { return MonitorSchedule.canSchedule(MainActivity.this); }
        @JavascriptInterface public boolean saveNight(boolean enabled, String start, String end) {
            if (!MonitorSchedule.saveNight(MainActivity.this, enabled, start, end)) return false;
            settingsChanged();
            return true;
        }
        @JavascriptInterface public void allowNightSchedule() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 31 && !MonitorSchedule.canSchedule(MainActivity.this)) {
                    startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                        Uri.parse("package:" + getPackageName())));
                }
            });
        }
        @JavascriptInterface public boolean allowed() {
            return Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }
        @JavascriptInterface public void notifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !allowed()) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
                } else {
                    startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
                }
            });
        }
        @JavascriptInterface public void battery() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)));
        }
        @JavascriptInterface public void start() {
            runOnUiThread(() -> {
                MonitorSchedule.setEnabled(MainActivity.this, true);
                requestMonitorNotifications();
            });
        }
        @JavascriptInterface public void stop() {
            runOnUiThread(() -> MonitorSchedule.setEnabled(MainActivity.this, false));
        }
    }
}
