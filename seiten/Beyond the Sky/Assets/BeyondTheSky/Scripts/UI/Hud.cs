using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Gemeinsamer, ruhiger Anzeige-Stil (wie ein Head-up-Display bei Nacht):
    /// gedämpftes Weiß in drei Helligkeiten, Bernstein nur für Warnungen und Ziele,
    /// dünne Linien statt Balken, flache Knöpfe mit Haarlinie.
    /// </summary>
    public static class Hud
    {
        public static readonly Color Text = new Color(0.88f, 0.91f, 0.95f, 0.95f);
        public static readonly Color Dim = new Color(0.88f, 0.91f, 0.95f, 0.62f);
        public static readonly Color Faint = new Color(0.88f, 0.91f, 0.95f, 0.36f);
        public static readonly Color Accent = new Color(0.94f, 0.71f, 0.35f, 1f);
        public const string DimHex = "#e0e8f29e", FaintHex = "#e0e8f25c", AccentHex = "#f0b45a";

        private static GUIStyle _small, _body, _big, _center, _centerSmall, _title, _button, _field, _panel, _slider, _thumb;

        public static GUIStyle Small => _small ??= Make(13, TextAnchor.UpperLeft, Dim);
        public static GUIStyle Body => _body ??= Make(15, TextAnchor.UpperLeft, Text);
        public static GUIStyle Big => _big ??= Make(30, TextAnchor.UpperLeft, Text);
        public static GUIStyle Center => _center ??= Make(17, TextAnchor.MiddleCenter, Text);
        public static GUIStyle CenterSmall => _centerSmall ??= Make(13, TextAnchor.MiddleCenter, Dim);
        public static GUIStyle Title => _title ??= Make(46, TextAnchor.MiddleCenter, Text);

        private static GUIStyle Make(int size, TextAnchor anchor, Color color)
        {
            var s = new GUIStyle(GUI.skin.label) { fontSize = size, alignment = anchor, richText = true, wordWrap = false, clipping = TextClipping.Overflow };
            s.normal.textColor = color;
            return s;
        }

        /// <summary>Flache Fläche mit 1-Pixel-Haarlinie.</summary>
        private static Texture2D Tex(Color fill, Color border)
        {
            // HideAndDontSave: sonst räumt Unity die Textur beim Szenenwechsel weg (Knöpfe ohne Hintergrund)
            var t = new Texture2D(8, 8, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp, hideFlags = HideFlags.HideAndDontSave };
            for (int y = 0; y < 8; y++)
            for (int x = 0; x < 8; x++)
                t.SetPixel(x, y, x == 0 || y == 0 || x == 7 || y == 7 ? border : fill);
            t.Apply();
            return t;
        }

        public static GUIStyle Button
        {
            get
            {
                if (_button != null && _button.normal.background != null) return _button;
                _button = new GUIStyle(GUI.skin.button)
                {
                    fontSize = 16, richText = true, alignment = TextAnchor.MiddleCenter,
                    border = new RectOffset(1, 1, 1, 1), padding = new RectOffset(12, 12, 6, 6),
                };
                SetState(_button.normal, Tex(new Color(0.06f, 0.07f, 0.09f, 0.82f), new Color(1f, 1f, 1f, 0.1f)), Text);
                SetState(_button.hover, Tex(new Color(0.11f, 0.12f, 0.15f, 0.9f), new Color(1f, 1f, 1f, 0.2f)), Text);
                SetState(_button.active, Tex(new Color(0.15f, 0.16f, 0.19f, 0.95f), new Color(0.94f, 0.71f, 0.35f, 0.6f)), Text);
                SetState(_button.focused, _button.normal.background, Text);
                return _button;
            }
        }

        public static GUIStyle Field
        {
            get
            {
                if (_field != null && _field.normal.background != null) return _field;
                _field = new GUIStyle(GUI.skin.textField)
                {
                    fontSize = 18, alignment = TextAnchor.MiddleCenter, border = new RectOffset(1, 1, 1, 1), padding = new RectOffset(10, 10, 6, 6),
                };
                Texture2D t = Tex(new Color(0.03f, 0.035f, 0.05f, 0.9f), new Color(1f, 1f, 1f, 0.18f));
                SetState(_field.normal, t, Text);
                SetState(_field.hover, t, Text);
                SetState(_field.focused, Tex(new Color(0.03f, 0.035f, 0.05f, 0.9f), new Color(0.94f, 0.71f, 0.35f, 0.7f)), Text);
                return _field;
            }
        }

        public static GUIStyle Panel
        {
            get
            {
                if (_panel != null && _panel.normal.background != null) return _panel;
                _panel = new GUIStyle(GUI.skin.box) { border = new RectOffset(1, 1, 1, 1), padding = new RectOffset(16, 16, 12, 12) };
                SetState(_panel.normal, Tex(new Color(0.04f, 0.05f, 0.07f, 0.88f), new Color(1f, 1f, 1f, 0.08f)), Text);
                return _panel;
            }
        }

        private static void SetState(GUIStyleState s, Texture2D bg, Color text)
        {
            s.background = bg;
            s.textColor = text;
        }

        /// <summary>Schieberegler: dünne Linie mit rundem Griff.</summary>
        public static float Slider(Rect r, float value, float min, float max)
        {
            if (_slider == null || _slider.normal.background == null || _thumb.normal.background == null)
            {
                var track = new Texture2D(4, 12, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, hideFlags = HideFlags.HideAndDontSave };
                for (int y = 0; y < 12; y++)
                for (int x = 0; x < 4; x++)
                    track.SetPixel(x, y, y == 5 || y == 6 ? new Color(1f, 1f, 1f, 0.3f) : Color.clear);
                track.Apply();
                _slider = new GUIStyle(GUI.skin.horizontalSlider) { fixedHeight = 12, border = new RectOffset(1, 1, 0, 0), padding = new RectOffset(0, 0, 0, 0), margin = new RectOffset(0, 0, 0, 0) };
                _slider.normal.background = _slider.hover.background = _slider.active.background = _slider.focused.background = track;
                _thumb = new GUIStyle(GUI.skin.horizontalSliderThumb) { fixedWidth = 12, fixedHeight = 12, border = new RectOffset(0, 0, 0, 0), padding = new RectOffset(0, 0, 0, 0), margin = new RectOffset(0, 0, 0, 0), overflow = new RectOffset(0, 0, 0, 0) };
                _thumb.normal.background = _thumb.hover.background = _thumb.active.background = _thumb.focused.background = GameUI.Dot;
            }
            return GUI.HorizontalSlider(new Rect(r.x, r.y + (r.height - 12f) * 0.5f, r.width, 12f), value, min, max, _slider, _thumb);
        }

        /// <summary>Text mit leichtem Schatten, damit er auch über hellen Asteroiden lesbar bleibt.</summary>
        public static void Label(Rect r, string text, GUIStyle style)
        {
            Color c = GUI.color;
            GUI.color = new Color(0f, 0f, 0f, 0.6f * c.a);
            GUI.Label(new Rect(r.x + 1f, r.y + 1f, r.width, r.height), text, style);
            GUI.color = c;
            GUI.Label(r, text, style);
        }

        public static void Fill(Rect r, Color c)
        {
            Color old = GUI.color;
            GUI.color = c;
            GUI.DrawTexture(r, GameUI.White);
            GUI.color = old;
        }

        /// <summary>Wert als dünne Linie mit Beschriftung darüber (z. B. Schild, Hülle).</summary>
        public static void Meter(float x, float y, float w, float fraction, string label, string value, bool warn)
        {
            Label(new Rect(x, y, w, 18), label, Small);
            var right = new GUIStyle(Small) { alignment = TextAnchor.UpperRight };
            Label(new Rect(x, y, w, 18), value, right);
            Fill(new Rect(x, y + 20, w, 2), Faint * new Color(1f, 1f, 1f, 0.7f));
            Fill(new Rect(x, y + 20, w * Mathf.Clamp01(fraction), 2), warn ? Accent : Text);
        }

        /// <summary>Vier Eckwinkel um einen Punkt – Markierung für Ziele und Gegner.</summary>
        public static void Brackets(Vector2 c, float half, Color col, float arm = 7f)
        {
            for (int sx = -1; sx <= 1; sx += 2)
            for (int sy = -1; sy <= 1; sy += 2)
            {
                float x = c.x + sx * half, y = c.y + sy * half;
                Fill(new Rect(sx < 0 ? x : x - arm, y - 0.75f, arm, 1.5f), col);
                Fill(new Rect(x - 0.75f, sy < 0 ? y : y - arm, 1.5f, arm), col);
            }
        }
    }
}
