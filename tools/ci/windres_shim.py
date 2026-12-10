#!/usr/bin/env python3
"""windres-compatible shim producing a COFF object with a `.rsrc` section.

Godot's SCons build compiles `platform/windows/godot_res_template.rc` (icon,
RT_MANIFEST and VERSIONINFO) into `godot_res_template.o` and links it into the
executable.  On hosts without MinGW binutils there is no `windres`, so this
shim parses the (preprocessed) RC file itself and emits the resource section
directly.  Supported subset: ICON, RT_MANIFEST/RCDATA and VERSIONINFO, which is
exactly what Godot needs.

Usage:  windres_shim.py --include-dir DIR -D NAME=VALUE --target=pe-x86-64 \
                        -i input.rc -o output.o
"""
import os
import re
import struct
import sys

RT_ICON = 3
RT_GROUP_ICON = 14
RT_VERSION = 16
LANG_EN_US = 1033


# --------------------------------------------------------------------------
# RC preprocessing: resolve #include "..." relative to --include-dir list and
# capture #define NAME value pairs so the RC body sees Godot's version macros.
# --------------------------------------------------------------------------
PROJECT_ROOT = None


def resolve_path(path, rc_dir):
    """Resolve a resource path the way the compiler did: absolute -> as-is,
    project-relative (RC file lives under <root>/platform/windows) -> relative
    to the project root, else relative to the .rc file."""
    if os.path.isabs(path):
        return path
    if PROJECT_ROOT:
        cand = os.path.join(PROJECT_ROOT, path)
        if os.path.exists(cand):
            return cand
    return os.path.join(rc_dir, path)


def preprocess(rc_path, incdirs, defines, depth=0):
    if depth > 32:
        raise SystemExit("windres_shim: include depth exceeded")
    base = os.path.dirname(os.path.abspath(rc_path))
    lines = open(rc_path, "r", encoding="utf-8", errors="replace").read().splitlines()
    out = []
    for line in lines:
        m = re.match(r'\s*#\s*include\s+"([^"]+)"', line)
        if m:
            name = m.group(1)
            for cand in [os.path.join(d, name) for d in incdirs] + [os.path.join(base, name), name]:
                if os.path.exists(cand):
                    out.append(preprocess(cand, incdirs, defines, depth + 1))
                    break
            else:
                sys.stderr.write(f"windres_shim: cannot resolve include {name}\n")
                raise SystemExit(1)
            continue
        m = re.match(r"\s*#\s*define\s+(\w+)\s+(.+?)\s*$", line)
        if m:
            defines[m.group(1)] = m.group(2).strip().strip('"')
            continue
        if re.match(r"\s*#", line):
            continue  # other directives are ignored
        # Resource declarations are parsed structurally from the raw file; the
        # preprocessed text only needs to be accurate for VERSIONINFO values.
        if re.search(r"\b(ICON|MANIFEST|RCDATA|VERSIONINFO|FILEVERSION|PRODUCTVERSION|VALUE)\b", line):
            continue
        line = re.sub(r"\b[A-Za-z_]\w*\b",
                      lambda mm: defines.get(mm.group(0), mm.group(0)),
                      line)
        out.append(line)
    return "\n".join(out)


# --------------------------------------------------------------------------
# RESOURCE COMPILATION
# --------------------------------------------------------------------------
def parse_ico(ico_path):
    data = open(ico_path, "rb").read()
    if len(data) < 6:
        raise SystemExit("windres_shim: bad .ico")
    count = struct.unpack_from("<H", data, 4)[0]
    images = []
    for i in range(count):
        off = 6 + 16 * i
        (w, h, colors, reserved, planes, bitcount, size, offset) = struct.unpack_from(
            "<BBBBHHII", data, off)
        images.append({"w": w, "h": h, "colors": colors, "planes": planes,
                       "bitcount": bitcount, "size": size, "offset": offset})
    return images, data


