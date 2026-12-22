import { z } from 'zod';

// La CSP interdit `eval` : Zod ne doit pas tenter de compiler ses schémas.
z.config({ jitless: true });
