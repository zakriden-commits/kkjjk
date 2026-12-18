using System.Collections.Generic;
using UnityEngine;

namespace Echoes
{
    /// <summary>Procedurally generated sound effects (no audio files needed).</summary>
    public static class RuntimeAudio
    {
        static Dictionary<string, AudioClip> clips;
        static AudioSource source;

        static void Ensure()
        {
            if (source != null) return;
            var go = new GameObject("[RuntimeAudio]");
            Object.DontDestroyOnLoad(go);
            source = go.AddComponent<AudioSource>();
            source.playOnAwake = false;
            source.spatialBlend = 0f;

            clips = new Dictionary<string, AudioClip>();
            clips["step"]   = MakeNoise("step", 0.07f, 900f, 0.35f, 2200f);
            clips["swing"]  = MakeSweep("swing", 0.18f, 700f, 240f, 0.35f, 40);
            clips["pickup"] = MakeSweep("pickup", 0.30f, 660f, 1320f, 0.5f, 220, tail: 0.12f);
            clips["hurt"]   = MakeSweep("hurt", 0.22f, 220f, 70f, 0.5f, 30);
            clips["hit"]    = MakeNoise("hit", 0.14f, 500f, 0.55f, 900f);
            clips["portal"] = MakeSweep("portal", 0.7f, 300f, 980f, 0.4f, 60, tail: 0.3f);
            clips["heal"]   = MakeSweep("heal", 0.45f, 520f, 880f, 0.35f, 160, tail: 0.25f);
            clips["lose"]   = MakeSweep("lose", 0.8f, 400f, 90f, 0.45f, 26);
            clips["win"]    = MakeNotes("win", new[] { 523f, 659f, 784f, 1047f }, 0.18f, 0.4f);
        }

        static AudioClip MakeSweep(string name, float dur, float f0, float f1, float vol, int steps, float tail = 0f)
        {
            int rate = 44100;
            int total = Mathf.CeilToInt((dur + tail) * rate);
            var data = new float[total];
            float phase = 0f;
            for (int i = 0; i < total; i++)
            {
                float t = i / (float)rate;
                float k = Mathf.Clamp01(t / dur);
                float f = Mathf.Lerp(f0, f1, k * k * (3f - 2f * k));
                phase += 2f * Mathf.PI * f / rate;
                float env = Mathf.Exp(-3.5f * t / (dur + tail)) * vol;
                data[i] = Mathf.Sin(phase) * env;
            }
            var clip = AudioClip.Create(name, total, 1, rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static AudioClip MakeNotes(string name, float[] freqs, float noteDur, float vol)
        {
            int rate = 44100;
            int total = Mathf.CeilToInt(freqs.Length * noteDur * rate);
            var data = new float[total];
            for (int n = 0; n < freqs.Length; n++)
            {
                int start = Mathf.CeilToInt(n * noteDur * rate);
                int len = Mathf.CeilToInt(noteDur * rate);
                float phase = 0f;
                for (int i = 0; i < len && start + i < total; i++)
                {
                    float t = i / (float)rate;
                    phase += 2f * Mathf.PI * freqs[n] / rate;
                    float env = Mathf.Min(t * 60f, 1f) * Mathf.Exp(-2.2f * t) * vol;
                    data[start + i] += Mathf.Sin(phase) * env;
                }
            }
            for (int i = 0; i < total; i++) data[i] = Mathf.Clamp(data[i], -1f, 1f);
            var clip = AudioClip.Create(name, total, 1, rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static AudioClip MakeNoise(string name, float dur, float lowpass, float vol, float jitter)
        {
            int rate = 44100;
            int total = Mathf.CeilToInt(dur * rate);
            var data = new float[total];
            var rnd = new System.Random(name.GetHashCode());
            float prev = 0f;
            float cutoff = Mathf.Exp(-2f * Mathf.PI * lowpass / rate);
            for (int i = 0; i < total; i++)
            {
                float white = (float)(rnd.NextDouble() * 2.0 - 1.0);
                prev = white * (1f - cutoff) + prev * cutoff;
                float t = i / (float)rate;
                float env = Mathf.Exp(-6f * t / dur) * vol;
                float wobble = 1f + 0.15f * Mathf.Sin(2f * Mathf.PI * jitter * t);
                data[i] = Mathf.Clamp(prev * env * wobble, -1f, 1f);
            }
            var clip = AudioClip.Create(name, total, 1, rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        public static void Play(string name, float volume = 1f)
        {
            Ensure();
            AudioClip clip;
            if (clips.TryGetValue(name, out clip) && clip != null)
                source.PlayOneShot(clip, volume);
        }
    }
}
