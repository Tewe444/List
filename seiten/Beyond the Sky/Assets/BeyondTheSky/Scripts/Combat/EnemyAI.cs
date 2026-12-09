using System.Collections.Generic;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Piraten-Drohne: fliegt an, nimmt das Spielerschiff mit Vorhalt ins Visier, feuert in Salven,
    /// dreht bei zu wenig Abstand ab und setzt neu an. Steuert über denselben ShipController wie der Spieler.
    /// </summary>
    [DefaultExecutionOrder(-150)]
    public class EnemyAI : MonoBehaviour
    {
        public static readonly List<EnemyAI> Active = new List<EnemyAI>();

        public enum State { Approach, Attack, Break }

        public ShipController ship;
        public ShipWeapons weapons;
        public ShipHealth health;
        public ShipController target;
        public float engageRange = 1500f, breakRange = 260f;
        [Tooltip("Ungenauigkeit beim Zielen (Grad).")]
        public float aimError = 0.5f;

        public State Mode { get; private set; }
        private float _stateTime, _clock, _burst;
        private Vector3 _breakDir;
        private SeededRandom _rng;
        private bool _hasRng;
        private static ulong _counter;

        private void InitRng()
        {
            _rng = new SeededRandom(++_counter * 2654435761UL ^ 0xA11UL);
            _hasRng = true;
        }

        private void OnEnable()
        {
            Active.Add(this);
            InitRng();
        }

        private void OnDisable() => Active.Remove(this);

        private void Update()
        {
            if (target == null && PlayerFleet.Instance != null) target = PlayerFleet.Instance.Active;
            Step(Time.deltaTime);
        }

        public void Step(float dt)
        {
            if (ship == null || health == null || health.Dead || target == null) return;
            if (!_hasRng) InitRng();
            _clock += dt;
            _stateTime += dt;
            Vector3 pos = ship.transform.position;
            Vector3 to = target.transform.position - pos;
            float dist = to.magnitude;
            // Vorhalt: wohin bewegt sich das Ziel, bis der Schuss ankommt?
            float flight = dist / 1500f;
            Vector3 lead = target.transform.position + (target.Velocity - ship.Velocity) * flight;
            bool fire = false;
            ship.boostInput = false;
            ship.holdSpeed = true;

            switch (Mode)
            {
                case State.Approach:
                    Steer(lead - pos);
                    ship.throttle = 1f;
                    ship.boostInput = dist > 2500f;
                    if (dist < engageRange) Set(State.Attack);
                    break;
                case State.Attack:
                    float angle = Steer(lead - pos);
                    ship.throttle = dist < 600f ? 0.25f : 0.75f;
                    // Salven: 1,4 s feuern, 1,2 s Pause
                    _burst = (_burst + dt) % 2.6f;
                    fire = angle < 8f && dist < 1300f && _burst < 1.4f;
                    if (dist < breakRange || _stateTime > 8f)
                    {
                        Vector3 side = Vector3.Cross(to.normalized, _rng.OnUnitSphere()).normalized;
                        _breakDir = (side * 1.6f - to.normalized * 0.4f).normalized;
                        Set(State.Break);
                    }
                    if (dist > engageRange * 1.6f) Set(State.Approach);
                    break;
                case State.Break:
                    Steer(_breakDir);
                    ship.throttle = 1f;
                    ship.boostInput = true;
                    if (_stateTime > 3f && dist > 700f) Set(dist > engageRange ? State.Approach : State.Attack);
                    break;
            }
            if (weapons != null)
            {
                // Waffen schwenken leicht zum Vorhaltepunkt, mit Streuung je nach Entfernung
                weapons.useAimOverride = true;
                weapons.aimOverride = lead + _rng.InsideUnitSphere() * dist * Mathf.Tan(aimError * Mathf.Deg2Rad) * 0.5f;
                weapons.Tick(dt, fire, false);
            }
        }

        private void Set(State s)
        {
            Mode = s;
            _stateTime = 0f;
        }

        /// <summary>Dreht zur Richtung (wie der Autopilot) und gibt den Restwinkel zurück.</summary>
        private float Steer(Vector3 desired)
        {
            if (desired.sqrMagnitude < 1e-4f) return 180f;
            // etwas Zittern beim Zielen, damit nicht jeder Schuss sitzt
            Vector3 dir = Quaternion.Euler(Mathf.Sin(_clock * 1.7f) * aimError, Mathf.Cos(_clock * 1.3f) * aimError, 0f) * desired.normalized;
            Vector3 local = Quaternion.Inverse(ship.transform.rotation) * dir;
            Vector3 turn = new Vector3(-local.y, local.x, 0f);
            if (local.z < 0f) turn = new Vector3(turn.x, Mathf.Sign(local.x == 0f ? 1f : local.x), 0f);
            Vector3 upLocal = Quaternion.Inverse(ship.transform.rotation) * Vector3.up;
            turn.z = Mathf.Clamp(-upLocal.x * 0.6f, -0.5f, 0.5f);
            ship.turnInput = Vector3.ClampMagnitude(turn * 3f, 1f);
            ship.moveInput = Vector3.zero;
            return Vector3.Angle(ship.transform.forward, desired);
        }
    }
}
