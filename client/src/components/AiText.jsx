/**
 * Shows AI-written text. Understands just two bits of formatting the model
 * likes to use: **bold** and list lines starting with "* " or "- ".
 * Everything ends up as React text, never as HTML.
 */

const LIST_ITEM = /^\s*[*-]\s+/;

/** "a **b** c" -> ['a ', <strong>b</strong>, ' c'] */
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part.replace(/\*\*/g, ''),
  );
}

/** Groups lines into paragraphs and bullet lists. */
function blocks(text) {
  const result = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    if (LIST_ITEM.test(line)) {
      const last = result[result.length - 1];
      const item = line.replace(LIST_ITEM, '');
      if (last?.type === 'list') last.items.push(item);
      else result.push({ type: 'list', items: [item] });
    } else {
      result.push({ type: 'p', text: line.trim() });
    }
  }
  return result;
}

export default function AiText({ text, className = '' }) {
  return (
    <div className={className}>
      {blocks(text).map((block, i) =>
        block.type === 'list' ? (
          <ul key={i}>
            {block.items.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{inline(block.text)}</p>
        ),
      )}
    </div>
  );
}
