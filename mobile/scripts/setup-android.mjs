// Configures the generated Capacitor Android project with app icon, versioning, signing, and native download bridge.
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const mobile = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(mobile, '..');
const androidDir = join(mobile, 'android');

const version = process.env.VERSION || '1.0.0';
const buildNum = parseInt(process.env.BUILD_NUM || '1', 10) || 1;

// 1. Patch MainActivity.java to expose AndroidExport.saveBase64 for saving exports to Downloads
const mainActivityPath = join(
  androidDir,
  'app/src/main/java/com/mohhos/anyanglemockup/MainActivity.java'
);
const mainActivityJava = `package com.mohhos.anyanglemockup;

import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new AndroidExportBridge(), "AndroidExport");
        }
    }

    private class AndroidExportBridge {
        @JavascriptInterface
        public boolean saveBase64(String fileName, String mimeType, String base64Data) {
            try {
                byte[] data = Base64.decode(base64Data, Base64.DEFAULT);
                String safeName = (fileName == null || fileName.trim().isEmpty())
                        ? "mockup.png"
                        : fileName.replaceAll("[\\\\\\\\/:*?\\"<>|]", "_");
                String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                        ? "application/octet-stream"
                        : mimeType;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Any Angle Mockup");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return false;
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return false;
                        out.write(data);
                    }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Any Angle Mockup");
                    if (!dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(data);
                    }
                }

                runOnUiThread(() -> Toast.makeText(
                        MainActivity.this,
                        "Saved to Downloads/Any Angle Mockup/" + safeName,
                        Toast.LENGTH_LONG
                ).show());
                return true;
            } catch (Exception e) {
                e.printStackTrace();
                runOnUiThread(() -> Toast.makeText(
                        MainActivity.this,
                        "Export failed: " + e.getMessage(),
                        Toast.LENGTH_LONG
                ).show());
                return false;
            }
        }
    }
}
`;
writeFileSync(mainActivityPath, mainActivityJava, 'utf8');

// 2. Patch app/build.gradle for versionCode, versionName, and installable release signing
const gradlePath = join(androidDir, 'app/build.gradle');
let gradle = readFileSync(gradlePath, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${buildNum}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);
if (!gradle.includes('signingConfig signingConfigs.debug')) {
  gradle = gradle.replace(
    /release\s*\{/,
    'release {\n            signingConfig signingConfigs.debug'
  );
}
writeFileSync(gradlePath, gradle, 'utf8');

// 3. Patch AndroidManifest.xml to allow Downloads write on Android <= 9
const manifestPath = join(androidDir, 'app/src/main/AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
if (!manifest.includes('WRITE_EXTERNAL_STORAGE')) {
  manifest = manifest.replace(
    '<application',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n    <application'
  );
}
writeFileSync(manifestPath, manifest, 'utf8');

// 4. Replace launcher icons using desktop/app-icon.png
const iconSrc = join(root, 'desktop/app-icon.png');
if (existsSync(iconSrc)) {
  const sizes = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432],
  ];
  for (const [dir, iconSize, fgSize] of sizes) {
    const resDir = join(androidDir, 'app/src/main/res', dir);
    if (!existsSync(resDir)) continue;
    for (const [file, px] of [
      ['ic_launcher.png', iconSize],
      ['ic_launcher_round.png', iconSize],
      ['ic_launcher_foreground.png', fgSize],
    ]) {
      const dest = join(resDir, file);
      try {
        execFileSync('convert', [iconSrc, '-resize', `${px}x${px}`, dest], { stdio: 'ignore' });
      } catch {
        copyFileSync(iconSrc, dest);
      }
    }
  }
}

console.log(`Android project configured (version=${version}, build=${buildNum})`);
