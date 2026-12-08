import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import bakongKhqrPkg from 'bakong-khqr';

const { BakongKHQR, khqrData, IndividualInfo } = bakongKhqrPkg as unknown as {
  BakongKHQR: new () => {
    generateIndividual: (info: unknown) => {
      status?: { code?: number; message?: string };
      data?: { qr?: string; md5?: string } | null;
    };
  };
  khqrData: {
    currency: { usd: number; khr: number };
  };
  IndividualInfo: new (
    bakongAccountID: string,
    merchantName: string,
    merchantCity: string,
    optionalData?: Record<string, unknown>
  ) => unknown;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT =
  process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
const BAKONG_CHECK_MD5_URL = 'https://api-bakong.nbc.gov.kh/v1/check_transaction_by_md5';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      bakongConfigured: Boolean(process.env.BAKONG_API_TOKEN?.trim()),
    });
  });

  app.post('/api/bakong/create-qr', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const account = typeof body.account === 'string' ? body.account.trim() : '';
    const rawMerchantName =
      typeof body.merchantName === 'string' ? body.merchantName.trim() : 'PuNha KH';
    const rawCity = typeof body.city === 'string' ? body.city.trim() : 'Phnom Penh';
    const merchantName =
      rawMerchantName.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 25) || 'PuNha KH';
    const city =
      rawCity.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 15) || 'Phnom Penh';
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const amountUsd = Number(body.amountUsd);

    if (!account || account.length < 3 || account.length > 80 || !/^[a-zA-Z0-9._@-]+$/.test(account)) {
      res.status(400).json({ error: 'Invalid Bakong account ID format.' });
      return;
    }

    if (!/^PN-[0-9]{6}$/.test(orderId)) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    if (!Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > 5000) {
      res.status(400).json({ error: 'Invalid payment amount.' });
      return;
    }

    try {
      const expiresAt = Date.now() + 15 * 60 * 1000;
      const optionalData = {
        currency: khqrData.currency.usd,
        amount: Number(amountUsd.toFixed(2)),
        billNumber: orderId,
        storeLabel: merchantName,
        terminalLabel: 'Online',
        expirationTimestamp: expiresAt,
        merchantCategoryCode: '5999',
      };

      const info = new IndividualInfo(
        account,
        merchantName,
        city,
        optionalData
      );
      const khqr = new BakongKHQR();
      const result = khqr.generateIndividual(info);

      if (result.status?.code !== 0 || !result.data?.qr || !result.data?.md5) {
        res.status(422).json({
          error: result.status?.message || 'Unable to generate KHQR payload.',
        });
        return;
      }

      res.json({
        qr: result.data.qr,
        md5: result.data.md5,
        expiresAt,
        apiConfigured: Boolean(process.env.BAKONG_API_TOKEN?.trim()),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate KHQR.',
      });
    }
  });

  app.post('/api/bakong/check-payment', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const md5 = typeof body.md5 === 'string' ? body.md5.trim() : '';

    if (!/^[a-fA-F0-9]{32}$/.test(md5)) {
      res.status(400).json({ error: 'Invalid MD5 hash.' });
      return;
    }

    const token = process.env.BAKONG_API_TOKEN?.trim();
    if (!token) {
      res.json({
        paid: false,
        configured: false,
        message: 'BAKONG_API_TOKEN is not configured.',
      });
      return;
    }

    try {
      const apiRes = await fetch(BAKONG_CHECK_MD5_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ md5 }),
        signal: AbortSignal.timeout(10000),
      });

      const rawText = await apiRes.text();
      let payload: {
        responseCode?: number;
        responseMessage?: string;
        data?: {
          hash?: string;
          fromAccountId?: string;
          toAccountId?: string;
          amount?: number;
          currency?: string;
          externalRef?: string;
        } | null;
      } = {};

      if (rawText) {
        try {
          payload = JSON.parse(rawText) as typeof payload;
        } catch {
          res.status(502).json({
            paid: false,
            configured: true,
            error: 'Invalid response from Bakong Open API.',
          });
          return;
        }
      }

      if (apiRes.ok && payload.responseCode === 0 && payload.data) {
        const ref =
          payload.data.externalRef ||
          (payload.data.hash ? payload.data.hash.slice(0, 14) : 'BAKONG_PAID');
        res.json({
          paid: true,
          configured: true,
          ref,
          amount: payload.data.amount,
          currency: payload.data.currency,
        });
        return;
      }

      if (apiRes.status === 401 || apiRes.status === 403) {
        res.status(502).json({
          paid: false,
          configured: true,
          error: 'Bakong API token rejected by upstream server.',
        });
        return;
      }

      res.json({
        paid: false,
        configured: true,
        message: payload.responseMessage || 'Payment pending.',
      });
    } catch {
      res.status(502).json({
        paid: false,
        configured: true,
        error: 'Unable to reach Bakong Open API.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PuNha KH server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
