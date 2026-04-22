const tls = require('tls');
const fs = require('fs');
const path = require('path');
const net = require('net');

const LOCAL_PORT = 4445;
const SERVER_PORT = 4433;

const certsDir = path.join(__dirname, '..', 'certs');

// The MITM proxy presents the *same* self-signed cert here just for the TLS termination,
// but in a real attack, it would present a DIFFERENT cert.
// Let's generate a fake cert on the fly or just use a generic config.
// For simplicity, we use the server cert but the client will reject it if we don't configure the client to trust this specific proxy cert,
// OR if the client pins the original cert and we use a newly generated one.
// We'll use node-forge to generate a FAKE cert to prove MITM fails.
const forge = require('node-forge');
const keys = forge.pki.rsa.generateKeyPair(2048);
const cert = forge.pki.createCertificate();
cert.publicKey = keys.publicKey;
cert.serialNumber = '02';
cert.validity.notBefore = new Date();
cert.validity.notAfter = new Date();
cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 1);
const attrs = [{ name: 'commonName', value: 'fake-localhost' }];
cert.setSubject(attrs);
cert.setIssuer(attrs);
cert.sign(keys.privateKey, forge.md.sha256.create());

const fakePemCert = forge.pki.certificateToPem(cert);
const fakePemKey = forge.pki.privateKeyToPem(keys.privateKey);

const options = {
    key: fakePemKey,
    cert: fakePemCert
};

const server = tls.createServer(options, (clientSocket) => {
    console.log('[MITM] Client connected via TLS (This should not happen if pinning is active).');
    
    // In a real MITM, we would decrypt here, read data, and re-encrypt to target.
    // We just close it because the goal is to see it fail at the handshake.
    clientSocket.end();
});

server.on('tlsClientError', (err, tlsSocket) => {
    console.log('\n[MITM] TLS Handshake failed (Client rejected fake certificate):');
    console.log(err.message);
});

server.listen(LOCAL_PORT, () => {
    console.log(`[MITM] Simulator listening on port ${LOCAL_PORT}`);
});
