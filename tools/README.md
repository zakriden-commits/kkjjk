# tools/ — build & asset pipeline

Вспомогательные инструменты для сборки Godot-игры под Windows в этом окружении
(Linux-песочница без MSVC и без доступа к CDN загрузок).

## tools/ci/
- `windres_shim.py` — замена `windres`/`rc.exe`: компилирует `.rc` (иконки,
  манифест, VERSIONINFO) сразу в COFF `.rsrc`, без промежуточного `.res`.
  Используется при сборке Windows-шаблона Godot через zig/clang.
- `pkg-config` — минимальный шим, нужный SCons.
- `patches/` — патчи, применённые к исходникам Godot 4.7.2 в /tmp/godot472:
  - `windows-no-mincore.patch` — убран несуществующий линк-флаг `mincore`
    (мёртвая запись в `platform/windows/detect.py`, в коде движка не используется).
  - `glslang-doc-no-optimize.patch` — `#pragma clang optimize off` для
    `thirdparty/glslang/SPIRV/doc.cpp` (оптимизация этого файла требует ~3.7 ГБ
    ОЗУ и убивается OOM-killer'ом на машине с 4 ГБ).

## tools/templates/
Архив собранного Windows-шаблона экспорта (`windows_release_x86_64.exe.xz`,
16.6 МБ). Распаковать в
`~/.local/share/godot/export_templates/4.7.2.stable/windows_release_x86_64.exe`
и `.../windows_debug_x86_64.exe`. Каталог исключён из git (.gitignore).

## tools/assetkit/
Курируемый набор ассетов с проверенными лицензиями + `kit_manifest.json`
с полной трассировкой источников. Пересобирается скриптом `build_kit.py`
из локального чекаута CC0-проекта. См. `tools/assetkit/LICENSE-NOTES.md`.
