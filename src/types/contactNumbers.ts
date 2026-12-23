/** The website's floating WhatsApp / Call buttons and the navbar's toll-free number. */
export interface ContactNumbersInput {
  whatsappNumber: string;
  whatsappEnabled: boolean;
  callNumber: string;
  callEnabled: boolean;
  tollFreeNumber: string;
  tollFreeLabel: string;
  tollFreeEnabled: boolean;
}

export interface ContactNumbers extends ContactNumbersInput {
  id: string;
  updatedAt: string;
}
