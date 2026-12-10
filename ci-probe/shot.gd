extends Node

var frames := 0

func _process(_delta: float) -> void:
	frames += 1
	if frames == 12:
		var img := get_viewport().get_texture().get_image()
		img.save_png("res://shot.png")
		print("SHOT_SAVED ", img.get_width(), "x", img.get_height())
		var r := RenderingServer.get_video_adapter_name()
		var api := RenderingServer.get_video_adapter_api_version()
		var f := FileAccess.open("res://gpu.txt", FileAccess.WRITE)
		f.store_string("adapter=%s api=%s driver=%s method=%s\n" % [r, api, ProjectSettings.get_setting("rendering/rendering_device/driver"), ProjectSettings.get_setting("rendering/renderer/rendering_method")])
		f.close()
		print("SHOT_DONE")
		get_tree().quit(0)
