# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# ── QuickChess (GitHub issue #75): release builds are shrunk and obfuscated by R8 ──────────────
# Capacitor finds plugins and their methods by reflection, and the WebView calls the bridge by
# name. Capacitor's own consumer rules cover most of it; these make it explicit for every plugin
# (ours and the npm ones), so a shrunk release never loses a method the web code calls.
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.PluginMethod public <methods>;
    public <init>(...);
}
-keep public class * extends com.getcapacitor.Plugin { public *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
# Readable stack traces in crash reports, without keeping the names.
-keepattributes SourceFile, LineNumberTable
-renamesourcefileattribute SourceFile

# Classes Android libraries create by reflection (#139). WorkManager, pulled in by the live-update
# plugin (#77), starts at launch (androidx.startup) and creates its Room database WorkDatabase_Impl
# by its no-argument constructor; R8 removed it and every release APK crashed before its first
# screen (NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>). Workers and input
# mergers are created the same way when a job runs. android.yml checks R8 kept these (seeds file).
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class * extends androidx.work.InputMerger { public <init>(); }
-printseeds build/outputs/r8-seeds.txt
