# D3D12 build dependencies (for the Windows template)

Fetched by CI (.github/workflows/fetch-d3d12-deps.yml) because the sandbox
cannot reach GitHub release / nuget CDNs.

- `mesa-x86_64-gcc.zip` — godot-nir-static 25.3.1-3 (Mesa NIR, lgpl/mit per upstream)
- `agility.nupkg` — Microsoft.Direct3D.D3D12 1.618.5 (Agility SDK runtime, MIT)

Install locally:
```bash
mkdir -p /tmp/godot472/bin/build_deps
cd /tmp/godot472/bin/build_deps
unzip -oq /home/user/kkjjk/d3d12-deps/mesa-x86_64-gcc.zip -d mesa-x86_64-gcc
tar -xzf ... # agility: extract into agility_sdk/ (see install_d3d12_sdk_windows.py)
```
