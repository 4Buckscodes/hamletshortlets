const HAMLET_WHATSAPP_NUMBER = '2348104363712';

/** Opens a WhatsApp chat with the HAMLET team, with the first message already written. */
export function hamletWhatsAppUrl(message: string): string {
  return `https://wa.me/${HAMLET_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export const GUEST_WHATSAPP_MESSAGE = 'Hello HAMLET, I need help finding a shortlet or with an existing booking.';
