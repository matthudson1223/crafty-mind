#!/bin/bash
# setup.sh - Run this on your Oracle Cloud instance (Tailscale setup)
# No firewall changes needed — Tailscale handles networking
# Usage: bash setup.sh

set -e
echo "🚀 Setting up Minecraft + Claude Bot on Oracle Cloud (Tailscale)"
echo "================================================================="

# ─────────────────────────────────────────────
# 1. System update
# ─────────────────────────────────────────────
echo ""
echo "📦 Updating system packages..."
sudo apt update && sudo apt upgrade -y

# ─────────────────────────────────────────────
# 2. Java 21 (for Minecraft server)
# ─────────────────────────────────────────────
echo ""
echo "☕ Installing Java 21..."
sudo apt install -y openjdk-21-jdk-headless
java -version

# ─────────────────────────────────────────────
# 3. Node.js 20 (for the Claude bot)
# ─────────────────────────────────────────────
echo ""
echo "📗 Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v

# ─────────────────────────────────────────────
# 4. Minecraft server (PaperMC - better ARM performance)
# ─────────────────────────────────────────────
echo ""
echo "📁 Setting up Minecraft server..."
mkdir -p ~/minecraft
cd ~/minecraft

echo "⬇️  Downloading PaperMC 1.20.4..."
wget -q "https://api.papermc.io/v2/projects/paper/versions/1.20.4/builds/496/downloads/paper-1.20.4-496.jar" -O server.jar

# Accept EULA
echo "eula=true" > eula.txt

# Server config
cat > server.properties << 'EOF'
gamemode=creative
difficulty=peaceful
pvp=false
spawn-protection=0
max-build-height=320
enable-command-block=true
online-mode=false
motd=Claude Minecraft Agent
max-players=10
view-distance=8
simulation-distance=6
EOF

# Start script — uses 8GB of the 24GB available, leaves headroom for bot + OS
cat > ~/minecraft/start.sh << 'EOF'
#!/bin/bash
cd ~/minecraft
java -Xmx8G -Xms4G \
  -XX:+UseG1GC \
  -XX:+ParallelRefProcEnabled \
  -XX:MaxGCPauseMillis=200 \
  -jar server.jar nogui
EOF
chmod +x ~/minecraft/start.sh

echo "✅ Minecraft server ready at ~/minecraft/"

# ─────────────────────────────────────────────
# 5. Claude bot setup
# ─────────────────────────────────────────────
echo ""
echo "🤖 Setting up Claude bot..."
mkdir -p ~/minecraft-bot
cd ~/minecraft-bot

npm init -y
npm install mineflayer vec3 dotenv express ws

echo "✅ Bot dependencies installed"

# ─────────────────────────────────────────────
# 6. .env file
# ─────────────────────────────────────────────
cat > ~/minecraft-bot/.env << 'EOF'
# Get your key at https://openrouter.ai/keys
OPENROUTER_API_KEY=sk-or-v1-your-key-here

# Model to use
OPENROUTER_MODEL=anthropic/claude-sonnet-4-5

# Bot connects to localhost (server runs on same machine)
MINECRAFT_HOST=localhost
MINECRAFT_PORT=25565
MINECRAFT_USERNAME=ClaudeBot
EOF

# ─────────────────────────────────────────────
# Done
# ─────────────────────────────────────────────
echo ""
echo "================================================================="
echo "✅ Setup complete!"
echo ""
echo "NEXT STEPS:"
echo ""
echo "  1. Add your OpenRouter API key:"
echo "     nano ~/minecraft-bot/.env"
echo ""
echo "  2. Copy agent.js and web_server.js into ~/minecraft-bot/"
echo "     (scp or paste the contents directly)"
echo ""
echo "  3. Start everything (3 terminals or use tmux):"
echo ""
echo "     Terminal 1 — Minecraft server:"
echo "     cd ~/minecraft && bash start.sh"
echo ""
echo "     Terminal 2 — Claude bot:"
echo "     cd ~/minecraft-bot && node agent.js"
echo ""
echo "     Terminal 3 — Web UI:"
echo "     cd ~/minecraft-bot && node web_server.js"
echo ""
echo "  Connect Minecraft client to: 100.80.109.118:25565"
echo "  Web UI at:                   http://100.80.109.118:3000"
echo "================================================================="
