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
