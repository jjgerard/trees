// The landing page: a small live tree to try.
(() => {
  const SVG = 'http://www.w3.org/2000/svg', input = document.getElementById('brackets'), out = document.getElementById('drawing');

  // "[NP [N cat]]" -> { label, kids }, forgiving about brackets still to be closed
  function parse(text) {
    const tokens = text.match(/\[|\]|[^\s\[\]]+/g) || [];
    let i = 0;
    const node = depth => {
      if (tokens[i] !== '[') return { label: tokens[i++], kids: [] };
      i++;
      const n = { label: tokens[i] && !'[]'.includes(tokens[i]) ? tokens[i++] : '', kids: [] };
      while (i < tokens.length && tokens[i] !== ']') {
        if (depth < 30) n.kids.push(node(depth + 1)); else i++;
      }
      i++;
      return n;
    };
    return tokens.length ? node(0) : null;
  }

  function draw() {
    out.textContent = '';
    const root = parse(input.value.slice(0, 400));
    if (!root) return;
    const svg = document.createElementNS(SVG, 'svg');
    out.appendChild(svg);
    const make = (tag, attrs) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return svg.appendChild(e); };
    let x = 10, deepest = 0;
    const place = (n, depth) => {
      const y = 22 + depth * 46;
      deepest = Math.max(deepest, y);
      const t = make('text', { y, 'text-anchor': 'middle', ...(n.kids.length ? {} : { class: 'word' }) });
      t.textContent = n.label.replace(/'/g, '′');
      const width = t.getComputedTextLength() + 16, left = x;
      const kids = n.kids.map(k => place(k, depth + 1));
      const mid = kids.length ? (kids[0] + kids[kids.length - 1]) / 2 : left + width / 2;
      x = Math.max(x, left + width);
      t.setAttribute('x', mid);
      for (const k of kids) make('path', { d: `M${mid} ${y + 6}L${k} ${y + 30}` });
      return mid;
    };
    place(root, 0);
    svg.setAttribute('width', x + 10);
    svg.setAttribute('height', deepest + 12);
  }
  input.addEventListener('input', draw);
  draw();
})();
