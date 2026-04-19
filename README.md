# 🤖 Crafty Mind Bot

A Claude-powered Minecraft agent that takes natural language prompts and executes them in-game. Tell it to build a house, mine resources, or construct complex structures — it figures out the steps and does it.

```
> Build a brick house with windows
```
...and Claude gets to work.

---

## How It Works

1. You type a prompt (via web UI or terminal)
2. The agent calls Claude via [OpenRouter](https://openrouter.ai) using an OpenAI-style tool-calling agentic loop
3. Claude reads the current game state (position, inventory, nearby blocks) and calls tools to act
4. The Mineflayer bot executes each action in real-time
5. Claude sees the results and adapts until the task is complete

---

## Stack

- **[Mineflayer](https://github.com/PrismarineJS/mineflayer)** — Node.js Minecraft bot framework
- **[OpenRouter](https://openrouter.ai)** — Routes to Claude (or any other model) via OpenAI-compatible API
- **[PaperMC](https://papermc.io)** — High-performance Minecraft server (1.20.4)
- **Express + WebSockets** — Web UI for sending prompts
- Hosted on **Oracle Cloud A1.Flex** (4 OCPU, 24GB RAM) via **Tailscale**

---

## Project Structure

```
crafty-mind-bot/
├── agent.js          # Core bot — agentic loop, tool definitions, Mineflayer
├── web_server.js     # Express server + WebSocket UI on port 3000
├── setup.sh          # One-shot setup script for Ubuntu (Oracle Cloud / any VM)
├── .env.example      # Environment variable template
└── README.md
```

---

## Setup

### Prerequisites

- Ubuntu VM (tested on Oracle Cloud A1.Flex ARM)
- Node.js 20+
- Java 21+
- An [OpenRouter API key](https://openrouter.ai/keys)

### 1. Run the setup script

```bash
bash setup.sh
```

This installs Java 21, Node.js 20, PaperMC, and all npm dependencies.

### 2. Configure environment

```bash
cp .env.example .env
nano .env
```

```env
OPENROUTER_API_KEY=sk-or-v1-your-key-here
OPENROUTER_MODEL=anthropic/claude-sonnet-4-5
MINECRAFT_HOST=localhost
MINECRAFT_PORT=25565
MINECRAFT_USERNAME=ClaudeBot
```

### 3. Start everything

Use three terminals (or tmux):

```bash
# Terminal 1 — Minecraft server
cd ~/minecraft && bash start.sh

# Terminal 2 — Claude bot
node agent.js

# Terminal 3 — Web UI
node web_server.js
```

Or with tmux in one shot:

```bash
tmux new-session -d -s mc -n server 'cd ~/minecraft && bash start.sh'
tmux new-window -t mc -n bot 'cd ~/minecraft-bot && node agent.js'
tmux new-window -t mc -n web 'cd ~/minecraft-bot && node web_server.js'
tmux attach -t mc
```

### 4. Connect

- **Minecraft client** → `<your-tailscale-ip>:25565`
- **Web UI** → `http://<your-tailscale-ip>:3000`

---

## Available Tools

The agent can call these tools during its loop:

| Tool | Description |
|------|-------------|
| `get_game_state` | Read position, inventory, nearby blocks |
| `move_forward` | Move N blocks forward |
| `move_backward` | Move N blocks backward |
| `turn` | Turn left/right by degrees |
| `jump` | Jump once |
| `place_block` | Place a block from inventory |
| `break_block` | Break block in front |
| `say_in_chat` | Send a chat message |
| `wait_ms` | Wait before next action |

---

## Example Prompts

```
Build a 5x5 stone floor
Build a brick house with a door
Make a dirt tower 10 blocks tall
Move forward 5 blocks and turn right
Mine the wood blocks in front of me
```

---

## Switching Models

Change `OPENROUTER_MODEL` in your `.env` to use any model on OpenRouter:

```env
OPENROUTER_MODEL=anthropic/claude-opus-4        # Most powerful
OPENROUTER_MODEL=anthropic/claude-sonnet-4-5    # Recommended
OPENROUTER_MODEL=anthropic/claude-haiku-4-5     # Fastest / cheapest
OPENROUTER_MODEL=openai/gpt-4o                  # OpenAI alternative
```

---

## Security

- All traffic runs over **Tailscale** — no public ports exposed
- API key lives in `.env` which is gitignored
- Server runs in `offline-mode=true` (Tailscale-only access)

---

## License

MIT