def version_info(values, defines=None):
    """Build RT_VERSION payload (VS_VERSIONINFO)."""
    defines = defines or {}
    fv = values.get("FILEVERSION", "")
    if not re.search(r"\d", fv):
        fv = "{},{},{},0".format(defines.get("GODOT_VERSION_MAJOR", 4),
                                 defines.get("GODOT_VERSION_MINOR", 7),
                                 defines.get("GODOT_VERSION_PATCH", 2))
    filever = fv.split(",")
    while len(filever) < 4:
        filever.append("0")
    filever = [int(x.strip()) for x in filever[:4]]
    prodver = values.get("PRODUCTVERSION")
    prodver = [int(x.strip()) for x in prodver.split(",")] if prodver else filever
    while len(prodver) < 4:
        prodver.append(0)
    strings = []
    for key in ("FileDescription", "FileVersion", "ProductName", "ProductVersion",
                "CompanyName", "InternalName", "OriginalFilename", "LegalCopyright"):
        if key in values:
            strings.append((key, str(values[key])))

    def pad4(b):
        return b + b"\x00" * ((4 - len(b) % 4) % 4)

    def block(key, value_bytes, wtype, val_len, children):
        key_b = (key + "\x00").encode("utf-16-le")
        head = struct.pack("<HHH", 0, val_len, wtype)
        body = head + key_b
        body = pad4(body)
        if value_bytes is not None:
            body += pad4(value_bytes)
        body += b"".join(children)
        fixed = body[:2] + struct.pack("<H", len(body)) + body[4:]
        return fixed

    # VS_FIXEDFILEINFO: signature, struct version, ms/ls file version,
    # ms/ls product version, flags mask, flags, OS, type, subtype, date (ms, ls).
    ffi = struct.pack("<13I",
                      0xFEEF04BD, 0x00010000,
                      (filever[0] << 16) | filever[1], (filever[2] << 16) | filever[3],
                      (prodver[0] << 16) | prodver[1], (prodver[2] << 16) | prodver[3],
                      0x3F, 0, 0x00040004, 1, 0, 0, 0)

    str_children = [block(k, v.encode("utf-16-le"), 1, (len(v) * 2) + 2, [])
                    for k, v in strings]
    str_table = block("040904B0", None, 1, 0, str_children)
    string_file_info = block("StringFileInfo", None, 1, 0, [str_table])
    trans = struct.pack("<H", LANG_EN_US) + struct.pack("<H", 0x04B0)
    var_child = block("Translation", trans, 0, 4, [])
    var_file_info = block("VarFileInfo", None, 1, 0, [var_child])

    return block("VS_VERSION_INFO", ffi, 0, 52, [string_file_info, var_file_info])


def build_rsrc(rc_text, rc_dir, raw_text=None, defines=None, project_root=None):
    """Return list of (type, name, data)."""
    global PROJECT_ROOT
    if project_root:
        PROJECT_ROOT = project_root
    defines = defines or {}
    resources = []
    rc_src = raw_text if raw_text is not None else rc_text

    for m in re.finditer(r'^\s*(\w+)\s+ICON\s+"?([^"\r\n]+?)"?\s*$', rc_src, re.M):
        ident, path = m.group(1), m.group(2)
        ico = resolve_path(path, rc_dir)
        if not os.path.exists(ico):
            sys.stderr.write(f"windres_shim: icon not found: {ico}\n")
            raise SystemExit(1)
        images, data = parse_ico(ico)
        if len(images) > 16:
            images = images[:16]
        group = struct.pack("<HHH", 0, 1, len(images))
        for i, im in enumerate(images, start=1):
            resources.append((RT_ICON, i, data[im["offset"]:im["offset"] + im["size"]]))
            group += struct.pack("<BBBBHHIH", im["w"], im["h"], im["colors"], 0,
                                 im["planes"] or 1, im["bitcount"] or 32,
                                 im["size"], i)
        name = 1 if ident.upper().startswith(("GODOT_ICON", "IDI_ICON")) else (
            int(ident) if ident.isdigit() else 1)
        resources.append((RT_GROUP_ICON, name, group))

    for m in re.finditer(r'^\s*(\w+)\s+(RT_MANIFEST|MANIFEST)\s+"([^"]+)"', rc_src, re.M):
        ident, _, path = m.groups()
        man = resolve_path(path, rc_dir)
        resources.append((24, int(ident) if ident.isdigit() else 1, open(man, "rb").read()))

    for m in re.finditer(r'^\s*(\w+)\s+(RCDATA)\s+"([^"]+)"', rc_src, re.M):
        ident, _, path = m.groups()
        res = resolve_path(path, rc_dir)
        resources.append((10, int(ident) if ident.isdigit() else 1, open(res, "rb").read()))

    ver_src = raw_text if raw_text is not None else rc_text
    if "VERSIONINFO" in ver_src.upper():
        values = {}

        def sub_defines(expr):
            for _ in range(8):
                new = re.sub(r"_MKSTR\(\s*(\w+)\s*\)",
                             lambda mm: '"%s"' % defines.get(mm.group(1), mm.group(1)), expr)
                new = re.sub(r"\b[A-Za-z_]\w*\b",
                             lambda mm: str(defines.get(mm.group(0), mm.group(0))), new)
                if new == expr:
                    break
                expr = new
            return expr

        for key in ("FILEVERSION", "PRODUCTVERSION", "FILEOS", "FILETYPE"):
            m = re.search(rf"^\s*{key}\s+([^\n]+)", ver_src, re.M)
            if m:
                values[key] = sub_defines(m.group(1).strip())
        for key in ("FileDescription", "FileVersion", "ProductName", "ProductVersion",
                    "CompanyName", "InternalName", "OriginalFilename", "LegalCopyright"):
            m = re.search(rf'VALUE\s+"{key}"\s*,\s*([^\n]+)', ver_src)
            if m:
                values[key] = sub_defines(m.group(1).strip()).strip('"')
        values.setdefault("FileDescription", "Godot Engine")
        resources.append((RT_VERSION, 1, version_info(values, defines)))

    return resources


