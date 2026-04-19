// agent.js - Claude-Powered Minecraft Bot via OpenRouter
// Uses OpenAI-style tool calling with a proper agentic loop
// Run with: node agent.js

const mineflayer = require('mineflayer');
require('dotenv').config();
const net = require('net');
const readline = require('readline');

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const MINECRAFT_HOST = process.env.MINECRAFT_HOST || 'localhost';
const MINECRAFT_PORT = parseInt(process.env.MINECRAFT_PORT) || 25565;
const MINECRAFT_USERNAME = process.env.MINECRAFT_USERNAME || 'ClaudeBot';
const MODEL = process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-4-5';

let bot = null;
let isExecuting = false;

// ─────────────────────────────────────────────
// Mineflayer bot setup
// ─────────────────────────────────────────────

function initializeBot() {
  bot = mineflayer.createBot({
    host: MINECRAFT_HOST,
    port: MINECRAFT_PORT,
    username: MINECRAFT_USERNAME,
    version: '1.20.1',
  });

  bot.on('login', () => console.log('✅ Bot connected to Minecraft server'));

  bot.on('error', err => {
    console.error('❌ Bot error:', err.message);
    setTimeout(initializeBot, 5000);
  });

  bot.on('end', () => {
    console.log('⚠️  Bot disconnected, reconnecting...');
    setTimeout(initializeBot, 5000);
  });
}

// ─────────────────────────────────────────────
// Tool implementations (called by the agentic loop)
// ─────────────────────────────────────────────

function get_game_state() {
  if (!bot) return { error: 'Bot not connected' };

  const pos = bot.entity.position;
  const inventory = bot.inventory.items().map(i => ({ name: i.name, count: i.count }));

  // Sample nearby blocks in a 3x3x3 radius
  const nearby = [];
  for (let x = -2; x <= 2; x++) {
    for (let y = -1; y <= 2; y++) {
      for (let z = -2; z <= 2; z++) {
        const block = bot.blockAt(pos.offset(x, y, z));
        if (block && block.name !== 'air') {
          nearby.push({ offset: `${x},${y},${z}`, block: block.name });
        }
      }
    }
  }

  return {
    position: { x: Math.round(pos.x), y: Math.round(pos.y), z: Math.round(pos.z) },
    yaw_degrees: Math.round((bot.entity.yaw * 180) / Math.PI),
    health: bot.health,
    food: bot.food,
    inventory: inventory.slice(0, 15),
    nearby_blocks: nearby.slice(0, 20),
  };
}

async function move_forward(blocks = 1) {
  for (let i = 0; i < blocks; i++) {
    bot.setControlState('forward', true);
    await sleep(350);
    bot.setControlState('forward', false);
    await sleep(150);
  }
  return `Moved forward ${blocks} block(s)`;
}

async function move_backward(blocks = 1) {
  for (let i = 0; i < blocks; i++) {
    bot.setControlState('back', true);
    await sleep(350);
    bot.setControlState('back', false);
    await sleep(150);
  }
  return `Moved backward ${blocks} block(s)`;
}

async function turn(direction, degrees = 90) {
  const radians = (degrees * Math.PI) / 180;
  const newYaw = direction === 'left'
    ? bot.entity.yaw + radians
    : bot.entity.yaw - radians;
  bot.look(newYaw, bot.entity.pitch, true);
  await sleep(300);
  return `Turned ${direction} ${degrees} degrees`;
}

async function jump() {
  bot.setControlState('jump', true);
  await sleep(200);
  bot.setControlState('jump', false);
  return 'Jumped';
}

async function place_block(block_name) {
  const item = bot.inventory.items().find(i => i.name === block_name || i.name.includes(block_name));
  if (!item) return `Error: ${block_name} not found in inventory`;

  try {
    await bot.equip(item, 'hand');
    const pos = bot.entity.position;
    const { Vec3 } = require('vec3');
    // Place on block below the position directly in front
    const targetPos = pos.offset(
      Math.round(Math.sin(-bot.entity.yaw)),
      -1,
      Math.round(Math.cos(-bot.entity.yaw))
    );
    const targetBlock = bot.blockAt(targetPos);
    if (targetBlock) {
      await bot.placeBlock(targetBlock, new Vec3(0, 1, 0));
      return `Placed ${block_name}`;
    }
    return 'Error: No valid placement surface found';
  } catch (e) {
    return `Error placing block: ${e.message}`;
  }
}

