# Walkthrough: React + Node.js Full-Stack Rewrite

As requested, I have completely deleted the old vanilla JS implementations and rewritten the project into a modern, production-grade **Full-Stack Application** featuring a dedicated React frontend and a Node.js API backend.

## Project Structure

The project has been refactored into a clear monorepo architecture:

### 1. `/backend` (Node.js + Express)
- The core API responsible for authentication, rate limiting, replay attack prevention, and encrypted storage.
- Listens on `https://0.0.0.0:4433` using self-signed TLS certificates.
- Completely unaware of any frontend styling or delivery.

### 2. `/frontend` (React + Vite)
- A modern Single Page Application providing a stunning user interface built with glassmorphism and modern styling (`index.css`).
- Contains all **End-to-End Encryption** logic natively within the browser using the Web Crypto API (`window.crypto.subtle`).
- Uses Vite's built-in proxy proxying `/api` and `/auth` routes to seamlessly bridge the gap between `http://localhost:5173` and the secure backend `https://localhost:4433`.

## True End-to-End Encryption (E2EE)
Despite moving to React, the strict security guarantees hold firm:
- `frontend/src/utils/crypto.js` generates AES-256-GCM session keys, encrypts the file before it leaves the browser, and hashes the plaintext file.
- It encrypts the session key using the server's RSA Public Key.
- Upon downloading, the React app decrypts the file payload entirely in the browser memory and serves a Blob download directly to the user.

## How to Run & Test

You now need to run two terminal processes:

### Step 1: Start the Secure Backend
Open a terminal in the root folder (`CNS ISE`) and run:
```bash
cd backend
node src/server.js
```

### Step 2: Start the React Frontend
Open a *second* terminal in the root folder and run:
```bash
cd frontend
npm run dev
```

### Step 3: Use the Platform
1. Open your browser and navigate to the local React server URL (e.g., `http://localhost:5173`).
2. Register a user (the MFA secret will print in your backend console window).
3. Log in using your credentials and the MFA code (use an authenticator app or script to generate it from the secret).
4. Upload a file. The React app will encrypt it and give you the `File ID` and `Session Key`.
5. Enter the `File ID` and `Session Key` into the download section to reverse the process!
