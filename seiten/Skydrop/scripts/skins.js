/*
 * Skydrop skins
 * Every device has a skin: its PairDrop device icon in a color of its choice. You can drag it
 * out of the footer and fling it across the screen. It is pulled back home, bounces off other
 * devices and, dropped on one of them, opens the share menu and trigger small animations. Everybody in the same
 * room (same network, paired devices, public room) sees it live.
 */

const SKIN_COLORS = [
    '#3ec5ff', '#5b8cff', '#9b7bff', '#ff6fb5', '#ff6b6b', '#ffa94d',
    '#ffd43b', '#51cf66', '#20c997', '#94a3b8'
];

const SKIN_SIZE = 80;          // floating skin size in px (same as at home)
const SKIN_SEND_INTERVAL = 40; // ms between position updates while moving

class SkinStore {
    static load() {
        try {
            const skin = JSON.parse(localStorage.getItem('skydrop_skin'));
            if (skin && /^#[0-9a-fA-F]{6}$/.test(skin.color)) return skin;
        } catch (e) { /* ignore */ }
        const skin = SkinStore.random();
        SkinStore.save(skin);
        return skin;
    }

    static save(skin) {
        localStorage.setItem('skydrop_skin', JSON.stringify({color: skin.color}));
    }

    static random() {
        return {
            color: SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)]
        };
    }
}

/*
 * Places the device tiles on the background rings instead of one straight row.
 * They are spaced evenly in an arc in front of your own icon, without overlapping.
 */
class RingLayout {
    constructor() {
        this.$peers = $$('x-peers');
        this.$footer = $$('footer');
        this.$header = $$('header');

        new MutationObserver(_ => this.layout()).observe(this.$peers, {childList: true});
        const ro = new ResizeObserver(_ => this.layout());
        ro.observe(this.$footer);
        ro.observe(this.$header);
        window.addEventListener('resize', _ => this.layout());

        // ping test results from PeerJSConnection
        this._pings = {};
        this._rings = {};
        Events.on('peer-ping', e => this._onPing(e.detail.peerId, e.detail.ping));
        Events.on('peer-left', e => {
            delete this._pings[e.detail.peerId];
            delete this._rings[e.detail.peerId];
        });

        this.layout();
    }

    static FIRST_RING = 3;
    static MOVE_DURATION = 2200; // ms for moving to another ring
    static PING_STEPS = [30, 100, 240, 600]; // ms, sum of both pings: each step further out is one ring further away

    static showPing($peer, ping) {
        const $device = $peer.querySelector('.device-name');
        if ($device) $device.dataset.ping = ping === undefined ? '' : `${Math.round(ping)} ms`;
    }

    _ringFor(ping, scale = 1) {
        return RingLayout.FIRST_RING + RingLayout.PING_STEPS.filter(t => ping > t * scale).length;
    }

    _ringOf(peerId) {
        return this._rings[peerId] ?? RingLayout.FIRST_RING;
    }

    _onPing(peerId, ping) {
        this._pings[peerId] = ping;
        const current = this._rings[peerId];
        let ring = this._ringFor(ping);
        // a little hysteresis, so a device near a limit does not jump back and forth
        if (current !== undefined && ring > current) ring = Math.max(current, this._ringFor(ping, 1.25));
        if (current !== undefined && ring < current) ring = Math.min(current, this._ringFor(ping, 0.8));
        const $peer = document.getElementById(peerId);
        if ($peer) RingLayout.showPing($peer, ping);
        if (ring === current) return;
        this._rings[peerId] = ring;
        this.layout();
    }

