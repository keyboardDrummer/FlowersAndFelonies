import { TRAP_PRICE, TRAP_STUN } from '../sim/rules/traps';
import { building } from './building';
import { card } from './format';
import { WEAPON_SHARE, weaponsOf, weaponStock } from './weaponShop';
import { SIGNS } from '../mapIcons';

export const smithy = building({
  id: 'melee',
  key: 2,
  name: 'Smithy',
  article: 'a smithy',
  blurb: 'Melee weapons, the shield and traps.',
  color: 0xe0662a,
  share: WEAPON_SHARE,
  playersPer: 20,
  stock: (me, _now, pictures, asks) => {
    const { note, cards } = weaponStock(weaponsOf(false), me, pictures, asks);
    const trap = card({
      picture: pictures.get('trap'),
      standIn: '<span class="swatch" style="background:#8a8a96"></span>',
      name: 'Trap',
      blurb: `Lay it with <kbd>2</kbd>: whoever else steps into it is stuck for ${TRAP_STUN} s. You carry one, next to your weapons.`,
      ...(me.trap ? { having: '<b>Carrying</b> one' } : {}),
      button: `<button data-trap="1" class="buy" ${me.trap || me.coins < asks(TRAP_PRICE) ? 'disabled' : ''}>◉ ${asks(TRAP_PRICE)}</button>`,
    });
    return { note, cards: cards + trap };
  },
  legend: 'smithy',
  sign: SIGNS.sword,
  manual: {
    look: 'an orange gable roof and a chimney',
    use: 'melee weapons, the shield and traps',
  },
});
