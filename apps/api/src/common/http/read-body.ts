import type { Request } from 'express';

/**
 * Reads a raw (non-JSON) request body, e.g. an uploaded file sent as application/octet-stream,
 * refusing it as soon as it passes `maxBytes` (the error comes from `tooLarge`).
 */
export function readBody(req: Request, maxBytes: number, tooLarge: () => Error): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(tooLarge());
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