    layout() {
        const $list = [...this.$peers.children].filter($el => $el.tagName === 'X-PEER');
        if (!$list.length) return;

        // same geometry as the background canvas
        const w = document.documentElement.clientWidth;
        const h = document.documentElement.clientHeight;
        const x0 = w / 2;
        const y0 = h - (this.$footer.offsetHeight - 28);
        const dw = Math.round(Math.max(0.6 * w, h) / 10);

        const minTop = this.$header.getBoundingClientRect().bottom + 4;
        const maxBottom = this.$footer.getBoundingClientRect().top - 4;

        // size of one tile and where its icon center sits inside it
        const $first = $list[0];
        const pw = $first.offsetWidth || 120;
        const ph = $first.offsetHeight || 120;
        const $icon = $first.querySelector('.icon-wrapper');
        const iconX = $icon ? $icon.offsetLeft + $icon.offsetWidth / 2 : pw / 2;
        const iconY = $icon ? $icon.offsetTop + $icon.offsetHeight / 2 : ph / 3;

        const placed = [];
        const free = spot => placed.every(o => Math.abs(o.left - spot.left) >= pw + 4 || Math.abs(o.top - spot.top) >= ph + 2);
        const fits = spot => spot.left >= 8 && spot.left + pw <= w - 8 && spot.top >= minTop && spot.top + ph <= maxBottom && free(spot);

        // Devices sit in front of you, spread in an arc around your own icon.
        // Good ping -> inner ring, bad ping -> outer ring. A full ring overflows to the next one.
        const maxAngle = Math.PI * 7 / 18; // at most 70° to either side
        const spots = new Map();
        let carry = [];
        for (let k = RingLayout.FIRST_RING; k <= 8; k++) {
            const group = [...carry, ...$list.filter($peer => this._ringOf($peer.id) === k)];
            carry = [];
            if (!group.length) continue;

            const r = 33 + dw * k;
            const minStep = (pw + 48) / r;
            const step = m => Math.max(minStep, Math.min(Math.PI / 3, 2 * maxAngle / m));
            const arc = (m, shift) => Array.from({length: m}, (_, i) => {
                const a = -Math.PI / 2 + (i - (m - 1) / 2 + shift) * step(m);
                return {a, r, left: x0 + r * Math.cos(a) - iconX, top: y0 + r * Math.sin(a) - iconY};
            });

            let placedHere = 0;
            search:
            for (let m = group.length; m > 0; m--) {
                // turn the arc a bit if it would collide with devices on the ring below
                for (const shift of [0, 0.5, -0.5, 1, -1]) {
                    const candidate = arc(m, shift);
                    if (candidate.every(spot => Math.abs(spot.a + Math.PI / 2) <= maxAngle && fits(spot))) {
                        candidate.forEach((spot, i) => { placed.push(spot); spots.set(group[i], spot); });
                        placedHere = m;
                        break search;
                    }
                }
            }
            carry = group.slice(placedHere);
        }

        this._geo = {x0, y0, iconX, iconY};
        $list.forEach(($peer, i) => {
            // no room left on the rings: line them up above the footer
            let spot = spots.get($peer);
            if (!spot) {
                const left = Math.max(8, x0 - pw / 2 + (i % 5 - 2) * (pw + 4));
                const top = Math.max(minTop, maxBottom - ph);
                // describe it as angle + distance too, so moving there is just as smooth
                const dx = left + iconX - x0, dy = top + iconY - y0;
                spot = {left, top, a: Math.atan2(dy, dx), r: Math.hypot(dx, dy)};
            }
            this._moveTo($peer, spot);
            RingLayout.showPing($peer, this._pings[$peer.id]);
        });
    }

    // Moves a tile to its spot. Between two ring spots it glides along a curve around your icon
    // (radius and angle change together), slowly and with soft start and end.
    _moveTo($peer, spot) {
        const place = (left, top) => {
            $peer.style.left = `${Math.round(left)}px`;
            $peer.style.top = `${Math.round(top)}px`;
        };

        const from = $peer._skyPolar;
        if (!from) {
            // first time: put it there directly
            $peer._skyPolar = {a: spot.a, r: spot.r};
            place(spot.left, spot.top);
            return;
        }

        const target = $peer._skyTarget;
        if (target && Math.abs(target.a - spot.a) < 0.001 && Math.abs(target.r - spot.r) < 0.5) return; // already going there
        if (Math.abs(from.a - spot.a) < 0.001 && Math.abs(from.r - spot.r) < 0.5) {
            $peer._skyPolar = {a: spot.a, r: spot.r};
            place(spot.left, spot.top);
            return;
        }

        cancelAnimationFrame($peer._skyAnim);
        $peer._skyTarget = {a: spot.a, r: spot.r};
        const start = performance.now();
        const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const step = now => {
            const t = Math.min(1, (now - start) / RingLayout.MOVE_DURATION);
            const p = ease(t);
            const a = from.a + (spot.a - from.a) * p;
            const r = from.r + (spot.r - from.r) * p;
            $peer._skyPolar = {a, r};
            const g = this._geo;
            place(g.x0 + r * Math.cos(a) - g.iconX, g.y0 + r * Math.sin(a) - g.iconY);
            if (t < 1) $peer._skyAnim = requestAnimationFrame(step);
            else $peer._skyTarget = null;
        };
        $peer._skyAnim = requestAnimationFrame(step);
    }
}

