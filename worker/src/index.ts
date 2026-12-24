export interface Env {
  FOCUS_ROOM: DurableObjectNamespace;
  MAX_USERS?: string;
  ALLOWED_ORIGINS?: string;
}

interface SessionAttachment {
  name: string;
  active: boolean;
}

const ADJECTIVES = [
  'Calm',
  'Quiet',
  'Amber',
  'Misty',
  'Steady',
  'Warm',
  'Crisp',
  'Gentle',
  'Silver',
  'Velvet',
  'Still',
  'Bright',
  'Cedar',
  'Solar',
  'Lunar',
  'Pine',
];

const NOUNS = [
  'Fox',
  'Owl',
  'Lynx',
  'Wren',
  'Moth',
  'Bear',
  'Hawk',
  'Koi',
  'Fern',
  'Reed',
  'Wolf',
  'Dove',
  'Finch',
  'Seal',
  'Deer',
  'Hare',
];

function generateUniqueName(taken: Set<string>): string {
  for (let i = 0; i < 40; i++) {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
    const num = Math.floor(10 + Math.random() * 90);
    const candidate = `${adj}${noun}${num}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `Focus${Date.now().toString(36).slice(-5)}`;
}

function corsHeaders(request: Request, allowedOriginsRaw?: string): HeadersInit {
  const origin = request.headers.get('Origin') ?? '*';
  const allowed = (allowedOriginsRaw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin =
    allowed.length === 0
      ? '*'
      : allowed.includes(origin)
        ? origin
        : allowed[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const headers = corsHeaders(request, env.ALLOWED_ORIGINS);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname === '/health') {
      return Response.json(
        { ok: true, service: 'flipfocus-presence', ts: Date.now() },
        { headers }
      );
    }

    if (url.pathname === '/ws') {
      const upgrade = request.headers.get('Upgrade');
      if (upgrade?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade', {
          status: 426,
          headers,
        });
      }

      const id = env.FOCUS_ROOM.idFromName('global');
      const stub = env.FOCUS_ROOM.get(id);
      return stub.fetch(request);
    }

    if (url.pathname === '/stats') {
      const id = env.FOCUS_ROOM.idFromName('global');
      const stub = env.FOCUS_ROOM.get(id);
      const res = await stub.fetch(request);
      const body = await res.text();
      return new Response(body, {
        status: res.status,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    return new Response('FlipFocus Presence Worker', { status: 200, headers });
  },
};

/**
 * Single global Durable Object using the WebSocket Hibernation API.
 * Atomically enforces unique names, capacity limits, and broadcasts live counts.
 */
export class FocusRoom implements DurableObject {
  private readonly maxUsers: number;

  constructor(private readonly ctx: DurableObjectState, env: Env) {
    const parsed = Number.parseInt(env.MAX_USERS ?? '250', 10);
    this.maxUsers = Number.isFinite(parsed) && parsed > 0 ? parsed : 250;
  }

  private getSnapshot(exclude?: WebSocket): {
    connected: number;
    activePomodoros: number;
    takenNames: Set<string>;
  } {
    const sockets = this.ctx.getWebSockets();
    const takenNames = new Set<string>();
    let connected = 0;
    let activePomodoros = 0;

    for (const ws of sockets) {
      if (ws === exclude) continue;
      if (ws.readyState !== undefined && ws.readyState > WebSocket.OPEN) continue;
      connected += 1;
      const meta = ws.deserializeAttachment() as SessionAttachment | null;
      if (meta?.name) takenNames.add(meta.name);
      if (meta?.active) activePomodoros += 1;
    }

    return { connected, activePomodoros, takenNames };
  }

  private async getVisits(): Promise<number> {
    return (await this.ctx.storage.get<number>('visits')) ?? 0;
  }

  private async incrementVisits(): Promise<number> {
    const next = (await this.getVisits()) + 1;
    await this.ctx.storage.put('visits', next);
    return next;
  }

  private broadcastPresence(exclude?: WebSocket, visits?: number): void {
    const { connected, activePomodoros } = this.getSnapshot(exclude);
    const payload = JSON.stringify({
      type: 'presence',
      connected,
      activePomodoros,
      ...(typeof visits === 'number' ? { visits } : {}),
    });

    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude) continue;
      try {
        ws.send(payload);
      } catch {
        // Closed socket will be cleaned up automatically
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/stats') {
      const { connected, activePomodoros } = this.getSnapshot();
      const visits = await this.getVisits();
      return Response.json({
        connected,
        activePomodoros,
        visits,
        maxUsers: this.maxUsers,
      });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const { connected, activePomodoros, takenNames } = this.getSnapshot();

    // Enforce capacity guard -> client displays "Try again later"
    if (connected >= this.maxUsers) {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      server.send(
        JSON.stringify({
          type: 'error',
          code: 'room_full',
          message: 'Live room is full right now. Please try again later.',
        })
      );
      server.close(4001, 'Room full');
      return new Response(null, { status: 101, webSocket: client });
    }

    const isNewVisit = url.searchParams.get('visit') === '1';
    const visits = isNewVisit
      ? await this.incrementVisits()
      : await this.getVisits();

    const uniqueName = generateUniqueName(takenNames);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Hibernation-safe attachment survives DO hibernation
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      name: uniqueName,
      active: false,
    } satisfies SessionAttachment);

    server.send(
      JSON.stringify({
        type: 'welcome',
        name: uniqueName,
        connected: connected + 1,
        activePomodoros,
        visits,
      })
    );

    this.broadcastPresence(undefined, isNewVisit ? visits : undefined);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;

    try {
      const data = JSON.parse(message) as { type?: string; active?: boolean };
      if (data.type === 'state' && typeof data.active === 'boolean') {
        const meta = (ws.deserializeAttachment() as SessionAttachment | null) ?? {
          name: 'Guest',
          active: false,
        };
        if (meta.active !== data.active) {
          ws.serializeAttachment({
            ...meta,
            active: data.active,
          } satisfies SessionAttachment);
          this.broadcastPresence();
        }
      }
    } catch {
      // Ignore invalid client payloads
    }
  }

  async webSocketClose(
    ws: WebSocket,
    code: number,
    reason: string
  ): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Ignore if already closed
    }
    this.broadcastPresence(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.broadcastPresence(ws);
  }
}
