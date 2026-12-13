// -----------------------------------------------------------------------------
// Local client of the iAlarm / Antifurto365 control panel.
//
// The panel speaks a small proprietary protocol over a plain TCP socket (port
// 18034 by default, no account, no cloud): a request is a short XML document,
// XOR-scrambled with a fixed 128-byte key table (an obfuscation, not a
// protection) and wrapped in a frame:
//
//   "@ieM" + length(4 digits) + seq(4 digits) + "0000" + scrambled XML + seq(4)
//
// Typed values travel as "TYP,NAME|n" (enum), "S32,a,b|n" (integer),
// "STR,n|text", "MAC,n|AA:BB:..." and errors as "ERR|nn" ("ERR|00" = ok).
// The protocol was documented by the open-source `pyialarm` library, which
// Home Assistant's iAlarm integration uses.
//
// The panel accepts few simultaneous clients: every exchange opens its own
// socket, closes it, and exchanges are serialised by a queue.
// -----------------------------------------------------------------------------

import net from 'node:net';

export const DEFAULT_PORT = 18034;
export const DEFAULT_TIMEOUT_MS = 5000;

// Raw `DevStatus` values reported by the panel.
export const DEV_STATUS = { ARMED_AWAY: 0, DISARMED: 1, ARMED_STAY: 2, CANCEL: 3, TRIGGERED: 4 };

// Bit flags of a zone (`GetByWay`).
export const ZONE_FLAGS = {
  IN_USE: 1 << 0,
  ALARM: 1 << 1,
  BYPASS: 1 << 2,
  FAULT: 1 << 3,
  LOW_BATTERY: 1 << 4,
  LOSS: 1 << 5,
};

const KEY = Buffer.from(
  '0c384e4e62382d620e384e4e44382d300f382b382b0c5a6234384e304e4c372b10535a0c20432d171142444e58422c421157322a204036172056446262382b5f0c384e4e62382d620e385858082e232c0f382b382b0c5a62343830304e2e362b10545a0c3e432e1711384e625824371c1157324220402c17204c444e624c2e12',
  'hex',
);

const HEADER_LENGTH = 16;
const TRAILER_LENGTH = 4;
// A frame whose declared length never completes is still handed over once the
// panel stays silent this long (the length field is not trusted blindly).
const IDLE_MS = 300;

/** XOR (de)scrambling: the operation is its own inverse. */
export function xor(buffer) {
  const out = Buffer.from(buffer);
  for (let i = 0; i < out.length; i += 1) {
    out[i] ^= KEY[i & 0x7f];
  }
  return out;
}

const pad4 = (n) => String(n).padStart(4, '0');

/** Wrap an XML string into a frame. */
export function encodeFrame(xml, seq = 1) {
  const body = xor(Buffer.from(xml, 'utf8'));
  return Buffer.concat([
    Buffer.from(`@ieM${pad4(body.length)}${pad4(seq)}0000`, 'ascii'),
    body,
    Buffer.from(pad4(seq), 'ascii'),
  ]);
}

/** Extract and unscramble the XML of a frame. */
export function decodeFrame(frame) {
  return xor(frame.subarray(HEADER_LENGTH, frame.length - TRAILER_LENGTH)).toString('utf8');
}

/** Build the request XML of `/Root/Host/<Command>` with its ordered children. */
export function buildRequest(command, children) {
  const inner = children.map(([tag, value]) => `<${tag}>${value ?? ''}</${tag}>`).join('');
  return `<Root><Host><${command}>${inner}</${command}></Host></Root>`;
}

/** Decode one typed value of a response ("TYP,ARM|0" -> 0, "S32,0,0|5" -> 5...). */
export function decodeValue(raw) {
  let match = /^ERR\|(\d{2})$/.exec(raw);
  if (match) return Number(match[1]);
  match = /^MAC,\d+\|((?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2})$/.exec(raw);
  if (match) return match[1].toUpperCase();
  match = /^S32,\d+,\d+\|(\d*)$/.exec(raw);
  if (match) return match[1] === '' ? 0 : Number(match[1]);
  match = /^STR,\d+\|(.*)$/s.exec(raw);
  if (match) return match[1];
  match = /^TYP,\w+\|(\d+)$/.exec(raw);
  if (match) return Number(match[1]);
  return raw;
}

/** Flatten the leaf elements of a response XML into `{ tag: decodedValue }`. */
export function parseResponse(xml) {
  const values = {};
  for (const [, tag, raw] of xml.matchAll(/<(\w+)>([^<]*)<\/\1>/g)) {
    if (!(tag in values)) values[tag] = decodeValue(raw.trim());
  }
  return values;
}

/** Normalise a raw `DevStatus` into the names used everywhere else. */
export function statusName(devStatus, zoneAlarm = false) {
  const armed = devStatus === DEV_STATUS.ARMED_AWAY || devStatus === DEV_STATUS.ARMED_STAY;
  if (armed && zoneAlarm) return 'triggered';
  if (devStatus === DEV_STATUS.ARMED_AWAY) return 'armed_away';
  if (devStatus === DEV_STATUS.ARMED_STAY) return 'armed_home';
  if (devStatus === DEV_STATUS.TRIGGERED) return 'triggered';
  // DISARMED, and CANCEL (the alarm was just cleared).
  return 'disarmed';
}

