#!/usr/bin/env python3
"""Godot appends the PCK section to the exported .exe without growing
SizeOfImage. Windows' loader then rejects the binary with
"not a valid application for this OS platform" (ERROR_BAD_EXE_FORMAT),
so the game never starts on a user's machine either.

Usage: python3 tools/ci/fix_pe_image_size.py <game.exe>
"""
import struct
import sys


def fix(path: str) -> None:
    with open(path, "rb") as f:
        data = bytearray(f.read())
    pe = struct.unpack_from("<I", data, 0x3C)[0]
    nsec = struct.unpack_from("<H", data, pe + 6)[0]
    opt = pe + 24
    sect_align = struct.unpack_from("<I", data, opt + 32)[0]
    table = opt + struct.unpack_from("<H", data, pe + 20)[0]
    end = 0
    for i in range(nsec):
        o = table + 40 * i
        vsize, va, rawsize, _ = struct.unpack_from("<IIII", data, o + 8)
        end = max(end, va + max(vsize, rawsize))
    need = (end + sect_align - 1) // sect_align * sect_align
    have = struct.unpack_from("<I", data, opt + 56)[0]
    if have >= need:
        print(f"{path}: SizeOfImage {have:#x} already >= {need:#x}, nothing to do")
        return
    struct.pack_into("<I", data, opt + 56, need)
    with open(path, "wb") as f:
        f.write(data)
    print(f"{path}: SizeOfImage {have:#x} -> {need:#x}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    fix(sys.argv[1])
