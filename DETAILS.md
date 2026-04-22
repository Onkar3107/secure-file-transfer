# Secure File Transfer (SFT) - Technical Details & Testing Guide

This document provides a comprehensive overview of how to run the platform locally, and thoroughly explains the underlying security folders (`attacks`, `certs`, `scratch`, `tests`) used to validate the system's defenses.

---

## 1. How to Run the Platform Locally

The platform is split into a Node.js API (`/backend`) and a React SPA (`/frontend`). You must run both concurrently.

### A. Start the Backend
1. Open a terminal and navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Ensure you have your `.env` file configured. It must contain:
   ```env
   PORT=4433
   JWT_SECRET=your_super_secret_jwt_string
   ```
3. Install dependencies and start the server:
   ```bash
   npm install
   node src/server.js
   ```
   *The server will securely listen on `https://0.0.0.0:4433`.*

### B. Start the React Frontend
1. Open a **second terminal** and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install dependencies and start the Vite development server:
   ```bash
   npm install
   npm run dev
   ```
3. Open your browser to `http://localhost:5173`. The Vite proxy will automatically route all `/api` and `/auth` requests securely to your backend.

---

## 2. Understanding the Core Security Folders

Located inside the `/backend` directory, you will find several folders dedicated strictly to security enforcement and vulnerability testing.

### 📁 `certs/` (TLS Encryption)
**Purpose:** Contains the Cryptographic Keys used to establish HTTPS (TLS 1.3) connections.
- **`server.key`**: The private RSA key. This must *never* be shared or exposed.
- **`server.crt`**: The self-signed X.509 public certificate.
- **Why it matters:** Even before our End-to-End Encryption (E2EE) kicks in, the `certs` ensure that the physical network tunnel between the browser and the Node.js server is completely unreadable to ISPs or packet sniffers.

### 📁 `attacks/` (Vulnerability Simulators)
**Purpose:** Contains individual Node.js scripts designed to simulate real-world cyber attacks against the SFT API. Running these scripts proves that the security architecture holds up under active threat.

1. **`packet_sniffing.js`**
   - **Simulation:** Acts as an attacker intercepting the `/upload` network request payload.
   - **Result:** Proves that even if the TLS layer is stripped, the attacker only sees `AES-GCM` ciphertext and an encrypted `Session Key`. They cannot extract the original file.

2. **`mitm.js` (Man-in-the-Middle)**
   - **Simulation:** Attempts to intercept the client's request by swapping out the RSA Public Key with the attacker's own public key.
   - **Result:** Fails because the architecture requires strict certificate pinning and E2EE trust validation.

3. **`replay_attack.js`**
   - **Simulation:** Captures a legitimate, authorized file upload request and attempts to send it a second time to overwrite or flood the server.
   - **Result:** The backend `preventReplay` middleware detects the reused `nonce` (Number Used Once) and `timestamp` combination, immediately rejecting the duplicate request with a `403 Forbidden`.

4. **`tampering_attack.js`**
   - **Simulation:** Takes a legitimate encrypted payload and flips a few bits (or changes the hash) in transit before it reaches the server.
   - **Result:** Fails. The `AES-GCM` authentication tag and the `SHA-256` End-to-End integrity hash mathematically mismatch on the server, causing the upload to be instantly aborted.

### 📁 `tests/` (Automated E2E Testing)
**Purpose:** Programmatic verification of the standard user flows without needing the React UI.
- **`run_tests.js`**: An automated suite that registers a test user, completes the MFA flow, encrypts a file, uploads it, downloads it, and decrypts it. 
- **`client.js`**: Contains the programmatic equivalent of the Web Crypto API logic (using `node-forge` and Node's native `crypto` module) to mimic a legitimate browser client during testing.

### 📁 `scratch/` (Development Sandbox)
**Purpose:** A temporary playground for testing isolated API integrations.
- **`test_otplib.js`**: A script we used during development to verify that the TOTP (Time-based One-Time Password) MFA logic correctly generated and validated 30-second codes matching Google Authenticator specifications.