export class IAlarmClient {
  constructor({ host, port = DEFAULT_PORT, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    if (!host) {
      throw new Error('The iAlarm host is not configured');
    }
    this.host = host;
    this.port = port;
    this.timeoutMs = timeoutMs;
    this.queue = Promise.resolve();
  }

  // One socket per exchange, one exchange at a time.
  exchange(xml) {
    const run = () => this.exchangeNow(xml);
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => {});
    return result;
  }

  exchangeNow(xml) {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      const chunks = [];
      let received = 0;
      let idleTimer;
      let settled = false;

      const finish = (error, frame) => {
        if (settled) return;
        settled = true;
        clearTimeout(idleTimer);
        clearTimeout(deadline);
        socket.destroy();
        if (error) reject(error);
        else resolve(frame);
      };
      const deadline = setTimeout(
        () => finish(new Error('Timeout talking to the alarm panel')),
        this.timeoutMs,
      );

      const complete = () => {
        const buffer = Buffer.concat(chunks);
        if (buffer.length < HEADER_LENGTH + TRAILER_LENGTH) return false;
        const declared = Number(buffer.subarray(4, 8).toString('ascii'));
        return (
          Number.isInteger(declared) && buffer.length >= HEADER_LENGTH + declared + TRAILER_LENGTH
        );
      };

      socket.on('connect', () => socket.write(encodeFrame(xml)));
      socket.on('data', (chunk) => {
        chunks.push(chunk);
        received += chunk.length;
        clearTimeout(idleTimer);
        if (complete()) {
          finish(null, Buffer.concat(chunks));
        } else if (received >= HEADER_LENGTH + TRAILER_LENGTH) {
          idleTimer = setTimeout(() => finish(null, Buffer.concat(chunks)), IDLE_MS);
        }
      });
      socket.on('error', (err) => finish(new Error(`Alarm panel unreachable: ${err.message}`)));
      socket.on('close', () => finish(new Error('The alarm panel closed the connection')));
    });
  }

  async request(command, children) {
    const frame = await this.exchange(buildRequest(command, children));
    const xml = decodeFrame(frame).replace('<Err>ERR|00</Err>', '');
    if (!xml) {
      throw new Error('Unexpected empty reply from the alarm panel');
    }
    const values = parseResponse(xml);
    // "ERR|00" was stripped above: any code left is a refusal of the panel.
    if (typeof values.Err === 'number' && values.Err !== 0) {
      throw new Error(`The alarm panel answered an error (ERR|${values.Err})`);
    }
    return { values, xml };
  }

  /** MAC address of the panel: its stable platform id. */
  async getMac() {
    const { values } = await this.request('GetNet', [
      ['Mac'],
      ['Name'],
      ['Ip'],
      ['Gate'],
      ['Subnet'],
      ['Dns1'],
      ['Dns2'],
      ['Err'],
    ]);
    if (typeof values.Mac !== 'string' || !values.Mac) {
      throw new Error('Unexpected reply from the alarm panel (no MAC address)');
    }
    return values.Mac;
  }

  /** Raw `DevStatus` of the panel. */
  async getDevStatus() {
    const { values } = await this.request('GetAlarmStatus', [['DevStatus'], ['Err']]);
    if (typeof values.DevStatus !== 'number') {
      throw new Error('Unexpected reply from the alarm panel (no status)');
    }
    return values.DevStatus;
  }

  /** Flags of every zone, following the panel's pagination. */
  async getZones() {
    const zones = [];
    let offset = 0;
    for (let guard = 0; guard < 64; guard += 1) {
      const { values } = await this.request('GetByWay', [
        ['Total'],
        ['Offset', `S32,0,0|${offset}`],
        ['Ln'],
        ['Err'],
      ]);
      const total = Number(values.Total ?? 0);
      const count = Number(values.Ln ?? 0);
      for (let i = 0; i < count; i += 1) {
        zones.push(Number(values[`L${i}`] ?? 0));
      }
      offset += count;
      if (count === 0 || offset >= total) break;
    }
    return zones;
  }

  /** Normalised status: `{ status, devStatus, zoneAlarm, zones }`. */
  async getStatus() {
    const devStatus = await this.getDevStatus();
    const zones = await this.getZones();
    const zoneAlarm = zones.some((flags) => (flags & ZONE_FLAGS.ALARM) !== 0);
    return { status: statusName(devStatus, zoneAlarm), devStatus, zoneAlarm, zones };
  }

  async setDevStatus(value) {
    await this.request('SetAlarmStatus', [['DevStatus', value], ['Err']]);
  }

  armAway() {
    return this.setDevStatus('TYP,ARM|0');
  }

  armHome() {
    return this.setDevStatus('TYP,STAY|2');
  }

  disarm() {
    return this.setDevStatus('TYP,DISARM|1');
  }

  cancelAlarm() {
    return this.setDevStatus('TYP,CLEAR|3');
  }
}
