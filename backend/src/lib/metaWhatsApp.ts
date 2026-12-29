type WhatsAppSettings = {
  whatsappPhoneNumberId?: string;
  whatsappApiVersion?: string;
  whatsappEnabled?: boolean;
};

export function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function getWhatsAppConfig(settings: unknown): WhatsAppSettings & {
  accessToken: string;
  apiVersion: string;
  phoneNumberId: string;
} {
  const orgSettings = (settings && typeof settings === 'object' ? settings : {}) as WhatsAppSettings;
  const accessToken = process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() ?? '';
  const phoneNumberId =
    orgSettings.whatsappPhoneNumberId?.trim() ??
    process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() ??
    '';
  const apiVersion =
    orgSettings.whatsappApiVersion?.trim() ??
    process.env.META_WHATSAPP_API_VERSION?.trim() ??
    'v22.0';

  return { accessToken, phoneNumberId, apiVersion, whatsappEnabled: orgSettings.whatsappEnabled === true };
}

export async function uploadWhatsAppMedia(params: {
  accessToken: string;
  apiVersion: string;
  phoneNumberId: string;
  fileName: string;
  mimeType: string;
  base64: string;
}): Promise<string> {
  const bytes = Buffer.from(params.base64, 'base64');
  const blob = new Blob([bytes], { type: params.mimeType });
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('file', blob, params.fileName);

  const response = await fetch(
    `https://graph.facebook.com/${params.apiVersion}/${params.phoneNumberId}/media`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${params.accessToken}` },
      body: form,
    }
  );
  const data = await response.json() as { id?: string; error?: { message?: string } };
  if (!response.ok || !data.id) {
    throw new Error(data.error?.message ?? 'Meta WhatsApp media upload failed.');
  }
  return data.id;
}

export async function sendWhatsAppDocument(params: {
  accessToken: string;
  apiVersion: string;
  phoneNumberId: string;
  to: string;
  mediaId: string;
  fileName: string;
  caption: string;
}): Promise<string> {
  const response = await fetch(
    `https://graph.facebook.com/${params.apiVersion}/${params.phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: params.to,
        type: 'document',
        document: {
          id: params.mediaId,
          filename: params.fileName,
          caption: params.caption,
        },
      }),
    }
  );
  const data = await response.json() as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string; code?: number };
  };
  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Meta WhatsApp message sending failed.');
  }
  return data.messages?.[0]?.id ?? '';
}
