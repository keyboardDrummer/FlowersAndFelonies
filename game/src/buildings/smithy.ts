import { building } from './building';
import { WEAPON_SHARE, weaponsOf, weaponStock } from './weaponShop';
import { SIGNS } from '../mapIcons';

export const smithy = building({
  id: 'melee',
  key: 2,
  name: 'Smithy',
  article: 'a smithy',
  blurb: 'Melee weapons and the shield.',
  color: 0xe0662a,
  share: WEAPON_SHARE,
  playersPer: 20,
  stock: (me, now, pictures, asks, canPay) => weaponStock(weaponsOf(false), me, now, pictures, asks, canPay),
  legend: 'smithy',
  sign: SIGNS.sword,
  manual: {
    look: 'an orange gable roof and a chimney',
    use: 'melee weapons and the shield',
  },
});
