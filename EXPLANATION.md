# Secure File Transfer System (SFT) - EXPLANATION

## A. System Architecture

The Secure File Transfer (SFT) System is built using a modern decoupled architecture, segmented into three main areas of responsibility: the **Client**, the **Backend Server**, and the **Storage Layer**.

### Components
1. **Client**: Responsible for encrypting files *before* they leave the device (end-to-end intent), validating server certificates to prevent MITM attacks, and managing the initial handshake.
2. **Backend Server (Node.js + Express)**: Acts as the gatekeeper. It enforces authentication (JWT + MFA), defends against replay attacks via Nonce and Timestamp validation, and validates the integrity of incoming data before handing it to the storage layer.
3. **Storage Layer**: A generic storage backend (implemented in-memory for this demonstration) that holds only cipher-text. It never possesses the means to decrypt the data autonomously.

### Data Flow (End-to-End)
1. **User Selection**: The user selects a file for upload.
2. **Key Generation**: The client securely generates a strong, random AES-256 session key.
3. **File Encryption**: The client encrypts the file payload using `AES-256-GCM` with the generated session key.
4. **Key Exchange**: The client encrypts the AES session key using the server's RSA Public Key (`RSA-OAEP`).
5. **Transmission**: The encrypted payload, the RSA-encrypted session key, an original SHA-256 hash, a random nonce, and a timestamp are sent to the backend over a secure `HTTPS (TLS 1.3)` connection.
6. **Backend Processing**: The server decrypts the session key, verifies the AES-GCM authentication tag and the SHA-256 hash to ensure no tampering occurred in transit, and checks the nonce/timestamp to ensure the request is not a replay attack.
7. **Storage**: The server saves the encrypted file payload.
8. **Download**: The client requests the file, receives the encrypted payload, and decrypts it using the session key.

---

## B. Security Guarantees

1. **Confidentiality**
   - Achieved through a hybrid combination of `AES-256-GCM` for file payloads and `HTTPS (TLS 1.3)` for network transport. Data is mathematically infeasible to read without the session key, and the session key is securely wrapped by RSA.
2. **Integrity**
   - The primary layer is the `AES-GCM Authentication Tag`, which provides transport-level integrity for the cipher-text. The secondary layer is a `SHA-256 Hash` of the plaintext data, ensuring the decrypted data perfectly matches the original file (End-to-End verification).
3. **Authentication**
   - A robust dual-layered approach combining a short-lived `JWT (JSON Web Token)` with `MFA (Time-Based One-Time Password / TOTP)`. This guarantees that compromised passwords alone are insufficient to gain access.
4. **Non-repudiation**
   - Every file transfer is strongly tied to an authenticated identity (via JWT) and unique cryptographic parameters (Nonce, Timestamp, Session Key). This makes it practically impossible for a user to deny having initiated a specific, successfully processed upload.

---

## C. Attack Resistance Explanation

### 1. Packet Sniffing
- **What the attacker tries**: To capture network packets using tools like Wireshark or `tcpdump` to extract sensitive files or credentials.
- **Why it fails**: All application data is wrapped in `TLS 1.3` before it hits the network layer. Even if TLS were hypothetically stripped, the inner payload is encrypted with `AES-256-GCM`.
- **Mechanism**: TLS Encryption + Application-Layer AES-GCM.

### 2. Man-in-the-Middle (MITM)
- **What the attacker tries**: To intercept the connection by acting as a proxy between the client and server, presenting their own TLS certificate to decrypt the traffic.
- **Why it fails**: The client utilizes **Certificate Pinning** (`rejectUnauthorized: true` with a strictly defined CA/Cert). If the certificate does not mathematically match the pinned expected certificate, the TLS handshake is immediately aborted.
- **Mechanism**: Strict TLS Certificate Validation.

### 3. Replay Attack
- **What the attacker tries**: To capture a valid, fully authenticated request (e.g., a file upload or a download command) and re-send it exactly as-is at a later time to trigger unintended duplicate actions.
- **Why it fails**: The server tracks a cryptographically secure `nonce` (Number Used Once) tied to a specific `timestamp`. If a request arrives with an old timestamp, it is rejected as expired. If it arrives with a valid timestamp but a `nonce` that the server has already seen in its cache, it is rejected as a replay.
- **Mechanism**: Temporal Nonces with strict TTL tracking.

