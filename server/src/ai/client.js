const config = require('../config');
const { AppError } = require('../utils/errors');

/**
 * The one place that talks to Groq. AI is optional: with no GROQ_API_KEY
 * there is no client, every AI route answers "turned off", and the rest of
 * Sweety works as usual. Tests swap in a fake client with _setClient().
 */

function createGroqClient(apiKey) {
  const Groq = require('groq-sdk');
  return new (Groq.default || Groq)({ apiKey, maxRetries: 1, timeout: 30_000 });
}

let client = config.groqApiKey ? createGroqClient(config.groqApiKey) : null;

const unavailable = () =>
  new AppError(503, 'The AI assistant is unavailable right now. Please try again later.', { code: 'AI_UNAVAILABLE' });
const disabled = () => new AppError(404, 'AI features are turned off on this server.', { code: 'AI_DISABLED' });

const isEnabled = () => client !== null;

/**
 * Sends a chat completion request and returns the assistant message.
 * Any failure (network, rate limit, bad key) becomes a friendly 503, so
 * provider details never reach the user.
 */
async function complete(params) {
  if (!client) throw disabled();
  try {
    const response = await client.chat.completions.create({ model: config.groqModel, ...params });
    const message = response?.choices?.[0]?.message;
    if (!message) throw new Error('Empty response from the model');
    return message;
  } catch (err) {
    if (!config.isTest) console.error('[ai] request failed:', err.message);
    throw unavailable();
  }
}

/** Express middleware: AI routes answer 404 AI_DISABLED when AI is off. */
function requireAi(req, res, next) {
  if (!isEnabled()) throw disabled();
  next();
}

module.exports = {
  isEnabled,
  complete,
  requireAi,
  errors: { unavailable, disabled },
  // For tests: install a fake client, or null to turn AI off.
  _setClient(newClient) {
    client = newClient;
  },
};
