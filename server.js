// const express = require("express");
// const http = require("http");
// const { Server } = require("socket.io");
// const cors = require("cors");
// const bodyParser = require("body-parser");

// // Global fetch fallback
// let fetchFn;
// try {
//   fetchFn = fetch; // Node 18+
// } catch (e) {
//   fetchFn = require("node-fetch");
// }

// const app = express();
// const server = http.createServer(app);
// const io = new Server(server, { cors: { origin: "*" } });

// app.use(cors());
// app.use(bodyParser.json());

// // Google Maps API Key
// const GOOGLE_API_KEY = "AIzaSyCnMo9hEXw5QQTNAkXCxEan0QUT1oXNL00";

// // Fast2SMS API Key (set in .env or replace here directly)
// const FAST2SMS_API_KEY = process.env.FAST2SMS_API_KEY || "PwdAV7a1tmcQTLEGls0DO4WN8Xhbg2RjpzCHiB3KoMSIeUrJxYN9eKcpCnGH3bq4lvQrREjsTSaDwigJ";

// // In-memory database
// let loads = [];
// let nextId = 1;

// /* -------------------------------
//    Helper: Geocode address to lat/lng
// --------------------------------*/
// async function geocodeAddress(address) {
//   try {
//     const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
//       address
//     )}&key=${GOOGLE_API_KEY}`;
//     const res = await fetchFn(url);
//     const data = await res.json();
//     if (data.results && data.results[0]) {
//       const loc = data.results[0].geometry.location;
//       return { lat: loc.lat, lng: loc.lng };
//     }
//   } catch (err) {
//     console.error("Geocoding failed:", err);
//   }
//   return { lat: 0, lng: 0 };
// }

// /* -------------------------------
//    Helper: Reverse geocode lat/lng to city/address
// --------------------------------*/
// async function reverseGeocode(lat, lng) {
//   try {
//     const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_API_KEY}`;
//     const res = await fetchFn(url);
//     const data = await res.json();
//     if (data.results && data.results[0]) {
//       return data.results[0].formatted_address;
//     }
//   } catch (err) {
//     console.error("Reverse geocode failed:", err);
//   }
//   return "";
// }

