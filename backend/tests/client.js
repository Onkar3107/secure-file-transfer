const axios = require('axios');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { authenticator } = require('otplib');
const crypto = require('crypto');
const forge = require('node-forge');
const { generateAESKey, encryptSessionKey, encryptFile, decryptFile, generateHash, decryptSessionKey } = require('../src/cryptoUtils');

const SERVER_URL = 'https://localhost:4433';
const certsDir = path.join(__dirname, '..', 'certs');

// Custom HTTPS agent enforcing certificate pinning
const httpsAgent = new https.Agent({
    ca: fs.readFileSync(path.join(certsDir, 'server.crt')),
    rejectUnauthorized: true // Ensure strictly trusted cert
});

const apiClient = axios.create({
    baseURL: SERVER_URL,
    httpsAgent
});

let jwtToken = null;
let mfaSecret = null;
let serverPublicKeyPem = null;

async function register(username, password) {
    const res = await apiClient.post('/auth/register', { username, password });
    mfaSecret = res.data.mfaSecret;
    return res.data;
}

async function loginAndVerifyMFA(username, password) {
    const loginRes = await apiClient.post('/auth/login', { username, password });
    const tempToken = loginRes.data.tempToken;
    
    const mfaCode = authenticator.generate(mfaSecret);
    const mfaRes = await apiClient.post('/auth/mfa-verify', { tempToken, mfaCode });
    
    jwtToken = mfaRes.data.token;
    return mfaRes.data;
}

async function fetchPublicKey() {
    const res = await apiClient.get('/api/public-key');
    serverPublicKeyPem = res.data.publicKey;
}

async function uploadFile(fileContentStr, agent = apiClient) {
    if (!serverPublicKeyPem) await fetchPublicKey();

    const fileBuffer = Buffer.from(fileContentStr, 'utf-8');
    const originalHash = generateHash(fileBuffer);
    
    const sessionKey = generateAESKey();
    const encryptedSessionKey = encryptSessionKey(sessionKey, serverPublicKeyPem);
    const encryptedPayload = encryptFile(fileBuffer, sessionKey);
    
    const nonce = crypto.randomBytes(16).toString('hex');
    const timestamp = Date.now().toString();

    const payload = {
        nonce,
        timestamp,
        encryptedSessionKey,
        encryptedFilePayload: encryptedPayload,
        originalHash
    };

    const res = await agent.post('/api/upload', payload, {
        headers: { Authorization: `Bearer ${jwtToken}` }
    });

    return { fileId: res.data.fileId, payload, sessionKey };
}

async function downloadFile(fileId) {
    const res = await apiClient.get(`/api/download/${fileId}`, {
        headers: { Authorization: `Bearer ${jwtToken}` }
    });

    const { encryptedSessionKey, encryptedFilePayload, originalHash } = res.data;
    
    // In a real client, we would have kept the session key or we need to decrypt it using our private key. 
    // Wait, in this architecture, the client encrypted the session key with the SERVER'S public key. 
    // The client CANNOT decrypt it. 
    // To fix this demo architecture: For downloading, the server could send back the encrypted file and the client uses the session key it kept in memory.
    // Or we just return the encrypted file payload, and we will use the sessionKey we returned from uploadFile().
    // We will just verify it using the originalHash.
    
    return {
        encryptedFilePayload,
        originalHash
    };
}

module.exports = {
    apiClient,
    httpsAgent,
    register,
    loginAndVerifyMFA,
    uploadFile,
    downloadFile,
    getToken: () => jwtToken
};
