// Cities offered while the agent types where they work. Roughly ordered by size, so the most
// likely answers come first; the agent can still type a city that is not here.

const DIACRITICS = /[̀-ͯ]/g;
const DEFAULT_LIMIT = 3;

/** "City, State" as shown to the agent and stored in agents.city. */
export const MEXICO_CITIES: readonly string[] = [
  'Ciudad de México',
  'Guadalajara, Jalisco',
  'Monterrey, Nuevo León',
  'Puebla, Puebla',
  'Tijuana, Baja California',
  'León, Guanajuato',
  'Toluca, Estado de México',
  'Ciudad Juárez, Chihuahua',
  'Querétaro, Querétaro',
  'Mérida, Yucatán',
  'Torreón, Coahuila',
  'San Luis Potosí, San Luis Potosí',
  'Aguascalientes, Aguascalientes',
  'Mexicali, Baja California',
  'Cancún, Quintana Roo',
  'Saltillo, Coahuila',
  'Hermosillo, Sonora',
  'Culiacán, Sinaloa',
  'Chihuahua, Chihuahua',
  'Morelia, Michoacán',
  'Cuernavaca, Morelos',
  'Veracruz, Veracruz',
  'Zapopan, Jalisco',
  'Tampico, Tamaulipas',
  'Villahermosa, Tabasco',
  'Reynosa, Tamaulipas',
  'Acapulco, Guerrero',
  'Tuxtla Gutiérrez, Chiapas',
  'Oaxaca, Oaxaca',
  'Durango, Durango',
  'Celaya, Guanajuato',
  'Irapuato, Guanajuato',
  'Pachuca, Hidalgo',
  'Xalapa, Veracruz',
  'Mazatlán, Sinaloa',
  'Ecatepec, Estado de México',
  'Naucalpan, Estado de México',
  'Nezahualcóyotl, Estado de México',
  'Tlalnepantla, Estado de México',
  'San Pedro Garza García, Nuevo León',
  'San Nicolás de los Garza, Nuevo León',
  'Guadalupe, Nuevo León',
  'Apodaca, Nuevo León',
  'Tlaquepaque, Jalisco',
  'Tonalá, Jalisco',
  'Matamoros, Tamaulipas',
  'Nuevo Laredo, Tamaulipas',
  'Ensenada, Baja California',
  'Tepic, Nayarit',
  'Ciudad Obregón, Sonora',
  'Los Mochis, Sinaloa',
  'Playa del Carmen, Quintana Roo',
  'Puerto Vallarta, Jalisco',
  'La Paz, Baja California Sur',
  'Los Cabos, Baja California Sur',
  'Campeche, Campeche',
  'Chetumal, Quintana Roo',
  'Colima, Colima',
  'Manzanillo, Colima',
  'Zacatecas, Zacatecas',
  'Tlaxcala, Tlaxcala',
  'Ciudad Victoria, Tamaulipas',
  'Monclova, Coahuila',
  'Uruapan, Michoacán',
  'Coatzacoalcos, Veracruz',
  'Córdoba, Veracruz',
  'Orizaba, Veracruz',
  'Poza Rica, Veracruz',
  'Tapachula, Chiapas',
  'San Cristóbal de las Casas, Chiapas',
  'Salamanca, Guanajuato',
  'Guanajuato, Guanajuato',
  'San Miguel de Allende, Guanajuato',
  'Tehuacán, Puebla',
  'Cuautla, Morelos',
  'Chilpancingo, Guerrero',
  'Zamora, Michoacán',
  'Nogales, Sonora',
  'San Juan del Río, Querétaro',
  'Tulancingo, Hidalgo',
  'Fresnillo, Zacatecas',
  'Ciudad del Carmen, Campeche',
  'Piedras Negras, Coahuila',
  'Delicias, Chihuahua',
  'Guasave, Sinaloa',
  'Metepec, Estado de México',
  'Atizapán, Estado de México',
  'Cuautitlán Izcalli, Estado de México',
  'Huixquilucan, Estado de México',
  'Texcoco, Estado de México',
  'Lagos de Moreno, Jalisco',
  'Tepatitlán, Jalisco',
  'Ciudad Valles, San Luis Potosí',
  'Navojoa, Sonora',
  'San Luis Río Colorado, Sonora',
  'Rosarito, Baja California',
  'Tecate, Baja California',
  'Tuxpan, Veracruz',
  'Minatitlán, Veracruz',
  'Iguala, Guerrero',
  'Zihuatanejo, Guerrero',
  'Lázaro Cárdenas, Michoacán',
  'Comitán, Chiapas',
  'Cozumel, Quintana Roo',
  'Tulum, Quintana Roo',
];

function normalize(text: string): string {
  return text.normalize('NFD').replace(DIACRITICS, '').toLowerCase().trim();
}

const INDEX = MEXICO_CITIES.map((city) => ({ city, key: normalize(city) }));

/**
 * Cities for what the agent typed, ignoring accents and case. With nothing typed, the biggest
 * cities. Cities that start with the text come before those that only contain it.
 */
export function searchCities(query: string, limit: number = DEFAULT_LIMIT): string[] {
  const text = normalize(query);
  if (text === '') return MEXICO_CITIES.slice(0, limit);
  const starts = INDEX.filter(({ key }) => key.startsWith(text));
  const contains = INDEX.filter(({ key }) => !key.startsWith(text) && key.includes(text));
  return [...starts, ...contains].slice(0, limit).map(({ city }) => city);
}
