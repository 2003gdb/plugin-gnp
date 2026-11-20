// Very simple deterministic bot: asks name, car (brand, model, year) and postal code, then hands off to the agent.
// Pure: no I/O. The current step lives in contact.data._paso so every answer depends only on the input.
// Steps, in order: nombre, auto, anio (year missing), cp, listo.
import type { BotEngine, BotInput, BotOutput, ContactData } from '@/types';

const MIN_YEAR = 1980;

export class SimpleBot implements BotEngine {
  reply(input: BotInput): Promise<BotOutput> {
    return Promise.resolve(answer(input));
  }
}

function answer(input: BotInput): BotOutput {
  const data = readData(input.contact.data);
  const step = data['_paso'];
  const text = input.text.trim();
  const agentName = input.agent.name.trim();

  if (step === undefined || step === '') return greet(agentName, data['nombre']);
  if (step === 'nombre') return askName(text);
  if (step === 'auto' || step === 'anio') return askCar(text, data);
  if (step === 'cp') return askPostalCode(text, data['nombre'] ?? '', agentName);
  return { replies: [`Ya tengo tus datos. ${advisor(agentName)} te contacta pronto.`] };
}

function advisor(agentName: string): string {
  return agentName !== '' ? agentName : 'Tu asesor';
}

function greet(agentName: string, nombre: string | undefined): BotOutput {
  const intro =
    agentName !== ''
      ? `Hola, soy el asistente de ${agentName}.`
      : 'Hola, soy tu asistente de seguros.';
  if (nombre !== undefined && nombre !== '') {
    return {
      replies: [`${intro} Te ayudo a cotizar el seguro de tu auto, ${nombre}. ${CAR_QUESTION}`],
      data: { _paso: 'auto' },
    };
  }
  return {
    replies: [`${intro} Te ayudo a cotizar el seguro de tu auto. ¿Cómo te llamas?`],
    data: { _paso: 'nombre' },
  };
}

const CAR_QUESTION = '¿Qué auto tienes? Marca, modelo y año. Por ejemplo: Nissan Versa 2021';

function askName(text: string): BotOutput {
  const nombre = titleCase(
    text.replace(/^(me llamo|mi nombre es|soy)\s+/i, '').replace(/[.!¡]+$/, ''),
  );
  if (nombre === '') return { replies: ['¿Cómo te llamas?'] };
  return {
    replies: [`Gracias, ${nombre}. ${CAR_QUESTION}`],
    data: { nombre, _paso: 'auto' },
    name: nombre,
  };
}

function askCar(text: string, saved: ContactData): BotOutput {
  const year = findYear(text);
  const [marca, ...modelo] = (year !== null ? text.replace(year, ' ') : text)
    .split(/\s+/)
    .filter(Boolean);
  const savedMarca = saved['marca'];
  const data: ContactData = {};
  // Keep brand and model from an earlier message: after "¿De qué año?" the customer may answer only the year.
  if ((savedMarca === undefined || savedMarca === '') && marca !== undefined) {
    data['marca'] = marca;
    data['modelo'] = modelo.join(' ');
  }
  if (year === null) {
    return {
      replies: ['¿De qué año es tu auto? Escribe solo el año. Por ejemplo: 2021'],
      data: { ...data, _paso: 'anio' },
      stage: 'en_proceso',
    };
  }
  return {
    replies: ['Perfecto. ¿Cuál es tu código postal?'],
    data: { ...data, anio: year, _paso: 'cp' },
    stage: 'en_proceso',
  };
}

function askPostalCode(text: string, nombre: string, agentName: string): BotOutput {
  const cp = /(?<!\d)\d{5}(?!\d)/.exec(text)?.[0];
  if (cp === undefined)
    return { replies: ['Tu código postal debe tener 5 números. Por ejemplo: 06700'] };
  const greeting = nombre !== '' ? `Listo, ${nombre}.` : 'Listo.';
  return {
    replies: [`${greeting} ${advisor(agentName)} te contacta pronto con tu cotización.`],
    data: { codigo_postal: cp, _paso: 'listo' },
    stage: 'listo',
  };
}

/** First 4 digit year between 1980 and next year, as text. */
function findYear(text: string): string | null {
  const max = new Date().getFullYear() + 1;
  for (const match of text.matchAll(/(?<!\d)\d{4}(?!\d)/g)) {
    const year = Number(match[0]);
    if (year >= MIN_YEAR && year <= max) return match[0];
  }
  return null;
}

function titleCase(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('es-MX') + w.slice(1).toLocaleLowerCase('es-MX'))
    .join(' ');
}

/** contact.data is jsonb; keep only string values. */
function readData(value: unknown): ContactData {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const out: ContactData = {};
  for (const [key, v] of Object.entries(value)) if (typeof v === 'string') out[key] = v;
  return out;
}
