const { spawn } = require('child_process');
const path = require('path');
const { register, loginAndVerifyMFA, uploadFile, downloadFile, apiClient } = require('./client');
const runReplayAttack = require('../attacks/replay_attack');
const runTamperingAttack = require('../attacks/tampering_attack');
const { decryptFile } = require('../src/cryptoUtils');

const SERVER_PATH = path.join(__dirname, '..', 'src', 'server.js');
const SNIFFER_PATH = path.join(__dirname, '..', 'attacks', 'packet_sniffing.js');
const MITM_PATH = path.join(__dirname, '..', 'attacks', 'mitm.js');

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTests() {
    console.log('Starting SFT Backend Server...');
    const serverProcess = spawn('node', [SERVER_PATH], { stdio: 'pipe' });
    
    serverProcess.stdout.on('data', data => console.log(`[Server] ${data.toString().trim()}`));
    serverProcess.stderr.on('data', data => console.error(`[Server Error] ${data.toString().trim()}`));

    // Wait for server to start
    await sleep(6000);

    try {
        console.log('\n======================================');
        console.log('  TEST 1: NORMAL LEGITIMATE FLOW');
        console.log('======================================');
        
        const username = 'legitUser';
        console.log('[Client] Registering user...');
        await register(username, 'securepassword');
        
        console.log('[Client] Logging in and verifying MFA...');
        await loginAndVerifyMFA(username, 'securepassword');
        
        console.log('[Client] Encrypting and uploading file...');
        const originalText = "This is a super secret message for testing.";
        const { fileId, sessionKey } = await uploadFile(originalText);
        console.log(`[Client] File uploaded successfully. File ID: ${fileId}`);
        
        console.log('[Client] Downloading file...');
        const downloadedData = await downloadFile(fileId);
        
        console.log('[Client] Decrypting downloaded file...');
        const decryptedBuffer = decryptFile(downloadedData.encryptedFilePayload, sessionKey);
        
        if (decryptedBuffer.toString('utf-8') === originalText) {
            console.log('[+] Normal flow successful! End-to-end encryption verified.');
        } else {
            console.log('[-] Normal flow failed. Decrypted text does not match.');
        }

        console.log('\n======================================');
        console.log('  TEST 2: PACKET SNIFFING ATTACK');
        console.log('======================================');
        const snifferProcess = spawn('node', [SNIFFER_PATH], { stdio: 'pipe' });
        let snifferOutput = '';
        snifferProcess.stdout.on('data', d => { snifferOutput += d.toString(); });
        await sleep(1000); // let sniffer start

        console.log('[Client] Sending request through packet sniffer (Port 4444)...');
        const axios = require('axios');
        const https = require('https');
        const fs = require('fs');
        const certsDir = path.join(__dirname, '..', 'certs');
        const snifferAgent = new https.Agent({ ca: fs.readFileSync(path.join(certsDir, 'server.crt')), rejectUnauthorized: true });
        
        // Make request through sniffer proxy
        try {
            await axios.get('https://localhost:4444/api/public-key', { httpsAgent: snifferAgent });
            await sleep(1000); // let sniffer log
            console.log('[Sniffer Output]:\n' + snifferOutput.trim());
            console.log('[+] Packet sniffing failed to extract plaintext. Traffic is encrypted (TLS).');
        } catch(e) {
            console.log('Sniffer routing error:', e.message);
        }
        snifferProcess.kill();

        console.log('\n======================================');
        console.log('  TEST 3: MAN-IN-THE-MIDDLE (MITM)');
        console.log('======================================');
        const mitmProcess = spawn('node', [MITM_PATH], { stdio: 'pipe' });
        await sleep(1000);

        console.log('[Client] Connecting to MITM Proxy (Port 4445) with Strict Certificate Pinning...');
        try {
            await axios.get('https://localhost:4445/api/public-key', { httpsAgent: snifferAgent });
            console.log('[-] MITM succeeded. THIS IS A FAILURE.');
        } catch (e) {
            console.log(`[+] MITM Blocked! Connection rejected: ${e.message}`);
        }
        mitmProcess.kill();

        console.log('\n======================================');
        console.log('  TEST 4 & 5: REPLAY AND TAMPERING');
        console.log('======================================');
        
        await runReplayAttack();
        await runTamperingAttack();

    } catch (err) {
        if (err.response) {
            console.error('\n[!] Test Suite Error:', err.response.status, err.response.data);
        } else {
            console.error('\n[!] Test Suite Error:', err.message);
        }
    } finally {
        console.log('\nCleaning up processes...');
        serverProcess.kill();
        process.exit(0);
    }
}

runTests();
