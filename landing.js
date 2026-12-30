// The landing page: a small live tree to try, and the plans as the server currently has them.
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

  // once accounts are switched on, show the server's own prices and the way to sign in
  fetch('https://trees-photo.tree-studio.workers.dev/config').then(r => r.json()).then(config => {
    if (!config?.paid || !(config.plans.length || config.pack)) return;       // nothing on sale yet
    document.getElementById('not-yet').hidden = true;
    for (const a of document.querySelectorAll('.account')) a.hidden = false;
    const money = p => new Intl.NumberFormat('en-GB', { style: 'currency', currency: p.currency }).format(Number(p.price));
    for (const p of config.plans) {
      const e = document.querySelector(`[data-price="${p.kind}"]`), price = p.amount ? money(p.amount) : p.price;
      if (e && price) e.textContent = price;
    }
    if (config.pack) document.querySelector('[data-price="pack"]').textContent = `${config.pack.photos} photos for ${money(config.pack)}`;
  }).catch(() => {});
})();
