import { building } from './building';
import { WEAPON_SHARE, weaponsOf, weaponStock } from './weaponShop';
import { SIGNS } from '../mapIcons';

export const bowyer = building({
  id: 'ranged',
  key: 3,
  name: 'Bowyer',
  article: 'a bowyer',
  blurb: 'Bows and the crossbow.',
  color: 0x1f8a4c,
  share: WEAPON_SHARE,
  playersPer: 20,
  stock: (me, now, pictures, asks, canPay) => weaponStock(weaponsOf(true), me, now, pictures, asks, canPay),
  legend: 'bowyer',
  sign: SIGNS.bow,
  manual: {
    look: 'an open stand with a pointed green roof and a target',
    use: 'bows and the crossbow',
  },
});
