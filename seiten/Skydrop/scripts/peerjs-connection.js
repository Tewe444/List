/*
 * Skydrop without an own server (works on static hosting such as GitHub Pages).
 *
 * Opted-in devices find each other through a city-specific room on the public PeerJS broker.
 * Paired devices use a separate persistent PeerJS ID and connect directly through a QR invitation.
 *
 * Everything travels directly from device to device over PeerJS data connections. File data is
 * encoded to base64 text in chunks by PairDrop's WSPeer ('ws-chunk') and decoded again on arrival.
 *
 * The class mimics PairDrop's ServerConnection (same events, same send()), so PeersManager,
 * WSPeer and the UI keep working unchanged. Every few seconds each connection is pinged;
 * the sum of both devices' measurements is published as 'peer-ping' and used to place far devices on outer rings.
 */

// several STUN servers plus two free TURN relays, so devices in different networks still connect
const SKY_PEER_OPTIONS = {debug: 0, config: {iceServers: [
    {urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478']},
    {urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp'},
    {urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'],
        username: 'openrelayproject', credential: 'openrelayproject'}
]}};

const SKY_SLOTS = 16;              // max devices per city
const SKY_SCAN_INTERVAL = 4000;    // ms between looking for new devices
const SKY_PING_INTERVAL = 3000;    // ms between ping tests
const SKY_PING_TIMEOUT = 30000;    // ms without any message -> device is gone
const SKY_RADIUS_KM = 50;          // devices see each other within this distance
const SKY_CELL_LAT = 0.5;          // grid cells of about 55 km; a device looks in its own and the 8 cells around it
const SKY_CELL_LON = 0.8;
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
        this._cityName = null;
        this._globalPeerId = localStorage.getItem('skydrop_global_peer_id') || PeerJSConnection._uuid();
        localStorage.setItem('skydrop_global_peer_id', this._globalPeerId);
        this._globalContacts = new Map();
        this._globalConnecting = new Map(); // peerId -> time the dial started

        this._myId = sessionStorage.getItem('peer_id') || PeerJSConnection._uuid();
        sessionStorage.setItem('peer_id', this._myId);
        this._device = PeerJSConnection._device();
        this._displayName = PeerJSConnection._makeName(this._myId);

        Events.on('skin-send', e => this.send(e.detail));
        Events.on('pagehide', _ => this._disconnect());
        Events.on('online', _ => this._start());
        Events.on('global-pair-initiate', _ => this._createGlobalInvite());
        Events.on('global-code-join', e => this._joinByCode(e.detail));
        Events.on('global-code-close', _ => this._closeCodePeer());
        Events.on('global-pair-join', e => this._joinGlobalInvite(e.detail));
        Events.on('global-pair-response', e => this._respondToGlobalInvite(e.detail));
        Events.on('global-remove-request', e => this._requestGlobalContactRemoval(e.detail));
        Events.on('global-remove-response', e => this._respondToGlobalRemoval(e.detail));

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
        }, 0);
    }

    start(cityName = null) {
        this._cityName = cityName;
        return this._start();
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

    async _roomId(loc, di = 0, dj = 0) {
        const i = Math.floor(loc.lat / SKY_CELL_LAT) + di;
        const j = Math.floor(loc.lon / SKY_CELL_LON) + dj;
        return PeerJSConnection._hash(`skydrop-geo:${i}:${j}`).slice(0, 16);
    }

    static _distanceKm(a, b) {
        const rad = Math.PI / 180;
        const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
        return 12742 * Math.asin(Math.sqrt(h));
    }

    _slotId(slot, room = this._room) {
        return `skydrop-${room}-${slot}`;
    }

    async _start() {
        if (this._starting) return;
        if (this._globalPeer && !this._globalPeer.destroyed
            && (!this._cityName || (this._peer && !this._peer.destroyed))) return;
        this._starting = true;
        try {
            await this._claimGlobalPeer();
            Events.fire('ws-connected');
            if (this._cityName && (!this._peer || this._peer.destroyed)) {
                this._room = await this._roomId(this._cityName);
                // neighbour cells: only dial those with a higher id, so each pair of devices connects once
                this._neighborRooms = [];
                for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
                    if (!di && !dj) continue;
                    const room = await this._roomId(this._cityName, di, dj);
                    if (room > this._room) this._neighborRooms.push(room);
                }
                await this._claimSlot(0);
                console.log(`Skydrop: joined city room ${this._room} as slot ${this._slot}`);
                this._scan();
                clearInterval(this._scanTimer);
                this._scanTimer = setInterval(_ => this._scan(), SKY_SCAN_INTERVAL);
            }
        }
        catch (e) {
            console.error('Skydrop: could not start networking, retrying', e);
            setTimeout(_ => this._start(), 3000);
        }
        this._starting = false;
    }

    _claimGlobalPeer() {
        if (this._globalPeer && !this._globalPeer.destroyed) return Promise.resolve();

        return new Promise((resolve, reject) => {
            const peer = new peerjs.Peer(this._globalPeerId, SKY_PEER_OPTIONS);
            this._globalPeer = peer;
            let opened = false;

            peer.on('open', _ => {
                opened = true;
                peer.on('connection', conn => this._setupGlobalConn(conn, false));
                peer.on('disconnected', _ => {
                    if (!peer.destroyed) peer.reconnect();
                });
                this._connectGlobalContacts();
                clearInterval(this._globalContactTimer);
                this._globalContactTimer = setInterval(_ => this._connectGlobalContacts(), 4000);
                resolve();
            });

            peer.on('error', err => {
                if (!opened) {
                    peer.destroy();
                    this._globalPeer = null;
                    if (err.type === 'unavailable-id') {
                        // the id is still held by another tab or a frozen page: wait once, then use a temporary id
                        this._globalIdTries = (this._globalIdTries || 0) + 1;
                        if (this._globalIdTries >= 2) {
                            this._globalPeerId = localStorage.getItem('skydrop_global_peer_id')
                                + '-' + Math.random().toString(36).slice(2, 7);
                        }
                        setTimeout(_ => this._claimGlobalPeer().then(resolve, reject), 1500);
                        return;
                    }
                    reject(err);
                }
                else if (err.type !== 'peer-unavailable') {
                    console.warn('Skydrop: global PeerJS', err.type);
                }
            });
        });
    }

    _globalInfo() {
        return {
            id: this._globalPeerId,
            name: {...this._device, displayName: this._displayName},
            rtcSupported: false,
            skin: this._skin
        };
    }

    _createGlobalInvite() {
        if (!this._globalPeer || this._globalPeer.destroyed || !this._globalPeer.open) {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-offline"));
            return;
        }

        this._pendingInvite = {
            pairId: PeerJSConnection._uuid(),
            requestUuid: PeerJSConnection._uuid()
        };
        Events.fire('global-invite-ready', {
            peerId: this._globalPeerId,
            ...this._pendingInvite
        });
        this._openCodePeer();
    }

    // ---------- pairing with a 6-digit code ----------

    _openCodePeer(tries = 0) {
        this._closeCodePeer();
        const code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
        const peer = new peerjs.Peer('skydrop-code-' + code, SKY_PEER_OPTIONS);
        this._codePeer = peer;
        peer.on('open', _ => Events.fire('global-code-ready', code));
        peer.on('connection', conn => {
            conn.on('open', _ => {
                if (this._pendingInvite) conn.send({type: 'invite', peerId: this._globalPeerId, ...this._pendingInvite});
                setTimeout(_ => conn.close(), 3000);
            });
        });
        peer.on('error', err => {
            if (err.type === 'unavailable-id' && this._codePeer === peer && tries < 5) this._openCodePeer(tries + 1);
        });
        clearTimeout(this._codeTimer);
        this._codeTimer = setTimeout(_ => this._closeCodePeer(), 5 * 60 * 1000);
    }

    _closeCodePeer() {
        clearTimeout(this._codeTimer);
        if (this._codePeer && !this._codePeer.destroyed) this._codePeer.destroy();
        this._codePeer = null;
    }

    _joinByCode(value) {
        const code = String(value || '').replace(/\D/g, '');
        if (code.length !== 6) {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-invalid"));
            return;
        }
        if (!this._globalPeer || !this._globalPeer.open) {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-offline"));
            return;
        }
        Events.fire('notify-user', 'Verbinde …');
        const conn = this._globalPeer.connect('skydrop-code-' + code, {reliable: true, serialization: 'binary'});
        if (!conn) return;
        let done = false;
        const fail = _ => {
            if (done) return;
            done = true;
            conn.close();
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-failed"));
        };
        const timer = setTimeout(fail, 15000);
        conn.on('close', fail);
        conn.on('data', msg => {
            if (done || !msg || msg.type !== 'invite') return;
            done = true;
            clearTimeout(timer);
            conn.close();
            this._joinGlobalInvite(msg);
        });
    }

    _joinGlobalInvite(invite) {
        if (!invite || !this._globalPeer || !this._globalPeer.open
            || typeof invite.peerId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(invite.peerId)
            || invite.peerId === this._globalPeerId
            || !/^[0-9a-f-]{36}$/i.test(invite.pairId)
            || !/^[0-9a-f-]{36}$/i.test(invite.requestUuid)) {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-invalid"));
            return;
        }

        const conn = this._globalPeer.connect(invite.peerId, {
            reliable: true,
            serialization: 'binary'
        });
        if (!conn) {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-failed"));
            return;
        }
        conn._skyInvite = invite;
        this._setupGlobalConn(conn, true, {type: 'invite'});
    }

    _setupGlobalConn(conn, outgoing, handshake = null) {
        conn._skyGlobal = true;
        conn._skyOutgoing = outgoing;
        conn.on('open', _ => {
            if (handshake && handshake.type === 'invite') {
                conn.send({
                    type: 'global-pair-request',
                    pairId: conn._skyInvite.pairId,
                    requestUuid: conn._skyInvite.requestUuid,
                    info: this._globalInfo()
                });
            }
            else if (handshake && handshake.type === 'auth') {
                conn.send({
                    type: 'global-auth',
                    pairId: handshake.contact.pairId,
                    requestUuid: handshake.contact.requestUuid,
                    info: this._globalInfo()
                });
            }
        });
        conn.on('data', msg => this._onGlobalData(conn, msg));
        conn.on('close', _ => {
            this._globalConnecting.delete(conn.peer);
            this._onConnClosed(conn);
        });
        conn.on('error', err => console.warn('Skydrop: global connection', err.type || err));
    }

    async _onGlobalData(conn, msg) {
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'global-pair-request') {
            if (!this._pendingInvite
                || msg.pairId !== this._pendingInvite.pairId
                || msg.requestUuid !== this._pendingInvite.requestUuid
                || !msg.info || msg.info.id !== conn.peer) {
                conn.close();
                return;
            }
            conn._skyPendingInfo = msg.info;
            this._pendingGlobalConns = this._pendingGlobalConns || new Map();
            this._pendingGlobalConns.set(conn.connectionId, conn);
            // whoever scanned the QR code shown on this device is accepted right away
            this._respondToGlobalInvite({connectionId: conn.connectionId, accepted: true});
            return;
        }

        if (msg.type === 'global-pair-accepted') {
            const invite = conn._skyInvite;
            if (!invite || invite.pairId !== msg.pairId
                || invite.requestUuid !== msg.requestUuid
                || !msg.info || msg.info.id !== conn.peer) {
                conn.close();
                return;
            }
            const contact = {
                pairId: invite.pairId,
                requestUuid: invite.requestUuid,
                remotePeerId: conn.peer,
                displayName: msg.info.name.displayName,
                deviceName: msg.info.name.deviceName,
                isOwner: false
            };
            try {
                await PersistentStorage.addGlobalContact(contact);
                this._globalContacts.set(contact.pairId, contact);
                conn.send({type: 'global-pair-stored', pairId: contact.pairId});
                this._activateGlobalConnection(conn, contact, msg.info, true);
                Events.fire('global-contact-added', contact);
            } catch (e) {
                console.error('Skydrop: could not store global contact', e);
                Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-save-failed"));
                conn.close();
            }
            return;
        }

        if (msg.type === 'global-pair-stored') {
            const contact = conn._skyContact;
            if (!contact || contact.pairId !== msg.pairId || !conn._skyPendingInfo) {
                conn.close();
                return;
            }
            this._pendingInvite = null;
            this._closeCodePeer();
            this._pendingGlobalConns.delete(conn.connectionId);
            this._activateGlobalConnection(conn, contact, conn._skyPendingInfo, false);
            Events.fire('global-contact-added', contact);
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-success"));
            return;
        }

        if (msg.type === 'global-pair-declined') {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-declined"));
            conn.close();
            return;
        }

        if (msg.type === 'global-auth' || msg.type === 'global-auth-ok') {
            const contacts = await PersistentStorage.getGlobalContacts();
            const contact = contacts.find(item =>
                item.pairId === msg.pairId
                && item.requestUuid === msg.requestUuid
                && item.remotePeerId === conn.peer
            );
            if (!contact || !msg.info || msg.info.id !== conn.peer) {
                conn.close();
                return;
            }
            this._globalContacts.set(contact.pairId, contact);
            if (msg.type === 'global-auth') {
                conn.send({
                    type: 'global-auth-ok',
                    pairId: contact.pairId,
                    requestUuid: contact.requestUuid,
                    info: this._globalInfo()
                });
                this._activateGlobalConnection(conn, contact, msg.info, false);
            }
            else {
                this._activateGlobalConnection(conn, contact, msg.info, true);
            }
            return;
        }

        if (msg.type === 'global-remove-request') {
            const contact = this._globalContacts.get(msg.pairId);
            if (!contact || contact.isOwner || contact.requestUuid !== msg.requestUuid
                || contact.remotePeerId !== conn.peer) return;
            Events.fire('global-remove-request-received', {
                peerId: conn.peer,
                pairId: msg.pairId,
                requestUuid: msg.requestUuid,
                displayName: contact.displayName
            });
            return;
        }

        if (msg.type === 'global-remove-ack') {
            const contact = this._globalContacts.get(msg.pairId);
            if (!contact || !contact.isOwner || contact.requestUuid !== msg.requestUuid
                || contact.remotePeerId !== conn.peer) return;
            try {
                await this._deleteGlobalContact(contact);
                Events.fire('notify-user', Localization.getTranslation("notifications.global-contact-removed"));
            } catch (error) {
                console.error('Skydrop: could not remove global contact', error);
                Events.fire('notify-user', Localization.getTranslation("notifications.global-remove-failed"));
            }
            return;
        }

        if (msg.type === 'global-remove-declined') {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-remove-declined"));
            return;
        }

        this._onData(conn, msg);
    }

    async _connectGlobalContacts() {
        try {
            const contacts = await PersistentStorage.getGlobalContacts();
            contacts.forEach(contact => this._globalContacts.set(contact.pairId, contact));

            contacts.forEach(contact => {
                const started = this._globalConnecting.get(contact.remotePeerId);
                // a dial that never answered is retried after 8 s
                if (this._conns[contact.remotePeerId] || (started && Date.now() - started < 8000)) return;
                this._globalConnecting.set(contact.remotePeerId, Date.now());
                const conn = this._globalPeer.connect(contact.remotePeerId, {
                    reliable: true,
                    serialization: 'binary'
                });
                if (conn) this._setupGlobalConn(conn, true, {type: 'auth', contact});
                else this._globalConnecting.delete(contact.remotePeerId);
            });
        } catch (error) {
            console.error('Skydrop: could not load global contacts', error);
        }
    }

    _activateGlobalConnection(conn, contact, info, outgoing) {
        const peerId = contact.remotePeerId;
        const old = this._conns[peerId];
        if (old && old !== conn) {
            // both sides dialed at once: both keep the connection dialed by the lower id
            if (old.open && old._skyGlobal) {
                const oldDialer = old._skyOutgoing ? this._globalPeerId : old.peer;
                const newDialer = outgoing ? this._globalPeerId : conn.peer;
                if (oldDialer < newDialer) {
                    conn.close();
                    return;
                }
            }
            old.close();
        }

        conn._skyPeerId = peerId;
        conn._skyPairId = contact.pairId;
        conn._skyRequestUuid = contact.requestUuid;
        conn._skyRoomType = 'secret';
        conn._skyRoomId = contact.pairId;
        conn._skyLastPong = Date.now();
        this._globalConnecting.delete(peerId);
        this._conns[peerId] = conn;
        this._info[peerId] = info;

        const roomInfo = {roomType: 'secret', roomId: contact.pairId};
        if (outgoing) Events.fire('peers', {peers: [info], ...roomInfo});
        else Events.fire('peer-joined', {peer: info, ...roomInfo});
        this._sendPing(peerId, conn);
    }

    async _respondToGlobalInvite(response) {
        const conn = this._pendingGlobalConns && this._pendingGlobalConns.get(response.connectionId);
        if (!conn || !this._pendingInvite) return;

        if (!response.accepted) {
            conn.send({type: 'global-pair-declined'});
            this._pendingGlobalConns.delete(response.connectionId);
            conn.close();
            return;
        }

        const info = conn._skyPendingInfo;
        const contact = {
            pairId: this._pendingInvite.pairId,
            requestUuid: this._pendingInvite.requestUuid,
            remotePeerId: conn.peer,
            displayName: info.name.displayName,
            deviceName: info.name.deviceName,
            isOwner: true
        };
        try {
            await PersistentStorage.addGlobalContact(contact);
            this._globalContacts.set(contact.pairId, contact);
            conn._skyContact = contact;
            this._pendingInvite = null;
            conn.send({
                type: 'global-pair-accepted',
                pairId: contact.pairId,
                requestUuid: contact.requestUuid,
                info: this._globalInfo()
            });
        } catch (e) {
            console.error('Skydrop: could not store global contact', e);
            Events.fire('notify-user', Localization.getTranslation("notifications.global-pair-save-failed"));
        }
    }

    async _requestGlobalContactRemoval(pairId) {
        const contact = this._globalContacts.get(pairId);
        if (!contact || !contact.isOwner) return;

        const conn = this._conns[contact.remotePeerId];
        if (!conn || !conn.open) {
            Events.fire('notify-user', Localization.getTranslation("notifications.global-remove-peer-offline"));
            return;
        }
        conn.send({
            type: 'global-remove-request',
            pairId: contact.pairId,
            requestUuid: contact.requestUuid
        });
        Events.fire('notify-user', Localization.getTranslation("notifications.global-remove-request-sent"));
    }

    async _respondToGlobalRemoval(response) {
        const contact = this._globalContacts.get(response.pairId);
        if (!contact || contact.isOwner || contact.requestUuid !== response.requestUuid) return;

        const conn = this._conns[contact.remotePeerId];
        if (!conn || !conn.open) return;
        if (!response.accepted) {
            conn.send({type: 'global-remove-declined'});
            return;
        }

        try {
            await PersistentStorage.deleteGlobalContact(contact.pairId);
            this._globalContacts.delete(contact.pairId);
            Events.fire('global-contact-removed', contact.pairId);
            conn.send({
                type: 'global-remove-ack',
                pairId: contact.pairId,
                requestUuid: contact.requestUuid
            });
            setTimeout(() => {
                conn.close();
                this._onConnClosed(conn);
            }, 150);
        } catch (error) {
            console.error('Skydrop: could not remove global contact', error);
            Events.fire('notify-user', Localization.getTranslation("notifications.global-remove-failed"));
        }
    }

    async _deleteGlobalContact(contact) {
        await PersistentStorage.deleteGlobalContact(contact.pairId);
        this._globalContacts.delete(contact.pairId);
        const conn = this._conns[contact.remotePeerId];
        if (conn) {
            conn.close();
            this._onConnClosed(conn);
        }
        Events.fire('global-contact-removed', contact.pairId);
    }

    _claimSlot(slot) {
        return new Promise((resolve, reject) => {
            if (slot >= SKY_SLOTS) {
                reject(new Error('network full'));
                return;
            }
            const peer = new peerjs.Peer(this._slotId(slot), SKY_PEER_OPTIONS);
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
        Object.values(this._conns).forEach(conn => {
            if (conn._skyRoomType !== 'secret') conn.close();
        });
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
        const known = Object.values(this._conns).filter(conn => !conn._skyNeighbor).map(conn => conn._skySlot ?? -1);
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

        // neighbour cells: the first slots often, the rest every minute
        (this._neighborRooms || []).forEach(room => {
            for (let slot = 0; slot < SKY_SLOTS; slot++) {
                const key = room + ':' + slot;
                const existing = this._slotConns[key];
                if (existing && (existing.open || Date.now() - existing._skyStarted < 8000)) continue;
                if (Date.now() - (this._farProbe[key] || 0) < (slot < 3 ? 5000 : 60000)) continue;
                this._farProbe[key] = Date.now();
                if (existing) existing.close();
                const conn = peer.connect(this._slotId(slot, room), {reliable: true, serialization: 'binary'});
                if (!conn) continue;
                conn._skyStarted = Date.now();
                conn._skyNeighbor = true;
                this._slotConns[key] = conn;
                this._setupConn(conn, true);
            }
        });
    }

    // ---------- connections ----------

    _setupConn(conn, outgoing) {
        conn._skyOutgoing = outgoing;
        conn.on('open', _ => conn.send({type: 'hello', info: this._myInfo(), slot: this._slot, loc: this._cityName}));
        conn.on('data', data => this._onData(conn, data));
        conn.on('close', _ => this._onConnClosed(conn));
        conn.on('error', err => console.warn('Skydrop: connection', err.type || err));
    }

    _onData(conn, msg) {
        if (!msg || typeof msg !== 'object') return;
        // every message counts as a sign of life: during a big transfer the ping answers queue behind the file
        conn._skyLastPong = Date.now();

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
        // only devices inside the 50 km circle
        const loc = msg.loc;
        if (this._cityName && loc && isFinite(loc.lat) && isFinite(loc.lon)
            && PeerJSConnection._distanceKm(this._cityName, loc) > SKY_RADIUS_KM) {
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
        conn._skyRoomType = 'ip';
        conn._skyRoomId = this._room;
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
        this._forget(peerId, conn._skyRoomType, conn._skyRoomId);
    }

    _forget(peerId, roomType = 'ip', roomId = this._room) {
        delete this._conns[peerId];
        delete this._ping[peerId];
        delete this._remotePing[peerId];
        delete this._info[peerId];
        Events.fire('peer-left', {peerId, roomType, roomId, disconnect: true});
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

    // ---------- API used by PeersManager and WSPeer ----------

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
            if (this._globalPeer && !this._globalPeer.destroyed) this._globalPeer.destroy();
        }, 50);
    }
}
