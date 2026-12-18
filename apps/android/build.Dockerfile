# Build-Umgebung für die APKs: JDK 25 und Android SDK 37 (Capacitor 9).
# Wird von scripts/android-build.sh gebaut und benutzt; Node läuft auf dem Host.
FROM eclipse-temurin:25-jdk@sha256:a3004be8af9de358fb952d3535a3c3475d16d32430b9dff29f91a6fb8f9c8677
RUN apt-get update && apt-get install -y --no-install-recommends unzip curl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV ANDROID_HOME=/opt/android
# Google nennt in https://dl.google.com/android/repository/repository2-3.xml nur den SHA-1 der cmdline-tools. Der SHA-256
# unten stammt aus einem Download, dessen SHA-1 und Größe dazu passten. Bei einer neuen Version ebenso prüfen.
RUN mkdir -p $ANDROID_HOME/cmdline-tools && cd /tmp \
 && curl -fsSL -o cl.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip \
 && echo "2d2d50857e4eb553af5a6dc3ad507a17adf43d115264b1afc116f95c92e5e258  cl.zip" | sha256sum -c - \
 && unzip -q cl.zip -d $ANDROID_HOME/cmdline-tools && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest && rm cl.zip
RUN yes | $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --licenses >/dev/null \
 && $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager "platforms;android-37.0" "build-tools;36.0.0" "platform-tools"
RUN chmod -R a+rwX $ANDROID_HOME
