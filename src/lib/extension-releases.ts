import foxgen550Asset from '@/assets/foxgen-pro-5.50.zip.asset.json';
import foxgen540Asset from '@/assets/foxgen-pro-5.40.zip.asset.json';
import foxgen570Asset from '@/assets/foxgen-pro-5.70.zip.asset.json';

export const FOXGEN_540 = {
  name: 'FoxGEN Pro',
  version: '5.40',
  href: foxgen540Asset.url,
  file: 'FoxGEN-Pro-5.40.zip',
  notes: 'FoxGEN branding and licence activation. Original feature files preserved.',
} as const;
export const FOXGEN_550 = {
  name: 'FoxGEN Pro',
  version: '5.50',
  href: foxgen550Asset.url,
  file: 'FoxGEN-Pro-5.50.zip',
  notes: 'New edition: full FoxGEN branding, English interface and FoxGEN licence activation.',
} as const;
export const FOXGEN_570 = {
  name: 'FoxGEN Pro',
  version: '5.70',
  href: foxgen570Asset.url,
  file: 'FoxGEN-Pro-5.70.zip',
  notes: 'PC edition: Store licence, live credits and local prompt files. Third-party account and chat services are not connected.',
} as const;
export const FOXGEN_620 = {
  name: 'FoxGEN Pro',
  version: '6.20',
  href: '/foxgen-pro-6.20.zip',
  file: 'FoxGEN-Pro-6.20.zip',
  notes: 'Premium design with FoxGEN licence activation. Replace any older 6.20 copy with this one.',
} as const;
