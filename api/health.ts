export default async function handler(
  req: { method?: string },
  res: {
    status(code: number): typeof res;
    json(payload: unknown): void;
    setHeader(name: string, value: string): void;
  }
) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  res.status(200).json({
    status: 'ok',
    mode: 'vercel-firebase',
    serverNowMs: Date.now(),
  });
}
