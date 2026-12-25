import { z } from 'zod';

// zod v4 JIT-compiles parsers with new Function(), which a strict CSP blocks (no 'unsafe-eval'). jitless uses the plain
// interpreter instead. Imported first by index.ts so it is set before any schema is parsed.
z.config({ jitless: true });
