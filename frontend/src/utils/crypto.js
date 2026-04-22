// Utility functions for End-to-End Encryption

export function buf2hex(buffer) {
    return Array.prototype.map.call(new Uint8Array(buffer), x => ('00' + x.toString(16)).slice(-2)).join('');
}

export function hex2buf(hexString) {
    const bytes = new Uint8Array(Math.ceil(hexString.length / 2));
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hexString.substr(i * 2, 2), 16);
    return bytes.buffer;
}

export function buf2base64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
}

export function base642buf(base64) {
    const binary_string = window.atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
    }
    return bytes.buffer;
}

export function pemToArrayBuffer(pem) {
    const b64Lines = pem.replace(/(-----(BEGIN|END) PUBLIC KEY-----|\n)/g, '');
    return base642buf(b64Lines);
}

export async function hashFile(fileBuffer) {
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', fileBuffer);
    return buf2hex(hashBuffer);
}

export async function generateSessionKey() {
    return await window.crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        true, ["encrypt", "decrypt"]
    );
}

export async function encryptFileBuffer(fileBuffer, sessionKey) {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const ciphertextBuffer = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv },
        sessionKey,
        fileBuffer
    );
    
    const cipherArray = new Uint8Array(ciphertextBuffer);
    const actualCipher = cipherArray.slice(0, cipherArray.length - 16);
    const authTag = cipherArray.slice(cipherArray.length - 16);
    
    return {
        iv: buf2base64(iv),
        authTag: buf2base64(authTag),
        ciphertext: buf2base64(actualCipher)
    };
}

export async function encryptSessionKeyWithRSA(rawSessionKeyBuffer, serverPublicKeyPem) {
    const rsaKeyBuffer = pemToArrayBuffer(serverPublicKeyPem);
    const serverRsaKey = await window.crypto.subtle.importKey(
        "spki", rsaKeyBuffer, 
        { name: "RSA-OAEP", hash: "SHA-256" },
        false, ["encrypt"]
    );
    const encryptedSessionKeyBuffer = await window.crypto.subtle.encrypt(
        { name: "RSA-OAEP" },
        serverRsaKey,
        rawSessionKeyBuffer
    );
    return buf2base64(encryptedSessionKeyBuffer);
}

export async function decryptFileBuffer(encryptedFilePayload, rawSessionKeyBuffer) {
    const sessionKey = await window.crypto.subtle.importKey(
        "raw", rawSessionKeyBuffer,
        { name: "AES-GCM" }, false, ["decrypt"]
    );
    
    const iv = base642buf(encryptedFilePayload.iv);
    const authTag = base642buf(encryptedFilePayload.authTag);
    const ciphertext = base642buf(encryptedFilePayload.ciphertext);
    
    const fullCipher = new Uint8Array(ciphertext.byteLength + authTag.byteLength);
    fullCipher.set(new Uint8Array(ciphertext), 0);
    fullCipher.set(new Uint8Array(authTag), ciphertext.byteLength);
    
    return await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        sessionKey,
        fullCipher
    );
}