class SkinUI {

    constructor() {
        this.$layer = $('sky-layer');
        this.$home = $('my-avatar-home');

        this.mySkin = SkinStore.load();
        this.myPos = null;      // {x, y} normalized 0..1, null = at home (footer)
        this.myId = null;
        this.$me = null;        // own floating element

        this.peers = {};        // peerId -> {name, icon, skin: {color, x, y}}
        this.$floating = {};    // peerId -> floating element

        this._lastSent = 0;
        this._sendTimer = null;
        this._fling = null;

        SkinUI.paint(this.$home, this.mySkin, SkinUI.myIcon());


        this.ringLayout = new RingLayout();
        SkinUI.bindAirAvatars();
        this._bindHome();

        // connection & peers
        Events.on('display-name', e => this._onConnected(e.detail));
        Events.on('peers', e => e.detail.peers.forEach(peer => this._onPeerInfo(peer)));
        Events.on('peer-joined', e => this._onPeerInfo(e.detail.peer));
        Events.on('peer-disconnected', e => this._removeFloating(e.detail, true));
        Events.on('peer-added', _ => setTimeout(_ => this._reflowAll(), 0));
        Events.on('peer-display-name-changed', e => this._onPeerNameChanged(e.detail));

        // skin messages from the server
        Events.on('skin-update', e => this._onSkinUpdate(e.detail));
        Events.on('skin-move', e => this._onSkinMove(e.detail));
        Events.on('skin-action', e => this._onSkinAction(e.detail));

        // live dot in the footer pulses only while connected
        Events.on('ws-connected', _ => document.body.classList.add('sky-online'));
        Events.on('ws-disconnected', _ => document.body.classList.remove('sky-online'));

        Events.on('resize', _ => this._reflowAll());
        Events.on('keydown', e => this._onKeyDown(e));

        // the connection might already be established
        const peerId = sessionStorage.getItem('peer_id');
        if (peerId) this.myId = peerId;

    }

    // AirDrop-style sender avatar in the receive dialogs: initials of the sender
    static bindAirAvatars() {
        document.querySelectorAll('.air-avatar').forEach($avatar => {
            const $name = $avatar.closest('x-paper')?.querySelector('.display-name');
            if (!$name) return;
            const update = () => {
                const words = $name.textContent.trim().split(/\s+/).filter(Boolean);
                $avatar.textContent = words.slice(0, 2).map(word => Array.from(word)[0].toUpperCase()).join('');
            };
            new MutationObserver(update).observe($name, {childList: true, characterData: true, subtree: true});
            update();
        });
    }

    // ---------- helpers ----------

    static paint($el, skin, icon) {
        if (!$el || !skin) return;
        const $body = $el.classList.contains('sky-body') ? $el : $el.querySelector('.sky-body');
        const $use = $el.querySelector('.sky-body use, use');
        if ($use && icon) $use.setAttribute('xlink:href', icon);
    }

    // same icons PairDrop uses for the device tiles
    static iconFor(type) {
        if (type === 'mobile') return '#phone-iphone';
        if (type === 'tablet') return '#tablet-mac';
        return '#desktop-mac';
    }

    static myIcon() {
        const ua = navigator.userAgent;
        if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return '#tablet-mac';
        if (/Mobi|iPhone|Android/i.test(ua)) return '#phone-iphone';
        return '#desktop-mac';
    }

    _iconOf(peerId) {
        if (peerId === this.myId) return SkinUI.myIcon();
        const entry = this.peers[peerId];
        if (entry?.icon) return entry.icon;
        const href = document.getElementById(peerId)?.querySelector('.icon-wrapper use')?.getAttribute('xlink:href');
        return href || '#desktop-mac';
    }

    _maxX() { return Math.max(1, window.innerWidth - SKIN_SIZE); }
    _maxY() { return Math.max(1, window.innerHeight - SKIN_SIZE); }

    _toPx(pos) {
        return {left: pos.x * this._maxX(), top: pos.y * this._maxY()};
    }

    _toNorm(left, top) {
        return {
            x: Math.min(1, Math.max(0, left / this._maxX())),
            y: Math.min(1, Math.max(0, top / this._maxY()))
        };
    }

