# DeltaPing - Advanced Uptime Monitor & Anti-Sleep Cloud Engine

> **Crafted by:** [Dhruv Itwala](https://dhruv-itwala-portfolio.onrender.com/)  
> **Architecture:** Pure MERN Stack (100% JavaScript, Strictly NO TypeScript, Strictly NO Python)  
> **Styling:** Strictly CSS Modules (`*.module.css`) with Centralized Design Tokens (`variables.css`)  
> **License:** MIT

---

## ⚡ What is DeltaPing?

**DeltaPing** is a high-performance synthetic uptime monitor and cloud keep-alive platform designed as a modern, developer-centric alternative to UptimeRobot.

While traditional monitors only check if an endpoint is alive, DeltaPing's primary superpower is its **Anti-Sleep Keep-Alive Engine**:

- **Render Anti-Sleep Preset**: Automatically sends lightweight `HEAD` requests every 14 minutes to prevent Render free-tier web services from sleeping after 15 minutes of inactivity.
- **Self-Keep-Alive Engine**: When deployed on Render, DeltaPing's backend pings **itself** every 12 minutes (`selfKeepAliveService.js`), guaranteeing your monitoring infrastructure **never goes to sleep and stays warm 24/7 at $0 cost**.
- **Cold-Boot Detection**: Flags when an endpoint takes >18 seconds to wake from sleep (`isColdBoot: true`), distinguishing between cold container boots and server crashes.
- **Quota Preserver (Active Hours)**: Allows setting daytime operating windows (e.g., 08:00 AM – 11:00 PM) to preserve Render's free 750 monthly hours.
- **Dedicated Admin Control Center**: Gated to `role: 'admin'`, supervising global tenants, user moderation, worker queue memory, and pings throughput.
- **Incident Email Alerts**: Automated outage and recovery notifications powered by **Resend** or **EmailJS**.

---

## 📁 Repository Structure

```
DeltaPing/
├── backend/            # Express API, MongoDB Mongoose, Probe Runner, Self-Pinger
│   ├── config/         # MongoDB Atlas connection (db.js)
│   ├── controllers/    # authController, monitorController, adminController
│   ├── middleware/     # authMiddleware, adminMiddleware
│   ├── models/         # User, Monitor, Heartbeat (30-day TTL), Incident, AlertChannel
│   ├── routes/         # authRoutes, monitorRoutes, adminRoutes
│   ├── services/       # probeService, schedulerService, selfKeepAliveService, emailAlertService
│   ├── render.yaml     # Render Blueprint deployment definition
│   └── server.js       # Entry point
│
├── frontend/           # Main User Web App (React 18 + Vite + module.css)
│   ├── src/
│   │   ├── components/ # StatusBadge, MonitorModal (Render preset), Navbar
│   │   ├── context/    # AuthContext (delta-react-google-authentication)
│   │   ├── pages/      # LoginPage, DashboardPage, MonitorDetailPage
│   │   └── styles/     # variables.css (design tokens), globals.css
│   └── vercel.json     # Vercel deployment configuration
│
└── admin/              # Dedicated Admin Control Center (React 18 + Vite + module.css)
    ├── src/
    │   ├── context/    # AdminAuthContext (strict role: 'admin' check)
    │   ├── pages/      # AdminLogin, AdminUsers (moderation), AdminMonitors
    │   └── styles/     # variables.css, globals.css
    └── vercel.json     # Vercel deployment configuration
```

---

## 🚀 Quick Start Guide

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
# Fill in your MONGO_URI, JWT_SECRET, GOOGLE_CLIENT_ID, and GOOGLE_CLIENT_SECRET
npm install
npm run dev
```

### 2. Frontend Setup (User Portal)

```bash
cd frontend
npm install
npm run dev
# Opens on http://localhost:5173
```

### 3. Admin Panel Setup

```bash
cd admin
npm install
npm run dev
# Opens on http://localhost:5174
```

---

## 🌐 Production Deployment

### 1. Backend on Render

1. Push this repository to GitHub.
2. In Render, select **New Web Service** and point to the `backend/` directory (or use `render.yaml`).
3. Set your environment variables:
   - `MONGO_URI`: Your MongoDB Atlas connection string.
   - `JWT_SECRET`: Any random 64-character secret.
   - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`: From Google Cloud Console.
   - `RESEND_API_KEY`: For incident email alerts.
   - `ENABLE_SELF_PING`: `true` (Render provides `RENDER_EXTERNAL_URL` automatically so it self-pings every 12 mins!).

### 2. Frontend & Admin on Vercel

1. Import the repository into Vercel.
2. For the main app: set **Root Directory** to `frontend/`.
3. For the admin panel: create a separate project and set **Root Directory** to `admin/`.
4. Add environment variable `VITE_BACKEND_URL`: `https://your-backend.onrender.com` (or `https://deltaping.smcreatives.in` if hosting backend on Termux).

### 3. Android Termux + Cloudflare Tunnel Backend (`deltaping.smcreatives.in`)

Only `backend/` runs on the Android Termux device (`frontend/` and `admin/` stay on Vercel):

1. Clone the repo inside Termux and enter `backend/`:
   ```bash
   cd backend
   bash install.sh
   ```
2. Configure `backend/config.env` (`PUBLIC_DOMAIN`, `CLOUDFLARE_TUNNEL_TOKEN`, `PORT=5000`) and `backend/.env`.
3. Start the backend + Cloudflare Tunnel (automatically reuses an existing `cloudflared` process if already running on the device):
   ```bash
   bash start.sh
   ```
4. To pull the latest GitHub updates cleanly without touching your `.env` configs or `node_modules`:
   ```bash
   bash update.sh
   ```

---

## 👨‍💻 Developer Attribution

- **Lead Engineer:** [Dhruv Itwala](https://dhruv-itwala-portfolio.onrender.com/)
- **GitHub:** [github.com/Dhruv-Itwala](https://github.com/Dhruv-Itwala)
- **LinkedIn:** [linkedin.com/in/dhruv-itwala](https://www.linkedin.com/in/dhruv-itwala/)
- **Instagram:** [@itwala_dhruv](https://www.instagram.com/itwala_dhruv)
