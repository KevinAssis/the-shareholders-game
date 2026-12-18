package br.malhaderendas.companion;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class MonitorBoot extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) && MonitorService.enabled(context)) {
            context.startForegroundService(new Intent(context, MonitorService.class));
        }
    }
}
