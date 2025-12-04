import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Alert,
  ScrollView,
  Platform,
  RefreshControl,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { WebView } from "react-native-webview";

const DEFAULT_SERVER = "http://192.168.1.5:3000";

export default function App() {
  const [screen, setScreen] = useState("loading");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER);
  const [adminPassword, setAdminPassword] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [trackingStatus, setTrackingStatus] = useState("Starting...");

  const locationSubscription = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    loadSavedData();
    return () => stopTracking();
  }, []);

  const loadSavedData = async () => {
    try {
      const saved = await AsyncStorage.multiGet([
        "phoneNumber",
        "serverUrl",
        "isRegistered",
        "isAdmin",
      ]);
      const data = Object.fromEntries(saved);
      if (data.serverUrl) setServerUrl(data.serverUrl);
      if (data.phoneNumber) setPhoneNumber(data.phoneNumber);
      if (data.isAdmin === "true") {
        setIsAdmin(true);
        setScreen("dashboard");
        fetchDevices(data.serverUrl || DEFAULT_SERVER);
      } else if (data.isRegistered === "true") {
        setScreen("tracking");
        startTracking(data.phoneNumber, data.serverUrl || DEFAULT_SERVER);
      } else {
        setScreen("register");
      }
    } catch (e) {
      setScreen("register");
    }
  };

  const testConnection = async () => {
    if (!serverUrl.trim()) return Alert.alert("Error", "Enter server URL");
    try {
      const res = await fetch(serverUrl + "/api/devices", {
        method: "GET",
      });
      if (res.ok) {
        Alert.alert("Success", "Server is reachable! ✓\nServer: " + serverUrl);
      } else {
        Alert.alert("Error", "Server responded with error: " + res.status);
      }
    } catch (e) {
      Alert.alert(
        "Connection Failed",
        "Cannot reach server.\n\nError: " +
          e.message +
          "\n\nMake sure:\n1. Server is running\n2. You're on the same WiFi\n3. URL is correct: " +
          serverUrl
      );
    }
  };

  const registerDevice = async () => {
    if (!phoneNumber.trim()) return Alert.alert("Error", "Enter phone number");
    if (!serverUrl.trim()) return Alert.alert("Error", "Enter server URL");
    try {
      const res = await fetch(serverUrl + "/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_number: phoneNumber.trim(),
          device_name: deviceName.trim() || Platform.OS + " Device",
        }),
      });
      if (res.ok) {
        await AsyncStorage.multiSet([
          ["phoneNumber", phoneNumber],
          ["serverUrl", serverUrl],
          ["isRegistered", "true"],
        ]);
        setScreen("tracking");
        startTracking(phoneNumber, serverUrl);
      } else {
        Alert.alert("Error", "Registration failed: " + res.status);
      }
    } catch (e) {
      Alert.alert(
        "Connection Error",
        "Cannot connect to server.\n\nError: " +
          e.message +
          "\n\nServer: " +
          serverUrl
      );
    }
  };

  const startTracking = async (phone, server) => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      setTrackingStatus("Permission denied");
      return;
    }
    try {
      await Location.requestBackgroundPermissionsAsync();
    } catch (e) {}

    const sendLoc = async () => {
      try {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        await fetch(server + "/api/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone_number: phone,
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            accuracy: loc.coords.accuracy,
          }),
        });
        setTrackingStatus("Location sent: " + new Date().toLocaleTimeString());
      } catch (e) {
        setTrackingStatus("Error sending location");
      }
    };

    await sendLoc();
    locationSubscription.current = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        distanceInterval: 50,
        timeInterval: 30000,
      },
      async (loc) => {
        try {
          await fetch(server + "/api/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone_number: phone,
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
              accuracy: loc.coords.accuracy,
            }),
          });
          setTrackingStatus("Updated: " + new Date().toLocaleTimeString());
        } catch (e) {}
      }
    );
    intervalRef.current = setInterval(sendLoc, 60000);
  };

  const stopTracking = () => {
    if (locationSubscription.current) locationSubscription.current.remove();
    if (intervalRef.current) clearInterval(intervalRef.current);
  };

  const verifyAdmin = async () => {
    if (!adminPassword.trim()) return Alert.alert("Error", "Enter password");
    try {
      const res = await fetch(serverUrl + "/api/verify-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPassword }),
      });
      if (res.ok) {
        await AsyncStorage.setItem("isAdmin", "true");
        setIsAdmin(true);
        setAdminPassword("");
        setScreen("dashboard");
        fetchDevices(serverUrl);
      } else {
        Alert.alert("Access Denied", "Wrong password");
      }
    } catch (e) {
      Alert.alert("Error", "Cannot verify password");
    }
  };

  const fetchDevices = async (server) => {
    try {
      const res = await fetch((server || serverUrl) + "/api/devices");
      const data = await res.json();
      setDevices(data);
    } catch (e) {
      console.log("Fetch error:", e);
    }
    setRefreshing(false);
  };

  const deleteDevice = async (phone) => {
    Alert.alert("Delete Device", "Remove " + phone + " from tracking?", [
      { text: "Cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            const res = await fetch(
              serverUrl + "/api/devices/" + encodeURIComponent(phone),
              { method: "DELETE" }
            );
            if (res.ok) {
              fetchDevices();
              Alert.alert("Deleted", "Device removed successfully");
            } else {
              Alert.alert("Error", "Failed to delete device");
            }
          } catch (e) {
            Alert.alert("Error", "Cannot delete device");
          }
        },
      },
    ]);
  };

  const resetApp = async () => {
    Alert.alert("Reset", "Clear all data?", [
      { text: "Cancel" },
      {
        text: "Reset",
        style: "destructive",
        onPress: async () => {
          stopTracking();
          await AsyncStorage.clear();
          setPhoneNumber("");
          setServerUrl(DEFAULT_SERVER);
          setIsAdmin(false);
          setDevices([]);
          setScreen("register");
        },
      },
    ]);
  };

  const getMapHTML = (devs) => {
    if (!devs || devs.length === 0) {
      return '<html><body style="background:#1a1a2e;color:white;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><h2>No devices with location</h2></body></html>';
    }
    const validDevs = devs.filter((d) => d.latitude && d.longitude);
    if (validDevs.length === 0) {
      return '<html><body style="background:#1a1a2e;color:white;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><h2>No location data yet</h2></body></html>';
    }
    const center = validDevs[0];
    const markers = validDevs
      .map(
        (d) =>
          "L.marker([" +
          d.latitude +
          "," +
          d.longitude +
          ']).addTo(map).bindPopup("<b>' +
          (d.device_name || d.phone_number) +
          "</b><br>" +
          d.phone_number +
          "<br>Last: " +
          (d.last_seen ? new Date(d.last_seen).toLocaleString() : "N/A") +
          '");'
      )
      .join("");
    return (
      '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><style>body{margin:0}#map{width:100%;height:100vh}</style></head><body><div id="map"></div><script>var map=L.map("map").setView([' +
      center.latitude +
      "," +
      center.longitude +
      '],14);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);' +
      markers +
      "</script></body></html>"
    );
  };

  const getSingleMapHTML = (d) => {
    return (
      '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><style>body{margin:0}#map{width:100%;height:100vh}</style></head><body><div id="map"></div><script>var map=L.map("map").setView([' +
      d.latitude +
      "," +
      d.longitude +
      '],16);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);L.marker([' +
      d.latitude +
      "," +
      d.longitude +
      ']).addTo(map).bindPopup("<b>' +
      (d.device_name || d.phone_number) +
      '</b>").openPopup();L.circle([' +
      d.latitude +
      "," +
      d.longitude +
      "],{radius:" +
      (d.accuracy || 50) +
      ',color:"#4A90D9",fillOpacity:0.2}).addTo(map);</script></body></html>'
    );
  };

  // LOADING SCREEN
  if (screen === "loading") {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  // REGISTER SCREEN
  if (screen === "register") {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
      >
        <StatusBar style="light" />
        <View style={styles.header}>
          <Text style={styles.title}>Phone Tracker</Text>
          <Text style={styles.subtitle}>Family Location Sharing</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Setup Device</Text>
          <Text style={styles.label}>Server URL</Text>
          <TextInput
            style={styles.input}
            value={serverUrl}
            onChangeText={setServerUrl}
            placeholder="http://192.168.1.x:3000"
            placeholderTextColor="#666"
            autoCapitalize="none"
          />
          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            placeholder="+1234567890"
            placeholderTextColor="#666"
            keyboardType="phone-pad"
          />
          <Text style={styles.label}>Device Name (optional)</Text>
          <TextInput
            style={styles.input}
            value={deviceName}
            onChangeText={setDeviceName}
            placeholder="Mom's Phone"
            placeholderTextColor="#666"
          />
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={testConnection}
          >
            <Text style={styles.btnText}>🔌 Test Connection</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.primaryBtn} onPress={registerDevice}>
            <Text style={styles.btnText}>Register & Start Tracking</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  // TRACKING SCREEN
  if (screen === "tracking") {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
      >
        <StatusBar style="light" />
        <View style={styles.header}>
          <Text style={styles.title}>Phone Tracker</Text>
          <Text style={styles.subtitle}>Tracking Active</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Device: {phoneNumber}</Text>
          <View style={styles.statusBox}>
            <Text style={styles.statusDot}>●</Text>
            <Text style={styles.statusText}>{trackingStatus}</Text>
          </View>
          <Text style={styles.infoText}>
            Location is being shared with the server.
          </Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Enable Monitoring</Text>
          <Text style={styles.infoText}>
            Enter admin password to view all tracked devices.
          </Text>
          <TextInput
            style={styles.input}
            value={adminPassword}
            onChangeText={setAdminPassword}
            placeholder="Admin Password"
            placeholderTextColor="#666"
            secureTextEntry
          />
          <TouchableOpacity style={styles.secondaryBtn} onPress={verifyAdmin}>
            <Text style={styles.btnText}>Unlock Dashboard</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.resetBtn} onPress={resetApp}>
          <Text style={styles.resetText}>Reset App</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // SINGLE DEVICE MAP
  if (screen === "deviceMap" && selectedDevice) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={styles.mapHeader}>
          <TouchableOpacity onPress={() => setScreen("dashboard")}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.mapTitle}>
            {selectedDevice.device_name || selectedDevice.phone_number}
          </Text>
          <View style={{ width: 50 }} />
        </View>
        <WebView
          source={{ html: getSingleMapHTML(selectedDevice) }}
          style={{ flex: 1 }}
          javaScriptEnabled={true}
        />
        <View style={styles.mapFooter}>
          <Text style={styles.footerText}>{selectedDevice.phone_number}</Text>
          <Text style={styles.footerSubtext}>
            Last seen:{" "}
            {selectedDevice.last_seen
              ? new Date(selectedDevice.last_seen).toLocaleString()
              : "N/A"}
          </Text>
        </View>
      </View>
    );
  }

  // DASHBOARD SCREEN
  if (screen === "dashboard") {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={styles.dashHeader}>
          <Text style={styles.dashTitle}>Dashboard</Text>
          <TouchableOpacity onPress={() => fetchDevices()}>
            <Text style={styles.refreshText}>Refresh</Text>
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1 }}>
          <WebView
            source={{ html: getMapHTML(devices) }}
            style={{ flex: 1 }}
            javaScriptEnabled={true}
          />
        </View>
        <View style={styles.deviceList}>
          <Text style={styles.listTitle}>
            Tracked Devices ({devices.length})
          </Text>
          <ScrollView
            style={{ maxHeight: 200 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchDevices();
                }}
              />
            }
          >
            {devices.map((d, i) => (
              <View key={i} style={styles.deviceItem}>
                <TouchableOpacity
                  style={styles.deviceInfo}
                  onPress={() => {
                    if (d.latitude) {
                      setSelectedDevice(d);
                      setScreen("deviceMap");
                    }
                  }}
                >
                  <Text style={styles.deviceName}>
                    {d.device_name || "Unknown"}
                  </Text>
                  <Text style={styles.devicePhone}>{d.phone_number}</Text>
                </TouchableOpacity>
                <View style={styles.deviceActions}>
                  <Text style={styles.deviceTime}>
                    {d.last_seen
                      ? new Date(d.last_seen).toLocaleTimeString()
                      : "No data"}
                  </Text>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => deleteDevice(d.phone_number)}
                  >
                    <Text style={styles.deleteIcon}>🗑️</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {devices.length === 0 && (
              <Text style={styles.emptyText}>No devices registered yet</Text>
            )}
          </ScrollView>
        </View>
        <TouchableOpacity
          style={styles.exitBtn}
          onPress={() => {
            setScreen("tracking");
            setIsAdmin(false);
            AsyncStorage.setItem("isAdmin", "false");
          }}
        >
          <Text style={styles.exitText}>Exit Dashboard</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#1a1a2e" },
  content: { padding: 20, paddingTop: 60 },
  header: { alignItems: "center", marginBottom: 30 },
  title: { fontSize: 28, fontWeight: "bold", color: "#fff" },
  subtitle: { fontSize: 14, color: "#4ade80", marginTop: 5 },
  card: {
    backgroundColor: "#16213e",
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#fff",
    marginBottom: 15,
  },
  label: { fontSize: 13, color: "#888", marginBottom: 5, marginTop: 10 },
  input: {
    backgroundColor: "#0f0f23",
    borderRadius: 10,
    padding: 15,
    color: "#fff",
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#333",
  },
  primaryBtn: {
    backgroundColor: "#4A90D9",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    marginTop: 20,
  },
  secondaryBtn: {
    backgroundColor: "#8b5cf6",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    marginTop: 15,
  },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  resetBtn: { padding: 15, alignItems: "center" },
  resetText: { color: "#666", fontSize: 14 },
  statusBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0f0f23",
    padding: 15,
    borderRadius: 10,
  },
  statusDot: { color: "#4ade80", fontSize: 20, marginRight: 10 },
  statusText: { color: "#4ade80", fontSize: 14 },
  infoText: { color: "#888", fontSize: 13, marginTop: 10 },
  loadingText: { color: "#fff", fontSize: 18 },
  mapHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 50,
    paddingHorizontal: 15,
    paddingBottom: 10,
    backgroundColor: "#16213e",
  },
  backText: { color: "#4A90D9", fontSize: 16 },
  mapTitle: { color: "#fff", fontSize: 16, fontWeight: "600" },
  mapFooter: { backgroundColor: "#16213e", padding: 15, alignItems: "center" },
  footerText: { color: "#fff", fontSize: 14 },
  footerSubtext: { color: "#888", fontSize: 12, marginTop: 3 },
  dashHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 10,
    backgroundColor: "#16213e",
  },
  dashTitle: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  refreshText: { color: "#4A90D9", fontSize: 14 },
  deviceList: { backgroundColor: "#16213e", padding: 15 },
  listTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 10,
  },
  deviceItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#0f0f23",
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
  deviceInfo: { flex: 1 },
  deviceActions: { flexDirection: "row", alignItems: "center" },
  deleteBtn: { marginLeft: 12, padding: 5 },
  deleteIcon: { fontSize: 18 },
  deviceName: { color: "#fff", fontSize: 14, fontWeight: "500" },
  devicePhone: { color: "#888", fontSize: 12 },
  deviceTime: { color: "#4ade80", fontSize: 12 },
  emptyText: { color: "#666", textAlign: "center", padding: 20 },
  exitBtn: {
    backgroundColor: "#16213e",
    padding: 15,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#333",
  },
  exitText: { color: "#ef4444", fontSize: 14 },
});
