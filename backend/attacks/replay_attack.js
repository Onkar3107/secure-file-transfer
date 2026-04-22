const { register, loginAndVerifyMFA, uploadFile, apiClient, getToken } = require('../tests/client');

async function runReplayAttack() {
    console.log('\n--- Running Replay Attack Simulation ---');
    try {
        const username = 'replayUser' + Date.now();
        await register(username, 'password123');
        await loginAndVerifyMFA(username, 'password123');

        console.log('[Replay] User logged in. Generating valid request...');
        const { payload } = await uploadFile('Valid file data for replay attack');
        console.log('[Replay] First request successful.');

        console.log('[Replay] Capturing valid payload and replaying identically...');
        try {
            await apiClient.post('/api/upload', payload, {
                headers: { Authorization: `Bearer ${getToken()}` }
            });
            console.log('[-] Replay attack succeeded. THIS IS A FAILURE OF THE SYSTEM.');
        } catch (err) {
            console.log(`[+] Replay attack blocked! Server responded with: ${err.response.status} - ${err.response.data.error}`);
        }
    } catch (err) {
        console.error('Error in simulation setup:', err.message);
    }
}

if (require.main === module) {
    runReplayAttack();
}

module.exports = runReplayAttack;
