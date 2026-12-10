import SponsorItem from 'interfaces/SponsorItem';
import { businessZone, groupBusinessesByZone } from './businessZones';

const business = (id: string, canton?: string, district?: string): SponsorItem => ({
  id, name: id, canton, district, category: 'Otros', active: true, order: 1, logoUrl: '', links: [],
});

it('groups by canton and district while preserving the order within each zone', () => {
  const rows = [
    business('sin-zona'), business('primero', ' Acosta ', 'Guaitil'), business('otro', 'Mora', 'Guaitil'),
    business('segundo', 'acosta', 'guaitil'), business('incompleto', 'Acosta'),
  ];
  expect(groupBusinessesByZone(rows).map(({ zone, businesses }) => [zone, businesses.map(item => item.id)])).toEqual([
    ['Acosta · Guaitil', ['primero', 'segundo']],
    ['Mora · Guaitil', ['otro']],
    ['', ['sin-zona', 'incompleto']],
  ]);
  expect(businessZone(rows[0])).toBe('');
});
