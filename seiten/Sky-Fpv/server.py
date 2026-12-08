# Sky FPV - lokaler Webserver ohne Browser-Cache + Multiplayer-Relay
# Freunde im selben Netz öffnen http://<deine-IP>:8080 (wird beim Start angezeigt).
# Über das Internet: Port 8080 im Router weiterleiten oder ein VPN wie Tailscale/ZeroTier nutzen.
import http.server
import socketserver
import os
import json
import socket
import threading
import time
import ssl
import shutil
import subprocess

import sys
PORT = int(os.environ.get('PORT') or (sys.argv[1] if len(sys.argv) > 1 else 8080))
os.chdir(os.path.dirname(os.path.abspath(__file__)))
HTTPS_PORT = PORT + 363   # 8443: HTTPS für Handy (Cardboard) und VR-Brille – WebXR und Lagesensoren brauchen HTTPS
CERT_DIR = os.path.join(os.path.expanduser('~'), '.skyfpv')   # außerhalb des Web-Ordners, damit der Schlüssel nie ausgeliefert wird
CERT, KEY = os.path.join(CERT_DIR, 'cert.pem'), os.path.join(CERT_DIR, 'key.pem')
HTTPS_ON = False
ROOMS = {}          # raum -> {id: zustand}
LOCK = threading.Lock()
TIMEOUT = 5.0       # Spieler ohne Update nach 5 s entfernen


def local_ips():
    ips = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))   # kein Paket wird gesendet, nur Route bestimmen
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith('127.'))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.glsl': 'text/plain', '.glb': 'model/gltf-binary'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass

    def send_json(self, obj, code=200):
        data = json.dumps(obj).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith('/mp/info'):
            return self.send_json({'ips': local_ips(), 'port': PORT, 'https': HTTPS_PORT if HTTPS_ON else None})
        return super().do_GET()

    def do_POST(self):
        if not self.path.startswith('/mp/sync'):
            return self.send_json({'error': 'unbekannt'}, 404)
        try:
            n = min(int(self.headers.get('Content-Length', 0)), 16384)
            msg = json.loads(self.rfile.read(n) or b'{}')
            room = str(msg.get('room', 'sky'))[:32]
            pid = str(msg.get('id', ''))[:40]
        except (ValueError, json.JSONDecodeError):
            return self.send_json({'error': 'ungültig'}, 400)
        now = time.time()
        with LOCK:
            r = ROOMS.setdefault(room, {})
            if pid:
                msg['t'] = now
                r[pid] = msg
            for k in [k for k, v in r.items() if now - v['t'] > TIMEOUT]:
                del r[k]
            peers = [v for k, v in r.items() if k != pid]
        return self.send_json({'peers': peers, 'n': len(peers) + 1})


# Selbstsigniertes Zertifikat einmalig mit openssl erzeugen (kommt mit Git für Windows)
def ensure_cert():
    if os.path.exists(CERT) and os.path.exists(KEY):
        return True
    exe = shutil.which('openssl') or next((p for p in ('C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/Git/mingw64/bin/openssl.exe') if os.path.exists(p)), None)
    if not exe:
        return False
    os.makedirs(CERT_DIR, exist_ok=True)
    san = ','.join(['DNS:localhost', 'IP:127.0.0.1'] + ['IP:' + ip for ip in local_ips()])
    try:
        subprocess.run([exe, 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', KEY, '-out', CERT, '-days', '3650',
                        '-subj', '/CN=Sky FPV', '-addext', 'subjectAltName=' + san], check=True, capture_output=True, timeout=60)
        return True
    except (OSError, subprocess.SubprocessError):
        return False


class TLSHandler(Handler):
    def setup(self):
        self.request.do_handshake()     # Handshake im eigenen Thread, damit ein hängender Client niemanden blockiert
        super().setup()


class QuietServer(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        pass    # abgelehnte Zertifikate / abgebrochene Verbindungen nicht als Fehler ausgeben


def serve_https():
    global HTTPS_ON
    if not ensure_cert():
        print('HTTPS aus: openssl nicht gefunden – VR-Brille/Cardboard brauchen HTTPS (Git für Windows installieren).')
        return
    try:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(CERT, KEY)
        srv = QuietServer(('', HTTPS_PORT), TLSHandler)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)
    except (OSError, ssl.SSLError) as e:
        print('HTTPS aus:', e)
        return
    HTTPS_ON = True
    for ip in local_ips():
        print(f'Handy / VR-Brille (gleiches WLAN):  https://{ip}:{HTTPS_PORT}   (Zertifikatswarnung bestätigen)')
    srv.serve_forever()


threading.Thread(target=serve_https, daemon=True).start()
with QuietServer(('', PORT), Handler) as httpd:
    print(f'Sky FPV läuft auf http://localhost:{PORT}  (Strg+C zum Beenden)')
    for ip in local_ips():
        print(f'Multiplayer: Freunde im selben Netz öffnen  http://{ip}:{PORT}')
    httpd.serve_forever()
