import { describe, expect, it } from 'vitest';
import { buildingTag } from '../src/buildings/format';
import {
  IconId,
  ICONS,
  iconTag,
  onTile,
  SIGNS,
} from '../src/mapIcons';
import { SHACKS } from '../src/sim/shacks';

describe('map icons', () => {
  it('every building has a sign of its own', () => {
    expect(new Set(SHACKS.map((b) => b.sign)).size).toBe(SHACKS.length);
    for (const b of SHACKS) expect(buildingTag(b)).toContain('<svg');
  });

  it('have whole paths, and a colour', () => {
    const icons = [...Object.values(ICONS), ...Object.values(SIGNS).map((s) => onTile(s, 0x808080))];
    for (const icon of icons) for (const p of icon) expect(p.d).not.toMatch(/NaN|undefined/);
    for (const id of Object.keys(ICONS)) expect(iconTag(id as IconId)).not.toContain('undefined');
  });

  it('a sign is dark on a light tile, and light on a dark one', () => {
    const [light, dark] = [onTile(SIGNS.boot, 0xffffff), onTile(SIGNS.boot, 0x000000)];
    expect(light[1].color).not.toBe(dark[1].color);
    // The same one each time: the map asks for it every frame.
    expect(onTile(SIGNS.boot, 0xffffff)).toBe(light);
  });
});
