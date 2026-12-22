import { z } from 'zod';
import crypto from 'node:crypto';

/** Body of "me too" and "this helped": a random number the browser keeps. Only its hash is stored. */
export const visitorBody = z.object({ visitor: z.string().regex(/^[0-9a-f]{32}$/) });
export const visitorHash = v => crypto.createHash('sha256').update(v).digest('hex');
