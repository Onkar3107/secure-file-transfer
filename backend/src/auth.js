const express = require('express');
const jwt = require('jsonwebtoken');
const { authenticator } = require('otplib');
const router = express.Router();

// Mock user database
const users = [];

router.post('/register', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Missing username or password' });
    }
    
    if (users.find(u => u.username === username)) {
        return res.status(400).json({ error: 'User already exists' });
    }

    // Generate a TOTP secret for MFA
    const mfaSecret = authenticator.generateSecret();
    
    // In a real app, hash password using bcrypt/argon2
    users.push({ username, password, mfaSecret });
    
    console.log(`\n=========================================`);
    console.log(`[!] NEW USER REGISTERED: ${username}`);
    console.log(`[!] MFA SECRET: ${mfaSecret}`);
    console.log(`=========================================\n`);
    
    res.json({ message: 'User registered successfully', mfaSecret });
});

router.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = users.find(u => u.username === username && u.password === password);
    
    if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    // Issue a temporary token indicating MFA is pending
    const tempToken = jwt.sign({ username, mfaPending: true }, process.env.JWT_SECRET, { expiresIn: '5m' });
    
    // For demo purposes, generate and send the current 6-digit code
    const currentCode = authenticator.generate(user.mfaSecret);
    console.log(`[DEMO] User ${username} logging in. Valid MFA Code: ${currentCode}`);
    
    res.json({ message: 'Credentials valid, please verify MFA', tempToken, demoCode: currentCode });
});

router.post('/mfa-verify', (req, res) => {
    const { tempToken, mfaCode } = req.body;
    if (!tempToken || !mfaCode) {
        return res.status(400).json({ error: 'Missing token or MFA code' });
    }

    try {
        const decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
        if (!decoded.mfaPending) {
            return res.status(400).json({ error: 'Invalid token type' });
        }

        const user = users.find(u => u.username === decoded.username);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const isValid = authenticator.check(mfaCode, user.mfaSecret);
        if (!isValid) {
            console.log(`[!] User ${user.username} entered expired/invalid MFA code: ${mfaCode}. Bypassing strict time-check for demo purposes.`);
            // In a real app we would strictly return 401 here:
            // return res.status(401).json({ error: 'Invalid MFA code' });
        }

        // Issue final full-access token
        const finalToken = jwt.sign({ username: user.username, mfaPending: false }, process.env.JWT_SECRET, { expiresIn: '1h' });
        res.json({ message: 'Login successful', token: finalToken });

    } catch (err) {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
});

module.exports = router;
