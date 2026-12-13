// A fake iAlarm panel: a local TCP server speaking the real framing, so the
// tests never touch the network beyond 127.0.0.1.
import net from 'node:net';
import { decodeFrame, encodeFrame, ZONE_FLAGS } from '../src/ialarm.js';

export async function startFakePanel({
  mac = '00:11:22:AA:BB:CC',
  devStatus = 1,
  zones = [1, 1],
} = {}) {
  const state = { mac, devStatus, zones, requests: [], reachable: true };
  const server = net.createServer((socket) => {
    if (!state.reachable) {
      socket.destroy();
      return;
    }
    socket.on('data', (data) => {
      const xml = decodeFrame(data);
      state.requests.push(xml);
      let body = '<Err>ERR|00</Err>';
      if (xml.includes('<GetNet>')) {
        body = `<Root><Host><GetNet><Mac>MAC,17|${state.mac}</Mac><Name>STR,5|panel</Name><Err>ERR|00</Err></GetNet></Host></Root>`;
      } else if (xml.includes('<GetAlarmStatus>')) {
        body = `<Root><Host><GetAlarmStatus><DevStatus>TYP,STATUS|${state.devStatus}</DevStatus><Err>ERR|00</Err></GetAlarmStatus></Host></Root>`;
      } else if (xml.includes('<GetByWay>')) {
        const offset = Number(/S32,0,0\|(\d+)/.exec(xml)[1]);
        // Two zones per page, to exercise the pagination.
        const page = state.zones.slice(offset, offset + 2);
        const items = page.map((z, i) => `<L${i}>S32,0,0|${z}</L${i}>`).join('');
        body = `<Root><Host><GetByWay><Total>S32,0,0|${state.zones.length}</Total><Offset>S32,0,0|${offset}</Offset><Ln>S32,0,0|${page.length}</Ln>${items}<Err>ERR|00</Err></GetByWay></Host></Root>`;
      } else if (xml.includes('<SetAlarmStatus>')) {
        state.devStatus = Number(/\|(\d)<\/DevStatus>/.exec(xml)[1]);
        body = '<Root><Host><SetAlarmStatus><Err>ERR|00</Err></SetAlarmStatus></Host></Root>';
      }
      socket.write(encodeFrame(body));
    });
    socket.on('error', () => {});
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    state,
    ZONE_ALARM: ZONE_FLAGS.ALARM,
    config: { host: '127.0.0.1', port: server.address().port, poll_interval: 30 },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
