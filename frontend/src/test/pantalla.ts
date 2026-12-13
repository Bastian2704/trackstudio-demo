/*
 * TS-103 — `window.matchMedia` simulado (spec frontend TS-103 §4). jsdom no lo
 * trae: sin simularlo, la app ve la versión de escritorio. `cambiar` dispara
 * `change` en los oyentes, como al girar el teléfono.
 */
export interface PantallaSimulada {
  consultas: string[]
  cambiar: (coincide: boolean) => void
}

export function simularPantalla(coincide: boolean): PantallaSimulada {
  const oyentes = new Set<(evento: MediaQueryListEvent) => void>()
  const consultas: string[] = []
  let actual = coincide

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (consulta: string) => {
      consultas.push(consulta)
      return {
        media: consulta,
        get matches() {
          return actual
        },
        onchange: null,
        addEventListener: (_tipo: string, oyente: (evento: MediaQueryListEvent) => void) =>
          oyentes.add(oyente),
        removeEventListener: (_tipo: string, oyente: (evento: MediaQueryListEvent) => void) =>
          oyentes.delete(oyente),
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => true,
      }
    },
  })

  return {
    consultas,
    cambiar(valor) {
      actual = valor
      for (const oyente of oyentes) oyente({ matches: valor } as MediaQueryListEvent)
    },
  }
}

export function quitarPantalla() {
  Reflect.deleteProperty(window, 'matchMedia')
}
