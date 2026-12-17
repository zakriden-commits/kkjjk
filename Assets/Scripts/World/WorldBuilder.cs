using UnityEngine;

namespace Echoes
{
    /// <summary>Procedurally builds the whole island: terrain, props, interiors,
    /// collectables, guards. Everything runs at play time from primitives + shared materials.</summary>
    public static class WorldBuilder
    {
        static readonly Vector2[] PathPoints =
        {
            new Vector2(0f, 31f), new Vector2(3f, 24f), new Vector2(7f, 17f),
            new Vector2(10f, 11f), new Vector2(9f, 5f), new Vector2(4f, -1f),
            new Vector2(-2f, -7f), new Vector2(-4f, -15f), new Vector2(-2f, -24f),
            new Vector2(0f, -31f)
        };

        static readonly Vector2[] CrystalSpots =
        {
            new Vector2(18f, -8f), new Vector2(-16f, -14f), new Vector2(24f, 10f),
            new Vector2(-22f, 6f), new Vector2(6f, -24f)
        };

        public static void Build()
        {
            Random.InitState(20261217);
            var root = new GameObject("[World]").transform;

            BuildTerrain(root);
            BuildWater(root);
            BuildPath(root);
            BuildBoundary(root);
            BuildHouse(root);
            ScatterTrees(root);
            ScatterRocks(root);
            BuildCliffs(root);
            BuildLamps(root);
            BuildCrystals(root);
            BuildPortal(root);
            BuildShrine(root);
            BuildGuards();
        }

        // ---------------------------------------------------------------- terrain

