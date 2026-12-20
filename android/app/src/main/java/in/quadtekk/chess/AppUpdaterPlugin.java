package in.quadtekk.chess;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * In-app updates for the sideloaded APK (GitHub issue #76; no Play Store). The web side
 * (features/app-update) finds a newer release and its SHA-256; this plugin:
 *
 * - downloads the APK into the app's cache, with progress, and checks its SHA-256 before
 *   keeping it (a damaged or swapped file is deleted, never offered);
 * - hands it to Android's installer, which always asks the player to confirm and only installs
 *   it over this app when it is signed with the same key.
 *
 * Errors carry a code for the web side: NETWORK, CHECKSUM, NO_SPACE, NOT_FOUND, BAD_INPUT.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final Pattern SHA256 = Pattern.compile("^[0-9a-f]{64}$");
    private static final Pattern VERSION = Pattern.compile("^[0-9A-Za-z.\\-]{1,40}$");
    /** Room left over besides the APK itself, for the installer to unpack it. */
    private static final long SPARE_BYTES = 20L * 1024 * 1024;

    /** This APK's native level (android/native-level, #77): live updates may need a minimum. */
    @PluginMethod
    public void nativeLevel(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("level", BuildConfig.NATIVE_LEVEL);
        call.resolve(ret);
    }

    /** Has the player allowed QuickChess to install updates? (Android 8+ asks once per app.) */
    @PluginMethod
    public void canInstall(PluginCall call) {
        boolean allowed =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    /** Opens "Install unknown apps" for QuickChess, where the player can allow updates. */
    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    /**
     * Downloads { url, version, sha256 } and resolves { path } once the SHA-256 matches. A file
     * already downloaded for that version is reused (after checking it again). Emits
     * downloadProgress { percent }.
     */
    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url");
        final String version = call.getString("version");
        final String sha256 = call.getString("sha256", "").toLowerCase(Locale.ROOT);
        if (url == null || !url.startsWith("https://")) {
            call.reject("A https url is required", "BAD_INPUT");
            return;
        }
        if (version == null || !VERSION.matcher(version).matches()) {
            call.reject("A version is required", "BAD_INPUT");
            return;
        }
        if (!SHA256.matcher(sha256).matches()) {
            call.reject("A SHA-256 is required", "BAD_INPUT");
            return;
        }
        new Thread(() -> {
            File dir = updatesDir();
            if (!dir.exists() && !dir.mkdirs()) {
                call.reject("Could not prepare the update folder", "NO_SPACE");
                return;
            }
            File target = new File(dir, "quickchess-" + version + ".apk");
            File part = new File(dir, "quickchess-" + version + ".apk.part");
            try {
                if (target.exists() && sha256.equals(hashOf(target))) {
                    resolvePath(call, target);
                    return;
                }
                // Keep only the update being downloaded (older versions, broken leftovers).
                File[] old = dir.listFiles();
                if (old != null) {
                    for (File f : old) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
                HttpURLConnection conn = open(url);
                long total = conn.getContentLengthLong();
                if (total > 0 && dir.getUsableSpace() < total + SPARE_BYTES) {
                    conn.disconnect();
                    call.reject("Not enough free storage for the update", "NO_SPACE");
                    return;
                }
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                    byte[] buf = new byte[64 * 1024];
                    long done = 0;
                    int read;
                    int lastPercent = -1;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                        digest.update(buf, 0, read);
                        done += read;
                        if (total > 0) {
                            int percent = (int) (done * 100 / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                JSObject progress = new JSObject();
                                progress.put("percent", percent);
                                notifyListeners("downloadProgress", progress);
                            }
                        }
                    }
                } finally {
                    conn.disconnect();
                }
                if (!sha256.equals(hex(digest.digest()))) {
                    //noinspection ResultOfMethodCallIgnored
                    part.delete();
                    call.reject("The downloaded update is damaged (SHA-256 mismatch)", "CHECKSUM");
                    return;
                }
                if (!part.renameTo(target)) throw new Exception("Could not save the update");
                resolvePath(call, target);
            } catch (java.io.IOException e) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                String message = e.getMessage() == null ? "" : e.getMessage();
                boolean full = message.contains("ENOSPC") || message.contains("No space");
                call.reject("Download failed: " + message, full ? "NO_SPACE" : "NETWORK", e);
            } catch (Exception e) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                call.reject("Download failed: " + e.getMessage(), "NETWORK", e);
            }
        }).start();
    }

    /** Opens Android's installer for a downloaded APK (only files from our updates folder). */
    @PluginMethod
    public void install(PluginCall call) {
        String path = call.getString("path");
        if (path == null) {
            call.reject("path is required", "BAD_INPUT");
            return;
        }
        File apk = new File(path);
        if (!apk.exists() || !updatesDir().equals(apk.getParentFile()) || !apk.getName().endsWith(".apk")) {
            call.reject("Update file not found", "NOT_FOUND");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    private File updatesDir() {
        return new File(getContext().getCacheDir(), "updates");
    }

    private static void resolvePath(PluginCall call, File file) {
        JSObject ret = new JSObject();
        ret.put("path", file.getAbsolutePath());
        call.resolve(ret);
    }

    private static String hashOf(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[64 * 1024];
            int read;
            while ((read = in.read(buf)) != -1) digest.update(buf, 0, read);
        }
        return hex(digest.digest());
    }

    private static String hex(byte[] bytes) {
        StringBuilder s = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) s.append(String.format(Locale.ROOT, "%02x", b));
        return s.toString();
    }

    /** GitHub release links redirect to a CDN on another host: follow https redirects only. */
    private static HttpURLConnection open(String url) throws Exception {
        String current = url;
        for (int i = 0; i < 6; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(current).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String location = c.getHeaderField("Location");
                c.disconnect();
                if (location == null) throw new Exception("Bad redirect");
                current = new URL(new URL(current), location).toString();
                if (!current.startsWith("https://")) throw new Exception("Refusing a non-https redirect");
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new Exception("HTTP " + code);
            }
            return c;
        }
        throw new Exception("Too many redirects");
    }
}
