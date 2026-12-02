// Renders simple markdown-like text (bullets and **bold**) returned by the AI or rule engine
function renderInline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
  );
}

export default function FormattedText({ text }) {
  const blocks = [];
  let list = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={`ul-${blocks.length}`}>{list}</ul>);
    list = [];
  };
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    const bullet = line.match(/^([-*•]|\d+\.)\s+(.*)/);
    if (bullet) {
      list.push(<li key={i}>{renderInline(bullet[2])}</li>);
    } else {
      flush();
      if (line) {
        const heading = line.match(/^#{1,4}\s+(.*)/);
        blocks.push(heading ? <h4 key={i}>{renderInline(heading[1])}</h4> : <p key={i}>{renderInline(line)}</p>);
      }
    }
  });
  flush();
  return <div className="formatted">{blocks}</div>;
}