        static void BuildTerrain(Transform root)
        {
            const int n = 145;
            float size = TerrainGen.HalfSize * 2f;
            float step = size / (n - 1);

            var verts = new Vector3[n * n];
            var uvs = new Vector2[n * n];
            var tris = new int[(n - 1) * (n - 1) * 6];

            for (int j = 0; j < n; j++)
            {
                for (int i = 0; i < n; i++)
                {
                    float x = -TerrainGen.HalfSize + i * step;
                    float z = -TerrainGen.HalfSize + j * step;
                    float y = TerrainGen.Sample(x, z);
                    int idx = j * n + i;
                    verts[idx] = new Vector3(x, y, z);
                    uvs[idx] = new Vector2(x / 9f, z / 9f);
                }
            }

            int t = 0;
            for (int j = 0; j < n - 1; j++)
            {
                for (int i = 0; i < n - 1; i++)
                {
                    int v00 = j * n + i;
                    int v10 = v00 + 1;
                    int v01 = v00 + n;
                    int v11 = v01 + 1;
                    tris[t++] = v00; tris[t++] = v01; tris[t++] = v10;
                    tris[t++] = v10; tris[t++] = v01; tris[t++] = v11;
                }
            }

            var mesh = new Mesh { name = "IslandTerrain" };
            mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
            mesh.vertices = verts;
            mesh.uv = uvs;
            mesh.triangles = tris;
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();

            var go = new GameObject("Terrain");
            go.transform.SetParent(root, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            Primitives.ApplyMaterial(go, MaterialLibrary.Get("M_Grass"));
            go.AddComponent<MeshCollider>().sharedMesh = mesh;
        }

        static void BuildWater(Transform root)
        {
            var go = Primitives.Part(PrimitiveType.Plane, "Water", root,
                new Vector3(0f, TerrainGen.WaterLevel, 0f), Vector3.zero,
                new Vector3(60f, 1f, 60f), MaterialLibrary.Get("M_Water"));
            // no collider: the seabed itself is walkable, walls keep the player inside
        }

        static void BuildPath(Transform root)
        {
            int segs = PathPoints.Length;
            var verts = new Vector3[segs * 2];
            var uvs = new Vector2[segs * 2];
            var tris = new int[(segs - 1) * 6];

            float accum = 0f;
            for (int i = 0; i < segs; i++)
            {
                Vector2 p = PathPoints[i];
                Vector2 dir;
                if (i == 0) dir = PathPoints[1] - PathPoints[0];
                else if (i == segs - 1) dir = PathPoints[segs - 1] - PathPoints[segs - 2];
                else dir = PathPoints[i + 1] - PathPoints[i - 1];
                dir.Normalize();
                Vector2 perp = new Vector2(-dir.y, dir.x);
                float half = 1.35f;

                float y = TerrainGen.Sample(p.x, p.y) + 0.07f;
                verts[i * 2]     = new Vector3(p.x - perp.x * half, y, p.y - perp.y * half);
                verts[i * 2 + 1] = new Vector3(p.x + perp.x * half, y, p.y + perp.y * half);
                uvs[i * 2]     = new Vector2(0f, accum / 3f);
                uvs[i * 2 + 1] = new Vector2(1f, accum / 3f);

                if (i > 0) accum += (PathPoints[i] - PathPoints[i - 1]).magnitude;
            }

            int t = 0;
            for (int i = 0; i < segs - 1; i++)
            {
                int a = i * 2, b = a + 1, c = a + 2, d = a + 3;
                tris[t++] = a; tris[t++] = c; tris[t++] = b;
                tris[t++] = b; tris[t++] = c; tris[t++] = d;
            }

            var mesh = new Mesh { name = "Path" };
            mesh.vertices = verts;
            mesh.uv = uvs;
            mesh.triangles = tris;
            mesh.RecalculateNormals();

            var go = new GameObject("CobblePath");
            go.transform.SetParent(root, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            Primitives.ApplyMaterial(go, MaterialLibrary.Get("M_Cobble"));
        }

        /// <summary>Invisible ring of walls so the player can't wander into the deep sea.</summary>
        static void BuildBoundary(Transform root)
        {
            const int count = 28;
            const float radius = 44f;
            float seg = 2f * Mathf.PI * radius / count * 1.15f;
            for (int i = 0; i < count; i++)
            {
                float ang = i * 360f / count;
                Vector3 dir = Quaternion.Euler(0f, ang, 0f) * Vector3.forward;
                var go = Primitives.Box("BoundaryWall", root,
                    dir * radius + Vector3.up * 2f, new Vector3(0f, ang, 0f),
                    new Vector3(seg, 30f, 2f), MaterialLibrary.Get("M_Rock"), true);
                Primitives.MakeInvisibleWall(go);
            }
        }

        // ---------------------------------------------------------------- house

        static void BuildHouse(Transform root)
        {
            var mat = MaterialLibrary.Get("M_Wall");
            var wood = MaterialLibrary.Get("M_Wood");
            var dark = MaterialLibrary.Get("M_Dark");

            float ox = 10f, oy = 2.2f, oz = 8f;
            var house = new GameObject("House").transform;
            house.SetParent(root, false);

            // floor
            Primitives.Box("Floor", house, new Vector3(ox, oy + 0.1f, oz),
                Vector3.zero, new Vector3(6.6f, 0.2f, 5.4f), wood);

            // walls (front has a doorway)
            float wallY = oy + 1.5f;
            Primitives.Box("WallBack", house, new Vector3(ox, wallY, oz - 2.6f),
                Vector3.zero, new Vector3(6.6f, 2.6f, 0.2f), mat);
            Primitives.Box("WallLeft", house, new Vector3(ox - 3.2f, wallY, oz),
                Vector3.zero, new Vector3(0.2f, 2.6f, 5.4f), mat);
            Primitives.Box("WallRight", house, new Vector3(ox + 3.2f, wallY, oz),
                Vector3.zero, new Vector3(0.2f, 2.6f, 5.4f), mat);
            Primitives.Box("WallFrontL", house, new Vector3(ox - 2.3f, wallY, oz + 2.6f),
                Vector3.zero, new Vector3(2.0f, 2.6f, 0.2f), mat);
            Primitives.Box("WallFrontR", house, new Vector3(ox + 2.3f, wallY, oz + 2.6f),
                Vector3.zero, new Vector3(2.0f, 2.6f, 0.2f), mat);
            Primitives.Box("DoorLintel", house, new Vector3(ox, oy + 2.45f, oz + 2.6f),
                Vector3.zero, new Vector3(2.6f, 0.7f, 0.2f), mat);

            // windows (dark insets)
            Primitives.Box("WindowL", house, new Vector3(ox - 2.3f, oy + 1.7f, oz + 2.72f),
                Vector3.zero, new Vector3(0.9f, 0.9f, 0.06f), dark, false);
            Primitives.Box("WindowR", house, new Vector3(ox + 2.3f, oy + 1.7f, oz + 2.72f),
                Vector3.zero, new Vector3(0.9f, 0.9f, 0.06f), dark, false);
            Primitives.Box("WindowSide", house, new Vector3(ox - 3.32f, oy + 1.7f, oz),
                Vector3.zero, new Vector3(0.06f, 0.9f, 1.1f), dark, false);

            // gable roof
            Primitives.Box("RoofL", house, new Vector3(ox - 1.75f, oy + 3.45f, oz),
                new Vector3(0f, 0f, 21f), new Vector3(3.9f, 0.16f, 6.0f), wood);
            Primitives.Box("RoofR", house, new Vector3(ox + 1.75f, oy + 3.45f, oz),
                new Vector3(0f, 0f, -21f), new Vector3(3.9f, 0.16f, 6.0f), wood);
            Primitives.Box("GableFill", house, new Vector3(ox, oy + 3.05f, oz - 2.55f),
                Vector3.zero, new Vector3(6.5f, 1.0f, 0.15f), mat);
            Primitives.Box("GableFillFront", house, new Vector3(ox, oy + 3.05f, oz + 2.55f),
                Vector3.zero, new Vector3(6.5f, 1.0f, 0.15f), mat);

            // chimney
            Primitives.Box("Chimney", house, new Vector3(ox + 1.6f, oy + 4.4f, oz - 1.2f),
                Vector3.zero, new Vector3(0.55f, 1.7f, 0.55f), mat);

            // table + note
            float tableX = ox - 0.9f, tableZ = oz - 1.2f;
            Primitives.Box("TableTop", house, new Vector3(tableX, oy + 0.95f, tableZ),
                Vector3.zero, new Vector3(1.7f, 0.08f, 0.95f), wood);
            for (int i = 0; i < 4; i++)
            {
                float lx = tableX + (i % 2 == 0 ? -0.72f : 0.72f);
                float lz = tableZ + (i < 2 ? -0.36f : 0.36f);
                Primitives.Box("TableLeg" + i, house, new Vector3(lx, oy + 0.55f, lz),
                    Vector3.zero, new Vector3(0.1f, 0.75f, 0.1f), wood);
            }
            var note = Primitives.Box("Note", house, new Vector3(tableX + 0.15f, oy + 1.01f, tableZ),
                new Vector3(0f, 14f, 0f), new Vector3(0.34f, 0.02f, 0.24f),
                MaterialLibrary.Get("M_Paper"), false);
            note.AddComponent<NoteInteractable>();

            // bench
            Primitives.Box("Bench", house, new Vector3(ox + 1.2f, oy + 0.55f, oz - 1.9f),
                Vector3.zero, new Vector3(2.0f, 0.1f, 0.45f), wood);
            Primitives.Box("BenchLegA", house, new Vector3(ox + 0.4f, oy + 0.35f, oz - 1.9f),
                Vector3.zero, new Vector3(0.12f, 0.4f, 0.4f), wood);
            Primitives.Box("BenchLegB", house, new Vector3(ox + 2.0f, oy + 0.35f, oz - 1.9f),
                Vector3.zero, new Vector3(0.12f, 0.4f, 0.4f), wood);

            // interior lantern
            Primitives.Box("Lantern", house, new Vector3(ox, oy + 2.35f, oz + 0.6f),
                Vector3.zero, new Vector3(0.22f, 0.28f, 0.22f), MaterialLibrary.Get("M_LampGlow"), false);
            var lampGo = new GameObject("HouseLight");
            lampGo.transform.SetParent(house, false);
            lampGo.transform.position = new Vector3(ox, oy + 2.2f, oz + 0.6f);
            var lamp = lampGo.AddComponent<Light>();
            lamp.type = LightType.Point;
            lamp.range = 14f;
            lamp.intensity = 720f;
            lamp.color = new Color(1f, 0.74f, 0.44f);
            lamp.shadows = LightShadows.None;
            lampGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>();
        }

        // ---------------------------------------------------------------- scatter

        static bool SpotAllowed(float x, float z, float minPath, float minHouse, float minSpawn)
        {
            if (Vector2.Distance(new Vector2(x, z), new Vector2(10f, 8f)) < minHouse) return false;
            if (Vector2.Distance(new Vector2(x, z), new Vector2(0f, 30f)) < minSpawn) return false;
            if (TerrainGen.DistanceToPolyline(x, z, PathPoints) < minPath) return false;
            return true;
        }

        static void ScatterTrees(Transform root)
        {
            var bark = MaterialLibrary.Get("M_Bark");
            var leaf = MaterialLibrary.Get("M_Foliage");
            int placed = 0, attempts = 0;

            while (placed < 44 && attempts < 600)
            {
                attempts++;
                float x = Random.Range(-45f, 45f);
                float z = Random.Range(-45f, 45f);
                float r = Mathf.Sqrt(x * x + z * z);
                if (r > 43f) continue;
                if (!SpotAllowed(x, z, 3.4f, 8.5f, 7f)) continue;
                float h = TerrainGen.Sample(x, z);
                if (h < 0.55f) continue;

                placed++;
                var tree = new GameObject("Tree_" + placed).transform;
                tree.SetParent(root, false);
                tree.position = new Vector3(x, h, z);
                tree.rotation = Quaternion.Euler(0f, Random.Range(0f, 360f), 0f);

                float trunkH = Random.Range(2.6f, 4.2f);
                float trunkR = Random.Range(0.16f, 0.26f);
                Primitives.Part(PrimitiveType.Cylinder, "Trunk", tree,
                    new Vector3(0f, trunkH * 0.5f, 0f), Vector3.zero,
                    new Vector3(trunkR * 2f, trunkH * 0.5f, trunkR * 2f), bark, true);

                float crownY = trunkH + 0.4f;
                float s1 = Random.Range(1.9f, 2.6f);
                Primitives.Part(PrimitiveType.Sphere, "Crown1", tree,
                    new Vector3(0f, crownY, 0f), Vector3.zero,
                    new Vector3(s1, s1 * 0.9f, s1), leaf);
                Primitives.Part(PrimitiveType.Sphere, "Crown2", tree,
                    new Vector3(Random.Range(-0.7f, 0.7f), crownY + s1 * 0.45f, Random.Range(-0.7f, 0.7f)),
                    Vector3.zero, new Vector3(s1 * 0.75f, s1 * 0.7f, s1 * 0.75f), leaf);
                Primitives.Part(PrimitiveType.Sphere, "Crown3", tree,
                    new Vector3(Random.Range(-0.5f, 0.5f), crownY - s1 * 0.4f, Random.Range(-0.5f, 0.5f)),
                    Vector3.zero, new Vector3(s1 * 0.7f, s1 * 0.6f, s1 * 0.7f), leaf);
            }
        }

        static void ScatterRocks(Transform root)
        {
            var rock = MaterialLibrary.Get("M_Rock");
            for (int i = 0; i < 30; i++)
            {
                float x = Random.Range(-44f, 44f);
                float z = Random.Range(-44f, 44f);
                if (Mathf.Sqrt(x * x + z * z) > 43f) { i--; continue; }
                if (!SpotAllowed(x, z, 2.4f, 7.5f, 6f)) { i--; continue; }
                float h = TerrainGen.Sample(x, z);
                if (h < 0.35f) { i--; continue; }

                float s = Random.Range(0.5f, 2.4f);
                var go = Primitives.Part(PrimitiveType.Sphere, "Rock_" + i, root,
                    new Vector3(x, h + s * 0.12f, z),
                    new Vector3(Random.Range(-12f, 12f), Random.Range(0f, 360f), Random.Range(-12f, 12f)),
                    new Vector3(s, s * Random.Range(0.55f, 0.8f), s * Random.Range(0.8f, 1.2f)),
                    rock, true);
                go.transform.SetParent(GetOrCreate(root, "Rocks"), true);
            }
        }

        static Transform GetOrCreate(Transform root, string name)
        {
            var t = root.Find(name);
            if (t != null) return t;
            var go = new GameObject(name);
            go.transform.SetParent(root, false);
            return go.transform;
        }

        static void BuildCliffs(Transform root)
        {
            var rock = MaterialLibrary.Get("M_Rock");
            var parent = GetOrCreate(root, "Cliffs");
            for (int i = 0; i < 18; i++)
            {
                float ang = i * 20f + Random.Range(-6f, 6f);
                float rad = Random.Range(38f, 44f);
                Vector3 dir = Quaternion.Euler(0f, ang, 0f) * Vector3.forward;
                float x = dir.x * rad, z = dir.z * rad;
                float h = TerrainGen.Sample(x, z);
                float s = Random.Range(3.5f, 6.5f);
                Primitives.Part(PrimitiveType.Sphere, "Cliff_" + i, parent,
                    new Vector3(x, h + s * 0.1f, z),
                    new Vector3(Random.Range(-15f, 15f), Random.Range(0f, 360f), Random.Range(-15f, 15f)),
                    new Vector3(s, s * Random.Range(0.7f, 1.1f), s),
                    rock, true);
            }
        }

        static void BuildLamps(Transform root)
        {
            var positions = new[]
            {
                new Vector2(3.4f, 23.5f),
                new Vector2(9.4f, 11.5f),
                new Vector2(-3.6f, -14.5f),
                new Vector2(0.6f, -27.5f)
            };
            var post = MaterialLibrary.Get("M_Bark");
            var glow = MaterialLibrary.Get("M_LampGlow");

            for (int i = 0; i < positions.Length; i++)
            {
                Vector2 p = positions[i];
                float h = TerrainGen.Sample(p.x, p.y);
                var lamp = new GameObject("Lamp_" + i).transform;
                lamp.SetParent(root, false);
                lamp.position = new Vector3(p.x, h, p.y);

                Primitives.Part(PrimitiveType.Cylinder, "Post", lamp,
                    new Vector3(0f, 1.25f, 0f), Vector3.zero,
                    new Vector3(0.16f, 1.25f, 0.16f), post, true);
                Primitives.Part(PrimitiveType.Cube, "Head", lamp,
                    new Vector3(0f, 2.6f, 0f), Vector3.zero,
                    new Vector3(0.30f, 0.34f, 0.30f), glow);

                var lightGo = new GameObject("Light");
                lightGo.transform.SetParent(lamp, false);
                lightGo.transform.position = new Vector3(p.x, h + 2.6f, p.y);
                var light = lightGo.AddComponent<Light>();
                light.type = LightType.Point;
                light.range = 15f;
                light.intensity = 700f;
                light.color = new Color(1f, 0.74f, 0.44f);
                light.shadows = LightShadows.None;
                lightGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>();
            }
        }

        // ---------------------------------------------------------------- objectives

        static void BuildCrystals(Transform root)
        {
            var parent = GetOrCreate(root, "Crystals");
            for (int i = 0; i < CrystalSpots.Length; i++)
            {
                Vector2 p = CrystalSpots[i];
                float h = TerrainGen.Sample(p.x, p.y);
                var c = Crystal.Create(new Vector3(p.x, h, p.y), 0.55f);
                c.transform.SetParent(parent, true);
            }
        }

        static void BuildPortal(Transform root)
        {
            var stone = MaterialLibrary.Get("M_Wall");
            float ox = 0f, oy = 1.4f, oz = -34f;
            var portal = new GameObject("Portal").transform;
            portal.SetParent(root, false);

            Primitives.Box("PillarL", portal, new Vector3(ox - 1.9f, oy + 1.9f, oz),
                Vector3.zero, new Vector3(0.75f, 3.8f, 0.75f), stone);
            Primitives.Box("PillarR", portal, new Vector3(ox + 1.9f, oy + 1.9f, oz),
                Vector3.zero, new Vector3(0.75f, 3.8f, 0.75f), stone);
            Primitives.Box("Lintel", portal, new Vector3(ox, oy + 4.05f, oz),
                Vector3.zero, new Vector3(5.1f, 0.75f, 0.85f), stone);

            var gate = Primitives.Box("Gate", portal, new Vector3(ox, oy + 1.95f, oz),
                Vector3.zero, new Vector3(3.0f, 3.5f, 0.12f),
                MaterialLibrary.Get("M_Portal"), false);
            gate.AddComponent<PortalInteractable>();

            var lightGo = new GameObject("PortalLight");
            lightGo.transform.SetParent(portal, false);
            lightGo.transform.position = new Vector3(ox, oy + 2.4f, oz + 1.2f);
            var light = lightGo.AddComponent<Light>();
            light.type = LightType.Point;
            light.range = 17f;
            light.intensity = 950f;
            light.color = new Color(0.62f, 0.32f, 1f);
            light.shadows = LightShadows.None;
            lightGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>();
        }

        static void BuildShrine(Transform root)
        {
            float x = -14f, z = 16f;
            float h = TerrainGen.Sample(x, z);
            var shrine = new GameObject("Shrine").transform;
            shrine.SetParent(root, false);
            shrine.position = new Vector3(x, h, z);

            Primitives.Part(PrimitiveType.Cylinder, "Base", shrine,
                new Vector3(0f, 0.4f, 0f), Vector3.zero,
                new Vector3(1.3f, 0.4f, 1.3f), MaterialLibrary.Get("M_Rock"), true);
            Primitives.Part(PrimitiveType.Cylinder, "Column", shrine,
                new Vector3(0f, 1.0f, 0f), Vector3.zero,
                new Vector3(0.7f, 0.35f, 0.7f), MaterialLibrary.Get("M_StoneBody"), true);
            var orb = Primitives.Part(PrimitiveType.Sphere, "Orb", shrine,
                new Vector3(0f, 1.75f, 0f), Vector3.zero,
                new Vector3(0.55f, 0.55f, 0.55f), MaterialLibrary.Get("M_Shrine"));
            orb.AddComponent<ShrineInteractable>();

            var lightGo = new GameObject("ShrineLight");
            lightGo.transform.SetParent(shrine, false);
            lightGo.transform.position = new Vector3(x, h + 1.9f, z);
            var light = lightGo.AddComponent<Light>();
            light.type = LightType.Point;
            light.range = 10f;
            light.intensity = 380f;
            light.color = new Color(0.4f, 1f, 0.65f);
            light.shadows = LightShadows.None;
            lightGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>();
        }

        static void BuildGuards()
        {
            CreateGuard("Guard_East", new Vector2(18f, -8f));
            CreateGuard("Guard_West", new Vector2(-16f, -14f));
            CreateGuard("Guard_South", new Vector2(6f, -24f));
        }

        static void CreateGuard(string name, Vector2 centre)
        {
            const float r = 4.5f;
            var wps = new Vector3[4];
            for (int i = 0; i < 4; i++)
            {
                float ang = i * 90f;
                Vector3 d = Quaternion.Euler(0f, ang, 0f) * Vector3.forward;
                float x = centre.x + d.x * r;
                float z = centre.y + d.z * r;
                wps[i] = new Vector3(x, TerrainGen.Sample(x, z), z);
            }
            float sx = centre.x + 1.5f, sz = centre.y + 1.5f;
            GuardGolem.Create(name, new Vector3(sx, TerrainGen.Sample(sx, sz) + 0.2f, sz), wps);
        }
    }
}
