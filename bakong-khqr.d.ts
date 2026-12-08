declare module 'bakong-khqr' {
  export interface BakongGenerateResult {
    status?: {
      code?: number;
      errorCode?: number | null;
      message?: string | null;
    };
    data?: {
      qr?: string;
      md5?: string;
    } | null;
  }

  export class BakongKHQR {
    generateIndividual(individualInfo: IndividualInfo): BakongGenerateResult;
  }

  export class IndividualInfo {
    constructor(
      bakongAccountID: string,
      merchantName: string,
      merchantCity: string,
      optionalData?: {
        currency?: number;
        amount?: number;
        billNumber?: string;
        storeLabel?: string;
        terminalLabel?: string;
        expirationTimestamp?: number;
        merchantCategoryCode?: string;
      }
    );
  }

  export const khqrData: {
    currency: {
      usd: number;
      khr: number;
    };
  };

  const bakongKhqrPkg: {
    BakongKHQR: typeof BakongKHQR;
    IndividualInfo: typeof IndividualInfo;
    khqrData: typeof khqrData;
  };

  export default bakongKhqrPkg;
}