### 4. Tampering Attack
- **What the attacker tries**: To modify bits within the encrypted payload in transit (e.g., flipping bits to alter a financial document's numbers), hoping the server blindly accepts and stores the corrupted data.
- **Why it fails**: `AES-256-GCM` is an Authenticated Encryption with Associated Data (AEAD) cipher. It generates an Authentication Tag during encryption. If even a single bit of the cipher-text is altered, the decryption algorithm will fail to validate the Authentication Tag and instantly abort.
- **Mechanism**: AES-GCM Auth Tag and SHA-256 integrity hash.

---

## D. Cryptography Details

- **Why AES-GCM (Not CBC)**: AES in Cipher Block Chaining (CBC) mode requires manual padding and does not natively guarantee integrity, making it vulnerable to padding oracle attacks. Galois/Counter Mode (GCM) is an AEAD cipher that provides both confidentiality and data authenticity simultaneously.
- **Why RSA/ECC for Key Exchange**: Symmetric keys (AES) are fast but difficult to share securely. Asymmetric keys (RSA/ECC) are slow but solve the secure distribution problem. We use RSA to securely hand the AES session key to the server over an untrusted channel.
- **What is an IV, Nonce, Auth Tag**:
  - `IV (Initialization Vector)`: Adds randomness so that encrypting the same file twice produces completely different cipher-texts.
  - `Nonce`: A random value used once in a protocol to prevent replay attacks.
  - `Auth Tag`: A cryptographic checksum generated by GCM to ensure the cipher-text hasn't been altered.
- **Session Key Generation and Destruction**: A unique AES-256 key is generated by the client using a secure PRNG (`crypto.randomBytes`) for *each individual file transfer*. Once the file is processed and encrypted/decrypted, the key is wiped from memory, ensuring a compromised future key cannot decrypt past files.

---

## E. Protocol Decisions

- **HTTPS (TLS 1.3) vs SFTP vs FTPS**:
  - **HTTPS**: Chosen for this system because it is universally supported, easily passes through corporate firewalls (Port 443), and integrates seamlessly with RESTful APIs and modern web identity providers.
  - **SFTP**: Excellent for backend server-to-server transfers via SSH, but lacks native HTTP semantics for rich API interactions.
  - **FTPS**: Often complex to implement due to its requirement for multiple open ports (control channel vs. data channel), which frequently causes firewall issues.

---

## F. Key Management

- **Storage**: In this demonstration, keys are loaded from local files or `.env` variables. In production, Server Private RSA keys must be stored in a **Hardware Security Module (HSM)** or a managed Key Management Service (AWS KMS / Azure Key Vault).
- **Rotation Strategy**: Symmetric session keys are rotated naturally (a new one per file). Asymmetric server keys should be rotated every 90 days.
- **Risks of Poor Key Handling**: If the server's private RSA key is leaked, an attacker who has recorded past network traffic (sniffing) could retroactively decrypt the AES session keys, thereby decrypting all historical files.

---

## G. Limitations

- **No Perfect Forward Secrecy (PFS) in Payload**: Because we use standard RSA to encrypt the session key in the application layer, full PFS is not achieved for the payload itself. If the RSA key is compromised, past session keys are exposed. Switching to ECDH (Elliptic-Curve Diffie-Hellman) for application-layer key agreement would solve this.
- **In-Memory Nonce Tracking**: The current implementation stores used nonces in the Node.js memory. This will fail in a multi-instance (load-balanced) deployment. Production requires a centralized Redis cluster for nonce tracking.
- **Self-Signed Certificates**: The demonstration uses self-signed certificates. A production environment must use certificates issued by a trusted Certificate Authority (CA) like Let's Encrypt.
- **Local Key Storage**: `.env` and local `.key` files are used for development simplicity, which does not provide hardware-level isolation.