// /* -------------------------------
//    Helper: Send SMS via Fast2SMS
// --------------------------------*/
// async function sendSms(phone, message) {
//   try {
//     const url = "https://www.fast2sms.com/dev/bulkV2";
//     const res = await fetchFn(url, {
//       method: "POST",
//       headers: {
//         "authorization": FAST2SMS_API_KEY,
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify({
//         route: "v3",
//         sender_id: "TXTIND", // Default sender ID
//         message: message,
//         language: "english",
//         flash: 0,
//         numbers: phone,
//       }),
//     });

//     const data = await res.json();
//     console.log("📩 SMS Response:", data);
//     return data;
//   } catch (err) {
//     console.error("❌ SMS sending failed:", err);
//   }
// }

// /* -------------------------------
//    Simulate driver movement
// --------------------------------*/
// function simulateDriverMovement(loadId) {
//   const load = loads.find((l) => l.id === loadId);
//   if (!load) return;

//   const waypoints = [...load.pickup, load.dropoff];
//   let stepIndex = 0;

//   async function moveToNextPoint() {
//     if (stepIndex >= waypoints.length - 1) {
//       load.status = "Delivered";
//       load.events.push({ type: "Delivered", ts: Date.now() });
//       io.emit("loadsUpdated", loads);
//       return;
//     }

//     const start = waypoints[stepIndex];
//     const end = waypoints[stepIndex + 1];
//     const steps = 20;
//     let i = 0;

//     const interval = setInterval(async () => {
//       if (i > steps) {
//         clearInterval(interval);
//         stepIndex++;
//         moveToNextPoint();
//         return;
//       }

//       const lat = start.lat + ((end.lat - start.lat) * i) / steps;
//       const lng = start.lng + ((end.lng - start.lng) * i) / steps;

//       const city = await reverseGeocode(lat, lng);
//       const loc = { lat, lng, city, timestamp: Date.now() };

//       load.locations.push(loc);
//       load.events.push({ type: "LocationUpdate", ts: Date.now(), meta: loc });

//       io.emit("locationBroadcast", { loadId, loc });
//       io.emit("stepUpdate", {
//         loadId,
//         step: stepIndex,
//         loc,
//         status: load.status,
//       });
//       io.emit("loadsUpdated", loads);

//       i++;
//     }, 2000);
//   }

//   moveToNextPoint();
// }

// /* -------------------------------
//    Create new load
// --------------------------------*/
// app.post("/api/loads", async (req, res) => {
//   const { pickup, dropoff, driverPhone } = req.body;

//   const pickupArray = Array.isArray(pickup) ? pickup : [pickup];
//   const pickupWithLatLng = [];

//   for (let p of pickupArray) {
//     const loc = await geocodeAddress(typeof p === "string" ? p : p.address);
//     pickupWithLatLng.push({
//       address: typeof p === "string" ? p : p.address,
//       lat: loc.lat,
//       lng: loc.lng,
//     });
//   }

//   const dropoffLoc = await geocodeAddress(
//     typeof dropoff === "string" ? dropoff : dropoff.address
//   );
//   const dropoffWithLatLng = {
//     address: typeof dropoff === "string" ? dropoff : dropoff.address,
//     lat: dropoffLoc.lat,
//     lng: dropoffLoc.lng,
//   };

//   const load = {
//     id: nextId++,
//     pickup: pickupWithLatLng,
//     dropoff: dropoffWithLatLng,
//     driverPhone: driverPhone || "",
//     status: "Created",
//     events: [{ type: "Created", ts: Date.now() }],
//     locations: [],
//     trackingUrl: null,
//   };

//   loads.push(load);
//   io.emit("loadsUpdated", loads);
//   res.json(load);
// });

// /* -------------------------------
//    Get all loads
// --------------------------------*/
// app.get("/api/loads", (req, res) => {
//   res.json(loads);
// });

// /* -------------------------------
//    Confirm load → send SMS + simulate driver
// --------------------------------*/
// app.post("/api/loads/:id/confirm", async (req, res) => {
//   const id = Number(req.params.id);
//   const load = loads.find((l) => l.id === id);
//   if (!load) return res.status(404).json({ error: "not found" });

//   load.status = "Confirmed";
//   load.events.push({ type: "Confirmed", ts: Date.now() });

//   load.trackingUrl = `http://localhost:3000/track/${id}`;
//   io.emit("loadsUpdated", loads);

//   // Send SMS with tracking link
//   if (load.driverPhone) {
//     const msg = `🚚 Your load #${id} is confirmed.\nTrack live: ${load.trackingUrl}`;
//     await sendSms(load.driverPhone, msg);
//   }

//   simulateDriverMovement(id);

//   res.json({ trackingUrl: load.trackingUrl });
// });

// /* -------------------------------
//    WebSocket events
// --------------------------------*/
// io.on("connection", (socket) => {
//   console.log("Socket connected:", socket.id);

//   socket.on("joinDashboard", () => {
//     socket.emit("loadsUpdated", loads);
//   });

//   socket.on("driverLocation", async (data) => {
//     const load = loads.find((l) => l.id === Number(data.loadId));
//     if (!load) return;

//     const city = await reverseGeocode(data.lat, data.lng);
//     const loc = { lat: data.lat, lng: data.lng, city, timestamp: Date.now() };

//     load.locations.push(loc);
//     load.events.push({ type: "LocationUpdate", ts: Date.now(), meta: loc });

//     io.emit("locationBroadcast", { loadId: data.loadId, loc });
//     io.emit("loadsUpdated", loads);
//   });

//   socket.on("disconnect", () => {
//     console.log("Socket disconnected:", socket.id);
//   });
// });

// /* -------------------------------
//    Start server
// --------------------------------*/
// const PORT = process.env.PORT || 4000;
// server.listen(PORT, () =>
//   console.log(`✅ Backend running on port ${PORT}`)
// );








const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const bodyParser = require("body-parser");

// Global fetch fallback
let fetchFn;
try {
  fetchFn = fetch; // Node 18+
} catch (e) {
  fetchFn = require("node-fetch");
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(bodyParser.json());

// Google Maps API Key
const GOOGLE_API_KEY = "AIzaSyCnMo9hEXw5QQTNAkXCxEan0QUT1oXNL00";
// Fast2SMS API Key
const FAST2SMS_API_KEY =
  process.env.FAST2SMS_API_KEY ||
  "PwdAV7a1tmcQTLEGls0DO4WN8Xhbg2RjpzCHiB3KoMSIeUrJxYN9eKcpCnGH3bq4lvQrREjsTSaDwigJ"; // Replace with your Fast2SMS key

// In-memory database
let loads = [];
let nextId = 1;

/* -------------------------------
   Helper: Geocode address to lat/lng
--------------------------------*/
async function geocodeAddress(address) {
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
      address
    )}&key=${GOOGLE_API_KEY}`;
    const res = await fetchFn(url);
    const data = await res.json();
    if (data.results && data.results[0]) {
      const loc = data.results[0].geometry.location;
      return { lat: loc.lat, lng: loc.lng };
    }
  } catch (err) {
    console.error("Geocoding failed:", err);
  }
  return { lat: 0, lng: 0 };
}

/* -------------------------------
   Helper: Reverse geocode lat/lng to city/address
--------------------------------*/
async function reverseGeocode(lat, lng) {
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_API_KEY}`;
    const res = await fetchFn(url);
    const data = await res.json();
    if (data.results && data.results[0]) {
      return data.results[0].formatted_address;
    }
  } catch (err) {
    console.error("Reverse geocode failed:", err);
  }
  return "";
}

