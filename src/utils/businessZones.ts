import SponsorItem from 'interfaces/SponsorItem';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

export function businessZone(business: Pick<SponsorItem, 'canton' | 'district'>) {
  const canton = business.canton?.trim();
  const district = business.district?.trim();
  return canton && district ? `${canton} · ${district}` : '';
}

export function groupBusinessesByZone(businesses: SponsorItem[]) {
  const groups = new Map<string, { zone: string; businesses: SponsorItem[] }>();
  for (const business of businesses) {
    const zone = businessZone(business);
    const key = normalize(zone);
    const group = groups.get(key) || { zone, businesses: [] };
    group.businesses.push(business);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => Number(!a.zone) - Number(!b.zone) || a.zone.localeCompare(b.zone, 'es'));
}
