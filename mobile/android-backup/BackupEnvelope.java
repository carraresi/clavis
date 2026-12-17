package com.clavis.lab;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

// Fixed version, KDF and size bounds. Files cannot supply their own work factors.
// This wraps only the disposable CV8R transport, never a device storage key.
final class BackupEnvelope {
    private static final byte[] HEADER = "CLAVIS-REGTEST-FILE-1\n".getBytes(StandardCharsets.US_ASCII);
    static final int LIMIT = 512;
    private static final int OFFSET = HEADER.length + 16 + 12;

    static void check(byte[] file) {
        if (file.length <= OFFSET + 16 || file.length > LIMIT ||
            !Arrays.equals(HEADER, Arrays.copyOf(file, HEADER.length))) {
            throw new IllegalArgumentException("Invalid test file");
        }
    }

    private static Cipher cipher(int mode, byte[] prefix, String password) throws Exception {
        String normalized = Normalizer.normalize(password, Normalizer.Form.NFC);
        if (normalized.length() > 128 || normalized.codePointCount(0, normalized.length()) < 15)
            throw new IllegalArgumentException("Invalid password length");
        char[] chars = normalized.toCharArray();
        PBEKeySpec spec = new PBEKeySpec(chars, Arrays.copyOfRange(prefix, HEADER.length, OFFSET - 12), 600000, 256);
        Arrays.fill(chars, '\0');
        byte[] key = null;
        try {
            key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, prefix, OFFSET - 12, 12));
            cipher.updateAAD(HEADER);
            return cipher;
        } finally {
            spec.clearPassword();
            if (key != null) Arrays.fill(key, (byte) 0);
        }
    }

    static byte[] seal(String record, String password) throws Exception {
        if (record.length() > 192 || !record.matches("[a-f0-9]{16}\\|CV8R-A-(?:[A-Za-z0-9_-]{59}|[A-Za-z0-9_-]{80})\\|CV8R-B-[A-Za-z0-9_-]{43}"))
            throw new IllegalArgumentException("Invalid test record");
        byte[] prefix = new byte[OFFSET];
        new SecureRandom().nextBytes(prefix);
        System.arraycopy(HEADER, 0, prefix, 0, HEADER.length);
        byte[] plain = record.getBytes(StandardCharsets.US_ASCII);
        try {
            byte[] body = cipher(Cipher.ENCRYPT_MODE, prefix, password).doFinal(plain);
            byte[] file = Arrays.copyOf(prefix, OFFSET + body.length);
            System.arraycopy(body, 0, file, OFFSET, body.length);
            if (!record.equals(open(file, password))) throw new IllegalStateException("Check failed");
            return file;
        } finally { Arrays.fill(plain, (byte) 0); }
    }

    static String open(byte[] file, String password) throws Exception {
        check(file);
        byte[] plain = cipher(Cipher.DECRYPT_MODE, file, password).doFinal(file, OFFSET, file.length - OFFSET);
        try { return new String(plain, StandardCharsets.US_ASCII); }
        finally { Arrays.fill(plain, (byte) 0); }
    }
}
