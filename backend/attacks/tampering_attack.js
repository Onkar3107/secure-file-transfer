const { register, loginAndVerifyMFA, apiClient, getToken, fetchPublicKey } = require('../tests/client');
const { generateAESKey, encryptSessionKey, encryptFile, generateHash } = require('../src/cryptoUtils');
const crypto = require('crypto');
const axios = require('axios');

async function runTamperingAttack() {
    console.log('\n--- Running Tampering Attack Simulation ---');
    try {
        const username = 'tamperUser' + Date.now();
        await register(username, 'password123');
        await loginAndVerifyMFA(username, 'password123');

        // We fetch public key directly from API to simulate a legitimate encryption attempt
        const resKey = await apiClient.get('/api/public-key');
        const serverPublicKeyPem = resKey.data.publicKey;

        const fileBuffer = Buffer.from('Important financial document', 'utf-8');
        const originalHash = generateHash(fileBuffer);
        
        const sessionKey = generateAESKey();
        const encryptedSessionKey = encryptSessionKey(sessionKey, serverPublicKeyPem);
        
        // Encrypt legitimately
        const encryptedPayload = encryptFile(fileBuffer, sessionKey);
        
        // --- TAMPERING ---
        console.log('[Tamper] Legitimate encrypted payload created.');
        console.log('[Tamper] Modifying a few bytes of the ciphertext in transit...');
        
        let ciphertextBuffer = Buffer.from(encryptedPayload.ciphertext, 'base64');
        // flip a bit in the ciphertext
        ciphertextBuffer[0] = ciphertextBuffer[0] ^ 1; 
        
        encryptedPayload.ciphertext = ciphertextBuffer.toString('base64');

        const nonce = crypto.randomBytes(16).toString('hex');
        const timestamp = Date.now().toString();

        const payload = {
            nonce,
            timestamp,
            encryptedSessionKey,
            encryptedFilePayload: encryptedPayload,
            originalHash
        };

        console.log('[Tamper] Sending tampered payload to server...');
        try {
            await apiClient.post('/api/upload', payload, {
                headers: { Authorization: `Bearer ${getToken()}` }
            });
            console.log('[-] Tampering attack succeeded. THIS IS A FAILURE OF THE SYSTEM.');
        } catch (err) {
            console.log(`[+] Tampering attack blocked! Server responded with: ${err.response.status} - ${err.response.data.error}`);
            console.log(`[+] Server Detail: ${err.response.data.details}`);
        }

    } catch (err) {
        console.error('Error in simulation setup:', err.message);
    }
}

if (require.main === module) {
    runTamperingAttack();
}

module.exports = runTamperingAttack;
