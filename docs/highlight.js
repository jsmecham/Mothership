// The docs site's own JavaScript for its code samples: it colors the markup,
// styles and JavaScript they show. It marks ranges of the text as the platform's
// custom highlights and changes nothing in the page, so a sample copies and
// reads as it is written.

/**
 * What each language's tokens look like, in the order they are tried. A token
 * is named by the first group that matched.
 *
 * @type {Record<string, [string, RegExp][]>}
 */
const LANGUAGES = {
  markup: [
    ['comment', /<!--[\s\S]*?-->/y],
    ['tag', /<\/?[a-z][\w-]*|\/?>/iy],
    ['string', /"[^"]*"|'[^']*'/y],
    ['attribute', /[a-z][\w-]*(?==)/iy],
  ],
  styles: [
    ['comment', /\/\*[\s\S]*?\*\//y],
    ['string', /"[^"\n]*"|'[^'\n]*'/y],
    ['keyword', /@[a-z-]+/y],
    // A property is followed by a colon and a space; a pseudo-class is not.
    ['attribute', /(?<=[{;}/]\s*)-{0,2}[a-z][\w-]*(?=:\s)/y],
    ['number', /(?<![\w-])\d*\.?\d+(?:[a-z]+|%)?/y],
  ],
  javascript: [
    ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
    ['string', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/y],
    [
      'keyword',
      /\b(?:async|await|break|case|catch|class|const|continue|default|else|export|extends|false|finally|for|from|function|if|import|instanceof|let|new|null|of|return|static|switch|this|throw|true|try|typeof|undefined|while)\b/y,
    ],
    ['number', /\b\d+(?:\.\d+)?\b/y],
  ],
};

/** The language a sample is written in, told from how it opens. */
function languageOf(/** @type {string} */ text) {
  const start = text.trimStart();
  if (start.startsWith('<')) {
    return 'markup';
  }
  if (/^(?:\/\/|import |export |const |function )/.test(start)) {
    return 'javascript';
  }
  if (/^(?:\/\*|@|[.:#\w-][^{\n]*\{)/.test(start) && text.includes('}')) {
    return 'styles';
  }
  return null;
}

/**
 * Find a sample's tokens, as the kind of each and where it starts and ends.
 *
 * @param {string} text
 * @param {string} language
 * @returns {[string, number, number][]}
 */
export function tokensOf(text, language) {
  const kinds = LANGUAGES[language] ?? [];
  /** @type {[string, number, number][]} */
  const tokens = [];
  // In markup, names and values are those of a tag; the words between tags are
  // the page's own text.
  let inTag = language !== 'markup';
  let at = 0;
  while (at < text.length) {
    let end = at + 1;
    for (const [kind, pattern] of kinds) {
      if (!inTag && (kind === 'string' || kind === 'attribute')) {
        continue;
      }
      pattern.lastIndex = at;
      const match = pattern.exec(text);
      if (!match || !match[0]) {
        continue;
      }
      end = at + match[0].length;
      tokens.push([kind, at, end]);
      if (language === 'markup' && kind === 'tag') {
        inTag = match[0].startsWith('<');
      }
      break;
    }
    at = end;
  }
  return tokens;
}

/**
 * Color every code sample under `target`. A browser without custom highlights
 * shows the samples in one color.
 *
 * @param {Document} [target]
 */
export function highlightCode(target = document) {
  if (!('highlights' in CSS)) {
    return;
  }
  for (const code of target.querySelectorAll('pre > code')) {
    const node = code.firstChild;
    // A sample is one run of text; anything else is left as it is.
    if (!(node instanceof Text) || code.childNodes.length !== 1) {
      continue;
    }
    const language = languageOf(node.data);
    if (!language) {
      continue;
    }
    for (const [kind, start, end] of tokensOf(node.data, language)) {
      const range = new Range();
      range.setStart(node, start);
      range.setEnd(node, end);
      const name = `code-${kind}`;
      const highlight = CSS.highlights.get(name) ?? new Highlight();
      highlight.add(range);
      CSS.highlights.set(name, highlight);
    }
  }
}
