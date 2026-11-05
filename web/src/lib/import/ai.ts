// Optional second opinion from Claude on which column is which field.
// Only runs when ANTHROPIC_API_KEY is set and the user presses the button.
// Sends the column headers and up to 3 example values per column, nothing else.
import Anthropic from "@anthropic-ai/sdk";
import { TARGETS } from "./detect";

export function aiAvailable() {
  return !!process.env.ANTHROPIC_API_KEY;
}

export type AiColumn = { index: number; header: string; samples: string[] };
export type AiSuggestion = { index: number; field: string; confidence: "alta" | "media" | "baja" };

const SYSTEM = `Eres un asistente que organiza hojas de Excel de agentes de seguros de autos en México.
Recibes las columnas de una hoja (encabezado y algunos valores de ejemplo) y la lista de campos del CRM.
Para cada columna elige el campo que mejor le corresponde, o "ignorar" si no corresponde a ninguno.
Reglas:
- Cada campo se usa como máximo una vez.
- En México "Modelo" suele ser el año del auto cuando los valores son años; si son nombres (Versa, Jetta) es la submarca.
- Usa los campos que empiezan con "_" cuando una columna trae varios datos juntos (nombre completo, apellidos juntos, vehículo completo, dirección completa).
- Fíjate en el formato de los valores: RFC, CURP, correo, teléfono de 10 dígitos, código postal de 5 dígitos, número de serie de 17 caracteres.`;

export async function aiSuggestMapping(columns: AiColumn[]): Promise<AiSuggestion[]> {
  const client = new Anthropic();
  const keys = [...TARGETS.map((t) => t.key), "ignorar"];
  const schema = {
    type: "object",
    properties: {
      columns: {
        type: "array",
        items: {
          type: "object",
          properties: {
            index: { type: "integer" },
            field: { type: "string", enum: keys },
            confidence: { type: "string", enum: ["alta", "media", "baja"] },
          },
          required: ["index", "field", "confidence"],
          additionalProperties: false,
        },
      },
    },
    required: ["columns"],
    additionalProperties: false,
  };

  const payload = {
    campos: TARGETS.map((t) => ({ campo: t.key, descripcion: `${t.group} / ${t.label}` })),
    columnas: columns.map((c) => ({ index: c.index, encabezado: c.header || "(sin encabezado)", ejemplos: c.samples.slice(0, 3) })),
  };

  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system: SYSTEM,
    messages: [{ role: "user", content: JSON.stringify(payload) }],
  });

  if (response.stop_reason === "refusal") throw new Error("La IA no pudo revisar esta hoja.");
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new Error("La IA no devolvió una respuesta.");
  const parsed = JSON.parse(text.text) as { columns: AiSuggestion[] };
  return parsed.columns.map((c) => ({ ...c, field: c.field === "ignorar" ? "" : c.field }));
}
