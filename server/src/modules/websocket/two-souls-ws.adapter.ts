import { INestApplicationContext } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

export class TwoSoulsWsAdapter extends WsAdapter {
  constructor(appOrHttpServer: INestApplicationContext | object, maxPayload = 16384) {
    super(appOrHttpServer, {
      maxPayload,
      messageParser: (raw) => {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        const parsed = JSON.parse(text) as {
          type?: unknown;
          room?: unknown;
          data?: unknown;
        };
        if (!parsed || typeof parsed.type !== 'string') {
          return undefined;
        }
        return {
          event: parsed.type,
          data: {
            room: parsed.room,
            data: parsed.data && typeof parsed.data === 'object' ? parsed.data : {},
          },
        };
      },
    });
  }
}
