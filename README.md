# Comfort OS: Enterprise HVAC AI Platform

> **AI-Powered HVAC Optimization balancing Energy Efficiency and Occupant Thermal Comfort in real-time.**

Built for **Promptathon'26** (Carrier, Nasscom, Infocepts).

## 🏆 The Problem & Solution
Commercial buildings face a zero-sum game:
- **Prioritize Energy:** Restrict AC usage → employee discomfort, complaints, low productivity.
- **Prioritize Comfort:** Blast AC 24/7 → massive energy waste and high carbon footprint.

**Comfort OS** solves this by dynamically making ±1°C micro-adjustments per zone based on live occupancy, CO₂ levels, weather, and peak tariffs. It uses a Reinforcement Learning architecture (PPO) to calculate a "Reward" by balancing:
1. **Maximizing Comfort** (ASHRAE 55 thermal comfort standard)
2. **Minimizing Energy** (kWh saved)
3. **Minimizing Complaints** (w₃ feedback loop)

---

## 🚀 Features

- **The Command Center:** 5 hero KPI cards tracking Avg Comfort Score, Energy Saved, CO₂ Avoided, Complaints Resolved, and Alerts. Includes a Live AI Decision feed.
- **Zone Intelligence & Heatmap:** A 6-card heatmap showing circular PMV-based comfort scores (/100) per zone, along with live temp, humidity, CO₂, and occupancy.
- **3D Digital Twin:** Built with React Three Fiber. A spatial visualization of the Nexus Corporate Tower showing real-time airflow, server racks, and "Critical Hold Mode" locks.
- **"Judge Mode" Stress Test:** Simulates a catastrophic 41°C heatwave to prove the AI's real-time reactive capabilities in averting safety risks.
- **Discomfort Ping:** A feedback loop where occupants can flag "Too Hot" or "Too Cold", directly penalizing the RL agent and adjusting setpoints via BACnet/IP.
- **Energy Analytics:** Real-time 24h graphs tracking fixed 22°C baseline against the AI-optimized energy curve.

---

## 🛠️ Architecture & Tech Stack

- **Frontend Core:** React 18 + Vite
- **Styling:** Tailwind CSS (Dark-themed, glassmorphism UI)
- **3D Graphics Engine:** React Three Fiber & Three.js
- **State Management:** Zustand
- **Data Visualization:** Recharts
- **Simulation Engine:** Custom JavaScript engine (`simulator.js`) utilizing mathematical heuristics to mimic a live Proximal Policy Optimization (PPO) Reinforcement Learning model.
- **Icons:** Lucide React

---

## 📐 Engineering Standards Integrated

- **ASHRAE 55-2010:** Adaptive thermal comfort model and PMV/PPD calculations.
- **ASHRAE 62.1:** Ventilation and indoor air quality standards.
- **ISO 7730:** Ergonomics of the thermal environment.
- **India CEA 2023:** CO₂ emissions factor (0.82 kg CO₂/kWh).
- **BACnet/IP & Modbus RTU:** Industry-standard building communication protocols.

---

## 💻 How to Run Locally

### 1. Build the 3D Engine
The 3D Digital Twin was compiled and deployed to the frontend public directory. If you make changes to the 3D model, rebuild it:
```bash
cd hvac_3D_model
npm install
npm run build
# Copy dist to frontend/public/3d
```

### 2. Start the Main Dashboard
```bash
cd frontend
npm install
npm run dev
```
The application will be available at `http://localhost:5173`.
