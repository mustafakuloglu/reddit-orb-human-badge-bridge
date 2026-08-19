import { IDKit, orbLegacy } from '@worldcoin/idkit-core';
import QRCode from 'qrcode';
import './styles.css';

type WorldEnvironment = 'production' | 'staging';

type BridgePayload = {
  nonce: string;
  openerOrigin: string;
  session: {
    requestId: string;
    appId: string;
    rpId: string;
    action: string;
    signal: string;
    rpContext: {
      rp_id: string;
      nonce: string;
      created_at: number;
      expires_at: number;
      signature: string;
    };
    callbackUrl: string;
    environment: WorldEnvironment;
    expiresAt: number;
  };
};

const statusElement = document.querySelector<HTMLParagraphElement>('#status')!;
const startButton = document.querySelector<HTMLButtonElement>('#start')!;
const qrPanel = document.querySelector<HTMLElement>('#qr-panel')!;
const qrCanvas = document.querySelector<HTMLCanvasElement>('#qr')!;
const worldLink = document.querySelector<HTMLAnchorElement>('#world-link')!;
const spinner = document.querySelector<HTMLElement>('#spinner')!;

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  if (error && typeof error === 'object') {
    for (const key of ['message', 'error', 'error_code', 'code'] as const) {
      const value = (error as Record<string, unknown>)[key];
      if (typeof value === 'string' && value) return value;
    }
  }
  return 'World verification could not start.';
}

function readPayload(): BridgePayload {
  const encoded = new URLSearchParams(window.location.hash.slice(1)).get('payload');
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  if (!encoded) throw new Error('This verification link is missing its request. Return to Reddit and try again.');

  const payload = JSON.parse(encoded) as BridgePayload;
  const openerUrl = new URL(payload.openerOrigin);
  if (openerUrl.protocol !== 'https:' || !openerUrl.hostname.endsWith('.devvit.net')) {
    throw new Error('The Reddit return origin is invalid.');
  }
  if (!payload.nonce || !payload.session?.requestId) throw new Error('The verification request is invalid.');
  if (!payload.session.appId.startsWith('app_') || !payload.session.rpId.startsWith('rp_')) {
    throw new Error('The World application configuration is invalid.');
  }
  if (payload.session.rpContext.rp_id !== payload.session.rpId) {
    throw new Error('The World relying-party context is invalid.');
  }
  const callbackUrl = new URL(payload.session.callbackUrl);
  if (
    callbackUrl.protocol !== 'https:' ||
    (!callbackUrl.hostname.endsWith('.devvit.net') &&
      callbackUrl.hostname !== 'developers.reddit.com')
  ) {
    throw new Error('The Reddit return endpoint is invalid.');
  }
  if (payload.session.expiresAt <= Date.now()) {
    throw new Error('This verification request expired. Return to Reddit and try again.');
  }
  return payload;
}

function setError(error: unknown): void {
  console.error('World bridge verification failed', error);
  statusElement.textContent = errorMessage(error);
  statusElement.className = 'status error';
  startButton.hidden = true;
  spinner.hidden = true;
}

async function startVerification(payload: BridgePayload): Promise<void> {
  startButton.disabled = true;
  startButton.textContent = 'Generating secure QR…';
  statusElement.textContent = 'Creating an encrypted World verification request…';

  const { session } = payload;
  const request = await IDKit.request({
    app_id: session.appId as `app_${string}`,
    action: session.action,
    rp_context: session.rpContext,
    allow_legacy_proofs: true,
    environment: session.environment,
  }).preset(orbLegacy({ signal: session.signal }));

  if (!request.connectorURI) throw new Error('World did not return a verification link.');

  await QRCode.toCanvas(qrCanvas, request.connectorURI, {
    width: 288,
    margin: 2,
    color: { dark: '#111318', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
  worldLink.href = request.connectorURI;
  qrPanel.hidden = false;
  spinner.hidden = false;
  startButton.hidden = true;
  statusElement.textContent = 'Waiting for your Orb proof. Keep this page open after scanning.';
  statusElement.className = 'status waiting';

  const completion = await request.pollUntilCompletion({ timeout: 9 * 60 * 1000 });
  if (!completion.success) throw new Error(`World verification ended: ${completion.error}`);

  await fetch(session.callbackUrl, {
    method: 'POST',
    mode: 'no-cors',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({
      requestId: session.requestId,
      idkitResponse: completion.result,
    }),
  });

  window.opener?.postMessage(
    {
      type: 'orb-human-badge-proof',
      nonce: payload.nonce,
      requestId: session.requestId,
      idkitResponse: completion.result,
    },
    payload.openerOrigin
  );
  spinner.hidden = true;
  qrPanel.hidden = true;
  statusElement.textContent = 'Proof sent to Reddit. Return there and refresh your badge status.';
  statusElement.className = 'status success';
}

try {
  const payload = readPayload();
  statusElement.textContent = 'Ready to create your Orb verification QR code.';
  startButton.hidden = false;
  startButton.addEventListener('click', () => {
    void startVerification(payload).catch(setError);
  });
} catch (error) {
  setError(error);
}
