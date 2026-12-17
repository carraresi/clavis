package com.clavis.lab;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.*;
import com.facebook.react.uimanager.ViewManager;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class BackupPackage implements ReactPackage {
    @Override public List<NativeModule> createNativeModules(ReactApplicationContext ctx) {
        return Collections.singletonList(new Documents(ctx));
    }
    @Override public List<ViewManager> createViewManagers(ReactApplicationContext ctx) {
        return Collections.emptyList();
    }

    public static final class Documents extends ReactContextBaseJavaModule {
        private static final int REQUEST = 24241;
        private final ExecutorService worker = Executors.newSingleThreadExecutor();
        private Promise pending;
        private byte[] encrypted;
        private final BaseActivityEventListener listener = new BaseActivityEventListener() {
            @Override public void onActivityResult(Activity activity, int request, int result, Intent data) {
                if (request != REQUEST || pending == null) return;
                Promise promise = pending;
                byte[] payload = encrypted;
                pending = null;
                encrypted = null;
                if (result != Activity.RESULT_OK) { promise.resolve(null); return; }
                Uri uri = data == null ? null : data.getData();
                if (uri == null || !"content".equals(uri.getScheme())) { fail(promise); return; }
                worker.execute(() -> {
                    try {
                        if (payload != null) {
                            try (OutputStream out = getReactApplicationContext().getContentResolver().openOutputStream(uri, "w")) {
                                out.write(payload);
                            }
                        }
                        byte[] file = read(uri);
                        BackupEnvelope.check(file);
                        if (payload != null && !Arrays.equals(payload, file)) throw new IllegalStateException();
                        promise.resolve(payload == null ? Base64.encodeToString(file, Base64.NO_WRAP) : "verified");
                    } catch (Exception ignored) { fail(promise); }
                });
            }
        };
        Documents(ReactApplicationContext ctx) {
            super(ctx);
            ctx.addActivityEventListener(listener);
        }
        @Override public String getName() { return "ClavisLabFile"; }
        @Override public void invalidate() {
            getReactApplicationContext().removeActivityEventListener(listener);
            worker.shutdownNow();
            super.invalidate();
        }
        private static void fail(Promise p) { p.reject("BACKUP", "Unable to verify test backup"); }

        private byte[] read(Uri uri) throws Exception {
            byte[] bytes = new byte[BackupEnvelope.LIMIT + 1];
            int total = 0;
            try (InputStream in = getReactApplicationContext().getContentResolver().openInputStream(uri)) {
                while (total < bytes.length) {
                    int n = in.read(bytes, total, bytes.length - total);
                    if (n < 0) break;
                    if (n == 0) throw new IllegalArgumentException();
                    total += n;
                }
            }
            return Arrays.copyOf(bytes, total);
        }
        @ReactMethod public void seal(String record, String password, Promise p) {
            worker.execute(() -> {
                try { p.resolve(Base64.encodeToString(BackupEnvelope.seal(record, password), Base64.NO_WRAP)); }
                catch (Exception ignored) { fail(p); }
            });
        }
        @ReactMethod public void decrypt(String file, String password, Promise p) {
            worker.execute(() -> {
                try { p.resolve(BackupEnvelope.open(Base64.decode(file, Base64.NO_WRAP), password)); }
                catch (Exception ignored) { fail(p); }
            });
        }
        // A system picker receives only a fresh filename. No directory grants,
        // persistent URI permissions, share intents, plaintext cache or clipboard.
        @ReactMethod public void choose(String sealed, Promise p) {
            getReactApplicationContext().runOnUiQueueThread(() -> {
                Activity activity = getReactApplicationContext().getCurrentActivity();
                if (pending != null || activity == null || !activity.hasWindowFocus()) { fail(p); return; }
                try {
                    boolean saving = !sealed.isEmpty();
                    Intent intent = new Intent(saving ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(saving ? "application/octet-stream" : "*/*");
                    if (saving) {
                        encrypted = Base64.decode(sealed, Base64.NO_WRAP);
                        BackupEnvelope.check(encrypted);
                        intent.putExtra(Intent.EXTRA_TITLE, "Clavis-Lab-" + java.util.UUID.randomUUID().toString().substring(0, 8) + ".clavis");
                    }
                    pending = p;
                    activity.startActivityForResult(intent, REQUEST);
                } catch (Exception ignored) { encrypted = null; pending = null; fail(p); }
            });
        }
    }
}
