/*
 * Minimal GCC emulated-TLS runtime for the Windows D3D12 build.
 *
 * Why: `libNIR.windows.x86_64.a` from godot-nir-static is compiled with
 * MinGW-GCC, which lowers `__thread` variables to GCC's emulated TLS scheme and
 * therefore references `__emutls_get_address`. Godot links with lld-link (MSVC
 * COFF), which has no GCC emutls runtime, and zig does not ship one either.
 *
 * What: implements the documented emutls ABI on top of the Win32 TLS API.
 *
 *   control block (uint32 x 3): [index, size, alignment]
 *   per-thread table:           void *slot[EMUTLS_MAX]
 *
 * Each emulated variable gets a process-wide index (round-robin). Its per-thread
 * storage is allocated lazily, zero-initialised, and stored in the current
 * thread's table. The returned address is stable for the lifetime of the
 * thread, which is what emutls guarantees.
 *
 * Limitations: no destructors/cleanup at thread exit (the engine only uses
 * emulated TLS for small, trivially-destructible Mesa statics), and the index
 * space is bounded (see EMUTLS_MAX). Both are irrelevant for the D3D12 paths.
 */
typedef unsigned int uint32_t;

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#define EMUTLS_MAX 512

typedef struct {
	uint32_t index;
	uint32_t size;
	uint32_t align;
} emutls_control;

/* Per-thread storage table (the pointer itself lives in a Win32 TLS slot). */
static DWORD g_emutls_slot = TLS_OUT_OF_INDEXES;
static volatile LONG g_emutls_next = 0;

static void **emutls_table(void) {
	if (g_emutls_slot == TLS_OUT_OF_INDEXES) {
		DWORD slot = TlsAlloc();
		if (slot == TLS_OUT_OF_INDEXES) {
			return NULL;
		}
		/* Benign race: two threads may allocate; both slots stay valid. */
		if (InterlockedCompareExchange((volatile LONG *)&g_emutls_slot, (LONG)slot, (LONG)TLS_OUT_OF_INDEXES) != (LONG)TLS_OUT_OF_INDEXES) {
			TlsFree(slot);
		}
	}
	void **table = (void **)TlsGetValue(g_emutls_slot);
	if (table == NULL) {
		table = (void **)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, EMUTLS_MAX * sizeof(void *));
		if (table != NULL) {
			TlsSetValue(g_emutls_slot, table);
		}
	}
	return table;
}

void *__emutls_get_address(emutls_control *control) {
	if (control == NULL) {
		return NULL;
	}
	uint32_t index = control->index;
	if (index == 0) {
		/* Index 0 means "not registered yet". */
		LONG next = InterlockedIncrement(&g_emutls_next);
		if (next >= EMUTLS_MAX) {
			return NULL;
		}
		index = control->index = (uint32_t)next;
	}
	void **table = emutls_table();
	if (table == NULL) {
		return NULL;
	}
	void *ptr = table[index];
	if (ptr == NULL) {
		uint32_t size = control->size;
		uint32_t align = control->align;
		if (align < sizeof(void *)) {
			align = sizeof(void *);
		}
		ptr = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (SIZE_T)size + align);
		if (ptr == NULL) {
			return NULL;
		}
		if (align > 1) {
			uintptr_t raw = (uintptr_t)ptr;
			uintptr_t aligned = (raw + (align - 1)) & ~(uintptr_t)(align - 1);
			ptr = (void *)aligned;
		}
		table[index] = ptr;
	}
	return ptr;
}

/* GCC also emits references to the variable/initialiser layout helpers; provide
 * weak aliases so the archive resolves even if a newer object references them. */
void *__emutls_v_get_address(emutls_control *control) {
	return __emutls_get_address(control);
}