async function break_block() {
  try {
    const pos = bot.entity.position;
    const forwardBlock = bot.blockAt(pos.offset(
      Math.round(Math.sin(-bot.entity.yaw)),
      0,
      Math.round(Math.cos(-bot.entity.yaw))
    ));
    if (forwardBlock && forwardBlock.name !== 'air') {
      await bot.dig(forwardBlock, true);
      return `Broke ${forwardBlock.name}`;
    }
    return 'No block in front to break';
  } catch (e) {
    return `Error breaking block: ${e.message}`;
  }
}

async function say_in_chat(message) {
  bot.chat(message);
  return `Said: "${message}"`;
}

async function wait_ms(milliseconds = 1000) {
  await sleep(milliseconds);
  return `Waited ${milliseconds}ms`;
}

// ─────────────────────────────────────────────
// OpenAI-style tool definitions for OpenRouter
// ─────────────────────────────────────────────

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_game_state',
      description: 'Get the current game state: bot position, inventory, nearby blocks, health, and yaw direction. Call this first to understand the environment before planning actions.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'move_forward',
      description: 'Move the bot forward by a number of blocks.',
      parameters: {
        type: 'object',
        properties: {
          blocks: { type: 'integer', description: 'Number of blocks to move forward', default: 1 },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'move_backward',
      description: 'Move the bot backward by a number of blocks.',
      parameters: {
        type: 'object',
        properties: {
          blocks: { type: 'integer', description: 'Number of blocks to move backward', default: 1 },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'turn',
      description: 'Turn the bot left or right by a given number of degrees.',
      parameters: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['left', 'right'], description: 'Direction to turn' },
          degrees: { type: 'integer', description: 'Degrees to turn (default 90)', default: 90 },
        },
        required: ['direction'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'jump',
      description: 'Make the bot jump once.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'place_block',
      description: 'Place a block from the inventory in front of the bot. The block must exist in the bot inventory.',
      parameters: {
        type: 'object',
        properties: {
          block_name: { type: 'string', description: 'Name of the block to place (e.g. "bricks", "oak_log", "stone")' },
        },
        required: ['block_name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'break_block',
      description: 'Break the block directly in front of the bot.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'say_in_chat',
      description: 'Send a message in the Minecraft chat.',
      parameters: {
        type: 'object',
        properties: {
          message: { type: 'string', description: 'Message to send in chat' },
        },
        required: ['message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'wait_ms',
      description: 'Wait for a number of milliseconds before continuing.',
      parameters: {
        type: 'object',
        properties: {
          milliseconds: { type: 'integer', description: 'How long to wait in milliseconds', default: 500 },
        },
        required: [],
      },
    },
  },
];

// Map tool names to actual async functions
const TOOL_MAP = {
  get_game_state,
  move_forward: ({ blocks }) => move_forward(blocks),
  move_backward: ({ blocks }) => move_backward(blocks),
  turn: ({ direction, degrees }) => turn(direction, degrees),
  jump: () => jump(),
  place_block: ({ block_name }) => place_block(block_name),
  break_block: () => break_block(),
  say_in_chat: ({ message }) => say_in_chat(message),
  wait_ms: ({ milliseconds }) => wait_ms(milliseconds),
};

// ─────────────────────────────────────────────
// OpenRouter API call (OpenAI-compatible)
// ─────────────────────────────────────────────

async function callOpenRouter(messages) {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'X-Title': 'Minecraft Claude Agent',
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      tools: TOOLS,
      tool_choice: 'auto',
      max_tokens: 4096,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenRouter API error ${response.status}: ${err}`);
  }

  return await response.json();
}

// ─────────────────────────────────────────────
// Agentic loop
// The model keeps calling tools until finish_reason === 'stop'
// ─────────────────────────────────────────────

async function runAgentLoop(userPrompt) {
  const messages = [
    {
      role: 'system',
      content: `You are an agent controlling a Minecraft bot. Complete the user's task by calling tools.

Strategy:
1. Always start with get_game_state to understand your environment
2. Announce your plan via say_in_chat
3. Execute actions step by step — move, turn, place, repeat
4. For buildings: lay the floor first, then walls row by row, then roof
5. Check game state again if you get stuck or need to re-orient
6. When done, say so in chat`,
    },
    { role: 'user', content: userPrompt },
  ];

  console.log(`\n🤖 Task: "${userPrompt}"`);
  console.log('🔄 Starting agentic loop...\n');

  const MAX_ITERATIONS = 60;
  let iterations = 0;

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    let data;
    try {
      data = await callOpenRouter(messages);
    } catch (err) {
      console.error('❌ API error:', err.message);
      break;
    }

    const choice = data.choices[0];
    const message = choice.message;
    const finishReason = choice.finish_reason;

    // Append assistant response to conversation history
    messages.push(message);

    if (message.content) {
      console.log(`💬 Claude: ${message.content}`);
    }

    // No tool calls = model is done
    if (finishReason === 'stop' || !message.tool_calls || message.tool_calls.length === 0) {
      console.log('\n✅ Task complete!\n');
      break;
    }

    // Execute each requested tool call and feed results back
    for (const toolCall of message.tool_calls) {
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments || '{}');

      console.log(`🔧 [${iterations}] ${toolName}(${JSON.stringify(toolArgs)})`);

      let toolResult;
      if (TOOL_MAP[toolName]) {
        try {
          toolResult = await TOOL_MAP[toolName](toolArgs);
        } catch (e) {
          toolResult = `Error: ${e.message}`;
        }
      } else {
        toolResult = `Error: Unknown tool "${toolName}"`;
      }

      console.log(`   → ${toolResult}`);

      // OpenAI-style tool result message
      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult),
      });
    }
  }

  if (iterations >= MAX_ITERATIONS) {
    console.warn('⚠️  Max iterations reached. Task may be incomplete.');
  }

  isExecuting = false;
}

// ─────────────────────────────────────────────
// Prompt intake
// ─────────────────────────────────────────────

async function processPrompt(prompt) {
  if (isExecuting) {
    console.log('⏳ Still executing previous task, please wait...');
    return;
  }
  isExecuting = true;
  await runAgentLoop(prompt);
}

function startPromptServer() {
  const server = net.createServer(socket => {
    let data = '';
    socket.on('data', chunk => (data += chunk.toString()));
    socket.on('end', () => {
      const prompt = data.trim();
      if (prompt) processPrompt(prompt);
      socket.end();
    });
  });

  server.listen(9999, 'localhost', () => {
    console.log('📡 Prompt server listening on localhost:9999');
    console.log('   Usage: echo "Build a brick house" | nc localhost 9999\n');
  });
}

function startStdinListener() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('💬 Type a task (or "quit" to exit):\n');
  rl.on('line', input => {
    const prompt = input.trim();
    if (prompt.toLowerCase() === 'quit') process.exit(0);
    if (prompt) processPrompt(prompt);
  });
}

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─────────────────────────────────────────────
// Entry point
// ─────────────────────────────────────────────

if (!OPENROUTER_API_KEY) {
  console.error('❌ Missing OPENROUTER_API_KEY in .env file');
  process.exit(1);
}

console.log('🚀 Claude Minecraft Agent (via OpenRouter)');
console.log(`   Model : ${MODEL}`);
console.log(`   Server: ${MINECRAFT_HOST}:${MINECRAFT_PORT}`);
console.log('==========================================\n');

initializeBot();
startPromptServer();
startStdinListener();

process.on('SIGINT', () => {
  console.log('\n👋 Shutting down...');
  if (bot) bot.quit();
  process.exit(0);
});