    _place($el, left, top) {
        $el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        $el._left = left;
        $el._top = top;
    }

    _rectCenterAsTopLeft(rect) {
        return {
            left: rect.left + rect.width / 2 - SKIN_SIZE / 2,
            top: rect.top + rect.height / 2 - SKIN_SIZE / 2
        };
    }

    _createFloating(peerId, skin, label, isMe) {
        const $el = document.createElement('div');
        $el.className = 'sky-avatar' + (isMe ? ' me' : '');
        $el.innerHTML = `<div class="sky-body"><svg class="icon"><use xlink:href="#desktop-mac"></use></svg></div><div class="sky-name"></div>`;
        $el.querySelector('.sky-name').textContent = label;
        SkinUI.paint($el, skin, this._iconOf(peerId));
        this.$layer.appendChild($el);
        return $el;
    }

    _send(msg) {
        Events.fire('skin-send', msg);
    }

    // ---------- connection ----------

    _onConnected(msg) {
        this.myId = msg.peerId;
        // tell everybody in the room who we are
        this._send({type: 'skin-update', skin: this._skinState()});
    }

    // where my icon is: offset from its home in fractions of the screen (null = at home)
    _myOffset() {
        if (!this.$me || !this.myPos) return {dx: null, dy: null};
        const home = this._homeTopLeft();
        return {
            dx: (this.$me._left - home.left) / window.innerWidth,
            dy: (this.$me._top - home.top) / window.innerHeight
        };
    }

    _skinState() {
        return {...this.mySkin, x: this.myPos?.x ?? null, y: this.myPos?.y ?? null, ...this._myOffset()};
    }

    setMySkin(partial) {
        this.mySkin = {...this.mySkin, ...partial};
        SkinStore.save(this.mySkin);
        SkinUI.paint(this.$home, this.mySkin, SkinUI.myIcon());
        if (this.$me) SkinUI.paint(this.$me, this.mySkin, SkinUI.myIcon());
        this._send({type: 'skin-update', skin: this._skinState()});
        this._playAction(this.myId, 'jump');
    }

    // ---------- remote peers ----------

    _onPeerInfo(peer) {
        if (!peer || !peer.id) return;
        const entry = this.peers[peer.id] || {};
        entry.name = peer.name?.displayName || entry.name || '';
        if (peer.skin) entry.skin = peer.skin;
        const device = peer.name?.device || peer.name;
        if (device?.type) entry.icon = SkinUI.iconFor(device.type);
        this.peers[peer.id] = entry;
        this._renderPeer(peer.id, false);
    }

    _onPeerNameChanged(detail) {
        const entry = this.peers[detail.peerId];
        if (!entry || !detail.displayName) return;
        entry.name = detail.displayName;
        const $el = this.$floating[detail.peerId];
        if ($el) $el.querySelector('.sky-name').textContent = detail.displayName;
    }

    _onSkinUpdate(msg) {
        const entry = this.peers[msg.peerId] || {name: ''};
        const wasHome = !entry.skin || entry.skin.x === null;
        entry.skin = msg.skin;
        this.peers[msg.peerId] = entry;
        this._renderPeer(msg.peerId, wasHome);
        this._playAction(msg.peerId, 'jump');
    }

    _onSkinMove(msg) {
        const entry = this.peers[msg.peerId];
        if (!entry || !entry.skin) return;
        entry.skin.x = msg.x;
        entry.skin.y = msg.y;
        entry.skin.dx = msg.dx;
        entry.skin.dy = msg.dy;
        entry.dragging = msg.dragging;
        this._renderPeer(msg.peerId, false);
    }

    _renderPeer(peerId) {
        const entry = this.peers[peerId];
        if (!entry || !entry.skin) return;

        this._decorateTile(peerId);

        const $peer = document.getElementById(peerId);
        if (!$peer) return;

        // The device's own icon moves, by the same distance its owner moved it away from home.
        // So when the owner's icon is pulled back home, it glides back to its spot on the ring here.
        const skin = entry.skin;
        const away = typeof skin.dx === 'number' && typeof skin.dy === 'number';
        let tx = 0, ty = 0;
        if (away) {
            const w = document.documentElement.clientWidth;
            const h = document.documentElement.clientHeight;
            tx = skin.dx * w;
            ty = skin.dy * h;
            // keep it on screen
            tx = Math.min(w - $peer.offsetWidth - $peer.offsetLeft, Math.max(-$peer.offsetLeft, tx));
            ty = Math.min(h - $peer.offsetHeight - $peer.offsetTop, Math.max(-$peer.offsetTop, ty));
        }
        $peer.classList.toggle('sky-away', away);
        $peer.classList.toggle('sky-dragged', away && !!entry.dragging);
        $peer.style.setProperty('--sky-dx', `${Math.round(tx)}px`);
        $peer.style.setProperty('--sky-dy', `${Math.round(ty)}px`);
    }

