/**
 * A stand-in for the Groq client, so AI tests need no key and cost nothing.
 * Each call to chat.completions.create() records its params in `calls` and
 * returns the next reply (an assistant message object), or throws it when the
 * reply is an Error. Running out of replies is a test bug, so it throws too.
 */
function fakeGroq(replies) {
  const calls = [];
  const client = {
    chat: {
      completions: {
        async create(params) {
          calls.push(structuredClone(params)); // a copy: callers keep changing their arrays
          const reply = replies[calls.length - 1];
          if (reply === undefined) throw new Error(`fakeGroq: no reply for call ${calls.length}`);
          if (reply instanceof Error) throw reply;
          return { choices: [{ message: { role: 'assistant', ...reply } }] };
        },
      },
    },
  };
  return { client, calls };
}

/** A reply that asks for tool calls: toolCall('save_memory', { fact: 'x' }). */
function toolCalls(...calls) {
  return {
    content: null,
    tool_calls: calls.map(([name, args], i) => ({
      id: `call_${name}_${i}_${Math.random().toString(36).slice(2, 8)}`,
      type: 'function',
      function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) },
    })),
  };
}

module.exports = { fakeGroq, toolCalls };
