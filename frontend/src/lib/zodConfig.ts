import { z } from 'zod'

// CSP sin 'unsafe-eval' (TS-56): Zod no prueba `new Function`. Se importa
// primero en main.tsx, porque Zod lee el modo al crear cada esquema.
z.config({ jitless: true })
