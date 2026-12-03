// Desenho vetorial dos carros vistos de cima (frente apontando para cima).
(function () {
  const CAR_TYPES = {
    sedan: { label: 'Sedan', w: 50, l: 112 },
    hatch: { label: 'Hatch', w: 49, l: 96 },
    suv: { label: 'SUV', w: 55, l: 116 },
    pickup: { label: 'Picape', w: 55, l: 124 },
  };

  const CAR_COLORS = [
    { id: 'branco', label: 'Branco', hex: '#eef0f2' },
    { id: 'prata', label: 'Prata', hex: '#b9bec6' },
    { id: 'cinza', label: 'Cinza', hex: '#5d636c' },
    { id: 'preto', label: 'Preto', hex: '#1d2025' },
    { id: 'vermelho', label: 'Vermelho', hex: '#c8202b' },
    { id: 'azul', label: 'Azul', hex: '#1f4fb8' },
  ];

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ang em radianos (0 = para cima, horário positivo). squash simula a inclinação do mapa.
  function drawCar(ctx, type, color, x, y, ang, scale = 1, squash = 0.86) {
    const t = CAR_TYPES[type] || CAR_TYPES.sedan;
    const w = t.w, l = t.l;
    const glass = 'rgba(18,24,32,0.92)';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale * squash);
    ctx.rotate(ang);

    // sombra
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    rr(ctx, -w / 2, -l / 2, w, l, w * 0.34);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();

    // carroceria com volume
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, shade(color, -0.35));
    g.addColorStop(0.22, shade(color, 0.08));
    g.addColorStop(0.5, shade(color, 0.22));
    g.addColorStop(0.78, shade(color, 0.08));
    g.addColorStop(1, shade(color, -0.35));
    rr(ctx, -w / 2, -l / 2, w, l, w * 0.34);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();

    // retrovisores
    ctx.fillStyle = shade(color, -0.25);
    const my = -l / 2 + l * 0.3;
    rr(ctx, -w / 2 - 6, my, 8, 6, 3); ctx.fill();
    rr(ctx, w / 2 - 2, my, 8, 6, 3); ctx.fill();

    const top = -l / 2;
    let wsTop, wsBot, roofBot, rearBot;
    if (type === 'hatch') { wsTop = 0.2; wsBot = 0.38; roofBot = 0.78; rearBot = 0.9; }
    else if (type === 'suv') { wsTop = 0.2; wsBot = 0.33; roofBot = 0.8; rearBot = 0.9; }
    else if (type === 'pickup') { wsTop = 0.18; wsBot = 0.31; roofBot = 0.5; rearBot = 0.56; }
    else { wsTop = 0.22; wsBot = 0.38; roofBot = 0.68; rearBot = 0.8; }

    // para-brisa
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, top + l * wsTop);
    ctx.lineTo(w * 0.4, top + l * wsTop);
    ctx.lineTo(w * 0.34, top + l * wsBot);
    ctx.lineTo(-w * 0.34, top + l * wsBot);
    ctx.closePath();
    ctx.fill();

    // teto
    const rg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    rg.addColorStop(0, shade(color, -0.1));
    rg.addColorStop(0.5, shade(color, 0.3));
    rg.addColorStop(1, shade(color, -0.1));
    ctx.fillStyle = rg;
    rr(ctx, -w * 0.34, top + l * wsBot, w * 0.68, l * (roofBot - wsBot), 6);
    ctx.fill();

    // janelas laterais
    ctx.fillStyle = glass;
    ctx.fillRect(-w * 0.42, top + l * (wsBot + 0.01), w * 0.07, l * (roofBot - wsBot - 0.02));
    ctx.fillRect(w * 0.35, top + l * (wsBot + 0.01), w * 0.07, l * (roofBot - wsBot - 0.02));

    // vidro traseiro
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, top + l * roofBot);
    ctx.lineTo(w * 0.34, top + l * roofBot);
    ctx.lineTo(w * 0.38, top + l * rearBot);
    ctx.lineTo(-w * 0.38, top + l * rearBot);
    ctx.closePath();
    ctx.fill();

    if (type === 'suv') {
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-w * 0.26, top + l * (wsBot + 0.04)); ctx.lineTo(-w * 0.26, top + l * (roofBot - 0.04));
      ctx.moveTo(w * 0.26, top + l * (wsBot + 0.04)); ctx.lineTo(w * 0.26, top + l * (roofBot - 0.04));
      ctx.stroke();
    }
    if (type === 'pickup') {
      // caçamba
      ctx.fillStyle = shade(color, -0.45);
      rr(ctx, -w * 0.38, top + l * 0.6, w * 0.76, l * 0.36, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      for (let i = 1; i <= 3; i++) {
        const yy = top + l * (0.6 + 0.09 * i);
        ctx.beginPath(); ctx.moveTo(-w * 0.32, yy); ctx.lineTo(w * 0.32, yy); ctx.stroke();
      }
    }

    // faróis
    ctx.fillStyle = 'rgba(255,250,220,0.95)';
    rr(ctx, -w * 0.42, top + 2, w * 0.22, 5, 2.5); ctx.fill();
    rr(ctx, w * 0.2, top + 2, w * 0.22, 5, 2.5); ctx.fill();
    // lanternas
    ctx.fillStyle = 'rgba(230,30,40,0.95)';
    rr(ctx, -w * 0.42, l / 2 - 6, w * 0.2, 4, 2); ctx.fill();
    rr(ctx, w * 0.22, l / 2 - 6, w * 0.2, 4, 2); ctx.fill();

    ctx.restore();
  }

  window.Cars = { CAR_TYPES, CAR_COLORS, drawCar, roundRect: rr };
})();
