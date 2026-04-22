import React, { useState } from 'react';
import api from '../api';

export default function Auth({ onAuthenticated }) {
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    
    const [mfaPending, setMfaPending] = useState(false);
    const [tempToken, setTempToken] = useState('');
    const [mfaCode, setMfaCode] = useState('');
    
    const [msg, setMsg] = useState('');
    const [isError, setIsError] = useState(false);
    
    const showMessage = (text, err = false) => {
        setMsg(text);
        setIsError(err);
    };

    const handleAuth = async () => {
        try {
            showMessage(isLogin ? 'Logging in...' : 'Registering...');
            const endpoint = isLogin ? '/auth/login' : '/auth/register';
            const res = await api.post(endpoint, { username, password });
            
            if (isLogin) {
                setTempToken(res.data.tempToken);
                setMfaPending(true);
                showMessage(`Login successful! For this demo, your 6-digit MFA code is: ${res.data.demoCode}`, false);
            } else {
                console.log("DEMO MFA SECRET:", res.data.mfaSecret);
                showMessage(`Registered! Your MFA Secret is: ${res.data.mfaSecret} (Save this!) Now please Login.`, false);
                setIsLogin(true);
            }
        } catch (err) {
            showMessage(err.response?.data?.error || err.message, true);
        }
    };

    const handleMfa = async () => {
        try {
            showMessage('Verifying MFA...');
            const res = await api.post('/auth/mfa-verify', { tempToken, mfaCode });
            localStorage.setItem('token', res.data.token);
            onAuthenticated();
        } catch (err) {
            showMessage(err.response?.data?.error || err.message, true);
        }
    };

    return (
        <div className="card">
            {!mfaPending ? (
                <>
                    <h2>{isLogin ? 'Authenticate' : 'Register'}</h2>
                    <div className="input-group">
                        <input 
                            type="text" 
                            placeholder="Username" 
                            value={username} 
                            onChange={e => setUsername(e.target.value)} 
                        />
                        <input 
                            type="password" 
                            placeholder="Password" 
                            value={password} 
                            onChange={e => setPassword(e.target.value)} 
                        />
                    </div>
                    <div className="actions">
                        <button className="primary-btn" onClick={handleAuth}>
                            {isLogin ? 'Login' : 'Register'}
                        </button>
                        <button className="secondary-btn" onClick={() => setIsLogin(!isLogin)}>
                            Switch to {isLogin ? 'Register' : 'Login'}
                        </button>
                    </div>
                </>
            ) : (
                <>
                    <h2>MFA Verification</h2>
                    <p className="subtitle">Enter the TOTP code to continue.</p>
                    <div className="input-group">
                        <input 
                            type="text" 
                            placeholder="6-digit code" 
                            value={mfaCode} 
                            onChange={e => setMfaCode(e.target.value)} 
                        />
                    </div>
                    <button className="primary-btn full-width" onClick={handleMfa}>Verify</button>
                </>
            )}
            
            {msg && <p className={`msg ${isError ? 'error' : 'success'}`}>{msg}</p>}
        </div>
    );
}
