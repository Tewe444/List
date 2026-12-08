/*
 * Skydrop without an own server (works on static hosting such as GitHub Pages).
 *
 * Devices find each other through the public PeerJS broker: everybody behind the same public IP
 * (= the same network) uses the same room. A room has numbered slots; each device takes the first
 * free slot and connects to the slots above its own, so every pair of devices ends up connected once.
 *
 * Everything travels directly from device to device over PeerJS data connections. File data is
 * encoded to base64 text in chunks by PairDrop's WSPeer ('ws-chunk') and decoded again on arrival.
 *
 * The class mimics PairDrop's ServerConnection (same events, same send()), so PeersManager,
 * WSPeer and the UI keep working unchanged. Every few seconds each connection is pinged;
 * the sum of both devices' measurements is published as 'peer-ping' and used to place far devices on outer rings.
 */

const SKY_SLOTS = 16;              // max devices per network
const SKY_SCAN_INTERVAL = 4000;    // ms between looking for new devices
const SKY_PING_INTERVAL = 3000;    // ms between ping tests
const SKY_PING_TIMEOUT = 20000;    // ms without answer -> device is gone
const SKY_RELAY_TYPES = ['request', 'header', 'partition', 'partition-received', 'progress',
    'files-transfer-response', 'file-transfer-complete', 'message-transfer-complete', 'text',
    'display-name-changed', 'ws-chunk'];

class PeerJSConnection {

    constructor() {
        this._conns = {};       // peerId -> open data connection (after hello)
        this._slotConns = {};   // slot -> outgoing data connection
        this._info = {};        // peerId -> device info
        this._ping = {};        // peerId -> my smoothed round trip time to that device in ms
        this._remotePing = {};  // peerId -> that device's smoothed round trip time to me in ms
        this._skin = null;

        this._myId = sessionStorage.getItem('peer_id') || PeerJSConnection._uuid();
        sessionStorage.setItem('peer_id', this._myId);
        this._device = PeerJSConnection._device();
        this._displayName = PeerJSConnection._makeName(this._myId);

        Events.on('skin-send', e => this.send(e.detail));
        Events.on('pagehide', _ => this._disconnect());
        Events.on('online', _ => this._start());

        // wait one tick: PeersManager is created right after this connection and must hear these too
        setTimeout(_ => {
            // what the PairDrop server used to send on connect
            Events.fire('config', {buttons: {donation_button: {}, twitter_button: {}, mastodon_button: {},
                bluesky_button: {}, custom_button: {}, privacypolicy_button: {}}});
            Events.fire('ws-config', {rtcConfig: null, wsFallback: true});
            $('websocket-fallback').hidden = true;
            Events.fire('display-name', {
                displayName: this._displayName,
                deviceName: this._device.deviceName,
                peerId: this._myId,
                peerIdHash: ''
            });

            setInterval(_ => this._pingAll(), SKY_PING_INTERVAL);
            this._start();
        }, 0);
    }

    // ---------- identity ----------

    static _uuid() {
        if (window.crypto?.randomUUID) return crypto.randomUUID();
        // crypto.randomUUID needs a secure context (missing on http://192.168...)
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    }

