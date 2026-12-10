#!/usr/bin/env python3
"""Build the license-clean asset kit used by the game project.

Source: a local checkout of jc-able/Cretacea-Blackout-Godot (CC0-1.0 project)
that repackages Poly Haven (CC0 1.0) PBR textures, sky HDRIs and OFL fonts.
Only assets whose license allows redistribution are copied here:

  * Poly Haven textures / HDRIs -> CC0 1.0, no attribution required
    (attribution is still recorded, it is good practice).
  * Fonts -> SIL Open Font License 1.1, redistributable with the OFL.txt.

Explicitly excluded: Tripo AI generated meshes and VARCO/Fish Audio sounds
from that repository, because their own terms apply (see its CREDITS.md).

Usage:
    /tmp/pyenv/bin/python tools/assetkit/build_kit.py \
        --src /tmp/cretacea --out tools/assetkit

Outputs, per texture: albedo.jpg, normal.jpg, orm.jpg (R=AO, G=roughness,
B=metallic) at 1024x1024, plus kit_manifest.json with full source records.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys

from PIL import Image

MAP_ALIASES = {
    "albedo": ("albedo",),
    "normal": ("normal",),
    "roughness": ("roughness",),
    "ao": ("ao",),
    "metallic": ("metallic",),
    "height": ("height",),
}


def find_map(entry: dict, kind: str) -> str | None:
    maps = entry.get("maps") or {}
    for alias in MAP_ALIASES[kind]:
        if alias in maps:
            return maps[alias]
    return None


def load_rgb(path: str, size: int) -> Image.Image:
    img = Image.open(path)
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    if img.size != (size, size):
        img = img.resize((size, size), Image.LANCZOS)
    return img


def build_orm(entry: dict, root: str, size: int) -> Image.Image | None:
    """Pack AO/roughness/metallic into one ORM map (Godot ORMMaterial3D layout)."""
    ao_p = find_map(entry, "ao")
    ro_p = find_map(entry, "roughness")
    me_p = find_map(entry, "metallic")
    if not (ao_p or ro_p or me_p):
        return None
    # Defaults: AO = 1.0 (white), roughness = 1.0 (white), metallic = 0.0 (black).
    chans = [
        Image.new("L", (size, size), 255),
        Image.new("L", (size, size), 255),
        Image.new("L", (size, size), 0),
    ]
    for path, channel in ((ao_p, 0), (ro_p, 1), (me_p, 2)):
        if not path:
            continue
        chans[channel] = load_rgb(os.path.join(root, path), size).convert("L")
    return Image.merge("RGB", chans)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="Cretacea checkout root")
    ap.add_argument("--out", required=True, help="asset kit output dir")
    ap.add_argument("--size", type=int, default=1024)
    ap.add_argument("--quality", type=int, default=88)
    args = ap.parse_args()

    manifest_path = os.path.join(args.src, "assets/materials_manifest.json")
    with open(manifest_path, encoding="utf-8") as fh:
        src_manifest = json.load(fh)

    os.makedirs(args.out, exist_ok=True)
    tex_root = os.path.join(args.out, "textures")
    os.makedirs(tex_root, exist_ok=True)

    records = []
    total_bytes = 0
    for entry in src_manifest["textures"]:
        tid = entry["id"]
        out_dir = os.path.join(tex_root, tid)
        os.makedirs(out_dir, exist_ok=True)
        written = {}
        used = []
        for kind, out_name in (("albedo", "albedo.jpg"), ("normal", "normal.jpg")):
            rel = find_map(entry, kind)
            if not rel:
                continue
            src_path = os.path.join(args.src, rel)
            if not os.path.exists(src_path):
                print(f"  ! missing {rel} for {tid}", file=sys.stderr)
                continue
            img = load_rgb(src_path, args.size)
            dst = os.path.join(out_dir, out_name)
            img.save(dst, "JPEG", quality=args.quality, optimize=True, subsampling=0)
            written[kind] = os.path.relpath(dst, args.out)
            total_bytes += os.path.getsize(dst)
            used.append(os.path.basename(rel))
        orm = build_orm(entry, args.src, args.size)
        if orm is not None:
            dst = os.path.join(out_dir, "orm.jpg")
            orm.save(dst, "JPEG", quality=args.quality, optimize=True, subsampling=0)
            written["orm"] = os.path.relpath(dst, args.out)
            total_bytes += os.path.getsize(dst)
        # height map kept only when it exists, as an 8-bit copy for parallax use.
        height_rel = find_map(entry, "height")
        if height_rel and os.path.exists(os.path.join(args.src, height_rel)):
            img = load_rgb(os.path.join(args.src, height_rel), args.size).convert("L")
            dst = os.path.join(out_dir, "height.jpg")
            img.save(dst, "JPEG", quality=args.quality, optimize=True)
            written["height"] = os.path.relpath(dst, args.out)
            total_bytes += os.path.getsize(dst)
        records.append(
            {
                "id": tid,
                "files": written,
                "source_asset": entry.get("source_asset"),
                "source_name": entry.get("source_name"),
                "source_url": entry.get("url"),
                "license": entry.get("license"),
                "authors": entry.get("authors") or {},
                "real_size_m": entry.get("real_size_m"),
            }
        )
        print(f"  {tid}: {', '.join(sorted(written))}")

    # ---------------- HDRIs ----------------
    hdri_root = os.path.join(args.out, "hdri")
    os.makedirs(hdri_root, exist_ok=True)
    hdri_records = []
    for entry in src_manifest.get("hdris", []):
        files = entry.get("files") or {}
        rel = files.get("1k")
        if not rel:
            continue
        src_path = os.path.join(args.src, rel)
        if not os.path.exists(src_path):
            print(f"  ! missing hdri {rel}", file=sys.stderr)
            continue
        dst = os.path.join(hdri_root, os.path.basename(rel))
        shutil.copy2(src_path, dst)
        total_bytes += os.path.getsize(dst)
        hdri_records.append(
            {
                "id": entry["id"],
                "file": os.path.relpath(dst, args.out),
                "source_url": entry.get("url"),
                "license": entry.get("license"),
                "authors": entry.get("authors") or {},
                "use": entry.get("use"),
            }
        )
        print(f"  hdri {entry['id']} -> {os.path.basename(dst)}")

    # ---------------- fonts ----------------
    font_root = os.path.join(args.out, "fonts")
    os.makedirs(font_root, exist_ok=True)
    font_records = []
    want_fonts = [
        ("Barlow/Barlow-Regular.ttf", "Barlow-Regular.ttf"),
        ("Barlow/Barlow-Medium.ttf", "Barlow-Medium.ttf"),
        ("Barlow/Barlow-SemiBold.ttf", "Barlow-SemiBold.ttf"),
        ("Barlow/Barlow-Bold.ttf", "Barlow-Bold.ttf"),
        ("BarlowCondensed/BarlowCondensed-Bold.ttf", "BarlowCondensed-Bold.ttf"),
        ("CourierPrime/CourierPrime-Regular.ttf", "CourierPrime-Regular.ttf"),
        ("StardosStencil/StardosStencil-Bold.ttf", "StardosStencil-Bold.ttf"),
    ]
    for rel, out_name in want_fonts:
        src_path = os.path.join(args.src, "assets/ui/fonts", rel)
        if not os.path.exists(src_path):
            print(f"  ! missing font {rel}", file=sys.stderr)
            continue
        dst = os.path.join(font_root, out_name)
        shutil.copy2(src_path, dst)
        total_bytes += os.path.getsize(dst)
        family = rel.split("/")[0]
        ofl_src = os.path.join(args.src, "assets/ui/fonts", family, "OFL.txt")
        ofl_name = f"{family}-OFL.txt"
        if os.path.exists(ofl_src):
            shutil.copy2(ofl_src, os.path.join(font_root, ofl_name))
        font_records.append(
            {
                "family": family,
                "file": os.path.relpath(dst, args.out),
                "license": "SIL Open Font License 1.1",
                "license_file": ofl_name if os.path.exists(ofl_src) else None,
            }
        )
        print(f"  font {out_name}")

    kit = {
        "kit": "godot-horror-assetkit",
        "generated_by": "tools/assetkit/build_kit.py",
        "texture_size": args.size,
        "orm_layout": "R=ambient occlusion, G=roughness, B=metallic (Godot ORMMaterial3D)",
        "source_project": {
            "name": "jc-able/Cretacea-Blackout-Godot",
            "license": "CC0-1.0",
            "commit": os.popen(f"git -C {args.src} rev-parse HEAD").read().strip(),
        },
        "redistribution_note": (
            "Only CC0 (Poly Haven) textures/HDRIs and OFL fonts are included. "
            "Tripo AI meshes and VARCO/Fish Audio sounds from the source project are "
            "NOT redistributed here because separate terms apply to them."
        ),
        "textures": records,
        "hdris": hdri_records,
        "fonts": font_records,
        "total_bytes": total_bytes,
    }
    out_manifest = os.path.join(args.out, "kit_manifest.json")
    with open(out_manifest, "w", encoding="utf-8") as fh:
        json.dump(kit, fh, indent=1, ensure_ascii=False)
    print(f"\nkit: {len(records)} textures, {len(hdri_records)} HDRIs, "
          f"{len(font_records)} fonts, {total_bytes/1048576:.1f} MiB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
