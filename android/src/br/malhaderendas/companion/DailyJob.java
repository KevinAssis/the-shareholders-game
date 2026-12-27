package br.malhaderendas.companion;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.json.JSONArray;
import org.json.JSONObject;

public final class DailyJob extends JobService {
    private static final int ID = 150;
    private static final String CHANNEL = "turnos";
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private Future<?> running;
    private JobParameters current;

    static void schedule(Context context, boolean tomorrow) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (!MonitorSchedule.enabled(context)) {
            scheduler.cancel(ID);
            return;
        }
        try {
            JSONObject settings = new JSONObject(Vault.read(context));
            String server = settings.optString("server");
            JSONObject alerts = settings.optJSONObject("alerts");
            if (Vault.accountToken(context, server).isEmpty() || (alerts != null && !alerts.optBoolean("daily", true))) {
                scheduler.cancel(ID);
                context.getSystemService(NotificationManager.class).cancel("daily", 2);
                return;
            }
            ZonedDateTime now = ZonedDateTime.now();
            LocalTime time = LocalTime.parse(alerts == null ? "19:00" : alerts.optString("dailyTime", "19:00"));
            LocalDate date = tomorrow ? now.toLocalDate().plusDays(1) : now.toLocalDate();
            ZonedDateTime due = date.atTime(time).atZone(now.getZone());
            ZonedDateTime pausedUntil = MonitorSchedule.pauseEndsAt(context, due.isBefore(now) ? now : due);
            if (pausedUntil != null) due = pausedUntil;
            long latency = Math.max(0, due.toInstant().toEpochMilli() - System.currentTimeMillis());
            scheduler.schedule(new JobInfo.Builder(ID, new ComponentName(context, DailyJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setMinimumLatency(latency)
                .setPersisted(true)
                .build());
        } catch (Exception error) {
            android.util.Log.w("MalhaDaily", "Falha ao agendar o resumo diário.", error);
        }
    }

    @Override public boolean onStartJob(JobParameters parameters) {
        current = parameters;
        running = EXECUTOR.submit(() -> {
            boolean retry = false;
            try { sendDaily(); }
            catch (Exception error) { retry = true; }
            boolean shouldRetry = retry;
            new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                if (current != parameters) return;
                current = null;
                jobFinished(parameters, shouldRetry);
                if (!shouldRetry) schedule(this, MonitorSchedule.pauseEndsAt(this, ZonedDateTime.now()) == null);
            });
        });
        return true;
    }

    @Override public boolean onStopJob(JobParameters parameters) {
        if (current == parameters) {
            current = null;
            if (running != null) running.cancel(true);
        }
        return true;
    }

    private void sendDaily() throws Exception {
        if (!MonitorSchedule.enabled(this) || MonitorService.instance != null ||
            MonitorSchedule.pauseEndsAt(this, ZonedDateTime.now()) != null) return;
        String savedSettings = Vault.read(this);
        JSONObject settings = new JSONObject(savedSettings);
        JSONObject alerts = settings.optJSONObject("alerts");
        String server = settings.optString("server");
        String token = Vault.accountToken(this, server);
        if (token.isEmpty() || (alerts != null && !alerts.optBoolean("daily", true))) return;
        LocalDate date = LocalDate.now();
        String day = date.getYear() + "-" + date.getMonthValue() + "-" + date.getDayOfMonth();
        String scope = server + "/" + Vault.accountId(token);
        SharedPreferences reminders = getSharedPreferences("reminders", MODE_PRIVATE);
        JSONObject seen = new JSONObject(reminders.getString("state", "{}"));
        if (scope.equals(seen.optString("scope")) && day.equals(seen.optString("daily"))) return;
        LocalPage.Response result = LocalPage.requestAlerts(this, server);
        if (result.status == 401) return;
        if (result.status != 200) throw new java.io.IOException("Resposta inválida.");
        JSONArray games = new JSONObject(result.body).getJSONArray("partidas");
        int pending = 0;
        String gameId = null;
        for (int i = 0; i < games.length(); i++) {
            JSONObject game = games.getJSONObject(i);
            if (game.isNull("rodada")) continue;
            pending++;
            gameId = game.getString("id");
        }
        if (pending == 0 || Thread.currentThread().isInterrupted() || MonitorService.instance != null ||
            !savedSettings.equals(Vault.read(this)) || !token.equals(Vault.accountToken(this, server))) return;
        if (!MonitorSchedule.enabled(this) || MonitorSchedule.pauseEndsAt(this, ZonedDateTime.now()) != null) return;
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "Turnos e relógios", NotificationManager.IMPORTANCE_DEFAULT));
        if (!notifications.areNotificationsEnabled() ||
            notifications.getNotificationChannel(CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) return;
        PendingIntent open = GameLink.notification(this, server, pending == 1 ? gameId : null);
        notifications.notify("daily", 2, new Notification.Builder(this, CHANNEL)
            .setAutoCancel(true).setSmallIcon(android.R.drawable.ic_dialog_info).setContentIntent(open)
            .setContentTitle("Partidas pendentes")
            .setContentText("É sua vez em " + pending + (pending == 1 ? " partida." : " partidas.")).build());
        if (!scope.equals(seen.optString("scope"))) seen = new JSONObject().put("scope", scope).put("games", new JSONObject());
        reminders.edit().putString("state", seen.put("daily", day).toString()).apply();
    }
}
