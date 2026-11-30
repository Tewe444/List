/* Shared challenge definitions and in-game completion bridge for Sky Kalender. */
(function () {
  const tasks = [
    { day: 1, title: 'Tsukikaze – 20 Minuten', description: 'Spiele Tsukikaze insgesamt 20 Minuten.', game: 'tsukikaze', event: 'game-time', minutes: 20 },
    { day: 2, title: 'Tsukikaze – erste Missionen', description: 'Schließe die ersten zwei Missionen in Tsukikaze ab.', game: 'tsukikaze', event: 'two-missions' },
    { day: 3, title: 'FFA mit einem Freund', description: 'Spiele FFA Shooter 15 Minuten online mit einem Freund.', game: 'ffa', minutes: 15 },
    { day: 4, title: 'Snake: 2.000 Punkte', description: 'Erreiche in Snake mindestens 2.000 Punkte.', game: 'snake', score: 2000 },
    { day: 5, title: 'Schach gegen Bot Stufe 5', description: 'Gewinne in Schach ein freies Spiel gegen einen Bot auf Stufe 5.', game: 'schach', event: 'chess-level-5-win' },
    { day: 6, title: 'SkyCraft spielen', description: 'Spiele SkyCraft mindestens eine Minute.', game: 'skycraft', minutes: 1 },
    { day: 7, title: 'Ball-Man: Level 5', description: 'Schließe Level 5 in Ball-Man ab.', game: 'ballman', event: 'ballman-level-5' },
    { day: 8, title: 'Flight Simulator', description: 'Spiele Flight Simulator insgesamt 15 Minuten.', game: 'flight-sim', minutes: 15 },
    { day: 9, title: 'Sky Dash: Neon Start', description: 'Schaffe Level „Neon Start“ mit 100 %.', game: 'sky-dash', event: 'neon-start-perfect' },
    { day: 10, title: 'Weihnachtszeit genießen', description: 'Genieße die Weihnachtszeit. (Optional)', optional: true },
    { day: 11, title: 'Sky Royale', description: 'Spiele Sky Royale insgesamt fünf Minuten.', game: 'sky-royale', minutes: 5 },
    { day: 12, title: 'SkyCraft: Diamant-Spitzhacke', description: 'Stelle in SkyCraft eine Diamant-Spitzhacke her.', game: 'skycraft', event: 'diamond-pickaxe' },
    { day: 13, title: 'V-Games öffnen', description: 'Öffne V-Games und bleibe mindestens zehn Sekunden dort.', game: 'v-games', minutes: 0.17 },
    { day: 14, title: 'Mau Mau gewinnen', description: 'Gewinne eine Runde Mau Mau im Kartenspiel.', game: 'kartenspiele', event: 'mau-mau-win' },
    { day: 15, title: 'Werbung machen', description: 'Mache Werbung für die Website. (Optional)', optional: true },
    { day: 16, title: 'Car Horizon fahren', description: 'Spiele Car Horizon mindestens eine Minute.', game: 'car-horizon', minutes: 1 },
    { day: 17, title: 'Salami-Pizza', description: 'Backe in Pizza Simulator eine Salami-Pizza.', game: 'pizza', event: 'salami-pizza-baked' },
    { day: 18, title: 'Port-Solara', description: 'Spiele Port-Solara und bekomme 3. (Das Ziel für die 3 ist in der Aufgabenliste nicht genauer angegeben.)', game: 'port-solara' },
    { day: 19, title: '2048: über 1.000 Punkte', description: 'Erreiche in 2048 einen Punktestand über 1.000.', game: '2048', score: 1001 },
    { day: 20, title: 'Sky Swing', description: 'Spiele Sky Swing insgesamt fünf Minuten.', game: 'sky-swing', minutes: 5 },
    { day: 21, title: 'Encoder benutzen', description: 'Verschlüssele einen Text mit dem Encoder.', game: 'encoder', event: 'text-encrypted' },
    { day: 22, title: 'SkyCraft: 50 Sprünge', description: 'Springe in SkyCraft 50-mal.', game: 'skycraft', event: 'fifty-jumps' },
    { day: 23, title: 'WannIst öffnen', description: 'Öffne WannIst, um herauszufinden, wann Weihnachten ist.', game: 'wann-ist', minutes: 0.03 },
    { day: 24, title: 'Das große Weihnachtsfinale', description: 'Öffne alle Türchen 1 bis 23, um das Finale freizuschalten.' }
  ];
  window.SKY_CHALLENGES = tasks;

  const OPEN_KEY = 'skyKalenderOpenedDoors';
  const DONE_KEY = 'skyKalenderCompletedDoors';
  const PROGRESS_KEY = 'skyKalenderChallengeProgress';
  const pendingProgress = new Map();
  const readDays = (key) => {
    try { const data = JSON.parse(localStorage.getItem(key) || '[]'); return new Set(Array.isArray(data) ? data : []); }
    catch { return new Set(); }
  };
  const currentGame = (() => {
    const path = location.pathname.toLowerCase();
    const match = tasks.find(task => task.game && path.includes(task.game));
    return match ? match.game : '';
  })();
  let toast, toastName, toastTimer;
  function showPopup(title) {
    if (!toast) {
      const style = document.createElement('style');
      style.textContent = `#sky-achievement-toast{position:fixed;z-index:2147483000;top:24px;left:24px;display:flex;align-items:center;gap:14px;width:min(390px,calc(100vw - 32px));padding:15px 18px 15px 15px;color:#f5f6f8;background:#17191e;border:1px solid rgba(255,255,255,.12);border-radius:14px;box-shadow:0 16px 42px #0005;font:14px Inter,system-ui,sans-serif;opacity:0;transform:translateX(-120%);pointer-events:none}#sky-achievement-toast.visible{animation:sky-achievement-in .5s cubic-bezier(.2,.82,.22,1) forwards}#sky-achievement-toast .badge{display:grid;place-items:center;width:42px;height:42px;flex:none;border-radius:12px;background:#c9f06b;color:#17200b;font-size:23px}#sky-achievement-toast small{display:block;margin-bottom:4px;color:#9da3af;font-size:10px;font-weight:700;letter-spacing:.13em;text-transform:uppercase}#sky-achievement-toast strong{color:#fff}@keyframes sky-achievement-in{to{opacity:1;transform:translateX(0)}}@media(max-width:480px){#sky-achievement-toast{top:16px;left:16px}}`;
      document.head.appendChild(style);
      toast = document.createElement('aside');
      toast.id = 'sky-achievement-toast';
      toast.setAttribute('role', 'status');
      toast.innerHTML = '<span class="badge" aria-hidden="true">🏆</span><span><small>Challenge geschafft</small><strong></strong></span>';
      document.body.appendChild(toast);
      toastName = toast.querySelector('strong');
    }
    window.clearTimeout(toastTimer);
    toastName.textContent = title;
    toast.classList.remove('visible');
    void toast.offsetWidth;
    toast.classList.add('visible');
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 4200);
  }

  function complete(day) {
    const task = tasks.find(item => item.day === Number(day));
    if (!task || !readDays(OPEN_KEY).has(task.day) || task.day === 24) return false;
    const done = readDays(DONE_KEY);
    if (done.has(task.day)) return false;
    done.add(task.day);
    try { localStorage.setItem(DONE_KEY, JSON.stringify([...done].sort((a,b) => a-b))); } catch { return false; }
    showPopup(task.title);
    return true;
  }
  function addProgress(day, amount) {
    const task = tasks.find(item => item.day === Number(day));
    if (!task || !task.minutes || !readDays(OPEN_KEY).has(task.day) || readDays(DONE_KEY).has(task.day)) return false;
    const pending = (pendingProgress.get(task.day) || 0) + Math.max(0, Number(amount) || 0);
    pendingProgress.set(task.day, pending);
    if (pending < 1) return false;
    let progress = {};
    try { progress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}'); } catch {}
    pendingProgress.delete(task.day);
    progress[task.day] = (progress[task.day] || 0) + pending;
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch { return false; }
    if (progress[task.day] >= task.minutes * 60) return complete(task.day);
    return false;
  }
  window.SkyAchievement = { complete, addProgress, showPopup };
  window.showAchievement = showPopup;

  if (!currentGame) return;
  if (currentGame === 'snake' || currentGame === '2048') {
    const targetDay = currentGame === 'snake' ? 4 : 19;
    const selector = currentGame === 'snake' ? '#score-val' : '#score';
    const threshold = currentGame === 'snake' ? 2000 : 1001;
    const watchScore = () => {
      const el = document.querySelector(selector);
      const score = el ? Number((el.textContent || '').replace(/[^0-9.-]/g, '')) : 0;
      if (score >= threshold) complete(targetDay);
    };
    new MutationObserver(watchScore).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    window.setInterval(watchScore, 1200);
  }

  if (currentGame === 'v-games' || currentGame === 'wann-ist') {
    const targetDay = currentGame === 'v-games' ? 13 : 23;
    window.setTimeout(() => complete(targetDay), currentGame === 'v-games' ? 10000 : 1800);
  }

  if (currentGame === 'skycraft') {
    let lastGameplayInput = 0;
    ['pointerdown', 'pointermove', 'keydown', 'touchstart'].forEach(type => window.addEventListener(type, event => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      lastGameplayInput = Date.now();
    }, { passive: true }));
    let activePlaySeconds = 0;
    window.setInterval(() => {
      const canvas = document.querySelector('#root canvas');
      if (!canvas || document.hidden || !document.hasFocus() || Date.now() - lastGameplayInput > 10000) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100 || getComputedStyle(canvas).display === 'none') return;
      activePlaySeconds++;
      if (activePlaySeconds >= 60) complete(6);
    }, 1000);

    const originalAudioPlay = HTMLAudioElement.prototype.play;
    HTMLAudioElement.prototype.play = function (...args) {
      if (/\/sounds\/jump\.mp3(?:[?#]|$)/i.test(this.src) && readDays(OPEN_KEY).has(22)) {
        let progress = {};
        try { progress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}'); } catch {}
        progress.jumpCount = (progress.jumpCount || 0) + 1;
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch {}
        if (progress.jumpCount >= 50) complete(22);
      }
      return originalAudioPlay.apply(this, args);
    };

    const scanOwnedPickaxe = () => {
      if (!readDays(OPEN_KEY).has(12)) return;
      try {
        for (let index = 0; index < localStorage.length; index++) {
          const key = localStorage.key(index);
          if (!key || !key.startsWith('skycraft.world.')) continue;
          const value = localStorage.getItem(key);
          if (value && /item_diamond_pickaxe|diamond_pickaxe/i.test(value)) {
            complete(12);
            return;
          }
        }
      } catch {}
    };
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      const result = originalSetItem.call(this, key, value);
      if (this === localStorage && String(key).startsWith('skycraft.world.') && /item_diamond_pickaxe|diamond_pickaxe/i.test(String(value))) scanOwnedPickaxe();
      return result;
    };
    scanOwnedPickaxe();
  }
})();
