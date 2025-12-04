const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

// Middleware
app.use(cors());
app.use(express.json());

// Initialize SQLite database
const db = new Database(path.join(__dirname, "tracker.db"));

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone_number TEXT UNIQUE NOT NULL,
    device_name TEXT,
    registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_seen DATETIME
  );

  CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone_number TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    accuracy REAL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (phone_number) REFERENCES devices(phone_number)
  );
`);

console.log("Database initialized");

// ==================== API ROUTES ====================

// Register a new device
app.post("/api/register", (req, res) => {
  const { phone_number, device_name } = req.body;

  if (!phone_number) {
    return res.status(400).json({ error: "Phone number is required" });
  }

  try {
    const stmt = db.prepare(`
      INSERT INTO devices (phone_number, device_name, last_seen)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(phone_number) DO UPDATE SET
        device_name = excluded.device_name,
        last_seen = CURRENT_TIMESTAMP
    `);
    stmt.run(phone_number, device_name || "Unknown Device");

    console.log(`Device registered: ${phone_number}`);
    res.json({ success: true, message: "Device registered successfully" });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ error: "Failed to register device" });
  }
});

// Update location
app.post("/api/location", (req, res) => {
  const { phone_number, latitude, longitude, accuracy } = req.body;

  if (!phone_number || latitude === undefined || longitude === undefined) {
    return res
      .status(400)
      .json({ error: "Phone number, latitude, and longitude are required" });
  }

  try {
    // Insert location
    const insertStmt = db.prepare(`
      INSERT INTO locations (phone_number, latitude, longitude, accuracy)
      VALUES (?, ?, ?, ?)
    `);
    insertStmt.run(phone_number, latitude, longitude, accuracy || null);

    // Update last_seen
    const updateStmt = db.prepare(`
      UPDATE devices SET last_seen = CURRENT_TIMESTAMP WHERE phone_number = ?
    `);
    updateStmt.run(phone_number);

    console.log(
      `Location updated for ${phone_number}: ${latitude}, ${longitude}`
    );
    res.json({ success: true, message: "Location updated" });
  } catch (error) {
    console.error("Location update error:", error);
    res.status(500).json({ error: "Failed to update location" });
  }
});

// Get all devices with their latest location
app.get("/api/devices", (req, res) => {
  try {
    const devices = db
      .prepare(
        `
      SELECT 
        d.phone_number,
        d.device_name,
        d.registered_at,
        d.last_seen,
        l.latitude,
        l.longitude,
        l.accuracy,
        l.timestamp as location_timestamp
      FROM devices d
      LEFT JOIN (
        SELECT phone_number, latitude, longitude, accuracy, timestamp,
               ROW_NUMBER() OVER (PARTITION BY phone_number ORDER BY timestamp DESC) as rn
        FROM locations
      ) l ON d.phone_number = l.phone_number AND l.rn = 1
      ORDER BY d.last_seen DESC
    `
      )
      .all();

    res.json(devices);
  } catch (error) {
    console.error("Error fetching devices:", error);
    res.status(500).json({ error: "Failed to fetch devices" });
  }
});

// Get location history for a specific phone
app.get("/api/locations/:phone_number", (req, res) => {
  const { phone_number } = req.params;
  const { limit = 100 } = req.query;

  try {
    const locations = db
      .prepare(
        `
      SELECT latitude, longitude, accuracy, timestamp
      FROM locations
      WHERE phone_number = ?
      ORDER BY timestamp DESC
      LIMIT ?
    `
      )
      .all(phone_number, parseInt(limit));

    res.json(locations);
  } catch (error) {
    console.error("Error fetching locations:", error);
    res.status(500).json({ error: "Failed to fetch locations" });
  }
});

// Delete a device
app.delete("/api/devices/:phone_number", (req, res) => {
  const { phone_number } = req.params;

  try {
    db.prepare("DELETE FROM locations WHERE phone_number = ?").run(
      phone_number
    );
    db.prepare("DELETE FROM devices WHERE phone_number = ?").run(phone_number);

    res.json({ success: true, message: "Device deleted" });
  } catch (error) {
    console.error("Error deleting device:", error);
    res.status(500).json({ error: "Failed to delete device" });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Verify admin password
app.post("/api/verify-admin", (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    res.json({ success: true, message: "Access granted" });
  } else {
    res.status(401).json({ success: false, error: "Invalid password" });
  }
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`
  ╔════════════════════════════════════════════════════════════╗
  ║           Phone Tracker Backend Server                     ║
  ╠════════════════════════════════════════════════════════════╣
  ║  Server running on:                                        ║
  ║  • Local:    http://localhost:${PORT}                        ║
  ║  • Network:  http://<your-ip>:${PORT}                        ║
  ║                                                            ║
  ║  API Endpoints:                                            ║
  ║  • POST /api/register     - Register device                ║
  ║  • POST /api/location     - Update location                ║
  ║  • GET  /api/devices      - Get all devices                ║
  ║  • GET  /api/locations/:phone - Get location history       ║
  ║  • DELETE /api/devices/:phone - Delete device              ║
  ╚════════════════════════════════════════════════════════════╝
  `);
});
