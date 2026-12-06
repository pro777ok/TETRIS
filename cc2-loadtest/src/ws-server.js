import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_HTML_PATH = path.resolve(__dirname, '../public/index.html');
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const firstByte = buffer[offset];
    const secondByte = buffer[offset + 1];
    const opcode = firstByte & 0x0f;
    const masked = (secondByte & 0x80) !== 0;
    let payloadLen = secondByte & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }

    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buffer.length) break;

    let maskKey = null;
    if (masked) {
      maskKey = buffer.subarray(cursor, cursor + 4);
      cursor += 4;
    }

    const payload = Buffer.from(buffer.subarray(cursor, cursor + payloadLen));
    if (masked && maskKey) {
      for (let i = 0; i < payload.length; i++) {
        payload[i] ^= maskKey[i % 4];
      }
    }

    offset = cursor + payloadLen;

    if (opcode === 0x8) {
      messages.push({ type: 'close' });
    } else if (opcode === 0x9) {
      messages.push({ type: 'ping', payload });
    } else if (opcode === 0x1) {
      messages.push({ type: 'text', text: payload.toString('utf8') });
    }
  }

  return { messages, remaining: buffer.subarray(offset) };
}

/**
 * Creates a zero-dependency HTTP + WebSocket server that exposes BotManager
 * to browser clients for interactive load testing.
 */
export function createLoadTestServer(botManager, options = {}) {
  const htmlPath = options.htmlPath || DEFAULT_HTML_PATH;
  const broadcastIntervalMs = options.broadcastIntervalMs ?? 150;
  const maxVisibleBots = options.maxVisibleBots ?? 24;
  const clients = new Set();

  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...botManager.getMetrics() }));
      return;
    }

    if (req.url === '/' || req.url === '/index.html') {
      try {
        const html = fs.readFileSync(htmlPath, 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Failed to load client UI: ' + err.message);
      }
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '',
        '',
      ].join('\r\n')
    );

    clients.add(socket);
    let recvBuf = Buffer.alloc(0);

    const sendJson = (obj) => {
      if (!socket.destroyed && socket.writable) {
        socket.write(encodeWsFrame(JSON.stringify(obj)));
      }
    };

    sendJson({
      type: 'state',
      metrics: botManager.getMetrics(),
      bots: botManager.getSnapshots(maxVisibleBots),
    });

    socket.on('data', async (chunk) => {
      recvBuf = Buffer.concat([recvBuf, chunk]);
      const { messages, remaining } = decodeWsFrames(recvBuf);
      recvBuf = remaining;

      for (const msg of messages) {
        if (msg.type === 'close') {
          socket.end();
          return;
        }
        if (msg.type === 'ping') {
          const pong = Buffer.concat([Buffer.from([0x8a, msg.payload.length]), msg.payload]);
          socket.write(pong);
          continue;
        }
        if (msg.type === 'text') {
          try {
            const cmd = JSON.parse(msg.text);
            if (cmd.type === 'scale') {
              await botManager.scaleTo(Number(cmd.count) || 0);
            } else if (cmd.type === 'setIntervalMs') {
              botManager.setThinkIntervalMs(Number(cmd.ms) || 0);
            } else if (cmd.type === 'stopAll') {
              await botManager.stopAll();
            }
            sendJson({
              type: 'state',
              metrics: botManager.getMetrics(),
              bots: botManager.getSnapshots(maxVisibleBots),
            });
          } catch (err) {
            sendJson({ type: 'error', message: err.message });
          }
        }
      }
    });

    socket.on('close', () => clients.delete(socket));
    socket.on('error', () => clients.delete(socket));
  });

  const timer = setInterval(() => {
    if (clients.size === 0) return;
    const payload = encodeWsFrame(
      JSON.stringify({
        type: 'state',
        metrics: botManager.getMetrics(),
        bots: botManager.getSnapshots(maxVisibleBots),
      })
    );
    for (const sock of clients) {
      if (!sock.destroyed && sock.writable) {
        sock.write(payload);
      }
    }
  }, broadcastIntervalMs);

  const origClose = server.close.bind(server);
  server.close = (cb) => {
    clearInterval(timer);
    for (const sock of clients) sock.destroy();
    clients.clear();
    return origClose(cb);
  };

  return server;
}
