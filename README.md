# Phone Tracker App# 📍 Phone Tracker App



A consent-based phone tracking application built with React Native (Expo) and Node.js backend.A consent-based location sharing system with a mobile app (Expo/React Native) and web dashboard.



## Features## 📁 Project Structure



- 📱 Real-time GPS location tracking```

- 🗺️ Interactive map view with device locationsPhoneTracker/

- 🔐 Admin dashboard with password protection├── backend/          # Node.js server (stores locations)

- 📍 Background location tracking├── mobile-app/       # Expo React Native app (install on phones)

- ✅ Device registration and management└── dashboard/        # Web dashboard (view all locations)

- 🗑️ Delete tracked devices```



## Tech Stack## 🚀 Quick Start



**Backend:** Node.js, Express.js, SQLite  ### Step 1: Start the Backend Server

**Mobile:** React Native, Expo SDK 54, expo-location, react-native-webview

```bash

## Quick Startcd backend

npm install

### Backendnpm start

```bash```

cd backend

npm installThe server will run on `http://localhost:3000`

node server.js

```### Step 2: Find Your Computer's IP Address



### Mobile App**Mac:**

```bash

cd mobile-app```bash

npm installipconfig getifaddr en0

npx expo start```

```

**Windows:**

## Building APK

```bash```bash

cd mobile-appipconfig

eas build -p android --profile preview```

```

Look for IPv4 Address (e.g., `192.168.1.100`)

## Default Admin Password

`tracker123` (set in backend/.env)### Step 3: Run the Mobile App



## License```bash

MITcd mobile-app

npm install
npx expo start
```

Scan the QR code with **Expo Go** app on your phone.

### Step 4: Configure & Test

1. In the mobile app, enter your computer's IP: `http://192.168.1.xxx:3000`
2. Enter a phone number
3. Tap "Register Device"
4. Tap "Start Tracking"

### Step 5: View on Dashboard

Open `/dashboard/index.html` in your browser, or:

```bash
cd dashboard
npx serve -p 8080
```

Then open `http://localhost:8080`

---

## 📱 Mobile App Features

- Register device with phone number
- Request location permission (works with network location, GPS not required)
- Send location updates every 30 seconds or 50 meters movement
- Works in foreground

## 🖥️ Dashboard Features

- Real-time map with all tracked devices
- Auto-refresh every 5 seconds
- Online/offline status indicators
- Click device to center on map
- Remove devices

## 🔧 API Endpoints

| Method | Endpoint                | Description                          |
| ------ | ----------------------- | ------------------------------------ |
| POST   | `/api/register`         | Register a device                    |
| POST   | `/api/location`         | Update location                      |
| GET    | `/api/devices`          | Get all devices with latest location |
| GET    | `/api/locations/:phone` | Get location history                 |
| DELETE | `/api/devices/:phone`   | Remove a device                      |

## ⚠️ Important Notes

1. **Same WiFi Network**: Phone and computer must be on the same network
2. **Consent Required**: Only install on phones where users give permission
3. **Location Permission**: Users must grant location permission in the app
4. **Firewall**: Make sure port 3000 is not blocked

## 🔒 Privacy & Legal

This app is designed for **consensual location sharing** only:

- Family safety tracking
- Friend meetup coordination
- Personal device tracking

**Never install on someone's phone without their knowledge and consent.**

## 📋 Troubleshooting

### "Connection Error" on mobile app

- Verify server is running (`npm start` in backend folder)
- Check you're using correct IP address
- Ensure phone and computer are on same WiFi
- Try disabling firewall temporarily

### Location not updating

- Check location permission is granted
- Verify internet connection on phone
- Look at server console for incoming requests

### Dashboard shows "Disconnected"

- Click "Connect" button
- Verify server URL is correct
- Check if backend server is running
