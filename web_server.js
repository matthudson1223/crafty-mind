// web_server.js - Web interface for Minecraft bot
// Run with: node web_server.js
// Access at: http://localhost:3000

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const net = require('net');

// Middleware
app.use(express.json());
app.use(express.static('public'));

// WebSocket connection for real-time updates
const clients = new Set();

wss.on('connection', ws => {
  console.log('New WebSocket client connected');
  clients.add(ws);

  ws.on('close', () => {
    clients.delete(ws);
    console.log('Client disconnected');
  });
});

// Broadcast to all clients
function broadcast(message) {
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  });
}

// Send prompt to bot
function sendPromptToBot(prompt) {
  return new Promise((resolve, reject) => {
    const client = net.createConnection(9999, 'localhost', () => {
      client.write(prompt);
      client.end();
      resolve();
    });

    client.on('error', err => {
      reject(new Error('Failed to connect to bot: ' + err.message));
    });

    setTimeout(() => {
      client.destroy();
      reject(new Error('Connection timeout'));
    }, 5000);
  });
}

// API endpoint
app.post('/api/command', async (req, res) => {
  const { prompt } = req.body;

  if (!prompt || prompt.trim().length === 0) {
    return res.status(400).json({ error: 'Prompt cannot be empty' });
  }

  try {
    broadcast({ type: 'status', message: `Processing: "${prompt}"` });
    
    await sendPromptToBot(prompt);
    
    broadcast({ 
      type: 'command_sent', 
      prompt: prompt,
      timestamp: new Date().toISOString()
    });

    res.json({ 
      success: true, 
      message: 'Command sent to bot',
      prompt: prompt
    });
  } catch (error) {
    broadcast({ type: 'error', message: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Serve HTML
app.get('/', (req, res) => {
  res.send(getHTMLContent());
});

function getHTMLContent() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Claude Minecraft Bot</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20px;
    }

    .container {
      background: white;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      max-width: 600px;
      width: 100%;
      overflow: hidden;
    }

    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      text-align: center;
    }

    .header h1 {
      font-size: 28px;
      margin-bottom: 5px;
    }

    .header p {
      font-size: 14px;
      opacity: 0.9;
    }

    .content {
      padding: 30px;
    }

    .input-group {
      display: flex;
      gap: 10px;
      margin-bottom: 20px;
    }

    #promptInput {
      flex: 1;
      padding: 12px 15px;
      border: 2px solid #e0e0e0;
      border-radius: 6px;
      font-size: 14px;
      transition: border-color 0.3s;
    }

    #promptInput:focus {
      outline: none;
      border-color: #667eea;
    }

    button {
      padding: 12px 25px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }

    button:hover {
      transform: translateY(-2px);
      box-shadow: 0 10px 20px rgba(102, 126, 234, 0.4);
    }

    button:active {
      transform: translateY(0);
    }

    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }

    .suggestions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 20px;
    }

    .suggestion-btn {
      padding: 10px 15px;
      background: #f5f5f5;
      color: #333;
      border: 1px solid #ddd;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.2s;
    }

    .suggestion-btn:hover {
      background: #e0e0e0;
      border-color: #667eea;
    }

    .log {
      background: #f9f9f9;
      border: 1px solid #e0e0e0;
      border-radius: 6px;
      height: 200px;
      overflow-y: auto;
      padding: 15px;
      font-family: 'Courier New', monospace;
      font-size: 12px;
      line-height: 1.5;
    }

    .log-entry {
      margin-bottom: 8px;
      padding: 8px;
      background: white;
      border-left: 3px solid #ddd;
      border-radius: 3px;
    }

    .log-entry.command {
      border-left-color: #667eea;
      background: #f0f4ff;
    }

    .log-entry.error {
      border-left-color: #ff6b6b;
      background: #ffe0e0;
      color: #c92a2a;
    }

    .log-entry.success {
      border-left-color: #51cf66;
      background: #e6ffed;
      color: #2b8a3e;
    }

    .log-entry.status {
      border-left-color: #ffa94d;
      background: #fff5e6;
      color: #c2410c;
    }

    .status-indicator {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      margin-right: 5px;
      animation: pulse 2s infinite;
    }

    .status-indicator.connected {
      background: #51cf66;
    }

    .status-indicator.disconnected {
      background: #ff6b6b;
      animation: none;
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }

    .status-bar {
      display: flex;
      align-items: center;
      padding: 10px 15px;
      background: #f9f9f9;
      border-top: 1px solid #e0e0e0;
      font-size: 12px;
      color: #666;
    }

    .divider {
      margin: 20px 0;
      border-bottom: 1px solid #e0e0e0;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🤖 Claude Minecraft Bot</h1>
      <p>Give Claude natural language commands, watch the magic happen</p>
    </div>

    <div class="content">
      <div class="input-group">
        <input 
          type="text" 
          id="promptInput" 
          placeholder="e.g., Build a 5x5x5 brick house..."
          autocomplete="off"
        >
        <button id="sendBtn" onclick="sendPrompt()">Send</button>
      </div>

      <div class="divider"></div>

      <h3 style="margin-bottom: 10px; font-size: 13px; color: #666;">Quick Commands:</h3>
      <div class="suggestions">
        <button class="suggestion-btn" onclick="quickCommand('Build a 3x3 stone cube')">Build Cube</button>
        <button class="suggestion-btn" onclick="quickCommand('Build a brick house')">Build House</button>
        <button class="suggestion-btn" onclick="quickCommand('Mine 10 wood logs')">Mine Wood</button>
        <button class="suggestion-btn" onclick="quickCommand('Build a dirt tower 10 blocks tall')">Build Tower</button>
        <button class="suggestion-btn" onclick="quickCommand('Create a 5x5 floor of grass')">Build Floor</button>
        <button class="suggestion-btn" onclick="quickCommand('Move forward 5 blocks')">Move Forward</button>
      </div>

      <div class="divider"></div>

      <h3 style="margin-bottom: 10px; font-size: 13px; color: #666;">Command Log:</h3>
      <div class="log" id="logContainer">
        <div class="log-entry status">🔄 Waiting for commands...</div>
      </div>
    </div>

    <div class="status-bar">
      <span class="status-indicator connected" id="statusIndicator"></span>
      <span id="statusText">Connected</span>
    </div>
  </div>

  <script>
    const logContainer = document.getElementById('logContainer');
    const promptInput = document.getElementById('promptInput');
    const sendBtn = document.getElementById('sendBtn');
    const statusIndicator = document.getElementById('statusIndicator');
    const statusText = document.getElementById('statusText');

    let ws = null;
    let isConnected = false;

    function connectWebSocket() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(protocol + '//' + window.location.host);

      ws.onopen = () => {
        isConnected = true;
        statusIndicator.className = 'status-indicator connected';
        statusText.textContent = 'Connected';
      };

      ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        handleMessage(message);
      };

      ws.onclose = () => {
        isConnected = false;
        statusIndicator.className = 'status-indicator disconnected';
        statusText.textContent = 'Disconnected (reconnecting...)';
        setTimeout(connectWebSocket, 3000);
      };
    }

    function handleMessage(message) {
      let entry = document.createElement('div');
      entry.className = 'log-entry';

      switch (message.type) {
        case 'command_sent':
          entry.className += ' command';
          entry.innerHTML = \`✅ Command sent: "\${message.prompt}"\`;
          break;
        case 'status':
          entry.className += ' status';
          entry.innerHTML = \`⏳ \${message.message}\`;
          break;
        case 'error':
          entry.className += ' error';
          entry.innerHTML = \`❌ Error: \${message.message}\`;
          break;
        case 'success':
          entry.className += ' success';
          entry.innerHTML = \`✨ \${message.message}\`;
          break;
        default:
          entry.innerHTML = JSON.stringify(message);
      }

      logContainer.appendChild(entry);
      logContainer.scrollTop = logContainer.scrollHeight;
    }

    function addLog(text, type = 'status') {
      const entry = document.createElement('div');
      entry.className = \`log-entry \${type}\`;
      entry.textContent = text;
      logContainer.appendChild(entry);
      logContainer.scrollTop = logContainer.scrollHeight;
    }

    function sendPrompt() {
      const prompt = promptInput.value.trim();
      if (!prompt) return;

      sendBtn.disabled = true;
      
      fetch('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          promptInput.value = '';
        } else {
          addLog('❌ ' + data.error, 'error');
        }
      })
      .catch(err => {
        addLog('❌ Network error: ' + err.message, 'error');
      })
      .finally(() => {
        sendBtn.disabled = false;
        promptInput.focus();
      });
    }

    function quickCommand(cmd) {
      promptInput.value = cmd;
      sendPrompt();
    }

    // Enter to send
    promptInput.addEventListener('keypress', e => {
      if (e.key === 'Enter') sendPrompt();
    });

    // Init
    connectWebSocket();
    addLog('🚀 Interface loaded. Connect your bot to send commands!');
  </script>
</body>
</html>`;
}

// Start server
const PORT = 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🌐 Web interface: http://localhost:${PORT}`);
  console.log('📡 Make sure the bot (agent.js) is running too!\n');
});