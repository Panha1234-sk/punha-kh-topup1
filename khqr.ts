import QRCode from 'qrcode';

function tlv(tag: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${tag}${len}${value}`;
}

function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Builds an EMVCo / Bakong KHQR payload string for checkout display.
 */
export function buildKhqrPayload(params: {
  account: string;
  merchantName: string;
  city: string;
  amountUsd: number;
  orderId: string;
}): string {
  const merchantInfo = tlv('00', params.account.slice(0, 64));
  const amountStr = params.amountUsd.toFixed(2);
  const additionalData = tlv('01', params.orderId.slice(0, 25));

  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('29', merchantInfo) +
    tlv('52', '5999') +
    tlv('53', '840') +
    tlv('54', amountStr) +
    tlv('58', 'KH') +
    tlv('59', params.merchantName.slice(0, 25) || 'PuNha KH') +
    tlv('60', params.city.slice(0, 15) || 'Phnom Penh') +
    tlv('62', additionalData) +
    '6304';

  return `${body}${crc16Ccitt(body)}`;
}

export async function generateKhqrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 300,
    margin: 1,
    color: {
      dark: '#0B0F17',
      light: '#FFFFFF',
    },
  });
}
