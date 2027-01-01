import { Boot, BOOT_LIFE, SOLD_BOOTS } from '../sim/boots';
import { building } from './building';
import { card, clock } from './format';
import { SIGNS } from '../mapIcons';

const PICTURES: Record<Boot, string> = {
  plain: '👞',
  runner: '🥾',
  sprint: '👟',
  skates: '🛼',
  league: '👢',
  quiet: '🥷',
};

export const cobbler = building({
  id: 'boots',
  key: 4,
  name: 'Cobbler',
  article: 'a cobbler',
  blurb: 'Boots.',
  color: 0x12a5a8,
  playersPer: 13,
  stock: (me, now, pictures, asks, canPay) => ({
    note:
      'Worn, not carried: boots do not take the place of a weapon. Plain shoes have no stamina: you cannot sprint. ' +
      `Boots wear out ${BOOT_LIFE / 60} minutes after you buy them, or when you die; then you are back in plain shoes.`,
    cards: SOLD_BOOTS.map((b) => {
      const worn = me.boots === b.id;
      return card({
        picture: pictures.get(b.id),
        standIn: `<span class="boot-pic">${PICTURES[b.id]}</span>`,
        name: b.name,
        blurb: b.blurb,
        ...(worn ? { having: `<b>Wearing</b>: ${clock(Math.max(0, me.bootsUntil - now))} left` } : {}),
        // Wearing them: a new pair, for the same price.
        button: `<button data-boots="${b.id}" class="buy" ${!canPay(asks(b.price)) ? 'disabled' : ''}>◉ ${asks(b.price)}${worn ? ' · new pair' : ''}</button>`,
      });
    }).join(''),
  }),
  legend: 'cobbler',
  sign: SIGNS.boot,
  manual: {
    look: 'a round hut with a teal roof and a big boot',
    use: 'boots',
  },
});
