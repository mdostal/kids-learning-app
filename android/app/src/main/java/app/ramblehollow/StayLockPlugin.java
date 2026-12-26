package app.ramblehollow;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Keep the tablet on the game (src/core/stayLock.ts, docs/android.md "Keep the tablet on Ramble Hollow").
 *
 * The tablet's own app pinning: {@link Activity#startLockTask()} from an ordinary app makes the tablet
 * ask the person holding it whether to pin the app. While pinned, Home, the list of apps and
 * notifications are closed. It needs no permission, sends nothing anywhere, and the person can always
 * leave with the tablet's own unpin (hold Back and Overview, or swipe up and hold).
 */
@CapacitorPlugin(name = "StayLock")
public class StayLockPlugin extends Plugin {

    /** "none", "pinned" (pinned at this app's request or by hand) or "locked" (held by whoever manages the tablet). */
    @PluginMethod
    public void state(PluginCall call) {
        JSObject out = new JSObject();
        out.put("mode", mode());
        call.resolve(out);
    }

    /** Ask the tablet to pin the app. Resolves once the tablet's question is on screen, not when it is answered. */
    @PluginMethod
    public void start(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("no screen to pin");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                if ("none".equals(mode())) activity.startLockTask();
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("the tablet would not pin the app", e);
            }
        });
    }

    /** Unpin an app this plugin pinned. A tablet held by whoever manages it stays held. */
    @PluginMethod
    public void stop(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                if ("pinned".equals(mode())) activity.stopLockTask();
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("the tablet would not unpin the app", e);
            }
        });
    }

    private String mode() {
        ActivityManager manager = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        if (manager == null) return "none";
        switch (manager.getLockTaskModeState()) {
            case ActivityManager.LOCK_TASK_MODE_PINNED:
                return "pinned";
            case ActivityManager.LOCK_TASK_MODE_LOCKED:
                return "locked";
            default:
                return "none";
        }
    }
}
