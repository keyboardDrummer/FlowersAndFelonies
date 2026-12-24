import { building, drawHouse } from './building';

/** Clothes, accessories and songs, just for fun. Ghosts see and use it too. Its window is in shop.ts. */
export const market = building({
  id: 'fun',
  key: 1,
  name: 'Market',
  article: 'a market',
  blurb: 'Clothes and songs, for the living and ghosts.',
  color: 0xc77dff,
  ghosts: true,
  playersPer: 40,
  legend: 'shop (ghosts only)',
  // A house with a gold coin in it.
  draw(m) {
    drawHouse(m);
    m.ctx.fillStyle = '#ffcc33';
    m.ctx.beginPath();
    m.ctx.arc(m.x, m.z + 1 * m.k, 2.2 * m.k, 0, Math.PI * 2);
    m.ctx.fill();
  },
  manual: {
    look: 'a stall under a violet striped awning, with a gold coin',
    use: 'clothes and songs, for the living and for ghosts (see <i>Market</i>)',
  },
});
