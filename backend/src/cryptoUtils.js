const crypto = require('crypto');

// Generate RSA key pair for the server (in memory for demo)
const { publicKey: serverPublicKey, privateKey: serverPrivateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

// Helper for clients to generate a random AES session key
function generateAESKey() {
    return crypto.randomBytes(32); // 256 bits
}

// Encrypt AES session key with Server's Public RSA Key (RSA-OAEP)
function encryptSessionKey(sessionKeyBuffer, publicKeyPem) {
    return crypto.publicEncrypt({
        key: publicKeyPem,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
    }, sessionKeyBuffer).toString('base64');
}

// Decrypt AES session key with Server's Private RSA Key (RSA-OAEP)
function decryptSessionKey(encryptedSessionKeyBase64) {
    const encryptedBuffer = Buffer.from(encryptedSessionKeyBase64, 'base64');
    return crypto.privateDecrypt({
        key: serverPrivateKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
    }, encryptedBuffer);
}

// Encrypt file using AES-256-GCM
function encryptFile(fileBuffer, sessionKeyBuffer) {
    const iv = crypto.randomBytes(12); // 96-bit IV recommended for GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', sessionKeyBuffer, iv);
    
    let encrypted = cipher.update(fileBuffer);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    
    const authTag = cipher.getAuthTag();
    
    return {
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        ciphertext: encrypted.toString('base64')
    };
}

// Decrypt file using AES-256-GCM
function decryptFile(encryptedPayload, sessionKeyBuffer) {
    const iv = Buffer.from(encryptedPayload.iv, 'base64');
    const authTag = Buffer.from(encryptedPayload.authTag, 'base64');
    const ciphertext = Buffer.from(encryptedPayload.ciphertext, 'base64');
    
    const decipher = crypto.createDecipheriv('aes-256-gcm', sessionKeyBuffer, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(ciphertext);
    try {
        decrypted = Buffer.concat([decrypted, decipher.final()]);
        return decrypted;
    } catch (err) {
        throw new Error('Decryption failed: Integrity check (Auth Tag) mismatch or corrupted data.');
    }
}

// Generate SHA-256 Hash
function generateHash(dataBuffer) {
    return crypto.createHash('sha256').update(dataBuffer).digest('hex');
}

module.exports = {
    serverPublicKey,
    generateAESKey,
    encryptSessionKey,
    decryptSessionKey,
    encryptFile,
    decryptFile,
    generateHash
};
