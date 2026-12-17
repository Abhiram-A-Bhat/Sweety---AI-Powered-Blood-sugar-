const ai = require('../ai/client');
const { reportInsightMessages } = require('../ai/prompts');
const cache = require('./cache');
const reportService = require('./reportService');
const { validationError } = require('../utils/errors');

/**
 * "Explain this report": a short plain-language description of a report.
 * Cached like the report itself, under the user's keys, so adding, editing
 * or deleting a reading clears it.
 */
async function explainReport(userId, type, rawDate, { audience = 'patient' } = {}) {
  const { report } = await reportService.getReport(userId, type, rawDate);
  if (report.isEmpty) throw validationError('There are no readings to explain in this period.', 'date');

  const key = `sweety:insight:${userId}:${audience}:${type}:${report.selectedDate}`;
  const { value, cached } = await cache.getOrSet(userId, key, async () => {
    const message = await ai.complete({ messages: reportInsightMessages(report, audience) });
    const text = (message.content || '').trim();
    if (!text) throw ai.errors.unavailable();
    return { text };
  });
  return { text: value.text, cached };
}

module.exports = { explainReport };
