import { BIKE_PRICE, BIKE_SECONDS } from '../sim/bike';
import { WAGON_CRATES, WAGON_PRICE } from '../sim/wagon';
import {
  ZEPPELIN_HP,
  ZEPPELIN_PRICE,
  ZEPPELIN_SEATS,
  ZEPPELIN_SECONDS,
} from '../sim/zeppelin';
import { building } from './building';
import { card } from './format';
import { SIGNS } from '../mapIcons';

const VEHICLES = [
  {
    id: 'bike',
    name: 'Bike',
    price: BIKE_PRICE,
    icon: '🚲',
    blurb: `Faster than any sprint, with room for one on the back, who can attack while you cannot. Falls apart after ${BIKE_SECONDS / 60} minutes.`,
  },
  {
    id: 'wagon',
    name: 'Wagon',
    price: WAGON_PRICE,
    icon: '🛒',
    blurb: `Brings ${WAGON_CRATES} crates of goods at once, at walking speed, with room for a guard next to you. Falls apart after ${BIKE_SECONDS / 60} minutes.`,
  },
  {
    id: 'zeppelin',
    name: 'Zeppelin',
    price: ZEPPELIN_PRICE,
    icon: '🎈',
    blurb:
      `Your name in the sky. Room for ${ZEPPELIN_SEATS}: the first aboard steers, the others can shoot. ` +
      `Lasts ${ZEPPELIN_SECONDS / 60} minutes, or ${ZEPPELIN_HP} arrows. It will never earn back what it costs.`,
  },
];

/** Bots do not build it: they do buy wagons there (see ../sim/carter.ts), but a neutral one will do. */
export const vehicleShop = building({
  id: 'vehicles',
  key: 5,
  name: 'Vehicle shop',
  article: 'a vehicle shop',
  blurb: 'Bikes, wagons for crates of goods, and the zeppelin for the very rich.',
  color: 0x2f62d9,
  stock: (_me, _now, pictures, asks, canPay) => ({
    note:
      'A bike or a wagon will stand next to you, a zeppelin hang over you with its ladder down: <kbd>X</kbd> gets on and off. ' +
      'Anyone can take any of them, so be quick, and mind who is around.',
    cards: VEHICLES.map((v) =>
      card({
        picture: pictures.get(v.id),
        standIn: `<span class="boot-pic">${v.icon}</span>`,
        name: v.name,
        blurb: v.blurb,
        button: `<button data-vehicle="${v.id}" class="buy" ${!canPay(asks(v.price)) ? 'disabled' : ''}>◉ ${asks(v.price)}</button>`,
      }),
    ).join(''),
  }),
  legend: 'vehicle shop',
  sign: SIGNS.bike,
  manual: {
    look: 'a hangar with a round blue roof and a little zeppelin on top',
    use: 'the bike, the wagon and the zeppelin',
  },
});
