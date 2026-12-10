# Building the Godot Windows x64 template in this sandbox

Everything here is reproducible: the patches in `tools/ci/patches/` plus the
assets in `d3d12-deps/` are all that is needed on top of a pristine
Godot 4.7.2-stable source tree.

## Why a custom build at all

The sandbox has no MSVC, no GPU, and cannot download prebuilt export templates
(GitHub release CDN is unreachable). So the engine is cross-compiled with
zig's bundled clang/lld for `x86_64-windows-gnu`.

## Toolchain layout

```
/tmp/pyenv/bin/python -m ziglang …     # zig 0.17.1 (clang 22.1.8, lld 22.1.8)
/tmp/mingw/bin/                        # 20 wrapper scripts:
    gcc, g++ , clang, clang++, c++     -> ziglang cc/c++ -target x86_64-windows-gnu
    ar, ranlib, llvm-ar, llvm-ranlib   -> ziglang ar/ranlib
    windres                            -> tools/ci/windres_shim.py
/tmp/zigcache/{g,l}                    # mandatory zig caches
```

The `g++` wrapper additionally injects libc++ include paths and defines, because
zig 0.17 keeps libc++ out of the default search path:

```
-L…/ziglang/lib/libcxx/include
-D_LIBCPP_HARDENING_MODE_DEFAULT=_LIBCPP_HARDENING_MODE_NONE
-D_LIBCPP_ASSERTION_SEMANTIC_DEFAULT=_LIBCPP_ASSERTION_SEMANTIC_IGNORE
```

Create the wrappers with:

```bash
mkdir -p /tmp/mingw/bin /tmp/zigcache/{g,l}
# see tools/ci/make_wrappers.sh
```

## Dependencies (`bin/build_deps`)

D3D12 support needs Mesa's NIR → DXIL translator:

| Directory | Source | Note |
|---|---|---|
| `mesa/` | `godot-nir-static-25.3.1-3-x86_64-gcc-release.zip` | symlink to `mesa-x86_64-gcc` |
| `mesa-x86_64-gcc/` | same | **the one actually used** (mingw ABI, matches this build) |
| `mesa-x86_64-msvc/` | `…-x86_64-msvc-…zip` | unused: its objects carry `/DEFAULTLIB:LIBCMT` directives |
| `agility_sdk/` | `Microsoft.Direct3D.D3D12` 1.618.5 nupkg | provides `D3D12Core.dll` you ship next to the .exe |
| `pix/` | `WinPixEventRuntime` 1.0.240308001 nupkg | optional profiling runtime |

`install_d3d12_sdk_windows.py` refuses to run because it wants `gendef`/`dlltool`;
the directories above were populated by hand instead. `drivers/d3d12/SCsub` looks
for `VERSION.info` inside the archive, which the MSVC zip keeps one level up, hence
the small patch in `drivers_d3d12_SCsub.patch`.

## Patches (`tools/ci/patches/`)

| Patch | Why |
|---|---|
| `platform_windows_detect.py.patch` | drop the non-existent `mincore` import library (dead entry, no code references it); document the NIR archive choice |
| `SConstruct.patch` | link `GODOT_EMUTLS_OBJ` (see below) |
| `drivers_d3d12_SCsub.patch` | find `VERSION.info` for the extracted MSVC archive |
| `thirdparty_glslang_SPIRV_doc.cpp.patch` | `#pragma clang optimize off` for that one translation unit: optimising it needs ≈3.7 GB RSS and gets OOM-killed on this 4 GB machine |

Apply with:

```bash
cd /tmp/godot472
for p in /home/user/kkjjk/tools/ci/patches/*.patch; do patch -p1 < "$p"; done
```

## The emutls runtime

`libNIR.windows.x86_64.a` (GCC flavour) references `__emutls_get_address`
because MinGW-GCC lowers `__thread` to emulated TLS. Neither lld-link nor zig
ships a runtime for it. `tools/ci/stubs/emutls_runtime.c` implements the ABI on
top of `TlsAlloc`/`HeapAlloc`; compile it and pass the object to SCons:

```bash
PATH=/tmp/mingw/bin:/tmp/pyenv/bin:$PATH \
  x86_64-w64-mingw32-gcc -c -O2 tools/ci/stubs/emutls_runtime.c -o /tmp/emutls_runtime.o
```

## Build command

```bash
cd /tmp/godot472
PATH=/tmp/mingw/bin:/home/user/kkjjk/tools/ci:/tmp/pyenv/bin:/usr/local/bin:/usr/bin:/bin \
GODOT_EMUTLS_OBJ=/tmp/emutls_runtime.o \
  /tmp/pyenv/bin/scons -Q -j1 platform=windows target=template_release arch=x86_64 \
  vulkan=yes d3d12=yes openxr=no angle=no accesskit=no tts=no winrt=no \
  lto=none use_static_cpp=no progress=no
```

`-j1` is required (two clang processes do not fit in 4 GB).
Result: `bin/godot.windows.template_release.x86_64.llvm.exe` ≈ 84 MB,
PE32+ x86_64, imports only Windows system DLLs + UCRT, `.rsrc` contains the
icon set, icon group, VERSIONINFO and the manifest.

## Verifying it actually runs

The sandbox has no GPU and `--headless` forces the dummy renderer, so a real
frame cannot be rendered here. `.github/workflows/game-verify.yml` runs the
**exported game** on a `windows-latest` runner, which has the Microsoft Basic
Render Driver (WARP) — Godot falls back to D3D12 there and really rasterises
frames. Results (screenshots, logs) are committed back to `verify-out/`.
