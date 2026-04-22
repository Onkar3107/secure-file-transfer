require('dotenv').config();
const express = require('express');
const https = require('https');
const fs = require('fs');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');

const authRoutes = require('./auth');
const fileRoutes = require('./files');

const app = express();

// Hardening Measures
app.use(helmet()); 
app.use(cors({ origin: ['http://localhost:5173', 'http://127.0.0.1:5173'], credentials: true }));
app.use(express.json({ limit: '50mb' })); // Allow larger payloads for files
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/auth', authRoutes);
app.use('/api', fileRoutes);

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'Secure Backend is running' });
});

// Load SSL/TLS certificates
const certsDir = path.join(__dirname, '..', 'certs');
const options = {
    key: fs.readFileSync(path.join(certsDir, 'server.key')),
    cert: fs.readFileSync(path.join(certsDir, 'server.crt')),
    // Enforce strong cipher suites and TLS 1.3/1.2
    ciphers: [
        "ECDHE-RSA-AES256-GCM-SHA384",
        "ECDHE-ECDSA-AES256-GCM-SHA384",
        "ECDHE-RSA-AES128-GCM-SHA256",
        "ECDHE-ECDSA-AES128-GCM-SHA256"
    ].join(':'),
    honorCipherOrder: true,
    minVersion: 'TLSv1.2'
};

const PORT = process.env.PORT || 4433;

https.createServer(options, app).listen(PORT, '0.0.0.0', () => {
    console.log(`\n=========================================`);
    console.log(`Secure server listening on port ${PORT}`);
    console.log(`\nTo access from this PC, go to:`);
    console.log(`  https://localhost:${PORT}`);
    
    console.log(`\nTo access from another PC on the same network, go to:`);
    const { networkInterfaces } = require('os');
    const nets = networkInterfaces();
    for (const name of Object.keys(nets)) {
        for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) {
                console.log(`  https://${net.address}:${PORT}`);
            }
        }
    }
    console.log(`=========================================\n`);
});
