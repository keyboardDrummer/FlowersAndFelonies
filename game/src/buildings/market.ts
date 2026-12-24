import { building } from './building';
import { SIGNS } from '../mapIcons';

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
  legend: 'market',
  sign: SIGNS.shirt,
  manual: {
    look: 'a stall under a violet striped awning, with a gold coin',
    use: 'clothes and songs, for the living and for ghosts (see <i>Market</i>)',
  },
});
