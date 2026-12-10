extends Node

var frames := 0
var _acc := 0.0
var _frames := 0

func _log(msg: String) -> void:
	var path := "user://steps.txt"
	var f := FileAccess.open(path, FileAccess.READ_WRITE)
	if f == null:
		f = FileAccess.open(path, FileAccess.WRITE)
	else:
		f.seek_end()
	f.store_line("%s | fps_hint=%.0f" % [msg, Engine.get_frames_per_second()])
	f.close()

func _process(delta: float) -> void:
	frames += 1
	if frames == 1:
		_log("process1")
	# accumulate steady-state timings between frames 20 and 220
	if frames > 20 and frames <= 220:
		_acc += delta
		_frames += 1
	if frames == 220:
		var f := FileAccess.open("user://perf.txt", FileAccess.READ_WRITE)
		f.seek_end()
		f.store_string("measured_fps=%.1f\nframes=%d\n" % [_frames / max(_acc, 0.0001), _frames])
		f.close()
	if frames == 3:
		_log("frame3")
	if frames == 12:
		var img := get_viewport().get_texture().get_image()
		img.save_png("user://shot.png")
		print("PERF ", FileAccess.get_file_as_string("user://perf.txt").replace("\n", " | "))
		print("SHOT_SAVED ", img.get_width(), "x", img.get_height())
		var r := RenderingServer.get_video_adapter_name()
		var api := RenderingServer.get_video_adapter_api_version()
		var f := FileAccess.open("user://gpu.txt", FileAccess.WRITE)
		f.store_string("adapter=%s api=%s driver=%s method=%s\n" % [r, api, ProjectSettings.get_setting("rendering/rendering_device/driver"), ProjectSettings.get_setting("rendering/renderer/rendering_method")])
		f.close()
		print("SHOT_DONE")
		_log("shot12")
	if frames == 225:
		_log("quit225")
		get_tree().quit(0)

func _ready() -> void:
	print("PROBE_READY")
	_log("ready")
	var d := FileAccess.open("user://perf.txt", FileAccess.WRITE)
	d.store_string("adapter_name=%s\napi=%s\nrenderer=%s\n" % [
		RenderingServer.get_video_adapter_name(),
		RenderingServer.get_video_adapter_api_version(),
		ProjectSettings.get_setting("rendering/renderer/rendering_method")])
	d.close()
	set_process(true)
