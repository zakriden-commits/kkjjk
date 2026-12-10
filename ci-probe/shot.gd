extends Node

var frames := 0

func _process(delta: float) -> void:
	frames += 1
	# accumulate steady-state timings between frames 20 and 220
	if frames > 20 and frames <= 220:
		_acc += delta
		_frames += 1
	if frames == 220:
		var f := FileAccess.open("res://perf.txt", FileAccess.READ_WRITE)
		f.seek_end()
		f.store_string("measured_fps=%.1f\nframes=%d\n" % [_frames / max(_acc, 0.0001), _frames])
		f.close()
	if frames == 12:
		var img := get_viewport().get_texture().get_image()
		img.save_png("res://shot.png")
		print("PERF ", FileAccess.get_file_as_string("res://perf.txt").replace("\n", " | "))
		print("SHOT_SAVED ", img.get_width(), "x", img.get_height())
		var r := RenderingServer.get_video_adapter_name()
		var api := RenderingServer.get_video_adapter_api_version()
		var f := FileAccess.open("res://gpu.txt", FileAccess.WRITE)
		f.store_string("adapter=%s api=%s driver=%s method=%s\n" % [r, api, ProjectSettings.get_setting("rendering/rendering_device/driver"), ProjectSettings.get_setting("rendering/renderer/rendering_method")])
		f.close()
		print("SHOT_DONE")
	if frames == 225:
		get_tree().quit(0)

# --- FPS / perf measurement used by the CI verification workflow ---
var _acc := 0.0
var _frames := 0
var _t := 0.0

func _ready() -> void:
	print("PROBE_READY")
	var d := FileAccess.open("res://perf.txt", FileAccess.WRITE)
	d.store_string("adapter_name=%s\napi=%s\nrenderer=%s\n" % [
		RenderingServer.get_video_adapter_name(),
		RenderingServer.get_video_adapter_api_version(),
		ProjectSettings.get_setting("rendering/renderer/rendering_method")])
	d.close()
	set_process(true)
