import type { UiElement } from '../../../../services/api/folioUi';

/** A published element, as the API sends it. */
export const BUTTON: UiElement = {
  node: { id: 'b1', kind: 'page', title: 'Botón', slug: 'boton', icon: null, status: 'published' },
  space: 'docs',
  category: 'actions',
  description: 'Dispara una acción en la misma pantalla.',
  language: 'es',
  version: 1,
  updated_at: '2026-12-24T10:00:00Z',
  preview: {
    format: 'html',
    code: '<style>[data-state="hover"] b{opacity:.5}</style><b>Guardar</b>',
    description: 'Un botón lima',
  },
  states: ['hover', 'arrastrando'],
  code: [{ language: 'tsx', code: '<Button>Guardar</Button>' }],
  variants: ['Principal: una por pantalla'],
  use: ['Una sola acción principal por pantalla'],
  avoid: ['Para ir a otra página'],
  tokens: [
    { name: 'accentFill', light: '#C6F432', dark: '#C6F432' },
    { name: 'border', light: '#E5E9F0', dark: '#272C34' },
    { name: 'fondo', light: 'url(https://example.com/x.png)', dark: '' },
  ],
  notes: null,
};