    _removeFloating(peerId, immediately) {
        const $el = this.$floating[peerId];
        if (!$el) return;
        delete this.$floating[peerId];

        if (immediately) {
            $el.remove();
            return;
        }

        const $tile = document.getElementById(peerId)?.querySelector('x-icon');
        if ($tile) {
            const target = this._rectCenterAsTopLeft($tile.getBoundingClientRect());
            $el.classList.add('going-home');
            this._place($el, target.left, target.top);
        }
        $el.classList.add('fade-out');
        setTimeout(_ => $el.remove(), 450);
    }

    _decorateTile(peerId) {
        const entry = this.peers[peerId];
        const $peer = document.getElementById(peerId);
        if (!entry || !entry.skin || !$peer) return;

        const $wrapper = $peer.querySelector('.icon-wrapper');
        if (!$wrapper) return;

        $peer.classList.add('has-skin');
    }

    _decorateAllTiles() {
        Object.keys(this.peers).forEach(peerId => this._decorateTile(peerId));
    }

    _reflowAll() {
        Object.keys(this.peers).forEach(peerId => this._renderPeer(peerId));
        if (this.$me && this.myPos) {
            const target = this._toPx(this.myPos);
            this._place(this.$me, target.left, target.top);
        }
    }

    // ---------- own skin: drag, fling, home ----------

    _bindHome() {
        this.$home.addEventListener('pointerdown', e => this._startDrag(e, true));
    }

    _ensureMe(left, top) {
        if (this.$me) return this.$me;
        const $me = this._createFloating(this.myId, this.mySkin, Localization.getTranslation('skins.you'), true);
        $me.classList.add('no-transition');
        this._place($me, left, top);
        $me.addEventListener('pointerdown', e => this._startDrag(e, false));
        $me.addEventListener('dblclick', _ => this.goHome());
        this.$me = $me;
        this.$home.classList.add('empty');
        return $me;
    }

    _startDrag(e, fromHome) {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();

        this._stopFling();

        const startX = e.clientX;
        const startY = e.clientY;
        let started = !fromHome;
        let grabDX, grabDY;

        if (!fromHome) {
            grabDX = startX - this.$me._left;
            grabDY = startY - this.$me._top;
            this.$me.classList.add('dragging', 'no-transition');
        }

        const samples = [{x: startX, y: startY, t: performance.now()}];

        const onMove = ev => {
            if (!started) {
                // from home: only start dragging after a small movement, otherwise it is a click
                if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
                started = true;
                const rect = this.$home.querySelector('.sky-body').getBoundingClientRect();
                const start = this._rectCenterAsTopLeft(rect);
                const $me = this._ensureMe(start.left, start.top);
                $me.classList.add('dragging', 'no-transition');
                grabDX = SKIN_SIZE / 2;
                grabDY = SKIN_SIZE / 2;
            }

            const left = Math.min(this._maxX(), Math.max(0, ev.clientX - grabDX));
            const top = Math.min(this._maxY(), Math.max(0, ev.clientY - grabDY));
            this._place(this.$me, left, top);
            this.myPos = this._toNorm(left, top);
            this._sendPosition(true);
            this._setDropTarget(this._targetAt(left + SKIN_SIZE / 2, top + SKIN_SIZE / 2));

            samples.push({x: ev.clientX, y: ev.clientY, t: performance.now()});
            if (samples.length > 6) samples.shift();
        };

        const onUp = ev => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);

            if (!started) {
                // simple click on the home avatar -> jump
                this.doAction('jump');
                return;
            }

            this.$me.classList.remove('dragging');

            // dropped on another device -> open its share menu, like a click on it
            const target = this._dropTarget;
            this._setDropTarget(null);
            if (target) {
                this._openShare(target);
                this.goHome();
                return;
            }

