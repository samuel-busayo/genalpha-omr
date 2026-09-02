# GenAlpha OMR — Android Physical Device Testing Guide (M14)

This guide walks you through installing and testing the **GenAlpha OMR Standalone Android APK** (`genalpha-omr-v1.0.0.apk`) on any physical Android smartphone or tablet.

---

## 📦 APK Location
- **File**: `mobile/builds/genalpha-omr-v1.0.0.apk`
- **Release Build Variant**: Release (Signed for Sideloading / Direct Install)
- **Minimum Android Version**: Android 7.0 (API Level 24)
- **Target Android Version**: Android 16 (API Level 36)
- **Architecture Support**: Universal (`arm64-v8a`, `armeabi-v7a`, `x86_64`, `x86`)

---

## 📲 How to Install on Your Android Phone

### Option A: Direct Transfer via USB (ADB)
If you have Developer Options and USB Debugging enabled on your Android phone:
1. Connect your phone to your PC via USB cable.
2. Allow USB Debugging prompt on your phone screen.
3. Open PowerShell in `genalpha_omr/mobile` and run:
   ```powershell
   adb install -r builds/genalpha-omr-v1.0.0.apk
   ```

### Option B: Send via WhatsApp / Telegram / Google Drive / Email
1. Copy `genalpha-omr-v1.0.0.apk` to your phone via Google Drive, WhatsApp, Telegram, or USB file transfer.
2. Tap the `.apk` file on your phone.
3. If prompted with *"For your security, your phone is not allowed to install unknown apps from this source"*:
   - Tap **Settings** → toggle **Allow from this source** ON.
4. Tap **Install** → Once installed, tap **Open**.

---

## 🧪 Comprehensive Testing Checklist

### 1. Initial Launch & Permissions
- [ ] **Splash Screen**: App launches cleanly with the GenAlpha logo.
- [ ] **Camera Permission**: Prompt for camera access appears when entering scanner; granting permission activates the camera preview.
- [ ] **Offline Banner / Status**: Network status pill displays accurate Online/Offline state.

### 2. Examiner Sign-In & Authentication
- [ ] **Local / Cloud Sign-in**: Enter examiner credentials or use test mode.
- [ ] **Session Persistence**: Closing and reopening the app retains examiner session.

### 3. Exam Selection & Roster Download
- [ ] **Select Active Exam**: Choose from scheduled exams or load pre-cached demo templates.
- [ ] **Roster Sync**: Confirm student list and roll numbers are loaded for the selected class.

### 4. Real-time OMR Bubble Sheet Scanning
- [ ] **Corner Alignment / HUD**: Position camera over printed GenAlpha OMR bubble sheet.
- [ ] **Real-time Feedback**: Green bounding box detects the 4 corner alignment markers.
- [ ] **Instant Processing**: App captures, straightens (perspective transform), and scores bubbles with confidence metric.
- [ ] **Visual Review**: Capture review screen displays detected bubbles (A/B/C/D), student ID, and total score.

### 5. Multi-Class Batch Scanning
- [ ] **Batch Mode**: Rapidly scan multiple consecutive student sheets without returning to home menu.
- [ ] **Duplicate Detection**: Warning triggers if the same student ID is scanned twice in the same exam session.

### 6. Offline Queue & Cloud Synchronization
- [ ] **Airplane Mode Test**: Switch phone to Airplane Mode, scan 2-3 answer sheets. Verify scans are saved locally in WatermelonDB.
- [ ] **Auto-Sync on Reconnect**: Turn Airplane Mode off; verify the offline sync badge counts down as sheets upload to the GenAlpha backend.

---

## 🛠️ Troubleshooting & Tips

- **Camera Blur**: Ensure good lighting on the bubble sheet. Keep the sheet flat on a table.
- **Marker Detection**: Ensure all 4 corner black alignment squares are visible in the viewfinder.
- **Performance**: High-speed on-device OpenCV / Skia pipeline executes scoring in <150ms per sheet.
