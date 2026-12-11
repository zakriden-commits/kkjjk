# Windows export: verified pipeline

Status: **verified end-to-end on `windows-latest`** (GitHub Actions),
2026-12-11. Report artefacts are committed by CI into `verify-out/`.

## What runs in CI

`.github/workflows/game-verify.yml`:

1. downloads the **official** `Godot_v4.7.2-stable_win64.exe` editor and
   `Godot_v4.7.2-stable_export_templates.tpz`;
2. installs the templates into
   `%APPDATA%\Godot\export_templates\4.7.2.stable\`;
3. `--headless --import`, then `--export-release "Windows Desktop"`;
4. launches the exported `.exe` with `--rendering-driver d3d12`;
5. commits `verify-out/report.txt` + `verify-out/shot_exported.png`.

Last verified run (commit `cd72835` follow-up):

```
exported len=109278232
game exited=True sec=21.9
exitcode=0
adapter_name=Microsoft Basic Render Driver
api=12_0
renderer=forward_plus
measured_fps=13.7
frames=200
```

So on a Windows machine without a GPU the game starts, renders real
Forward+ frames through the **D3D12** backend (WARP software rasteriser)
and exits cleanly.

## About `tools/templates/windows_release_x86_64_d3d12.exe.xz`

That archive is a locally cross-compiled template (zig/mingw, see
`tools/BUILD-WINDOWS.md`). It was kept for the record, but Windows refuses
to load it: `CreateProcess` fails with **Win32 error 193**
(`ERROR_BAD_EXE_FORMAT`), even though `pefile`/`objdump` accept the image,
the file hash matches on the runner, and small binaries from the same
toolchain run fine. Clearing the export / resource / TLS / debug
directories and the `api-ms-win-crt-private` import did not help, so the
defect is inside the image the zig-based `lld-link` produced (not
diagnosable further from CI logs).

**Conclusion: do not use that template.** The stock Godot 4.7.2 Windows
templates already contain the D3D12 driver and work, so no custom
cross-compiled template is needed.

## Building the Windows binary on this (Linux) machine

Not possible with the official archive path from this sandbox, but the
game logic needs no Windows host at all: iterate with the Linux editor
(Forward+ / Vulkan or `--headless`) and let CI produce the Windows proof.
