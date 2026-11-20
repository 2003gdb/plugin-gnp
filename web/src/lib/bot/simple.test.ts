import { describe, expect, it } from 'vitest';
import type { BotInput, BotOutput, ContactData } from '@/types';
import { SimpleBot } from './simple.ts';

const bot = new SimpleBot();
const agent = { id: 'a1', name: 'Laura Gómez' };

/** Sends one message with the given saved data, like the pipeline does. */
function send(text: string, data: ContactData = {}, agentName = agent.name): Promise<BotOutput> {
  const input: BotInput = {
    agent: { ...agent, name: agentName },
    contact: { id: 'c1', name: '', stage: 'nuevo', data },
    history: [{ sender: 'customer', body: text }],
    text,
  };
  return bot.reply(input);
}

/** Runs a whole conversation, merging data between turns. */
async function chat(texts: string[]): Promise<{ data: ContactData; outputs: BotOutput[] }> {
  let data: ContactData = {};
  const outputs: BotOutput[] = [];
  for (const text of texts) {
    const out = await send(text, data);
    data = { ...data, ...out.data };
    outputs.push(out);
  }
  return { data, outputs };
}

describe('SimpleBot', () => {
  it('happy path collects name, car and postal code', async () => {
    const { data, outputs } = await chat(['Hola', '  juan pérez ', 'Nissan Versa 2021', '06700']);

    expect(outputs[0]?.replies).toStrictEqual([
      'Hola, soy el asistente de Laura Gómez. Te ayudo a cotizar el seguro de tu auto. ¿Cómo te llamas?',
    ]);
    expect(outputs[1]?.replies).toStrictEqual([
      'Gracias, Juan Pérez. ¿Qué auto tienes? Marca, modelo y año. Por ejemplo: Nissan Versa 2021',
    ]);
    expect(outputs[1]?.name).toBe('Juan Pérez');
    expect(outputs[2]?.stage).toBe('en_proceso');
    expect(outputs[3]?.stage).toBe('listo');
    expect(outputs[3]?.replies).toStrictEqual([
      'Listo, Juan Pérez. Laura Gómez te contacta pronto con tu cotización.',
    ]);
    expect(data).toStrictEqual({
      _paso: 'listo',
      nombre: 'Juan Pérez',
      marca: 'Nissan',
      modelo: 'Versa',
      anio: '2021',
      codigo_postal: '06700',
    });
  });

  it('greeting without agent name', async () => {
    const out = await send('Hola', {}, '');
    expect(out.replies).toStrictEqual([
      'Hola, soy tu asistente de seguros. Te ayudo a cotizar el seguro de tu auto. ¿Cómo te llamas?',
    ]);
  });

  it('missing year asks for the year only and keeps brand and model', async () => {
    const { data, outputs } = await chat(['Hola', 'Ana', 'Mazda 3', '2019']);
    expect(outputs[2]?.replies).toStrictEqual([
      '¿De qué año es tu auto? Escribe solo el año. Por ejemplo: 2021',
    ]);
    expect(outputs[2]?.stage).toBe('en_proceso');
    expect(data['_paso']).toBe('cp');
    expect(data['marca']).toBe('Mazda');
    expect(data['modelo']).toBe('3');
    expect(data['anio']).toBe('2019');
  });

  it('year out of range is not accepted', async () => {
    const out = await send('Ford Mustang 1965', { _paso: 'auto', nombre: 'Ana' });
    expect(out.data?.['_paso']).toBe('anio');
  });

  it('bad postal code asks again and stays on the same step', async () => {
    const saved = { _paso: 'cp', nombre: 'Ana' };
    const bad = await send('0670', saved);
    expect(bad.replies).toStrictEqual([
      'Tu código postal debe tener 5 números. Por ejemplo: 06700',
    ]);
    expect(bad.data).toBeUndefined();
    expect(bad.stage).toBeUndefined();

    const good = await send('Es el 44100', saved);
    expect(good.data?.['codigo_postal']).toBe('44100');
  });

  it('after done gives one short reply and changes nothing', async () => {
    const out = await send('¿Ya?', { _paso: 'listo', nombre: 'Ana' });
    expect(out.replies).toStrictEqual(['Ya tengo tus datos. Laura Gómez te contacta pronto.']);
    expect(out.data).toBeUndefined();
    expect(out.stage).toBeUndefined();
  });

  it('no em dash in any reply', async () => {
    const { outputs } = await chat(['Hola', 'Ana', 'Mazda 3', '2019', '123', '06700', 'gracias']);
    for (const out of outputs) for (const r of out.replies) expect(r).not.toContain('—');
  });
});
