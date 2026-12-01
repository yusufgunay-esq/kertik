# Cut a frame range out of an mp4 with the Blender VSE and re-encode it as H.264 (same size as the input, 30 fps, no audio).
#   blender -b --factory-startup --python klip_kes.py -- <in.mp4> <first_frame> <last_frame> <out.mp4> [crf]
# Frames are 1-based and inclusive. crf: MEDIUM (default) | LOW | HIGH ...
import bpy, sys, os

a = sys.argv[sys.argv.index("--") + 1:]
giris, ilk, son, cikti = os.path.abspath(a[0]), int(a[1]), int(a[2]), os.path.abspath(a[3])
kalite = a[4] if len(a) > 4 else "MEDIUM"

sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
sc.render.fps = 30
sc.render.fps_base = 1.0
if sc.sequence_editor is None:
    sc.sequence_editor_create()
se = sc.sequence_editor
koleksiyon = se.strips if hasattr(se, "strips") else se.sequences
sira = koleksiyon.new_movie("kaynak", giris, 1, 1)
sc.render.resolution_x, sc.render.resolution_y = sira.elements[0].orig_width, sira.elements[0].orig_height
sc.render.resolution_percentage = 100
sira.frame_offset_start = ilk - 1                      # skip the head
n = son - ilk + 1
sira.frame_final_duration = n
sira.frame_start = 1 - sira.frame_offset_start         # keep the cut on timeline frame 1
sc.frame_start, sc.frame_end = 1, n

sc.view_settings.view_transform = "Standard"       # pass the pixels through untouched
sc.view_settings.look = "None"
sc.view_settings.exposure = 0.0
sc.view_settings.gamma = 1.0
sc.display_settings.display_device = "sRGB"
sc.sequencer_colorspace_settings.name = "sRGB"
r = sc.render
im = r.image_settings
if hasattr(im, "media_type"):
    im.media_type = "VIDEO"
im.file_format = "FFMPEG"
r.ffmpeg.format = "MPEG4"
r.ffmpeg.codec = "H264"
r.ffmpeg.constant_rate_factor = kalite
r.ffmpeg.gopsize = 15
r.ffmpeg.audio_codec = "NONE"
r.filepath = cikti
bpy.ops.render.render(animation=True)
print("KESILDI", cikti, n)
