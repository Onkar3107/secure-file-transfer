const net = require('net');

const LOCAL_PORT = 4444; // Proxy port
const SERVER_PORT = 4433; // Actual secure server port

const server = net.createServer(clientSocket => {
    console.log('[Sniffer] Client connected. Intercepting traffic...');

    const serverSocket = net.connect(SERVER_PORT, 'localhost', () => {
        console.log('[Sniffer] Connected to target server.');
    });

    // Sniff Client to Server traffic
    clientSocket.on('data', chunk => {
        console.log(`\n[Sniffer] Captured Client -> Server Payload (${chunk.length} bytes):`);
        console.log(chunk.toString('hex').substring(0, 200) + '... (Truncated)');
        // Forward to actual server
        serverSocket.write(chunk);
    });

    // Sniff Server to Client traffic
    serverSocket.on('data', chunk => {
        console.log(`\n[Sniffer] Captured Server -> Client Payload (${chunk.length} bytes):`);
        console.log(chunk.toString('hex').substring(0, 200) + '... (Truncated)');
        // Forward to client
        clientSocket.write(chunk);
    });

    clientSocket.on('close', () => serverSocket.end());
    serverSocket.on('close', () => clientSocket.end());
    
    clientSocket.on('error', err => console.log('[Sniffer] Client Socket Error:', err.message));
    serverSocket.on('error', err => console.log('[Sniffer] Server Socket Error:', err.message));
});

server.listen(LOCAL_PORT, () => {
    console.log(`[Sniffer] Packet Sniffing Simulator listening on port ${LOCAL_PORT}`);
});