    static _hash(str, seed = 0) {
        let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
        for (let i = 0; i < str.length; i++) {
            const c = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 2654435761);
            h2 = Math.imul(h2 ^ c, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
    }

    static _makeName(seed) {
        const colors = ['Red', 'Blue', 'Green', 'Gold', 'Silver', 'Azure', 'Coral', 'Cyan', 'Amber', 'Jade',
            'Ivory', 'Indigo', 'Lime', 'Magenta', 'Olive', 'Peach', 'Plum', 'Ruby', 'Teal', 'Violet'];
        const animals = ['Fox', 'Otter', 'Panda', 'Tiger', 'Koala', 'Falcon', 'Dolphin', 'Wolf', 'Lynx', 'Owl',
            'Sheep', 'Leopard', 'Chameleon', 'Hedgehog', 'Penguin', 'Rabbit', 'Raven', 'Seal', 'Turtle', 'Zebra'];
        const h = parseInt(PeerJSConnection._hash(seed).slice(0, 8), 16);
        return `${colors[h % colors.length]} ${animals[Math.floor(h / colors.length) % animals.length]}`;
    }

    static _device() {
        const ua = navigator.userAgent;
        const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
        const os = /Windows/.test(ua) ? 'Windows'
            : /iPhone|iPad|iPod/.test(ua) || iPadOS ? 'iOS'
            : /Mac OS X/.test(ua) ? 'Mac'
            : /Android/.test(ua) ? 'Android'
            : /Linux/.test(ua) ? 'Linux' : '';
        const browser = /Edg\//.test(ua) ? 'Edge'
            : /OPR\//.test(ua) ? 'Opera'
            : /Firefox\//.test(ua) ? 'Firefox'
            : /Chrome\//.test(ua) ? 'Chrome'
            : /Safari\//.test(ua) ? 'Safari' : '';
        const type = /iPad|Tablet/.test(ua) || iPadOS ? 'tablet'
            : /Mobi|iPhone|Android/.test(ua) ? 'mobile' : undefined;
        return {model: undefined, os, browser, type, deviceName: `${os} ${browser}`.trim() || 'Unknown Device'};
    }

    _myInfo() {
        return {
            id: this._myId,
            name: {...this._device, displayName: this._displayName},
            rtcSupported: false,
            skin: this._skin
        };
    }

    // ---------- joining the room ----------

    async _roomId() {
        // devices on the same network share the same public IP; only a hash of it is used as room name
        const res = await fetch('https://api.ipify.org?format=json', {cache: 'no-store'});
        const {ip} = await res.json();
        return PeerJSConnection._hash('skydrop:' + ip).slice(0, 16);
    }

    _slotId(slot) {
        return `skydrop-${this._room}-${slot}`;
    }

    async _start() {
        if (this._starting || (this._peer && !this._peer.destroyed)) return;
        this._starting = true;
        try {
            this._room = await this._roomId();
            await this._claimSlot(0);
            console.log(`Skydrop: joined room ${this._room} as slot ${this._slot}`);
            Events.fire('ws-connected');
            this._scan();
            clearInterval(this._scanTimer);
            this._scanTimer = setInterval(_ => this._scan(), SKY_SCAN_INTERVAL);
        }
        catch (e) {
            console.error('Skydrop: could not join the network, retrying', e);
            setTimeout(_ => this._start(), 3000);
        }
        this._starting = false;
    }

    _claimSlot(slot) {
        return new Promise((resolve, reject) => {
            if (slot >= SKY_SLOTS) {
                reject(new Error('network full'));
                return;
            }
            const peer = new peerjs.Peer(this._slotId(slot), {debug: 0});
            let opened = false;

            peer.on('open', _ => {
                opened = true;
                this._peer = peer;
                this._slot = slot;
                peer.on('connection', conn => this._setupConn(conn, false));
                peer.on('disconnected', _ => {
                    if (!peer.destroyed) peer.reconnect();
                });
                resolve();
            });

            peer.on('error', err => {
                if (opened) {
                    // 'peer-unavailable' happens all the time while looking for devices: ignore it
                    if (err.type !== 'peer-unavailable') console.warn('Skydrop: PeerJS', err.type);
                    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) this._restart();
                    return;
                }
                peer.destroy();
                if (err.type === 'unavailable-id') this._claimSlot(slot + 1).then(resolve, reject);
                else reject(err);
            });
        });
    }

    _restart() {
        clearInterval(this._scanTimer);
        Object.values(this._conns).forEach(conn => conn.close());
        if (this._peer && !this._peer.destroyed) this._peer.destroy();
        this._peer = null;
        Events.fire('ws-disconnected');
        setTimeout(_ => this._start(), 2000);
    }

    _scan() {
        const peer = this._peer;
        if (!peer || peer.destroyed || peer.disconnected) return;

        // slots near the known ones are checked often; the rest only every 30 s,
        // so a device behind a gap is still found without flooding the PeerJS server
        const known = Object.values(this._conns).map(conn => conn._skySlot ?? -1);
        const near = Math.max(this._slot, ...known) + 4;
        const upTo = SKY_SLOTS;
        this._farProbe = this._farProbe || {};

        for (let slot = this._slot + 1; slot < upTo; slot++) {
            const existing = this._slotConns[slot];
            if (existing && (existing.open || Date.now() - existing._skyStarted < 8000)) continue;
            if (slot >= near && !existing?.open) {
                if (Date.now() - (this._farProbe[slot] || 0) < 30000) continue;
                this._farProbe[slot] = Date.now();
            }
            if (existing) existing.close();

            const conn = peer.connect(this._slotId(slot), {reliable: true, serialization: 'binary'});
            if (!conn) continue;
            conn._skyStarted = Date.now();
            conn._skySlot = slot;
            this._slotConns[slot] = conn;
            this._setupConn(conn, true);
        }
    }

    // ---------- connections ----------

    _setupConn(conn, outgoing) {
        conn._skyOutgoing = outgoing;
        conn.on('open', _ => conn.send({type: 'hello', info: this._myInfo(), slot: this._slot}));
        conn.on('data', data => this._onData(conn, data));
        conn.on('close', _ => this._onConnClosed(conn));
        conn.on('error', err => console.warn('Skydrop: connection', err.type || err));
    }

    _onData(conn, msg) {
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'hello') {
            this._onHello(conn, msg);
            return;
        }

        const peerId = conn._skyPeerId;
        if (!peerId || this._conns[peerId] !== conn) return;

