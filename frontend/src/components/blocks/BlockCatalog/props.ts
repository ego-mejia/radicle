import type { JsonSchema } from '../types';

export type Prop = { name: string; type: string; required: boolean };

/** A schema's type the way people read it: Tile[], number | string, info | ok | warn. */
export function typeOf(schema: JsonSchema): string {
  if (schema.$ref) return schema.$ref.split('/').pop() ?? '';
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum) return schema.enum.join(' | ');
  if (schema.anyOf) {
    const kinds = schema.anyOf.filter((s) => s.type !== 'null').map(typeOf);
    return [...new Set(kinds)].join(' | ');
  }
  if (schema.type === 'array') return `${schema.items ? typeOf(schema.items) : 'any'}[]`;
  if (schema.type === 'integer') return 'number';
  return schema.type ?? 'any';
}

/** The data a block takes, one row per field, apart from its `type`. */
export function schemaProps(schema: JsonSchema): Prop[] {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {})
    .filter(([name]) => name !== 'type')
    .map(([name, prop]) => ({ name, type: typeOf(prop), required: required.has(name) }));
}
