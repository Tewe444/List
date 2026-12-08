// Sky FPV – "Handy & VR-Brille": QR-Code mit der HTTPS-Adresse im WLAN + Anleitung für Cardboard und Meta Quest
const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm';
// Brillen-Profil "Google Cardboard (2015)" – diesen Code verlangen die Cardboard-App und Chrome beim ersten VR-Start
const VIEWER = 'https://google.com/cardboard/cfg?p=CgZHb29nbGUSEkNhcmRib2FyZCBJL08gMjAxNR2ZuxY9JbbzfT0qEAAASEIAAEhCAABIQgAASEJYADUpXA89OgiCc4Y-MCqJPlAAYAM';

// beste Adresse zuerst: Heimnetz (192.168.x, 10.x, 172.16–31.x) vor VPN (100.x) und virtuellen Adaptern (192.168.56.x)
const rank = (ip) => (/^192\.168\.56\./.test(ip) ? 5 : /^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : /^100\./.test(ip) ? 4 : 3);

export async function showConnect(app) {
  let ov = document.getElementById('connect');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'connect'; ov.className = 'connect';
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) ov.classList.add('hidden'); });
  }
  ov.classList.remove('hidden');
  ov.innerHTML = '<div class="connect-box"><p class="note">Lade Netzwerkadresse …</p></div>';
  // online (z. B. GitHub Pages): einfach diese Seite selbst – ist schon HTTPS und überall erreichbar
  const h = location.hostname;
  const local = h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.)/.test(h);
  let info = null;
  if (!local && location.protocol === 'https:') info = { ips: [location.host], https: 0, page: location.origin + location.pathname };
  else try { info = await (await fetch('/mp/info')).json(); } catch { /* Seite ohne Sky-FPV-Server geöffnet */ }
  const ips = (info?.ips || []).slice().sort((a, b) => rank(a) - rank(b));
  const port = info?.page ? 443 : info?.https || null;
  const url = (ip) => (info?.page ? info.page : port ? `https://${ip}:${port}/` : `http://${ip}:${info?.port || location.port || 8080}/`);
  const box = ov.querySelector('.connect-box');
  if (!ips.length) {
    box.innerHTML = `<h2>Handy &amp; VR-Brille</h2><p class="warn">Keine Netzwerkadresse gefunden. Starte das Spiel über <b>start.bat</b> und verbinde den PC mit dem WLAN.</p><div class="row"><button data-close>Schließen</button></div>`;
    return;
  }
  box.innerHTML = `
    <h2>Handy &amp; VR-Brille</h2>
    <div class="connect-cols">
      <div class="qr-wrap">
        <b>1. Mit der Handy-Kamera scannen – öffnet das Spiel</b>
        <div id="qr-img" class="qr-img"></div>
        <div id="qr-url" class="qr-url"></div>
        ${ips.length > 1 ? `<select id="qr-ip">${ips.map((ip) => `<option>${ip}</option>`).join('')}</select>` : ''}
        <b>2. Brillen-Code – nur wenn die Cardboard-App oder Chrome nach dem QR-Code der Brille fragt</b>
        <div id="qr-viewer" class="qr-img"></div>
        ${port ? '' : '<p class="warn">HTTPS ist aus (openssl fehlt) – ohne HTTPS gehen VR-Brille und Kopf-Tracking nicht.</p>'}
      </div>
      <div class="connect-help">
        <h3>Google Cardboard (Handy)</h3>
        <ol>
          <li>Handy ins <b>gleiche WLAN</b> wie dieser PC.</li>
          <li>QR-Code mit der Handy-Kamera scannen.</li>
          <li>Warnung „Verbindung nicht privat“: <b>Erweitert → Weiter zu …</b> (eigenes Zertifikat dieses PCs).</li>
          <li>Funke (USB-OTG) oder Bluetooth-Gamepad ans Handy.</li>
          <li><b>Fliegen → Ansicht „Cardboard“ → Start</b>, Handy quer in die Brille.</li>
          <li>Antippen bzw. Cardboard-Taste = Blick zentrieren. Linsen und Augenabstand: Einstellungen → Kamera.</li>
        </ol>
        <h3>Meta Quest 3 / 3S</h3>
        <ol>
          <li>Quest im gleichen WLAN, den <b>Browser</b> öffnen und die Adresse links eintippen.</li>
          <li>Warnung bestätigen: <b>Erweitert → Weiter zu …</b></li>
          <li><b>Fliegen → Ansicht „VR-Brille“ → Start</b> und VR erlauben.</li>
          <li>Rechter Trigger = Gas · linker Stick = Gieren · rechter Stick = Rollen/Nicken · A = Scharf · B = Reset · Y = Kamera · X = Turtle · linker Griff = Flugmodus. Eine USB-Funke an der Quest geht auch.</li>
          <li>Beenden: Meta-Taste am rechten Controller.</li>
        </ol>
        <p class="note">Windows-Firewall: Beim ersten Start „Private Netzwerke“ für Python erlauben, sonst erreicht das Handy den PC nicht.</p>
      </div>
    </div>
    <div class="row"><button data-close class="primary">Fertig</button></div>`;
  const draw = async (ip) => {
    const u = url(ip);
    box.querySelector('#qr-url').textContent = u;
    try {
      const mod = await import(QR_LIB);
      const qrcode = mod.default || mod;
      const qr = qrcode(0, 'M'); qr.addData(u); qr.make();
      box.querySelector('#qr-img').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
      const qv = qrcode(0, 'L'); qv.addData(VIEWER); qv.make();
      box.querySelector('#qr-viewer').innerHTML = qv.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
    } catch {
      box.querySelector('#qr-img').innerHTML = '<p class="warn">QR-Code braucht Internet – Adresse unten abtippen.</p>';
    }
  };
  const sel = box.querySelector('#qr-ip');
  if (sel) sel.onchange = () => draw(sel.value);
  draw(ips[0]);
}
