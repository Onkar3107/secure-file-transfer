import React, { useState, useEffect, useRef } from 'react';
import api from '../api';
import { 
    buf2hex, 
    buf2base64, 
    hashFile, 
    generateSessionKey, 
    encryptFileBuffer, 
    encryptSessionKeyWithRSA, 
    decryptFileBuffer,
    hex2buf 
} from '../utils/crypto';

export default function Dashboard() {
    const [serverPublicKey, setServerPublicKey] = useState(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploadMsg, setUploadMsg] = useState({ text: '', error: false });
    const [uploadResult, setUploadResult] = useState(null);
    
    const [dlFileId, setDlFileId] = useState('');
    const [dlSessionKey, setDlSessionKey] = useState('');
    const [dlMsg, setDlMsg] = useState({ text: '', error: false });

    const fileInputRef = useRef(null);

    useEffect(() => {
        const fetchKey = async () => {
            try {
                const res = await api.get('/api/public-key');
                setServerPublicKey(res.data.publicKey);
            } catch (err) {
                console.error("Failed to fetch public key");
            }
        };
        fetchKey();
    }, []);

    const handleUpload = async () => {
        if (!selectedFile || !serverPublicKey) return;
        
        try {
            setUploadMsg({ text: 'Encrypting in browser...', error: false });
            
            const fileBuffer = await selectedFile.arrayBuffer();
            const originalHash = await hashFile(fileBuffer);
            
            const sessionKey = await generateSessionKey();
            const rawSessionKeyBuffer = await window.crypto.subtle.exportKey("raw", sessionKey);
            const rawSessionKeyHex = buf2hex(rawSessionKeyBuffer);
            
            const encryptedFilePayload = await encryptFileBuffer(fileBuffer, sessionKey);
            const encryptedSessionKey = await encryptSessionKeyWithRSA(rawSessionKeyBuffer, serverPublicKey);
            
            const nonce = buf2hex(window.crypto.getRandomValues(new Uint8Array(8)));
            const timestamp = Date.now().toString();
            
            const payload = {
                nonce, timestamp, encryptedSessionKey, encryptedFilePayload, originalHash,
                fileName: selectedFile.name // Passing filename to preserve extension on download
            };
            
            setUploadMsg({ text: 'Uploading encrypted payload...', error: false });
            const res = await api.post('/api/upload', payload);
            
            setUploadMsg({ text: 'Upload Successful!', error: false });
            setUploadResult({
                fileId: res.data.fileId,
                sessionKeyHex: rawSessionKeyHex
            });
            setSelectedFile(null);
            if (fileInputRef.current) fileInputRef.current.value = "";
            
        } catch (err) {
            setUploadMsg({ text: err.response?.data?.error || err.message, error: true });
        }
    };

    const handleDownload = async () => {
        if (!dlFileId || !dlSessionKey) {
            setDlMsg({ text: 'Provide File ID and Session Key', error: true });
            return;
        }

        try {
            setDlMsg({ text: 'Downloading encrypted payload...', error: false });
            const res = await api.get(`/api/download/${dlFileId}`);
            
            setDlMsg({ text: 'Decrypting in browser...', error: false });
            const { encryptedFilePayload, originalHash, fileName } = res.data;
            
            const rawSessionKeyBuffer = hex2buf(dlSessionKey);
            const decryptedBuffer = await decryptFileBuffer(encryptedFilePayload, rawSessionKeyBuffer);
            
            const computedHash = await hashFile(decryptedBuffer);
            if (computedHash !== originalHash) {
                throw new Error('Integrity Check Failed (Hash Mismatch)!');
            }
            
            const blob = new Blob([decryptedBuffer], { type: "application/octet-stream" });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = fileName || `decrypted_${dlFileId}.bin`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            setDlMsg({ text: 'Download and Decryption Successful!', error: false });
            
        } catch (err) {
            setDlMsg({ text: err.response?.data?.error || err.message, error: true });
        }
    };

    return (
        <div className="dashboard-grid">
            {/* Upload Card */}
            <div className="card">
                <h2>Upload File</h2>
                <div 
                    className="file-drop" 
                    onClick={() => fileInputRef.current?.click()}
                >
                    <p>{selectedFile ? `Selected: ${selectedFile.name}` : 'Click to select file'}</p>
                    <input 
                        type="file" 
                        ref={fileInputRef} 
                        hidden 
                        onChange={(e) => setSelectedFile(e.target.files[0])}
                    />
                </div>
                <button 
                    className="primary-btn full-width" 
                    disabled={!selectedFile}
                    onClick={handleUpload}
                >
                    Encrypt & Upload
                </button>
                {uploadMsg.text && <p className={`msg ${uploadMsg.error ? 'error' : 'success'}`}>{uploadMsg.text}</p>}
                
                {uploadResult && (
                    <div className="result-box">
                        <p><strong>File ID:</strong> <span>{uploadResult.fileId}</span></p>
                        <p><strong>Session Key:</strong> <span>{uploadResult.sessionKeyHex}</span></p>
                        <p className="warning-text">⚠️ Share these securely. The server cannot recover them.</p>
                    </div>
                )}
            </div>

            {/* Download Card */}
            <div className="card">
                <h2>Download File</h2>
                <div className="input-group">
                    <input 
                        type="text" 
                        placeholder="File ID" 
                        value={dlFileId}
                        onChange={e => setDlFileId(e.target.value)}
                    />
                    <input 
                        type="text" 
                        placeholder="Session Key (Hex)" 
                        value={dlSessionKey}
                        onChange={e => setDlSessionKey(e.target.value)}
                    />
                </div>
                <button className="primary-btn full-width" onClick={handleDownload}>
                    Download & Decrypt
                </button>
                {dlMsg.text && <p className={`msg ${dlMsg.error ? 'error' : 'success'}`}>{dlMsg.text}</p>}
            </div>
        </div>
    );
}
