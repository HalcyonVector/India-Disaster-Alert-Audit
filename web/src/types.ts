/** The disaster types, as named in analysis/hazards.py, and how the page speaks about them. */
type Words = { name: string; one: string; check: string };

export const TYPES: Record<string, Words> = {
  fog: { name: 'Fog', one: 'fog', check: 'Checked against airport visibility' },
  rain: { name: 'Rain', one: 'rain', check: 'Checked against satellite rain' },
  thunder: {
    name: 'Thunder',
    one: 'thunder or lightning',
    check: 'Checked against satellite rain and airports',
  },
  snow: { name: 'Snow', one: 'avalanche or snow', check: 'No open record to check against' },
  fire: { name: 'Fire', one: 'forest fire', check: 'Compared with satellite fire sightings' },
  cold: { name: 'Cold', one: 'cold or frost', check: 'Compared with airport temperatures' },
  wind: { name: 'Cyclone', one: 'cyclone or squall', check: 'Compared with airport wind' },
  flood: { name: 'Flood', one: 'flood', check: 'Not checked yet' },
  heat: { name: 'Heat', one: 'heat wave', check: 'Not checked yet' },
  landslide: { name: 'Landslide', one: 'landslide', check: 'Not checked yet' },
  sea: { name: 'Sea', one: 'tsunami or high wave', check: 'Not checked yet' },
  earthquake: { name: 'Earthquake', one: 'earthquake', check: 'Not checked yet' },
  dust: { name: 'Dust', one: 'dust storm', check: 'Not checked yet' },
};

export const OVERVIEW = 'all';
/** The page where people look up their own town. */
export const PLACE = 'place';

/** A choice held in the page's address. The build has no address, so it draws the page with none made. */
export const inAddress = (name: string) =>
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name);

/** The address of a type's dashboard. Each is a page of its own, so it can be linked to. */
export const addressOf = (type: string) =>
  type === OVERVIEW ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}?type=${type}`;
