package de.openquiz.app;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/** Fragt das Postfach des Servers ab (ohne Google-Dienste); Rückfall, wenn der Vordergrunddienst nicht läuft. */
public class PollWorker extends Worker {
    public PollWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        int result = Inbox.poll(context, new Prefs(context), 0);
        if (result == Inbox.RETRY) return Result.retry();
        if (result == Inbox.FAILED) return Result.failure();
        return Result.success();
    }
}
