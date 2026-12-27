// Liens temporaires vers les fichiers privés.
import { issueSignedToken, presignUrl } from '@vercel/blob';

const HOUR = 3_600_000;
let reading = null;

export async function readLink(pathname) {
  // Un laissez-passer de lecture sert à signer beaucoup de liens sans rappeler le service.
  if (!reading || reading.validUntil - Date.now() < 7 * HOUR) {
    reading = await issueSignedToken({ operations: ['get'], validUntil: Date.now() + 24 * HOUR });
  }
  const { presignedUrl } = await presignUrl(reading, { operation: 'get', pathname, access: 'private', validUntil: Date.now() + 6 * HOUR });
  return presignedUrl;
}

export async function writeLink(pathname, size) {
  const limits = { maximumSizeInBytes: size, validUntil: Date.now() + HOUR };
  const token = await issueSignedToken({ pathname, operations: ['put'], ...limits });
  const { presignedUrl } = await presignUrl(token, {
    operation: 'put', pathname, access: 'private', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 31_536_000, ...limits,
  });
  return presignedUrl;
}
