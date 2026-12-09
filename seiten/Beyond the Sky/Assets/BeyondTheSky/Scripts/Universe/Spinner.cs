using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>Langsame Eigendrehung für Asteroiden.</summary>
    public class Spinner : MonoBehaviour
    {
        public Vector3 axis = Vector3.up;
        public float degreesPerSecond = 5f;

        private void Update()
        {
            transform.Rotate(axis, degreesPerSecond * Time.deltaTime, Space.Self);
        }
    }
}
