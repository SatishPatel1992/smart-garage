export type RootStackParamList = {
  Login: undefined;
  Main: undefined;
  Subscription: undefined;
  PublicInvoice: { invoiceId: string };
  PublicEstimate: { estimateId: string };
};
