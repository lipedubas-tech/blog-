// Rich text is parsed into DOM nodes. Raw HTML remains text.
export function inline(node, source) {
  const pattern =
    /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    node.append(source.slice(last, match.index));
    const [, bold, italic, code, label, url] = match;
    const tag = document.createElement(
      bold ? "strong" : italic ? "em" : code ? "code" : "a",
    );
    tag.textContent = bold || italic || code || label;
    if (url) {
      tag.href = url;
      tag.rel = "noopener noreferrer";
    }
    node.append(tag);
    last = match.index + match[0].length;
  }
  node.append(source.slice(last));
  return node;
}
