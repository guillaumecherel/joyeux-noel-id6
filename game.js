// Placeholder: draws the title. A classic script, not a module, so that index.html also works from file://.
const TITLE = 'Joyeux Noël';

function start(canvas) {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b1d3a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.font = '32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(TITLE, canvas.width / 2, canvas.height / 2);
}

if (typeof document !== 'undefined') start(document.getElementById('game'));
