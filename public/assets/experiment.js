// Only these declarative building blocks cross the boundary into public previews.
export function experiment(source) {
  const input = document.createElement("template");
  input.innerHTML = source;
  const dest = document.createElement("div");
  const tags = new Set(
    "article section div p span strong em h2 h3 h4 ol ul li details summary figure figcaption pre code blockquote br hr table tr th td tbody thead".split(
      " ",
    ),
  );
  function copy(parent, node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(node.textContent);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || !tags.has(node.localName))
      return;
    const safe = document.createElement(node.localName);
    parent.append(safe);
    for (const child of node.childNodes) copy(safe, child);
  }
  for (const n of input.content.childNodes) copy(dest, n);
  return (
    '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; form-action &apos;none&apos;; base-uri &apos;none&apos;"><style>body{font:1rem/1.5 Georgia,serif;color:#253539;background:#f6f0e6}summary{cursor:pointer}</style>' +
    dest.innerHTML
  );
}
