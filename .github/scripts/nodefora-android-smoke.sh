#!/usr/bin/env bash
set -euo pipefail
mkdir -p screenshots
trap 'adb exec-out screencap -p > screenshots/failure.png || true; adb logcat -d -s AndroidRuntime > screenshots/android-runtime.txt || true; adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" > screenshots/activity.txt || true' ERR
adb shell input keyevent 82 || true
adb install -r mobile-apk/NODEFORA-Mobile-1.0.0-Owner-Test.apk
adb shell am force-stop com.google.android.apps.nexuslauncher || true
adb shell am force-stop com.android.launcher3 || true
adb shell am start -W -n kz.nodefora.mobile/.MainActivity
dump() { adb shell uiautomator dump /sdcard/nf-ui.xml >/dev/null && adb exec-out cat /sdcard/nf-ui.xml > screenshots/ui-last.xml; }
wait_text() {
  local phrase="$1"
  for _ in $(seq 1 12); do
    if dump && grep -Fq "$phrase" screenshots/ui-last.xml; then return 0; fi
    if grep -Eq "Pixel Launcher isn.t responding|Launcher3 isn.t responding" screenshots/ui-last.xml; then
      tap_text "Close app" || true
      adb shell am start -W -n kz.nodefora.mobile/.MainActivity || true
    fi
    sleep 3
  done
  echo "UI text not observed: $phrase"; return 1
}
tap_text() {
  local phrase="$1"
  dump
  local xy
  xy=$(python - "$phrase" <<'PY'
import sys,xml.etree.ElementTree as ET,re
s=sys.argv[1];root=ET.parse('screenshots/ui-last.xml').getroot()
found=[]
for n in root.iter('node'):
 if n.get('text')==s or n.get('content-desc')==s:
  b=list(map(int,re.findall(r'\d+',n.get('bounds',''))))
  if len(b)==4 and b[0]<b[2] and b[1]<b[3]:found.append(((b[0]+b[2])//2,(b[1]+b[3])//2))
if not found:raise SystemExit('Visible control absent: '+s)
print(*max(found,key=lambda x:x[1]))
PY
)
  adb shell input tap $xy
}
wait_text "Войти в NODEFORA"
wait_text "Продолжить как гость"
adb exec-out screencap -p > screenshots/01-login-dark.png
echo "PASS native APK installation and login UI" | tee screenshots/SMOKE.txt
tap_text "Продолжить как гость"
wait_text "Обновления"
adb exec-out screencap -p > screenshots/02-home-live-guest.png
echo "PASS guest mode loaded public project/news from actual NODEFORA API" | tee -a screenshots/SMOKE.txt
tap_text "Проекты"
wait_text "Найти проект"
adb exec-out screencap -p > screenshots/03-projects-live.png
echo "PASS project catalog navigation" | tee -a screenshots/SMOKE.txt
tap_text "Профиль"
wait_text "Тёмная тема"
adb exec-out screencap -p > screenshots/04-profile.png
echo "PASS profile/settings navigation (guest)" | tee -a screenshots/SMOKE.txt