/* -------------------------------
   Helper: Send SMS via Fast2SMS
--------------------------------*/
async function sendSms(phone, message) {
  try {
    const url = "https://www.fast2sms.com/dev/bulkV2";
    const res = await fetchFn(url, {
      method: "POST",
      headers: {
        authorization: FAST2SMS_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "v3",
        sender_id: "TXTIND",
        message: message,
        language: "english",
        flash: 0,
        numbers: phone,
      }),
    });

    const data = await res.json();
    console.log("📩 SMS Response:", data);
    return data;
  } catch (err) {
    console.error("❌ SMS sending failed:", err);
  }
}

/* -------------------------------
   Simulate driver movement
--------------------------------*/
function simulateDriverMovement(loadId) {
  const load = loads.find((l) => l.id === loadId);
  if (!load) return;

  const waypoints = [...load.pickup, load.dropoff];
  let stepIndex = 0;

  async function moveToNextPoint() {
    if (stepIndex >= waypoints.length - 1) {
      load.status = "Delivered";
      load.events.push({ type: "Delivered", ts: Date.now() });
      io.emit("loadsUpdated", loads);
      return;
    }

    const start = waypoints[stepIndex];
    const end = waypoints[stepIndex + 1];
    const steps = 20;
    let i = 0;

    const interval = setInterval(async () => {
      if (i > steps) {
        clearInterval(interval);
        stepIndex++;
        moveToNextPoint();
        return;
      }

      const lat = start.lat + ((end.lat - start.lat) * i) / steps;
      const lng = start.lng + ((end.lng - start.lng) * i) / steps;

      const city = await reverseGeocode(lat, lng);
      const loc = { lat, lng, city, timestamp: Date.now() };

      load.locations.push(loc);
      load.events.push({ type: "LocationUpdate", ts: Date.now(), meta: loc });

      io.emit("locationBroadcast", { loadId, loc });
      io.emit("stepUpdate", {
        loadId,
        step: stepIndex,
        loc,
        status: load.status,
      });
      io.emit("loadsUpdated", loads);

      i++;
    }, 2000);
  }

  moveToNextPoint();
}

/* -------------------------------
   Create new load
--------------------------------*/
app.post("/api/loads", async (req, res) => {
  const { pickup, dropoff, driverPhone } = req.body;

  const pickupArray = Array.isArray(pickup) ? pickup : [pickup];
  const pickupWithLatLng = [];

  for (let p of pickupArray) {
    const loc = await geocodeAddress(typeof p === "string" ? p : p.address);
    pickupWithLatLng.push({
      address: typeof p === "string" ? p : p.address,
      lat: loc.lat,
      lng: loc.lng,
    });
  }

  const dropoffLoc = await geocodeAddress(
    typeof dropoff === "string" ? dropoff : dropoff.address
  );
  const dropoffWithLatLng = {
    address: typeof dropoff === "string" ? dropoff : dropoff.address,
    lat: dropoffLoc.lat,
    lng: dropoffLoc.lng,
  };

  const load = {
    id: nextId++,
    pickup: pickupWithLatLng,
    dropoff: dropoffWithLatLng,
    driverPhone: driverPhone || "",
    status: "Created",
    events: [{ type: "Created", ts: Date.now() }],
    locations: [],
    trackingUrl: null,
  };

  loads.push(load);
  io.emit("loadsUpdated", loads);
  res.json(load);
});

/* -------------------------------
   Get all loads
--------------------------------*/
app.get("/api/loads", (req, res) => {
  res.json(loads);
});

/* -------------------------------
   Confirm load → send SMS + simulate driver
--------------------------------*/
app.post("/api/loads/:id/confirm", async (req, res) => {
  const id = Number(req.params.id);
  const load = loads.find((l) => l.id === id);
  if (!load) return res.status(404).json({ error: "not found" });

  load.status = "Confirmed";
  load.events.push({ type: "Confirmed", ts: Date.now() });

  load.trackingUrl = `http://localhost:3000/track/${id}`;
  io.emit("loadsUpdated", loads);

  // Send SMS with tracking link
  if (load.driverPhone) {
    const msg = `🚚 Your load #${id} is confirmed.\nTrack live: ${load.trackingUrl}`;
    await sendSms(load.driverPhone, msg);
  }

  simulateDriverMovement(id);

  res.json({ trackingUrl: load.trackingUrl });
});

/* -------------------------------
   WebSocket events
--------------------------------*/
io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  socket.on("joinDashboard", () => {
    socket.emit("loadsUpdated", loads);
  });

  socket.on("driverLocation", async (data) => {
    const load = loads.find((l) => l.id === Number(data.loadId));
    if (!load) return;

    const city = await reverseGeocode(data.lat, data.lng);
    const loc = { lat: data.lat, lng: data.lng, city, timestamp: Date.now() };

    load.locations.push(loc);
    load.events.push({ type: "LocationUpdate", ts: Date.now(), meta: loc });

    io.emit("locationBroadcast", { loadId: data.loadId, loc });
    io.emit("loadsUpdated", loads);
  });

  socket.on("disconnect", () => {
    console.log("Socket disconnected:", socket.id);
  });
});

/* -------------------------------
   Start server
--------------------------------*/
const PORT = process.env.PORT || 4000;
server.listen(PORT, () =>
  console.log(`✅ Backend running on port ${PORT}`)
);