            // fling with the release velocity
            const now = performance.now();
            const first = samples.find(s => now - s.t < 120) || samples[0];
            const last = samples[samples.length - 1];
            const dt = Math.max(1, last.t - first.t);
            let vx = (last.x - first.x) / dt;
            let vy = (last.y - first.y) / dt;
            if (Math.hypot(vx, vy) < 0.05) { vx = 0; vy = 0; }
            this._startFling(vx, vy);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    }

    _homeTopLeft() {
        return this._rectCenterAsTopLeft(this.$home.querySelector('.sky-body').getBoundingClientRect());
    }

    // other devices as circles: their tiles and their floating skins
    _obstacles() {
        const list = [];
        document.querySelectorAll('x-peer').forEach($peer => {
            const $w = $peer.querySelector('.icon-wrapper');
            if (!$w || !$peer.id) return;
            const r = $w.getBoundingClientRect();
            if (!r.width) return;
            list.push({peerId: $peer.id, x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2});
        });
        Object.entries(this.$floating).forEach(([peerId, $el]) => {
            if ($el._left === undefined) return;
            list.push({peerId, x: $el._left + SKIN_SIZE / 2, y: $el._top + SKIN_SIZE / 2, r: SKIN_SIZE / 2});
        });
        return list;
    }

    _targetAt(cx, cy) {
        let best = null, bestDist = Infinity;
        for (const o of this._obstacles()) {
            const d = Math.hypot(cx - o.x, cy - o.y);
            if (d < o.r + SKIN_SIZE * 0.25 && d < bestDist) { best = o.peerId; bestDist = d; }
        }
        return best;
    }

    _setDropTarget(peerId) {
        if (this._dropTarget === peerId) return;
        const mark = (id, on) => {
            if (!id) return;
            [document.getElementById(id), this.$floating[id]].forEach($el => {
                if (!$el) return;
                if (on) $el.setAttribute('sky-drop', '');
                else $el.removeAttribute('sky-drop');
            });
        };
        mark(this._dropTarget, false);
        mark(peerId, true);
        this._dropTarget = peerId;
    }

    _openShare(peerId) {
        const $peer = document.getElementById(peerId);
        if (!$peer) return;
        const $input = $peer.querySelector('input[type="file"]');
        if ($input && !$input.disabled) {
            $input.click();
        }
        else {
            // share mode: same as tapping the device
            Events.fire('share-mode-pointerdown', {peerId});
        }
    }

    _startFling(vx, vy) {
        const $me = this.$me;
        if (!$me) return;
        $me.classList.add('no-transition');
        let left = $me._left;
        let top = $me._top;
        let last = performance.now();
        const R = SKIN_SIZE / 2;

        const step = now => {
            if (this.$me !== $me) return;
            // simulate in small sub-steps so the physics stay time-accurate even if frames are dropped
            let remaining = Math.min(2000, now - last);
            last = now;

            const home = this._homeTopLeft();
            const obstacles = this._obstacles();

            while (remaining > 0) {
                const dt = Math.min(16, remaining);
                remaining -= dt;

                // gentle pull towards home, stronger the farther away it is
                const dx = home.left - left;
                const dy = home.top - top;
                const dist = Math.hypot(dx, dy);
                const pull = 0.0000012 * (1 + dist / 300);
                vx += dx * pull * dt;
                vy += dy * pull * dt;

                left += vx * dt;
                top += vy * dt;

                // bounce off other devices
                for (const o of obstacles) {
                    const cx = left + R - o.x;
                    const cy = top + R - o.y;
                    const d = Math.hypot(cx, cy) || 0.001;
                    const minDist = R + o.r;
                    if (d < minDist) {
                        const nx = cx / d, ny = cy / d;
                        left += nx * (minDist - d);
                        top += ny * (minDist - d);
                        const vn = vx * nx + vy * ny;
                        if (vn < 0) {
                            vx -= 1.6 * vn * nx;
                            vy -= 1.6 * vn * ny;
                        }
                    }
                }

                // bounce off the edges
                if (left < 0) { left = 0; vx = -vx * 0.7; }
                if (left > this._maxX()) { left = this._maxX(); vx = -vx * 0.7; }
                if (top < 0) { top = 0; vy = -vy * 0.7; }
                if (top > this._maxY()) { top = this._maxY(); vy = -vy * 0.7; }

                // friction
                const friction = Math.pow(0.996, dt);
                vx *= friction;
                vy *= friction;
            }

            this._place($me, left, top);
            this.myPos = this._toNorm(left, top);

            // close to home and slow -> dock
            if (Math.hypot(home.left - left, home.top - top) < 24 && Math.hypot(vx, vy) < 0.08) {
                this._fling = null;
                this.goHome();
                return;
            }

            this._sendPosition(true);
            this._fling = requestAnimationFrame(step);
        };

        this._fling = requestAnimationFrame(step);
    }

    _stopFling() {
        if (this._fling) cancelAnimationFrame(this._fling);
        this._fling = null;
    }

    _sendPosition(dragging, final = false) {
        const send = () => {
            this._lastSent = Date.now();
            this._send({
                type: 'skin-move',
                x: this.myPos ? this.myPos.x : null,
                y: this.myPos ? this.myPos.y : null,
                ...this._myOffset(),
                dragging: dragging,
                final: final
            });
        };

        clearTimeout(this._sendTimer);

        if (final || Date.now() - this._lastSent >= SKIN_SEND_INTERVAL) {
            send();
        }
        else {
            // trailing update so the last position always arrives
            this._sendTimer = setTimeout(send, SKIN_SEND_INTERVAL);
        }
    }

    goHome() {
        if (!this.$me) return;
        this._stopFling();

        const $me = this.$me;
        this.$me = null;
        this.myPos = null;
        this._sendPosition(false, true);

        const target = this._rectCenterAsTopLeft(this.$home.querySelector('.sky-body').getBoundingClientRect());
        $me.classList.remove('no-transition', 'dragging');
        $me.classList.add('going-home');
        this._place($me, target.left, target.top);
        setTimeout(_ => {
            $me.remove();
            this.$home.classList.remove('empty');
        }, 420);
    }

    // ---------- actions ----------

    _onKeyDown(e) {
        if (Dialog.anyDialogShown() || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target;
        if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
        if (window.location.hash === '#about') return;

        if (e.key === 'Escape' && this.$me) this.goHome();
    }

    doAction(action) {
        this._playAction(this.myId, action);
        this._send({type: 'skin-action', action});
    }

    _poke(peerId) {
        this._playAction(peerId, 'poke');
        this._send({type: 'skin-action', action: 'poke', target: peerId});
    }

    _onSkinAction(msg) {
        if (msg.action === 'poke') {
            this._playAction(msg.target, 'poke');
            if (msg.target === this.myId) {
                const name = this.peers[msg.peerId]?.name || '?';
                Events.fire('notify-user', Localization.getTranslation('skins.poked-you', null, {name}));
            }
            return;
        }
        this._playAction(msg.peerId, msg.action);
    }

    _elementFor(peerId) {
        if (!peerId) return null;
        if (peerId === this.myId) {
            return this.$me || this.$home;
        }
        return this.$floating[peerId] || document.getElementById(peerId)?.querySelector('x-icon');
    }

    _playAction(peerId, action) {
        const $el = this._elementFor(peerId);
        if (!$el) return;

        const $body = $el.querySelector('.sky-body') || $el.querySelector('.icon-wrapper') || $el;

        const cls = `act-${action}`;
        $body.classList.remove('act-jump', 'act-spin', 'act-dance', 'act-wave', 'act-heart', 'act-poke');
        void $body.offsetWidth; // restart animation
        $body.classList.add(cls);
        clearTimeout($body._actTimer);
        $body._actTimer = setTimeout(_ => $body.classList.remove(cls), 1300);

        const particles = {wave: '#act-wave', heart: '#act-heart', dance: '#act-dance'}[action];
        if (particles) this._spawnParticles($body.getBoundingClientRect(), particles, action, action === 'heart' ? 5 : action === 'dance' ? 4 : 1);
    }

    _spawnParticles(rect, icon, action, count) {
        for (let i = 0; i < count; i++) {
            const $p = document.createElement('div');
            $p.className = 'sky-particle ' + action;
            $p.innerHTML = `<svg><use xlink:href="${icon}"></use></svg>`;
            const dx = (Math.random() - 0.5) * (count > 1 ? 70 : 0);
            $p.style.left = `${rect.left + rect.width / 2}px`;
            $p.style.top = `${rect.top}px`;
            $p.style.setProperty('--dx', `${dx}px`);
            $p.style.animationDelay = `${i * 90}ms`;
            this.$layer.appendChild($p);
            setTimeout(_ => $p.remove(), 1600 + i * 90);
        }
    }
}
