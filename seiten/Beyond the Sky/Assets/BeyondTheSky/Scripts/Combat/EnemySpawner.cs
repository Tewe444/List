using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Schickt ab und zu eine Angriffswelle Piraten-Drohnen (mit Warnung). F9 löst sofort eine aus.
    /// Drohnen, die zu weit zurückbleiben (z. B. beim Reiseflug), verschwinden.
    /// </summary>
    public class EnemySpawner : MonoBehaviour
    {
        public GameObject raiderTemplate;
        public float minInterval = 200f, maxInterval = 420f;
        public float spawnDistance = 3200f, despawnDistance = 15000f;

        public float NextWaveIn => Mathf.Max(0f, _next - _clock);
        public int WavesSpawned { get; private set; }
        private float _clock, _next = 150f;
        private SeededRandom _rng;
        private bool _hasRng;

        private void Start()
        {
            _rng = new SeededRandom(UniverseConfig.Seed ^ 0xE7E3UL);
            _hasRng = true;
            _next = _rng.Range(120f, 240f);
        }

        private void Update()
        {
            PlayerFleet fleet = PlayerFleet.Instance;
            if (fleet == null || fleet.Active == null) return;
            ShipController player = fleet.Active;
            Keyboard kb = Keyboard.current;
            if (kb != null && !GameUI.Blocking && kb.f9Key.wasPressedThisFrame) SpawnWave(player, 3);

            for (int i = EnemyAI.Active.Count - 1; i >= 0; i--)
            {
                EnemyAI e = EnemyAI.Active[i];
                if (e != null && Vector3.Distance(e.transform.position, player.transform.position) > despawnDistance) Destroy(e.gameObject);
            }

            // Keine neuen Angriffe im Reiseflug oder während schon gekämpft wird
            if (player.Cruise != ShipController.CruiseState.Off || EnemyAI.Active.Count > 0) return;
            _clock += Time.deltaTime;
            if (_clock >= _next)
            {
                SpawnWave(player, WaveSize());
                _next = _clock + _rng.Range(minInterval, maxInterval);
            }
        }

        /// <summary>Meist eine einzelne Drohne, manchmal ein paar, selten ein großer Schwarm.</summary>
        private int WaveSize()
        {
            float r = _rng.Value;
            if (r < 0.45f) return 1;
            if (r < 0.70f) return 2;
            if (r < 0.85f) return 3;
            if (r < 0.95f) return 4 + (int)(_rng.Value * 2f);  // 4–5
            return 6 + (int)(_rng.Value * 3f);                 // 6–8
        }

        public void SpawnWave(ShipController player, int count)
        {
            if (raiderTemplate == null || player == null) return;
            if (!_hasRng) { _rng = new SeededRandom(UniverseConfig.Seed ^ 0xE7E3UL); _hasRng = true; }
            GameAudio.Play2D(Sfx.Alarm, 0.6f, 1.15f);
            Vector3 center = player.transform.position;
            // Aus einer Richtung, eher von vorne-seitlich
            Vector3 from = (player.transform.forward * 0.6f + _rng.OnUnitSphere()).normalized;
            for (int i = 0; i < count; i++)
            {
                Vector3 pos = center + from * spawnDistance + _rng.OnUnitSphere() * (250f + count * 40f);
                for (int tries = 0; tries < 8 && Physics.CheckSphere(pos, 40f, 1); tries++) pos += _rng.OnUnitSphere() * 150f;
                GameObject go = Instantiate(raiderTemplate, pos, Quaternion.LookRotation(center - pos));
                go.name = "Piraten-Drohne";
                go.SetActive(true);
                var ship = go.GetComponent<ShipController>();
                ship.ResetMotion();
                ship.SetVelocity(go.transform.forward * 150f);
                go.GetComponent<EnemyAI>().target = player;
            }
            WavesSpawned++;
            player.ShowMessage(count == 1 ? "Feindkontakt · eine Piraten-Drohne im Anflug" : count >= 6 ? $"Achtung · Schwarm aus {count} Piraten-Drohnen" : $"Feindkontakt · {count} Piraten-Drohnen im Anflug");
        }
    }
}
