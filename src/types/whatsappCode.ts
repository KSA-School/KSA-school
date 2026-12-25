export interface WhatsAppCodeConfig {
  encryptionKey: string;
}

export const WHATSAPP_CODE_KEY_MAX_LEN = 200;

export const DEFAULT_WHATSAPP_CODE_CONFIG: WhatsAppCodeConfig = {
  encryptionKey: '',
};

export function sanitizeWhatsAppCodeConfig(
  raw?: Partial<WhatsAppCodeConfig> | null
): WhatsAppCodeConfig {
  const encryptionKey =
    typeof raw?.encryptionKey === 'string'
      ? raw.encryptionKey.trim().slice(0, WHATSAPP_CODE_KEY_MAX_LEN)
      : '';
  return { encryptionKey };
}