def emit_coff(resources, obj_path):
    tree = {}
    for t, n, d in resources:
        tree.setdefault(t, {})[n] = d

    types = sorted(tree)
    offset = 16 + 8 * len(types)
    type_dir = {}
    for t in types:
        type_dir[t] = offset
        offset += 16 + 8 * len(tree[t])
    name_dir = {}
    for t in types:
        for n in sorted(tree[t]):
            name_dir[(t, n)] = offset
            offset += 16 + 8
    data_ent = {}
    data_off = {}
    for t in types:
        for n in sorted(tree[t]):
            data_ent[(t, n)] = offset
            offset += 16
            data_off[(t, n)] = offset
            offset += (len(tree[t][n]) + 7) // 8 * 8

    blob = bytearray(offset)

    def dir_at(at, items):
        struct.pack_into("<IIHHHH", blob, at, 0, 0, 0, 0, 0, len(items))
        p = at + 16
        for eid, target in items:
            struct.pack_into("<II", blob, p, eid, target)
            p += 8

    dir_at(0, [(t, 0x80000000 | type_dir[t]) for t in types])
    for t in types:
        dir_at(type_dir[t], [(n, 0x80000000 | name_dir[(t, n)]) for n in sorted(tree[t])])
        for n in sorted(tree[t]):
            dir_at(name_dir[(t, n)], [(LANG_EN_US, 0x80000000 | data_ent[(t, n)])])
            d = tree[t][n]
            struct.pack_into("<IIII", blob, data_ent[(t, n)], data_off[(t, n)], len(d), 0, 0)
            blob[data_off[(t, n)]:data_off[(t, n)] + len(d)] = d

    header = struct.pack("<HHIIIHH", 0x8664, 1, 0, 0, 0, 0, 0)
    # Section data starts right after the 20-byte COFF header + 40-byte section
    # header, and PointerToRawData must point at it (0 is invalid for COFF).
    raw_ptr = 20 + 40
    section = b".rsrc\x00\x00\x00" + struct.pack(
        "<IIIIIIHHI", len(blob), 0, len(blob), raw_ptr, 0, 0, 0, 0, 0x40000040)
    open(obj_path, "wb").write(header + section + bytes(blob))


def main():
    args = sys.argv[1:]
    inp = out = None
    incdirs = []
    defines = {}
    i = 0
    while i < len(args):
        a = args[i]
        if a in ("-i", "--input"):
            i += 1
            inp = args[i]
        elif a in ("-o", "--output"):
            i += 1
            out = args[i]
        elif a.startswith("-i") and len(a) > 2:
            inp = a[2:]
        elif a.startswith("-o") and len(a) > 2:
            out = a[2:]
        elif a in ("--include-dir", "-I"):
            i += 1
            incdirs.append(args[i])
        elif a.startswith("--include-dir="):
            incdirs.append(a.split("=", 1)[1])
        elif a.startswith("-I") and len(a) > 2:
            incdirs.append(a[2:])
        elif a == "-D":
            i += 1
            kv = args[i].split("=", 1)
            defines[kv[0]] = kv[1] if len(kv) > 1 else "1"
        elif a.startswith("-D") and len(a) > 2:
            kv = a[2:].split("=", 1)
            defines[kv[0]] = kv[1] if len(kv) > 1 else "1"
        i += 1
    if not inp or not out:
        sys.stderr.write("windres_shim: need -i and -o\n")
        sys.exit(2)
    rc_dir = os.path.dirname(os.path.abspath(inp))
    # The .rc lives in <root>/platform/windows; infer <root> from it when possible.
    root = None
    probe = os.path.abspath(inp)
    while probe and probe != os.path.dirname(probe):
        if os.path.exists(os.path.join(probe, "project.godot")) or os.path.exists(os.path.join(probe, "SConstruct")):
            root = probe
            break
        probe = os.path.dirname(probe)
    text = preprocess(inp, incdirs, defines)
    raw = open(inp, "r", encoding="utf-8", errors="replace").read()
    resources = build_rsrc(text, rc_dir, raw_text=raw, defines=defines, project_root=root)
    emit_coff(resources, out)


if __name__ == "__main__":
    main()
