"""Проверка окружения Blender: версия, устройства Cycles, поддержка OptiX."""
import bpy, sys
print("BLENDER", bpy.app.version_string)
print("PYTHON", sys.version)
prefs = bpy.context.preferences.addons["cycles"].preferences
for backend in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
    try:
        prefs.compute_device_type = backend
        prefs.get_devices()
        devs = [(d.name, d.type) for d in prefs.devices if d.type == backend]
        print("BACKEND", backend, devs)
    except Exception as e:
        print("BACKEND", backend, "unavailable", e)
print("ENGINES", [e for e in bpy.types.RenderEngine.__subclasses__()])
