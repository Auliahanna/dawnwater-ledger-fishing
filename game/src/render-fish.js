// Canvas-painted fish: one painter, twelve species told apart by body
// colour, pattern, fin shape and silhouette (eel, marlin, koi, bass...).
export function drawFish(g, x, y, len, angle, species, opts = {}) {
  const flip = opts.flip ? -1 : 1;
  const wiggle = opts.wiggle ?? 0;
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(flip, 1);
  if (opts.shadow) {
    g.globalAlpha = 0.5;
    g.fillStyle = '#06283d';
    fishSilhouette(g, len, species, wiggle);
    g.restore();
    return;
  }
  const h = len * (species.pattern === 'eel' ? 0.13 : 0.235);
  // Tail fin, wagging with the swim cycle.
  g.fillStyle = species.fin;
  g.beginPath();
  const tailX = -len * 0.42;
  const wag = Math.sin(wiggle) * len * 0.07;
  g.moveTo(tailX, 0);
  g.lineTo(tailX - len * 0.22, -h * 0.75 + wag);
  g.lineTo(tailX - len * 0.16, wag * 0.4);
  g.lineTo(tailX - len * 0.22, h * 0.75 + wag);
  g.closePath();
  g.fill();
  // Body: a tapered teardrop, nose to the right.
  const grad = g.createLinearGradient(0, -h, 0, h);
  grad.addColorStop(0, species.body);
  grad.addColorStop(0.55, species.body);
  grad.addColorStop(1, species.belly);
  g.fillStyle = grad;
  fishSilhouette(g, len, species, wiggle);
  // Pattern clipped inside the body.
  g.save();
  fishSilhouette(g, len, species, wiggle, true);
  g.clip();
  paintPattern(g, len, h, species);
  // Belly sheen.
  g.fillStyle = 'rgba(255,255,255,0.20)';
  g.beginPath();
  g.ellipse(len * 0.08, h * 0.42, len * 0.34, h * 0.34, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Dorsal + pectoral fins.
  g.fillStyle = species.fin;
  g.globalAlpha = 0.92;
  g.beginPath();
  g.moveTo(-len * 0.18, -h * 0.72);
  g.quadraticCurveTo(len * 0.02, -h * 1.5, len * 0.22, -h * 0.78);
  g.quadraticCurveTo(0, -h * 0.95, -len * 0.18, -h * 0.72);
  g.fill();
  g.beginPath();
  g.ellipse(len * 0.1, h * 0.45, len * 0.085, h * 0.34, 0.7, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  // Gill curve, eye, mouth.
  g.strokeStyle = 'rgba(20,40,50,0.35)';
  g.lineWidth = Math.max(1.4, len * 0.012);
  g.beginPath();
  g.arc(len * 0.22, 0, h * 0.72, -1.1, 1.1);
  g.stroke();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(len * 0.34, -h * 0.28, Math.max(2.4, len * 0.035), 0, Math.PI * 2); g.fill();
  g.fillStyle = '#12222b';
  g.beginPath(); g.arc(len * 0.355, -h * 0.28, Math.max(1.3, len * 0.019), 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(20,40,50,0.55)';
  g.beginPath();
  g.arc(len * 0.47, h * 0.12, len * 0.045, 0.4, 2.2);
  g.stroke();
  if (species.pattern === 'marlin') {
    g.strokeStyle = species.fin;
    g.lineWidth = Math.max(2, len * 0.02);
    g.beginPath();
    g.moveTo(len * 0.48, -h * 0.08);
    g.lineTo(len * 0.86, -h * 0.22);
    g.stroke();
  }
  g.restore();
}

function fishSilhouette(g, len, species, wiggle, pathOnly = false) {
  const h = len * (species.pattern === 'eel' ? 0.13 : 0.235);
  const bend = Math.sin(wiggle) * len * 0.03;
  g.beginPath();
  g.moveTo(len * 0.5, 0);
  g.bezierCurveTo(len * 0.3, -h, -len * 0.2, -h * 0.92 + bend, -len * 0.46, bend);
  g.bezierCurveTo(-len * 0.2, h * 0.92 + bend, len * 0.3, h, len * 0.5, 0);
  g.closePath();
  if (!pathOnly) g.fill();
}

function paintPattern(g, len, h, species) {
  g.save();
  if (species.pattern === 'bars' || species.pattern === 'stripes') {
    g.fillStyle = species.pattern === 'bars' ? 'rgba(90,40,15,0.45)' : 'rgba(10,40,70,0.5)';
    const n = species.pattern === 'bars' ? 5 : 7;
    for (let i = 0; i < n; i++) {
      const x = -len * 0.36 + (i * len * 0.72) / n;
      g.beginPath();
      g.ellipse(x, 0, len * 0.028, h * 1.05, 0.25, 0, Math.PI * 2);
      g.fill();
    }
  } else if (species.pattern === 'spots') {
    g.fillStyle = 'rgba(255,240,180,0.75)';
    for (let i = 0; i < 16; i++) {
      const x = -len * 0.4 + ((i * 37) % 80) / 100 * len;
      const y = (((i * 53) % 60) / 100 - 0.3) * h * 1.6;
      g.beginPath(); g.arc(x, y, len * 0.022, 0, Math.PI * 2); g.fill();
    }
  } else if (species.pattern === 'patches') {
    g.fillStyle = 'rgba(217,123,79,0.85)';
    [[-0.25, -0.3, 0.16], [0.05, 0.25, 0.2], [0.32, -0.35, 0.12]].forEach(([fx, fy, r]) => {
      g.beginPath(); g.ellipse(fx * len, fy * h, r * len, r * h * 1.5, 0.4, 0, Math.PI * 2); g.fill();
    });
  } else if (species.pattern === 'scales') {
    g.strokeStyle = 'rgba(120,85,10,0.35)';
    g.lineWidth = 1.4;
    for (let row = -2; row <= 2; row++) {
      for (let col = 0; col < 7; col++) {
        g.beginPath();
        g.arc(-len * 0.36 + col * len * 0.12 + (row % 2) * len * 0.05, row * h * 0.36, len * 0.055, 0.15, Math.PI - 0.15);
        g.stroke();
      }
    }
  } else if (species.pattern === 'eel') {
    g.strokeStyle = 'rgba(230,215,255,0.65)';
    g.lineWidth = Math.max(1.6, len * 0.016);
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const x = -len * 0.44 + (i / 24) * len * 0.9;
      const y = Math.sin(i * 0.9) * h * 0.45;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}
