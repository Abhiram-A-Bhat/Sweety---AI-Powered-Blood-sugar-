const config = require('../config');
const ai = require('../ai/client');
const { chatSystemMessage } = require('../ai/prompts');
const { TOOL_DEFINITIONS, runTool } = require('../ai/tools');
const memoryService = require('./memoryService');
const { query, withTransaction } = require('../db/pool');
const { SLOTS, slotLabel } = require('../utils/slots');
const { todayInZone, addDays } = require('../utils/dates');
const { validationError } = require('../utils/errors');

/**
 * Ask Sweety. Each turn the model sees the safety rules, what it remembers
 * about this person, a summary of their last 14 days and the recent
 * conversation, and can look up more with its tools. This is how it stays
 * personal and keeps up with new readings without any model training.
 */

const MAX_MESSAGE = 1000;
const CONTEXT_MESSAGES = 20;
const HISTORY_MESSAGES = 50;
const MAX_TOOL_ROUNDS = 5;
const FALLBACK = "Sorry, I couldn't finish that. Please try asking another way.";

const round1 = (n) => Math.round(n * 10) / 10;
const average = (values) => (values.length ? round1(values.reduce((a, b) => a + b, 0) / values.length) : null);

/** The last 14 days at a glance, so most questions need no tool call. */
async function snapshot(userId, today) {
  const from = addDays(today, -13);
  const { rows } = await query(
    `SELECT reading_date, slot, value FROM readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3 ORDER BY reading_date, id`,
    [userId, from, today],
  );
  const values = rows.map((r) => r.value);
  const latest = rows[rows.length - 1];
  return {
    from,
    to: today,
    count: rows.length,
    average: average(values),
    highest: values.length ? Math.max(...values) : null,
    lowest: values.length ? Math.min(...values) : null,
    readingsBelow70: values.filter((v) => v < 70).length,
    slotAverages: SLOTS.map((s) => ({ slot: s.label, average: average(rows.filter((r) => r.slot === s.key).map((r) => r.value)) })),
    latest: latest ? { date: latest.reading_date, slot: slotLabel(latest.slot), value: latest.value } : null,
  };
}

async function recentMessages(userId, limit) {
  const { rows } = await query(
    `SELECT role, content, created_at FROM chat_messages WHERE user_id = $1 ORDER BY id DESC LIMIT $2`,
    [userId, limit],
  );
  return rows.reverse().map((r) => ({ role: r.role, content: r.content, createdAt: r.created_at }));
}

async function history(userId) {
  return { messages: await recentMessages(userId, HISTORY_MESSAGES), memories: await memoryService.list(userId) };
}

async function send(userId, rawMessage) {
  const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  if (!message) throw validationError('Please type a message.', 'message');
  if (message.length > MAX_MESSAGE) throw validationError('Please keep your message under 1,000 characters.', 'message');

  const today = todayInZone(config.timezone);
  const { rows } = await query('SELECT name FROM users WHERE id = $1', [userId]);
  const system = chatSystemMessage({
    name: rows[0].name.split(' ')[0],
    today,
    memories: await memoryService.list(userId),
    snapshot: await snapshot(userId, today),
  });
  const past = (await recentMessages(userId, CONTEXT_MESSAGES)).map(({ role, content }) => ({ role, content }));
  const messages = [{ role: 'system', content: system }, ...past, { role: 'user', content: message }];

  let reply = FALLBACK;
  for (let round = 0; ; round += 1) {
    const answer = await ai.complete({ messages, tools: TOOL_DEFINITIONS, tool_choice: 'auto' });
    if (!answer.tool_calls?.length) {
      reply = (answer.content || '').trim() || FALLBACK;
      break;
    }
    if (round === MAX_TOOL_ROUNDS) break; // still asking for tools: give up politely
    messages.push({ role: 'assistant', content: answer.content ?? null, tool_calls: answer.tool_calls });
    for (const call of answer.tool_calls) {
      const result = await runTool(userId, call.function?.name, call.function?.arguments);
      messages.push({ role: 'tool', tool_call_id: call.id, name: call.function?.name, content: JSON.stringify(result) });
    }
  }

  // Saved only once the turn worked, so a retry after an error isn't doubled.
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO chat_messages (user_id, role, content) VALUES ($1, 'user', $2), ($1, 'assistant', $3)`,
      [userId, message, reply],
    );
  });
  return { reply, memories: await memoryService.list(userId) };
}

async function clear(userId) {
  await query('DELETE FROM chat_messages WHERE user_id = $1', [userId]);
}

module.exports = { history, send, clear, snapshot, FALLBACK };
