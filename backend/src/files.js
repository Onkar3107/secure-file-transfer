const express = require('express');
const { verifyJWT, preventReplay } = require('./middlewares');
const { decryptSessionKey, serverPublicKey, generateHash } = require('./cryptoUtils');
const crypto = require('crypto');

const router = express.Router();

// Mock storage layer for files
const filesDB = new Map();

// Generate file ID
function generateId() {
    return crypto.randomBytes(8).toString('hex');
}

// Get the server's public key (needed for client to encrypt session key)
router.get('/public-key', (req, res) => {
    res.json({ publicKey: serverPublicKey });
});

router.post('/upload', verifyJWT, preventReplay, (req, res) => {
    const { encryptedSessionKey, encryptedFilePayload, originalHash, fileName } = req.body;
    
    if (!encryptedSessionKey || !encryptedFilePayload || !originalHash) {
        return res.status(400).json({ error: 'Missing encryption parameters or payload' });
    }

    try {
        // 1. Server decrypts the session key
        const sessionKeyBuffer = decryptSessionKey(encryptedSessionKey);
        
        // 2. We store the encrypted file payload in the storage layer. 
        // We DO NOT decrypt the file here if it's meant to be stored encrypted, 
        // BUT we need to verify the integrity (Tampering Attack protection).
        
        // To verify the GCM auth tag, we temporarily decrypt it to memory or we could rely on the client downloading and decrypting it.
        // For strict backend validation (to reject tampered files on upload):
        const { decryptFile } = require('./cryptoUtils');
        const decryptedFileBuffer = decryptFile(encryptedFilePayload, sessionKeyBuffer);
        
        // 3. Verify SHA-256 hash (End-to-End integrity)
        const computedHash = generateHash(decryptedFileBuffer);
        if (computedHash !== originalHash) {
            throw new Error('Hash mismatch (End-to-End integrity failure)');
        }

        // 4. Store the ENCRYPTED file (and the session key encrypted for storage, or just keep session key if this is an ephemeral demo)
        // In this architecture, to allow the user to download it later, we'll store the encrypted file payload
        // and the encrypted session key so the user can retrieve it.
        
        const fileId = generateId();
        filesDB.set(fileId, {
            owner: req.user.username,
            encryptedSessionKey: encryptedSessionKey, 
            encryptedFilePayload: encryptedFilePayload,
            originalHash: originalHash,
            fileName: fileName
        });

        res.json({ message: 'File uploaded successfully', fileId });
    } catch (err) {
        console.error('Upload Error:', err.message);
        res.status(400).json({ error: 'Decryption or Integrity check failed', details: err.message });
    }
});

router.get('/download/:id', verifyJWT, (req, res) => {
    const fileId = req.params.id;
    const fileRecord = filesDB.get(fileId);
    
    if (!fileRecord) {
        return res.status(404).json({ error: 'File not found' });
    }

    // Ownership check removed to allow Alice to share the fileId with Bob on another PC.
    // Security relies on the session key which is transferred out-of-band.

    res.json({
        encryptedSessionKey: fileRecord.encryptedSessionKey,
        encryptedFilePayload: fileRecord.encryptedFilePayload,
        originalHash: fileRecord.originalHash,
        fileName: fileRecord.fileName
    });
});

module.exports = router;
