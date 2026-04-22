const jwt = require('jsonwebtoken');

// In-memory store for used nonces (In production, use Redis with TTL)
const usedNonces = new Set();
const NONCE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function verifyJWT(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
}

function preventReplay(req, res, next) {
    const { nonce, timestamp } = req.body;
    
    if (!nonce || !timestamp) {
        return res.status(400).json({ error: 'Missing nonce or timestamp for replay protection' });
    }

    const now = Date.now();
    const reqTime = parseInt(timestamp, 10);
    
    if (isNaN(reqTime)) {
        return res.status(400).json({ error: 'Invalid timestamp format' });
    }

    // Check if timestamp is too old (e.g., > 5 mins) or in the future
    if (Math.abs(now - reqTime) > NONCE_TTL_MS) {
        return res.status(401).json({ error: 'Request expired (timestamp too old or out of sync)' });
    }

    // Check if nonce has already been used
    if (usedNonces.has(nonce)) {
        return res.status(401).json({ error: 'Replay attack detected: Nonce already used' });
    }

    // Store nonce
    usedNonces.add(nonce);

    // Clean up nonce after TTL to avoid memory leak
    setTimeout(() => {
        usedNonces.delete(nonce);
    }, NONCE_TTL_MS);

    next();
}

module.exports = {
    verifyJWT,
    preventReplay
};
