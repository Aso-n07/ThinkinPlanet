// 생각 그물 그래프 (같은 날짜 생각끼리 선으로 연결, 노드 색은 생각 색 그대로)
function graphEdges(thoughts) {
  const edges = [];
  for (let i = 0; i < thoughts.length; i++)
    for (let j = i + 1; j < thoughts.length; j++)
      if (thoughts[i].written_on === thoughts[j].written_on) edges.push([i, j]);
  return edges;
}

function buildThoughtGraph(thoughts) {
  const W = 420, H = 420, cx = W / 2, cy = H / 2, R = 150;
  const n = thoughts.length;
  const pos = thoughts.map((_, i) => {
    const a = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
  });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'thought-graph');
  for (const [i, j] of graphEdges(thoughts)) {
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', pos[i][0]); l.setAttribute('y1', pos[i][1]);
    l.setAttribute('x2', pos[j][0]); l.setAttribute('y2', pos[j][1]);
    l.setAttribute('stroke', 'rgba(226,226,233,0.35)'); l.setAttribute('stroke-width', '1.5');
    svg.appendChild(l);
  }
  thoughts.forEach((t, i) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'tg-node');
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', pos[i][0]); c.setAttribute('cy', pos[i][1]); c.setAttribute('r', 11);
    c.setAttribute('fill', t.color); c.setAttribute('stroke', '#05060f'); c.setAttribute('stroke-width', '2');
    const title = document.createElementNS(NS, 'title');
    title.textContent = `${t.written_on} · ${t.content.slice(0, 60)}`;
    g.appendChild(title); g.appendChild(c);
    const tx = document.createElementNS(NS, 'text');
    tx.setAttribute('x', pos[i][0]); tx.setAttribute('y', pos[i][1] + 26);
    tx.setAttribute('text-anchor', 'middle'); tx.setAttribute('fill', '#9aa3c7'); tx.setAttribute('font-size', '11');
    tx.textContent = t.written_on.slice(5);
    g.appendChild(tx);
    svg.appendChild(g);
  });
  return svg;
}

export { buildThoughtGraph };
