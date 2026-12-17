package com.clavis.lab;

import java.util.Arrays;
import java.util.UUID;

// Standalone JVM check. Never packaged into the APK.
public final class EnvelopeCheck {
    interface Check { void run() throws Exception; }
    static void reject(Check call) throws Exception {
        try { call.run(); } catch (Exception expected) { return; }
        throw new AssertionError("Invalid input accepted");
    }
    public static void main(String[] args) throws Exception {
        String secret = UUID.randomUUID().toString() + "-é";
        String record = "0123456789abcdef|CV8R-A-" + "A".repeat(59) + "|CV8R-B-" + "B".repeat(43);
        byte[] file = BackupEnvelope.seal(record, secret);
        if (!record.equals(BackupEnvelope.open(file, secret.replace("é", "e\u0301"))) ||
            Arrays.equals(file, BackupEnvelope.seal(record, secret))) throw new AssertionError();
        reject(() -> BackupEnvelope.open(file, secret + "x"));
        reject(() -> BackupEnvelope.seal(record, "123456"));
        reject(() -> BackupEnvelope.seal("invalid", secret));
        reject(() -> BackupEnvelope.open(Arrays.copyOf(file, 513), secret));
        reject(() -> BackupEnvelope.open(Arrays.copyOf(file, file.length-1), secret));
        for (int index : new int[]{0, 22, 40, 60, file.length-1}) {
            byte[] changed = file.clone();
            changed[index] ^= 1;
            reject(() -> BackupEnvelope.open(changed, secret));
        }
        System.out.println("Envelope checks passed");
    }
}
