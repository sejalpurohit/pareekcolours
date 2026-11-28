import 'server-only';
import { createRequire } from 'node:module';

// Keep the working CommonJS adapter, but load its dataset only for a PIN lookup.
// Re-exporting routes through the backend index must not load it during login.
export const getIndiaPincode: typeof import('india-pincode').getIndiaPincode = (...args) => {
  const postalData = createRequire(import.meta.url)('india-pincode') as typeof import('india-pincode');
  return postalData.getIndiaPincode(...args);
};
