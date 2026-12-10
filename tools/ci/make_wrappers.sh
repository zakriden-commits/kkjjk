#!/bin/sh
# Create the zig-based mingw wrappers used to cross-compile Godot for Windows.
set -e
BIN=/tmp/mingw/bin
mkdir -p "$BIN" /tmp/zigcache/g /tmp/zigcache/l
LIBCXX=/tmp/pyenv/lib/python3.11/site-packages/ziglang/lib/libcxx/include

for t in gcc cc clang; do
  for p in "" "x86_64-w64-mingw32-"; do
    cat > "$BIN/${p}${t}" <<EOF
#!/bin/sh
export ZIG_GLOBAL_CACHE_DIR=/tmp/zigcache/g
export ZIG_LOCAL_CACHE_DIR=/tmp/zigcache/l
exec /tmp/pyenv/bin/python -m ziglang cc -target x86_64-windows-gnu "\$@"
EOF
    chmod +x "$BIN/${p}${t}"
  done
done

for t in g++ clang++ c++; do
  for p in "" "x86_64-w64-mingw32-"; do
    cat > "$BIN/${p}${t}" <<EOF
#!/bin/sh
export ZIG_GLOBAL_CACHE_DIR=/tmp/zigcache/g
export ZIG_LOCAL_CACHE_DIR=/tmp/zigcache/l
exec /tmp/pyenv/bin/python -m ziglang c++ -target x86_64-windows-gnu \\
  -I"$LIBCXX" \\
  -D_LIBCPP_HARDENING_MODE_DEFAULT=_LIBCPP_HARDENING_MODE_NONE \\
  -D_LIBCPP_ASSERTION_SEMANTIC_DEFAULT=_LIBCPP_ASSERTION_SEMANTIC_IGNORE \\
  "\$@"
EOF
    chmod +x "$BIN/${p}${t}"
  done
done

for t in ar ranlib; do
  for p in "" "x86_64-w64-mingw32-" "llvm-"; do
    cat > "$BIN/${p}${t}" <<EOF
#!/bin/sh
export ZIG_GLOBAL_CACHE_DIR=/tmp/zigcache/g
export ZIG_LOCAL_CACHE_DIR=/tmp/zigcache/l
exec /tmp/pyenv/bin/python -m ziglang $t "\$@"
EOF
    chmod +x "$BIN/${p}${t}"
  done
done

for p in "" "x86_64-w64-mingw32-"; do
  cat > "$BIN/${p}windres" <<'EOF'
#!/bin/sh
export ZIG_GLOBAL_CACHE_DIR=/tmp/zigcache/g
export ZIG_LOCAL_CACHE_DIR=/tmp/zigcache/l
exec /tmp/pyenv/bin/python /home/user/kkjjk/tools/ci/windres_shim.py "$@"
EOF
  chmod +x "$BIN/${p}windres"
done

echo "wrappers created in $BIN"
