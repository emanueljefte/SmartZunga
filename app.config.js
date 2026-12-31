const slim = process.env.APP_VARIANT === "slim";

module.exports = {
  expo: {
    name: "SmartZunga",
    slug: "SmartZunga",
    version: "1.1.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: "smartzunga",
    userInterfaceStyle: "automatic",
    newArchEnabled: true,
    updates: {
      url: 'https://u.expo.dev/144ca037-0c82-4904-b053-6b2dd9c7e3f2',
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
    ios: {
      supportsTablet: true,
      bundleIdentifier: "com.emanuel-jebs.SmartZunga",
      infoPlist: {
        NSMicrophoneUsageDescription: "Permite que o SmartZunga ouça a tua voz para registares mais rápido."
      }
    },
    android: {
      adaptiveIcon: {
        backgroundColor: "#E6F4FE",
        foregroundImage: "./assets/images/android-icon-foreground.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png"
      },
      predictiveBackGestureEnabled: false,
      permissions: [
        "RECORD_AUDIO",
        "POST_NOTIFICATIONS"
      ],
      package: "com.emanuel_jebs.SmartZunga"
    },
    web: {
      bundler: "metro",
      output: "static",
      favicon: "./assets/images/favicon.png"
    },
    plugins: [
      "expo-router",
      [
        "expo-audio", // 👈 Plugin oficial do novo módulo de áudio
        {
          microphonePermission: "Permite que o SmartZunga ouça a tua voz para registares mais rápido."
        }
      ],
      [
        "expo-build-properties",
        {
          "android": {
            "buildToolsVersion": "35.0.0",
            "buildArchs": slim 
              ? ["arm64-v8a", "armeabi-v7a"] 
              : ["arm64-v8a", "armeabi-v7a", "x86", "x86_64"],
            "enableProguardInReleaseBuilds": true,
            "enableShrinkResourcesInReleaseBuilds": true
          }
        }
      ],
      [
        "expo-splash-screen",
        {
          "image": "./assets/images/splash-icon.png",
          "resizeMode": "contain",
          "backgroundColor": "#fcf9f8"
        }
      ],
      "expo-speech-recognition", 
      [
        "expo-notifications",
        { "color": "#6750A4", "defaultChannel": "default" }
      ],
      "expo-sqlite",
      "expo-secure-store",
      "expo-sharing",
      "expo-font"
    ],
    experiments: {
      "typedRoutes": true
    },
    extra: {
      "router": {},
      "eas": {
        "projectId": "144ca037-0c82-4904-b053-6b2dd9c7e3f2"
      }
    }
  }
};