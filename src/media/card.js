import { drawThumbnail } from '../render/thumbnail.js';
import { CHARACTERS, seriesNumber } from '../characters/roster.js';

/**
 * A character's collectible card as a 4:5 image (Instagram and Facebook feed size): the
 * blister card from the collection, printed big. Made on the device; nothing is uploaded.
 */
export const CARD_W = 1080;
export const CARD_H = 1350;

const C = { sage: '#e7ece9', pine: '#1b2824', label: '#f7f9f8', muted: '#56665f', rule: '#c9d5cf' };
const NAME = '"Mochiy Pop One", "Arial Rounded MT Bold", sans-serif';
const BODY = '"Zen Maru Gothic", system-ui, sans-serif';

export async function drawCharacterCard(character, { squishies, fillings, url, color }) {
  try { await Promise.all([document.fonts.load(`96px ${NAME}`), document.fonts.load(`700 30px ${BODY}`), document.fonts.load(`500 30px ${BODY}`)]); } catch { /* fallback fonts */ }
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W; canvas.height = CARD_H;
  const g = canvas.getContext('2d');

  // the paper sweep behind the card
  g.fillStyle = C.sage; g.fillRect(0, 0, CARD_W, CARD_H);
  const spot = g.createRadialGradient(540, 560, 60, 540, 560, 760);
  spot.addColorStop(0, 'rgba(255,255,255,.6)'); spot.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spot; g.fillRect(0, 0, CARD_W, CARD_H);

  // the card, its shadow, and the hang slot punched through
  const x = 130, y = 120, w = 820, hgt = 1110;
  g.save();
  g.shadowColor = 'rgba(27,40,36,.18)'; g.shadowBlur = 40; g.shadowOffsetY = 16;
  g.fillStyle = C.label;
  g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hgt, 16) : g.rect(x, y, w, hgt); g.fill();
  g.restore();
  g.fillStyle = C.sage;
  g.beginPath(); g.roundRect ? g.roundRect(CARD_W / 2 - 60, y + 26, 120, 30, 15) : g.rect(CARD_W / 2 - 60, y + 26, 120, 30); g.fill();

  // series number and the brand, small, at the top of the card
  g.fillStyle = C.muted; g.textBaseline = 'alphabetic';
  g.font = `700 30px ${BODY}`; g.textAlign = 'right';
  g.fillText(`${seriesNumber(character.id)} of ${String(CHARACTERS.length).padStart(2, '0')}`, x + w - 48, y + 64);
  g.textAlign = 'left'; g.font = `32px ${NAME}`;
  g.fillText('Squish Lab', x + 48, y + 64);

  // the character, big
  const art = document.createElement('canvas');
  drawThumbnail(art, squishies[character.home.type], { size: 640, expr: character.idle, color, filling: character.home.filling });
  g.imageSmoothingQuality = 'high';
  g.drawImage(art, CARD_W / 2 - 290, y + 90, 580, 580);

  g.textAlign = 'center';
  g.fillStyle = C.pine; g.font = `104px ${NAME}`;
  g.fillText(character.name, CARD_W / 2, y + 770, w - 96);
  g.fillStyle = C.muted; g.font = `700 38px ${BODY}`;
  g.fillText(character.archetype, CARD_W / 2, y + 828, w - 96);

  // perforation, then what's inside
  g.strokeStyle = C.rule; g.lineWidth = 3; g.setLineDash([12, 10]);
  g.beginPath(); g.moveTo(x + 48, y + 870); g.lineTo(x + w - 48, y + 870); g.stroke();
  g.setLineDash([]);
  const home = `${squishies[character.home.type].name} with ${fillings[character.home.filling].name.toLowerCase()}`;
  const row = (label, value, ry) => {
    g.textAlign = 'left'; g.fillStyle = C.muted; g.font = `500 30px ${BODY}`;
    g.fillText(label, x + 48, ry);
    g.fillStyle = C.pine; g.font = `700 30px ${BODY}`;
    // wrap onto a second line rather than squeezing the letters
    const max = w - 248, words = value.split(' ');
    let line = '', ly = ry;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > max) { g.fillText(line, x + 200, ly); line = word; ly += 40; } else line = next;
    }
    g.fillText(line, x + 200, ly, max);
  };
  row('Lives in', home, y + 925);
  row('Favorite', character.favorite, y + 973);
  g.fillStyle = C.muted; g.font = `500 26px ${BODY}`; g.textAlign = 'left';
  g.fillText(url, x + 48, y + hgt - 30);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return new File([blob], `squish-lab-${character.id}.png`, { type: 'image/png' });
}

/** Opens the share sheet with the card where that works; otherwise downloads it. */
export async function shareCard(file, { text, toast }) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Squish Lab', text }); return; } catch (err) { if (err?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Card saved');
}