        switch (msg.type) {
            case 'ping-test':
                conn.send({type: 'pong-test', t: msg.t});
                // the other device tells us its own measurement, so both sides can add them up
                if (typeof msg.their === 'number' && isFinite(msg.their)) {
                    this._remotePing[peerId] = msg.their;
                    this._firePing(peerId);
                }
                break;
            case 'pong-test':
                this._onPong(peerId, conn, msg.t);
                break;
            case 'bye':
                conn.close();
                this._onConnClosed(conn);
                break;
            case 'skin-update':
            case 'skin-move':
            case 'skin-action':
                msg.peerId = peerId;
                if (msg.type === 'skin-update') this._info[peerId].skin = msg.skin;
                if (msg.type === 'skin-move' && this._info[peerId].skin) {
                    this._info[peerId].skin.x = msg.x;
                    this._info[peerId].skin.y = msg.y;
                }
                Events.fire(msg.type, msg);
                break;
            case 'signal':
                msg.sender = {id: peerId, rtcSupported: false};
                Events.fire('signal', msg);
                break;
            default:
                if (!SKY_RELAY_TYPES.includes(msg.type)) return;
                // file transfer and texts: hand over to PairDrop's WSPeer (decodes the base64 chunks)
                msg.sender = {id: peerId, rtcSupported: false};
                Events.fire('ws-relay', JSON.stringify(msg));
        }
    }

    _onHello(conn, msg) {
        const info = msg.info;
        if (!info || !info.id || info.id === this._myId) {
            conn.close();
            return;
        }

        // the same device reconnected (e.g. page reload): forget the old connection first
        const old = this._conns[info.id];
        if (old && old !== conn) {
            old._skyReplaced = true;
            old.close();
            this._forget(info.id);
        }

        conn._skyPeerId = info.id;
        conn._skySlot = msg.slot;
        conn._skyLastPong = Date.now();
        this._conns[info.id] = conn;
        this._info[info.id] = info;

        const roomInfo = {roomType: 'ip', roomId: this._room};
        if (conn._skyOutgoing) Events.fire('peers', {peers: [info], ...roomInfo});
        else Events.fire('peer-joined', {peer: info, ...roomInfo});

        this._sendPing(info.id, conn);
    }

    _onConnClosed(conn) {
        for (const slot in this._slotConns) {
            if (this._slotConns[slot] === conn) delete this._slotConns[slot];
        }
        const peerId = conn._skyPeerId;
        if (!peerId || conn._skyReplaced || this._conns[peerId] !== conn) return;
        this._forget(peerId);
    }

    _forget(peerId) {
        delete this._conns[peerId];
        delete this._ping[peerId];
        delete this._remotePing[peerId];
        Events.fire('peer-left', {peerId, roomType: 'ip', roomId: this._room, disconnect: true});
    }

    // ---------- ping test ----------

    _pingAll() {
        const now = Date.now();
        Object.values(this._conns).forEach(conn => {
            if (now - conn._skyLastPong > SKY_PING_TIMEOUT) {
                conn.close();
                this._onConnClosed(conn);
                return;
            }
            if (conn.open) this._sendPing(conn._skyPeerId, conn);
        });
    }

    _onPong(peerId, conn, sentAt) {
        conn._skyLastPong = Date.now();
        const rtt = performance.now() - sentAt;
        const previous = this._ping[peerId];
        // smooth it so a single slow answer does not make a device jump around
        this._ping[peerId] = previous === undefined ? rtt : previous * 0.7 + rtt * 0.3;
        this._firePing(peerId);
    }

    _sendPing(peerId, conn) {
        const msg = {type: 'ping-test', t: performance.now()};
        if (this._ping[peerId] !== undefined) msg.their = Math.round(this._ping[peerId]);
        conn.send(msg);
    }

    // distance = my ping to the other device + its ping to me, so both see the same value
    _firePing(peerId) {
        const own = this._ping[peerId];
        if (own === undefined) return;
        const remote = this._remotePing[peerId];
        const ping = own + (remote === undefined ? own : remote);
        Events.fire('peer-ping', {peerId, ping});
    }

    // ---------- API used by PeersManager, WSPeer and the skins ----------

    send(msg) {
        if (msg.type === 'skin-update') this._skin = {...msg.skin};
        if (msg.type === 'skin-move' && this._skin) {
            this._skin.x = msg.x;
            this._skin.y = msg.y;
        }

        if (msg.to) {
            // direct message to one device (WSPeer: signal, texts, file chunks as base64)
            const conn = this._conns[msg.to];
            if (!conn || !conn.open) return;
            const out = {...msg};
            delete out.to;
            delete out.roomType;
            delete out.roomId;
            conn.send(out);
            return;
        }

        if (msg.type === 'skin-update' || msg.type === 'skin-move' || msg.type === 'skin-action') {
            Object.values(this._conns).forEach(conn => conn.open && conn.send(msg));
        }
        // other messages were meant for the old server (rooms, pairing) and are not needed anymore
    }

    _disconnect() {
        Object.values(this._conns).forEach(conn => {
            if (conn.open) conn.send({type: 'bye'});
        });
        clearInterval(this._scanTimer);
        // give the goodbye a moment to leave before closing everything
        setTimeout(_ => {
            if (this._peer && !this._peer.destroyed) this._peer.destroy();
        }, 50);
    }
}
