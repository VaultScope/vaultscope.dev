# OCD yard, v3: one fixed camera, black flat-top tower crane, unbranded black 4x2 tractor with a 20 ft skeletal
# chassis, VaultScope-purple 20 ft OCD container (already slung when the sequence opens).
# Builds the scene in Blender and path-traces the scroll sequence with Cycles (HIP on AMD GPUs).
#
#   blender -b --factory-startup -P build.py -- --frames 0,90,180 --samples 64 --res 1280x720 --out test
#
# Site frames (copy the folders to public/port/d and public/port/m):
#   ... -- --frames all --samples 512 --res 2560x1440 --quality 85 --out final_d
#   ... -- --frames all --samples 512 --res 900x1600 --mobile --quality 85 --out final_m
# Checks without rendering:
#   --check-camera   prints the camera transform for the listed frames and projected reference points
#   --check-swing    prints the simulated load swing
# Inspection close-ups (never for site frames): --cam x,y,z --yaw deg --lens mm --pitch deg --shift 0,0
#
# The camera never moves: one position, one orientation, one focal length for every frame and both
# formats. The portrait (--mobile) frames are a window cut from the same image plane (lens shift and a
# narrower sensor), so their perspective is identical to the desktop frames.
#
# World units are metres, Blender Z-up. The crane stands at the origin. The timeline is a port of
# app/_components/port/timeline.ts: keep both in step or the HUD and the picture drift apart.

import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default):
    return argv[argv.index(name) + 1] if name in argv else default
def vec(name, default):
    return Vector([float(v) for v in arg(name, default).split(",")])

N_FRAMES = int(arg("--n", "360"))
FRAMES = arg("--frames", "0")
SAMPLES = int(arg("--samples", "64"))
RES = [int(v) for v in arg("--res", "1280x720").split("x")]
OUT = os.path.join(HERE, arg("--out", "frames"))
FMT = arg("--fmt", "WEBP")
MOBILE = "--mobile" in argv
random.seed(7)

# ------------------------------------------------------------------ timeline (port of timeline.ts)
C_LEN, C_H, C_W = 6.058, 2.591, 2.438
MAST_TOP = 30.0
ROPE_TOP = MAST_TOP + 1.35
HOOK_DROP = 1.6
SLING = 3.4
PICK_R = 24.0
START_BOTTOM = 4.0   # the container is already slung and lifted when the sequence opens
CLEAR_BOTTOM = 8.0
DECK_TOP = 1.52
SLEW_END = math.radians(100)
DROP_R = 18.0
TRUCK_EXIT = 60.0
SLACK = 0.5          # hook sling point above the roof while the master link is taken off

THETA0 = math.radians(-40)  # jib bearing at slew 0; the crane slews clockwise (bearing = THETA0 - slew)

def clamp01(v): return min(1.0, max(0.0, v))
def smooth(v):
    t = clamp01(v); return t * t * t * (t * (t * 6 - 15) + 10)
def seg(p, a, b): return smooth((p - a) / (b - a))
def lerp(a, b, t): return a + (b - a) * t

def state_at(p):
    slew = lerp(0, SLEW_END, seg(p, 0.16, 0.5))
    radius = lerp(PICK_R, DROP_R, seg(p, 0.2, 0.47))
    cb = lerp(START_BOTTOM, CLEAR_BOTTOM, seg(p, 0.04, 0.16))
    if p >= 0.5:
        t = clamp01((p - 0.5) / 0.2)
        cb = lerp(CLEAR_BOTTOM, DECK_TOP, 1 - math.pow(1 - smooth(t), 1.7))
    roof1 = DECK_TOP + C_H
    if p < 0.7: hook_y = cb + C_H + SLING
    elif p < 0.76: hook_y = lerp(roof1 + SLING, roof1 + SLACK, seg(p, 0.7, 0.73))
    else: hook_y = lerp(roof1 + SLACK, roof1 + SLACK + 12, seg(p, 0.76, 0.88))
    return dict(
        slew=slew, theta=THETA0 - slew, radius=radius, hookY=hook_y, cb=cb,
        attached=p < 0.73, loaded=p < 0.7,
        truckD=lerp(0, TRUCK_EXIT, math.pow(seg(p, 0.86, 1), 1.5)),
        free=clamp01((p - 0.05) / 0.04) * (1 - clamp01((p - 0.58) / 0.06)),
        link=1 - seg(p, 0.73, 0.76),           # 1 = link set hanging in the hook, 0 = laid on the roof
        sag=0.03 * seg(p, 0.7, 0.73),          # trailer suspension settling under the container
    )

# ------------------------------------------------------------------ scene reset / render settings
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "HIP"
prefs.get_devices()
gpu = [d for d in prefs.devices if d.type == "HIP" and "9070" in d.name] or [d for d in prefs.devices if d.type == "HIP"]
for d in prefs.devices:
    d.use = d in gpu[:1]
if not gpu and "--allow-cpu" not in argv:
    raise SystemExit("no HIP GPU found (pass --allow-cpu to render on the CPU)")
scene.cycles.device = "GPU"
print("RENDER_DEVICE", [d.name for d in prefs.devices if d.use], flush=True)
cy = scene.cycles
cy.samples = SAMPLES
cy.use_adaptive_sampling = True
cy.adaptive_threshold = float(arg("--noise", "0.01"))
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
try:
    cy.denoising_use_gpu = True
    cy.denoising_prefilter = "ACCURATE"
    cy.denoising_quality = "HIGH"
except Exception: pass
cy.seed = 0
cy.use_animated_seed = False  # static parts of the frame denoise identically: no shimmer
cy.max_bounces = 10
cy.diffuse_bounces = 4
cy.glossy_bounces = 4
cy.transmission_bounces = 8
cy.transparent_max_bounces = 8
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.blur_glossy = 0.5
cy.filter_width = 1.5
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = RES
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
vs = scene.view_settings
vs.view_transform = arg("--view", "Khronos PBR Neutral")
vs.look = "None"
vs.exposure = float(arg("--exposure", "-0.45"))
img = scene.render.image_settings
img.file_format = FMT
if FMT == "WEBP": img.quality = int(arg("--quality", "82"))
if FMT == "JPEG": img.quality = 92
img.color_mode = "RGB"
col = scene.collection

# ------------------------------------------------------------------ node helpers
def sock(node, name, out=False):
    coll = node.outputs if out else node.inputs
    for s in coll:
        if s.name == name and s.enabled: return s
    for s in coll:
        if s.name == name: return s
    raise KeyError(f"{node.bl_idname} has no socket {name}")

class NT:
    def __init__(self, mat):
        mat.use_nodes = True
        self.t = mat.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new("ShaderNodeOutputMaterial")
    def n(self, kind, **ins):
        node = self.t.nodes.new(kind)
        for k, v in ins.items():
            if k.startswith("_"): setattr(node, k[1:], v)
            else: self.set(node, k.replace("__", " "), v)
        return node
    def set(self, node, name, v):
        s = sock(node, name)
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, s)
        elif isinstance(v, bpy.types.Node): self.t.links.new(v.outputs[0], s)
        else:
            if s.type == "RGBA" and len(v) == 3: v = (*v, 1.0)
            s.default_value = v
    def o(self, node, name): return sock(node, name, out=True)
    def math(self, op, a, b=0.0, clamp=False):
        m = self.n("ShaderNodeMath", _operation=op, _use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, m.inputs[i])
            else: m.inputs[i].default_value = v
        return m.outputs[0]
    def mix(self, fac, a, b):
        m = self.n("ShaderNodeMix", _data_type="RGBA")
        fs = [x for x in m.inputs if x.name == "Factor" and x.enabled][0]
        if isinstance(fac, bpy.types.NodeSocket): self.t.links.new(fac, fs)
        else: fs.default_value = fac
        for name, v in (("A", a), ("B", b)):
            s = [x for x in m.inputs if x.name == name and x.type == "RGBA"][0]
            if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, s)
            else: s.default_value = (*v, 1.0) if len(v) == 3 else v
        return [x for x in m.outputs if x.type == "RGBA"][0]
    def mapr(self, v, a, b, c=0.0, d=1.0):
        m = self.n("ShaderNodeMapRange", _clamp=True)
        self.set(m, "Value", v)
        m.inputs["From Min"].default_value = a; m.inputs["From Max"].default_value = b
        m.inputs["To Min"].default_value = c; m.inputs["To Max"].default_value = d
        return m.outputs["Result"]
    def finish(self, shader):
        self.t.links.new(shader.outputs[0], self.out.inputs["Surface"])

def coords(nt, kind="Object"): return nt.o(nt.n("ShaderNodeTexCoord"), kind)
def noise(nt, vec_, scale, detail=4.0, rough=0.55):
    n = nt.n("ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=rough)
    nt.set(n, "Vector", vec_)
    return nt.o(n, "Factor")
def stretch(nt, vec_, sx, sy, sz):
    m = nt.n("ShaderNodeMapping", Scale=(sx, sy, sz)); nt.set(m, "Vector", vec_)
    return nt.o(m, "Vector")
def srgb(r, g, b):
    f = lambda c: (c / 255.0) / 12.92 if c / 255.0 <= 0.04045 else ((c / 255.0 + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b))
def principled(nt, **kw):
    bsdf = nt.n("ShaderNodeBsdfPrincipled")
    for k, v in kw.items(): nt.set(bsdf, k.replace("_", " "), v)
    return bsdf

MATS = {}
def new_mat(name):
    m = bpy.data.materials.new(name); MATS[name] = m; return m

def edge_wear(nt, amount, width=0.6):
    """0..1 mask on convex and concave edges (Bevel normal vs. true normal), broken up by noise: chipped paint."""
    bev = nt.n("ShaderNodeBevel", Radius=0.012 + 0.01 * width, _samples=6)
    geo = nt.n("ShaderNodeNewGeometry")
    d = nt.n("ShaderNodeVectorMath", _operation="DOT_PRODUCT")
    nt.set(d, "Vector", nt.o(bev, "Normal")); d.inputs[1].default_value = (0, 0, 0)
    nt.t.links.new(nt.o(geo, "Normal"), d.inputs[1])
    e = nt.mapr(nt.o(d, "Value"), 0.985, 0.85, 0.0, 1.0)
    brk = nt.mapr(noise(nt, coords(nt), 18.0, 6, 0.7), 0.42, 0.6, 0.0, 1.0)
    return nt.math("MULTIPLY", nt.math("MULTIPLY", e, brk), amount)

def painted(name, color, rough=0.42, grime=(0.11, 0.1, 0.085), grime_amt=0.3, coat=0.0, coat_rough=0.06,
            metal=0.0, streaks=True, wear=0.0, wear_col=(0.2, 0.2, 0.21), bump=0.06, flake=0.0, rust=0.0, objvar=0.0):
    """Industrial paint: tone and gloss variation, crevice dirt (AO), rain streaks, chipped edges."""
    m = new_mat(name); nt = NT(m)
    co = coords(nt)
    big = noise(nt, co, 0.45, 3, 0.5)
    mid = noise(nt, co, 4.0, 5, 0.55)
    fine = noise(nt, co, 60.0, 8, 0.6)
    ao = nt.n("ShaderNodeAmbientOcclusion", Distance=0.2, _samples=8)
    dirt = nt.math("MULTIPLY", nt.mapr(nt.o(ao, "AO"), 0.4, 0.95, 1.0, 0.0), grime_amt)
    if streaks:
        st = noise(nt, stretch(nt, co, 10.0, 10.0, 0.3), 6.0, 5, 0.6)
        dirt = nt.math("ADD", dirt, nt.mapr(st, 0.5, 0.78, 0.0, grime_amt * 0.45))
    dirt = nt.math("MINIMUM", nt.math("MULTIPLY", dirt, nt.mapr(big, 0.25, 0.75, 0.6, 1.25)), 0.8)
    base = nt.mix(nt.mapr(big, 0.2, 0.8, 0.0, 0.07), color, tuple(c * 0.8 for c in color))
    base = nt.mix(nt.mapr(mid, 0.35, 0.65, 0.0, 0.05), base, tuple(min(1, c * 1.12) for c in color))
    if objvar:   # each part (and each mast section) a slightly different black / charcoal
        rnd = nt.o(nt.n("ShaderNodeObjectInfo"), "Random")
        base = nt.mix(nt.math("MULTIPLY", rnd, objvar), base, tuple(min(1, c * 2.2 + 0.004) for c in color))
    base = nt.mix(dirt, base, grime)
    r = nt.mapr(mid, 0.3, 0.7, rough - 0.05, rough + 0.07)
    r = nt.math("ADD", r, nt.math("MULTIPLY", dirt, 0.35))
    met = metal
    if wear:
        w = edge_wear(nt, wear)
        base = nt.mix(w, base, wear_col)
        r = nt.math("ADD", r, nt.math("MULTIPLY", w, 0.1))
        met = nt.math("ADD", w, metal) if metal == 0 else metal
    if rust:     # a little rust bleeding from crevices: joints, bolt seats, seams
        crev = nt.mapr(nt.o(ao, "AO"), 0.25, 0.8, 1.0, 0.0)
        spots = nt.mapr(noise(nt, co, 16.0, 8, 0.7), 0.56, 0.68, 0.0, 1.0)
        rm = nt.math("MULTIPLY", nt.math("MULTIPLY", crev, spots), rust)
        rc = nt.mix(noise(nt, co, 45.0, 4, 0.6), srgb(96, 44, 18), srgb(58, 30, 16))
        base = nt.mix(rm, base, rc)
        r = nt.math("ADD", r, nt.math("MULTIPLY", rm, 0.3))
    bmp = nt.n("ShaderNodeBump", Strength=bump, Distance=0.002); nt.set(bmp, "Height", fine)
    b = principled(nt, Base_Color=base, Metallic=met, Roughness=r)
    nt.set(b, "Normal", nt.o(bmp, "Normal"))
    if coat:
        nt.set(b, "Coat Weight", coat); nt.set(b, "Coat Roughness", coat_rough)
        peel = nt.n("ShaderNodeBump", Strength=0.05, Distance=0.001)
        nt.set(peel, "Height", noise(nt, co, 220.0, 3, 0.5))
        nt.set(b, "Coat Normal", nt.o(peel, "Normal"))
    nt.finish(b)
    return m

def metal_mat(name, color, rough=0.35, var=0.12, scale=6.0, spangle=False, aniso=0.0):
    m = new_mat(name); nt = NT(m)
    co = coords(nt)
    nz = noise(nt, co, scale, 6, 0.6)
    r = nt.mapr(nz, 0.3, 0.7, max(0.03, rough - var), min(1, rough + var))
    c = color
    if spangle:  # hot-dip galvanising: crystalline spangle in tone and gloss
        vor = nt.n("ShaderNodeTexVoronoi", Scale=38.0); nt.set(vor, "Vector", co)
        sp = nt.o(vor, "Color")
        spv = nt.n("ShaderNodeSeparateColor"); nt.set(spv, "Color", sp)
        f = nt.o(spv, "Red")
        c = nt.mix(nt.mapr(f, 0, 1, 0, 0.35), color, tuple(x * 0.82 for x in color))
        r = nt.math("ADD", r, nt.mapr(f, 0, 1, -0.06, 0.08))
    b = principled(nt, Base_Color=c, Metallic=1.0, Roughness=r)
    if aniso: nt.set(b, "Anisotropic", aniso)
    nt.finish(b)
    return m

def plain(name, color, rough=0.5, var=0.1, scale=3.0, metal=0.0, coat=0.0, sheen=0.0):
    m = new_mat(name); nt = NT(m)
    co = coords(nt)
    r = nt.mapr(noise(nt, co, scale, 6, 0.6), 0.3, 0.7, max(0.02, rough - var), min(1, rough + var))
    b = principled(nt, Base_Color=color, Metallic=metal, Roughness=r)
    if coat: nt.set(b, "Coat Weight", coat); nt.set(b, "Coat Roughness", 0.1)
    if sheen: nt.set(b, "Sheen Weight", sheen)
    nt.finish(b)
    return m

def concrete(name, color, rough=0.85, pores=True):
    m = new_mat(name); nt = NT(m)
    co = coords(nt)
    big = noise(nt, co, 0.8, 4, 0.55); fine = noise(nt, co, 90.0, 8, 0.7)
    c = nt.mix(nt.mapr(big, 0.3, 0.7, 0.0, 1.0), color, tuple(x * 0.86 for x in color))
    h = fine
    if pores:
        vor = nt.n("ShaderNodeTexVoronoi", Scale=120.0, _feature="F1"); nt.set(vor, "Vector", co)
        pore = nt.mapr(nt.o(vor, "Distance"), 0.0, 0.08, 1.0, 0.0)
        pore = nt.math("MULTIPLY", pore, nt.mapr(noise(nt, co, 9.0, 3, 0.5), 0.5, 0.7, 0.0, 1.0))
        c = nt.mix(nt.math("MULTIPLY", pore, 0.6), c, tuple(x * 0.5 for x in color))
        h = nt.math("SUBTRACT", fine, nt.math("MULTIPLY", pore, 0.8))
    ao = nt.n("ShaderNodeAmbientOcclusion", Distance=0.15, _samples=8)
    c = nt.mix(nt.mapr(nt.o(ao, "AO"), 0.5, 1.0, 0.45, 0.0), c, tuple(x * 0.55 for x in color))
    w = edge_wear(nt, 0.7)
    c = nt.mix(w, c, tuple(min(1, x * 1.15) for x in color))
    bmp = nt.n("ShaderNodeBump", Strength=0.35, Distance=0.004); nt.set(bmp, "Height", h)
    b = principled(nt, Base_Color=c, Roughness=rough)
    nt.set(b, "Normal", nt.o(bmp, "Normal"))
    nt.finish(b)
concrete("concrete_block", srgb(158, 155, 148))
concrete("foundation", srgb(170, 167, 160))

def glass(name, tint=(0.86, 0.9, 0.89), rough=0.0):
    m = new_mat(name); nt = NT(m)
    b = principled(nt, Base_Color=tint, Roughness=rough, IOR=1.52, Transmission_Weight=1.0)
    nt.finish(b)
glass("glass")
glass("glass_tinted", tint=(0.55, 0.6, 0.6))

def lamp_mat(name, color, emit=0.0, rough=0.05):
    m = new_mat(name); nt = NT(m)
    b = principled(nt, Base_Color=color, Roughness=rough, Transmission_Weight=0.9, IOR=1.5)
    if emit: nt.set(b, "Emission Color", color); nt.set(b, "Emission Strength", emit)
    nt.finish(b)
lamp_mat("lamp_clear", (0.96, 0.96, 0.96))
lamp_mat("lamp_amber", srgb(255, 140, 10), 0.2)
lamp_mat("lamp_red", srgb(190, 16, 12), 0.15)
lamp_mat("obstacle_red", srgb(220, 20, 14), 1.5, rough=0.3)
plain("reflector", srgb(150, 10, 8), rough=0.2)

def load_img(fn):
    im = bpy.data.images.load(os.path.join(HERE, "tex", fn)); im.colorspace_settings.name = "sRGB"; return im
IMG = {k: load_img(f"{k}.png") for k in ("side", "door", "banner")}

def decal_uv(nt, u, v):
    comb = nt.n("ShaderNodeCombineXYZ"); nt.set(comb, "X", u); nt.set(comb, "Y", v)
    return nt.o(comb, "Vector")

def container_paint(name, mode):
    """VaultScope purple container paint, white lettering painted on in container object space (it follows the corrugation).
    mode: 'side+' (x>0 wall), 'side-' (x<0 wall), 'door' (+y end), 'plain'."""
    m = new_mat(name); nt = NT(m)
    co = coords(nt)
    sep = nt.n("ShaderNodeSeparateXYZ"); nt.set(sep, "Vector", co)
    X, Y, Z = nt.o(sep, "X"), nt.o(sep, "Y"), nt.o(sep, "Z")
    big = noise(nt, co, 0.8, 3, 0.5)
    fine = noise(nt, co, 70.0, 8, 0.65)
    geo = nt.n("ShaderNodeNewGeometry")
    nsep = nt.n("ShaderNodeSeparateXYZ"); nt.set(nsep, "Vector", nt.o(geo, "Normal"))
    up = nt.mapr(nt.o(nsep, "Z"), 0.6, 1.0, 0.0, 0.45)          # dust settles on top surfaces
    low = nt.mapr(Z, -C_H / 2, -C_H / 2 + 0.6, 0.22, 0.0)        # road grime near the bottom
    st = nt.mapr(noise(nt, stretch(nt, co, 16.0, 16.0, 0.22), 5.0, 6, 0.6), 0.52, 0.8, 0.0, 0.22)
    dust = nt.math("ADD", nt.math("ADD", up, low), st)
    dust = nt.math("MULTIPLY", dust, nt.mapr(big, 0.25, 0.75, 0.5, 1.25))
    ao = nt.n("ShaderNodeAmbientOcclusion", Distance=0.1, _samples=8)
    dust = nt.math("ADD", dust, nt.mapr(nt.o(ao, "AO"), 0.45, 0.95, 0.3, 0.0))
    dust = nt.math("MINIMUM", dust, 0.85)
    purple = nt.mix(nt.mapr(big, 0.2, 0.8, 0.0, 1.0), srgb(46, 0, 140), srgb(58, 3, 166))   # #3A00A8 with fading
    purple = nt.mix(nt.mapr(noise(nt, co, 3.0, 4, 0.5), 0.3, 0.7, 0.0, 0.12), purple, srgb(80, 40, 160))
    base = nt.mix(nt.math("MULTIPLY", dust, 0.38), purple, srgb(132, 122, 112))
    w = edge_wear(nt, 0.7, 0.4)  # scuffed edges show grey primer and steel
    base = nt.mix(w, base, srgb(96, 92, 88))
    rust = nt.mapr(noise(nt, co, 9.0, 8, 0.7), 0.72, 0.77, 0.0, 1.0)
    rust = nt.math("MULTIPLY", rust, nt.mapr(noise(nt, co, 1.7, 2, 0.5), 0.56, 0.7, 0.0, 1.0))
    rust = nt.math("MAXIMUM", rust, nt.math("MULTIPLY", w, 0.6))
    base = nt.mix(nt.math("MULTIPLY", rust, 0.8), base, srgb(84, 44, 24))
    rough = nt.math("ADD", nt.mapr(fine, 0.3, 0.7, 0.36, 0.48), nt.math("MULTIPLY", dust, 0.35))
    if mode != "plain":
        if mode == "side+":
            u = nt.math("ADD", nt.math("DIVIDE", Y, C_LEN), 0.5); im = IMG["side"]
        elif mode == "side-":
            u = nt.math("SUBTRACT", 0.5, nt.math("DIVIDE", Y, C_LEN)); im = IMG["side"]
        else:
            u = nt.math("SUBTRACT", 0.5, nt.math("DIVIDE", X, C_W)); im = IMG["door"]
        v = nt.math("ADD", nt.math("DIVIDE", Z, C_H), 0.5)
        tex = nt.n("ShaderNodeTexImage", _image=im, _extension="CLIP", _interpolation="Cubic")
        nt.set(tex, "Vector", decal_uv(nt, u, v))
        a = nt.o(tex, "Alpha")
        chips = nt.mapr(noise(nt, co, 34.0, 8, 0.7), 0.73, 0.765, 1.0, 0.0)
        a = nt.math("MULTIPLY", a, chips)
        white = nt.mix(nt.math("MULTIPLY", dust, 0.5), srgb(236, 236, 232), srgb(178, 170, 160))
        base = nt.mix(a, base, white)
        rough = nt.math("SUBTRACT", rough, nt.math("MULTIPLY", a, 0.06))
    bmp = nt.n("ShaderNodeBump", Strength=0.1, Distance=0.002); nt.set(bmp, "Height", fine)
    b = principled(nt, Base_Color=base, Roughness=rough)
    nt.set(b, "Normal", nt.o(bmp, "Normal"))
    nt.set(b, "Coat Weight", 0.2); nt.set(b, "Coat Roughness", 0.25)
    nt.finish(b)
for mode, nm in (("side+", "cont_side_p"), ("side-", "cont_side_n"), ("door", "cont_door"), ("plain", "cont_plain")):
    container_paint(nm, mode)
plain("cont_floor", srgb(70, 52, 36), rough=0.8)  # hardwood floor, seen through the forklift pockets

def image_mat(name, im, axis_u, axis_v, origin, size_u, size_v, rough=0.55):
    """Printed mesh banner, mapped in object space."""
    m = new_mat(name); nt = NT(m)
    co = coords(nt)
    def proj(axis, o, s):
        d = nt.n("ShaderNodeVectorMath", _operation="DOT_PRODUCT")
        nt.set(d, "Vector", co); d.inputs[1].default_value = axis
        return nt.mapr(nt.o(d, "Value"), o, o + s, 0.0, 1.0)
    tex = nt.n("ShaderNodeTexImage", _image=im, _extension="EXTEND", _interpolation="Cubic")
    nt.set(tex, "Vector", decal_uv(nt, proj(axis_u, origin[0], size_u), proj(axis_v, origin[1], size_v)))
    c = nt.mix(nt.mapr(noise(nt, co, 3.0, 4, 0.5), 0.3, 0.7, 0.0, 0.12), nt.o(tex, "Color"), (0.5, 0.48, 0.45))
    b = principled(nt, Base_Color=c, Roughness=rough, Sheen_Weight=0.3)
    nt.finish(b)
    return m

BGC = float(arg("--bg", "1.25"))
SITE = Vector((4.0, -6.0, 0.0))
def ground_mat():
    """Light, finely finished concrete slab with saw-cut joints; far away it dissolves into the backdrop."""
    m = new_mat("ground"); nt = NT(m)
    co = coords(nt)
    sep = nt.n("ShaderNodeSeparateXYZ"); nt.set(sep, "Vector", co)
    X, Y = nt.o(sep, "X"), nt.o(sep, "Y")
    def joint(v, period):
        w = nt.math("PINGPONG", v, period / 2)
        return nt.mapr(w, 0.0, 0.006, 1.0, 0.0)
    j = nt.math("MAXIMUM", joint(nt.math("ADD", X, 3.0), 6.0), joint(nt.math("ADD", Y, 3.0), 6.0))
    big = noise(nt, co, 0.04, 4, 0.55)
    mid = noise(nt, co, 0.5, 6, 0.6)
    fine = noise(nt, co, 70.0, 8, 0.7)
    trowel = noise(nt, stretch(nt, co, 1.0, 3.0, 1.0), 1.6, 5, 0.65)  # power-trowel swirls
    c = nt.mix(nt.mapr(big, 0.3, 0.7, 0.0, 1.0), srgb(202, 200, 194), srgb(186, 184, 178))
    c = nt.mix(nt.mapr(mid, 0.35, 0.65, 0.0, 0.18), c, srgb(170, 168, 162))
    c = nt.mix(nt.mapr(trowel, 0.4, 0.6, 0.0, 0.08), c, srgb(214, 213, 208))
    c = nt.mix(nt.math("MULTIPLY", j, 0.75), c, srgb(96, 94, 90))
    r = nt.math("ADD", nt.mapr(fine, 0.3, 0.7, 0.7, 0.86), nt.mapr(trowel, 0.4, 0.6, 0.06, -0.08))
    h = nt.math("SUBTRACT", nt.math("MULTIPLY", fine, 0.5), j)
    bmp = nt.n("ShaderNodeBump", Strength=0.2, Distance=0.003); nt.set(bmp, "Height", h)
    b = principled(nt, Base_Color=c, Roughness=r)
    nt.set(b, "Normal", nt.o(bmp, "Normal"))
    cen = nt.n("ShaderNodeVectorMath", _operation="SUBTRACT"); nt.set(cen, "Vector", co); cen.inputs[1].default_value = SITE
    vl = nt.n("ShaderNodeVectorMath", _operation="LENGTH"); nt.set(vl, "Vector", nt.o(cen, "Vector"))
    fade = nt.mapr(nt.o(vl, "Value"), *[float(v) for v in arg("--fade", "110,330").split(",")], 0.0, 1.0)
    em = nt.n("ShaderNodeEmission", Strength=1.0); nt.set(em, "Color", (BGC, BGC, BGC * 0.985))
    mx = nt.n("ShaderNodeMixShader")
    nt.t.links.new(fade, mx.inputs[0]); nt.t.links.new(b.outputs[0], mx.inputs[1]); nt.t.links.new(em.outputs[0], mx.inputs[2])
    nt.finish(mx)
ground_mat()

def wood_mat():
    m = new_mat("wood"); nt = NT(m)
    co = coords(nt)
    w = nt.n("ShaderNodeTexWave", _wave_type="BANDS", Scale=2.0, Distortion=6.0, Detail=4.0)
    nt.set(w, "Vector", stretch(nt, co, 0.2, 6.0, 6.0))
    c = nt.mix(nt.o(w, "Factor"), srgb(128, 100, 70), srgb(92, 70, 46))
    c = nt.mix(nt.mapr(noise(nt, co, 2.0, 4, 0.5), 0.4, 0.7, 0.0, 0.5), c, srgb(80, 76, 70))  # weathered grey
    b = principled(nt, Base_Color=c, Roughness=0.86)
    nt.finish(b)
wood_mat()

def tire_mat():
    m = new_mat("tire"); nt = NT(m)
    co = coords(nt)
    sep = nt.n("ShaderNodeSeparateXYZ"); nt.set(sep, "Vector", co)
    X, Y, Z = nt.o(sep, "X"), nt.o(sep, "Y"), nt.o(sep, "Z")
    ang = nt.math("ARCTAN2", Z, X)
    rr = nt.math("SQRT", nt.math("ADD", nt.math("MULTIPLY", X, X), nt.math("MULTIPLY", Z, Z)))
    on_tread = nt.mapr(rr, 0.505, 0.525, 0.0, 1.0)
    # rib tread: circumferential grooves plus sipes
    grooves = nt.mapr(nt.math("PINGPONG", nt.math("ADD", Y, 1.0), 0.045), 0.0, 0.008, 1.0, 0.0)
    sipes = nt.mapr(nt.math("SINE", nt.math("MULTIPLY", ang, 90.0)), 0.85, 1.0, 0.0, 1.0)
    groove = nt.math("MULTIPLY", nt.math("MAXIMUM", grooves, nt.math("MULTIPLY", sipes, 0.6)), on_tread)
    fine = noise(nt, co, 120.0, 6, 0.6)
    bmp = nt.n("ShaderNodeBump", Strength=0.8, Distance=0.008)
    nt.set(bmp, "Height", nt.math("SUBTRACT", nt.math("MULTIPLY", fine, 0.05), groove))
    # sidewalls pick up a little road dust; the tread is worn smoother and darker
    dust = nt.mapr(noise(nt, co, 6.0, 4, 0.5), 0.35, 0.75, 0.0, 1.0)
    c = nt.mix(nt.math("MULTIPLY", nt.math("SUBTRACT", 1.0, on_tread), nt.math("MULTIPLY", dust, 0.5)), (0.024, 0.024, 0.025), (0.075, 0.07, 0.064))
    r = nt.mix(on_tread, (0.82, 0.82, 0.82), (0.68, 0.68, 0.68))
    rs = nt.n("ShaderNodeSeparateColor"); nt.set(rs, "Color", r)
    b = principled(nt, Base_Color=c, Roughness=nt.o(rs, "Red"), Sheen_Weight=0.15)
    nt.set(b, "Normal", nt.o(bmp, "Normal"))
    nt.finish(b)
tire_mat()

def rim_mat():
    painted("rim", srgb(196, 198, 200), rough=0.32, grime=(0.18, 0.15, 0.12), grime_amt=0.35, coat=0.5, streaks=False, wear=0.2)
rim_mat()

# ------------------------------------------------------------------ mesh builder
class Part:
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new(); self.mats = []
    def mi(self, mat):
        if mat not in self.mats: self.mats.append(mat)
        return self.mats.index(mat)
    def _tag(self, verts, mat, smooth=True):
        i = self.mi(mat); faces = set()
        for v in verts: faces.update(v.link_faces)
        for f in faces: f.material_index = i; f.smooth = smooth
    def box(self, c, s, mat, rot=None):
        M = Matrix.Translation(Vector(c)) @ (rot.to_4x4() if rot else Matrix()) @ Matrix.Diagonal((*s, 1))
        self._tag(bmesh.ops.create_cube(self.bm, size=1.0, matrix=M)["verts"], mat)
    def frame(self, a, b, up=(0, 0, 1)):
        a, b = Vector(a), Vector(b); d = b - a; L = d.length
        z = d / L; upv = Vector(up)
        if abs(z.dot(upv)) > 0.98: upv = Vector((1, 0, 0)) if abs(z.x) < 0.9 else Vector((0, 1, 0))
        x = upv.cross(z).normalized(); y = z.cross(x)
        return a, b, L, x, y, z
    def obox(self, a, b, cx, cy, w, h, mat, up=(0, 0, 1)):
        """Box along a->b whose cross-section (w x h) is centred at (cx, cy) in the segment's frame."""
        a, b, L, x, y, z = self.frame(a, b, up)
        if L < 1e-6: return
        R = Matrix((x, y, z)).transposed()
        self.box((a + b) / 2 + x * cx + y * cy, (w, h, L), mat, R)
    def beam(self, a, b, w, mat, h=None, up=(0, 0, 1)):
        self.obox(a, b, 0, 0, w, h or w, mat, up)
    def angle(self, a, b, leg, t, mat, up=(0, 0, 1), sx=1, sy=1):
        """Equal-leg angle section; the heel lies on the line a->b, legs towards +x/+y (signs sx, sy)."""
        self.obox(a, b, sx * leg / 2, sy * t / 2, leg, t, mat, up)
        self.obox(a, b, sx * t / 2, sy * leg / 2, t, leg, mat, up)
    def channel(self, a, b, w, h, t, mat, up=(0, 0, 1), open_x=1):
        """C channel: web of height h, flanges of width w, opening towards +x (open_x=1) or -x."""
        self.obox(a, b, -open_x * (w / 2 - t / 2), 0, t, h, mat, up)
        for s in (-1, 1): self.obox(a, b, 0, s * (h / 2 - t / 2), w, t, mat, up)
    def ibeam(self, a, b, w, h, tw, tf, mat, up=(0, 0, 1)):
        self.obox(a, b, 0, 0, tw, h - 2 * tf, mat, up)
        for s in (-1, 1): self.obox(a, b, 0, s * (h / 2 - tf / 2), w, tf, mat, up)
    def cyl(self, a, b, r, mat, segs=16, r2=None, caps=True):
        a, b = Vector(a), Vector(b); d = b - a; L = d.length
        if L < 1e-6: return
        q = d.normalized().to_track_quat("Z", "Y")
        M = Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4()
        res = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=segs,
                                    radius1=r, radius2=r if r2 is None else r2, depth=L, matrix=M)
        self._tag(res["verts"], mat)
    def tube(self, pts, r, mat, segs=12, caps=True, closed=False):
        pts = [Vector(p) for p in pts]
        rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
        n = None; rings = []
        N = len(pts)
        for i, p in enumerate(pts):
            if closed: t = (pts[(i + 1) % N] - pts[(i - 1) % N]).normalized()
            else: t = (pts[min(i + 1, N - 1)] - pts[max(i - 1, 0)]).normalized()
            if n is None: n = t.orthogonal().normalized()
            n = (n - t * n.dot(t)).normalized(); bi = t.cross(n)
            rings.append([self.bm.verts.new(p + rs[i] * (math.cos(2 * math.pi * k / segs) * n + math.sin(2 * math.pi * k / segs) * bi)) for k in range(segs)])
        idx = self.mi(mat)
        last = N if closed else N - 1
        for i in range(last):
            r0, r1 = rings[i], rings[(i + 1) % N]
            for k in range(segs):
                f = self.bm.faces.new((r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]))
                f.material_index = idx; f.smooth = True
        if caps and not closed:
            for ring, rev in ((rings[0], True), (rings[-1], False)):
                f = self.bm.faces.new(list(reversed(ring)) if rev else ring); f.material_index = idx; f.smooth = True
    def lathe(self, prof, mat, segs=48, axis="Y", center=(0, 0, 0), smooth=True):
        """Revolve (radius, axial) profile points around an axis through center."""
        c = Vector(center); vs = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            for (r, ax) in prof:
                if axis == "Y": vs.append(self.bm.verts.new(c + Vector((r * math.cos(a), ax, r * math.sin(a)))))
                elif axis == "Z": vs.append(self.bm.verts.new(c + Vector((r * math.cos(a), r * math.sin(a), ax))))
                else: vs.append(self.bm.verts.new(c + Vector((ax, r * math.cos(a), r * math.sin(a)))))
        m = len(prof); idx = self.mi(mat)
        for s in range(segs):
            for k in range(m - 1):
                a = s * m + k; b = ((s + 1) % segs) * m + k
                f = self.bm.faces.new((vs[a], vs[b], vs[b + 1], vs[a + 1])); f.material_index = idx; f.smooth = smooth
    def quad(self, pts, mat, smooth=False):
        f = self.bm.faces.new([self.bm.verts.new(Vector(p)) for p in pts]); f.material_index = self.mi(mat); f.smooth = smooth
    def raw(self, verts, faces, mat, smooth=True):
        vs = [self.bm.verts.new(Vector(v)) for v in verts]; idx = self.mi(mat)
        for fc in faces:
            f = self.bm.faces.new([vs[i] for i in fc]); f.material_index = idx; f.smooth = smooth
    def slab(self, poly, z0, z1, mat, axis="Z"):
        """Prism from a convex 2D polygon. axis Z: poly in (x,y), extruded z0..z1; axis Y: poly in (x,z), extruded y0..y1."""
        n = len(poly)
        if axis == "Z": vb = [(x, y, z0) for x, y in poly]; vt = [(x, y, z1) for x, y in poly]
        else: vb = [(x, z0, z) for x, z in poly]; vt = [(x, z1, z) for x, z in poly]
        faces = [list(range(n))[::-1], list(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        self.raw(vb + vt, faces, mat, smooth=False)
    def build(self, bevel=0.0, segs=2, parent=None, angle=40, wn=False):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        self.bm.to_mesh(me); self.bm.free()
        for m in self.mats: me.materials.append(MATS[m])
        ob = bpy.data.objects.new(self.name, me); col.objects.link(ob)
        if bevel > 0:
            md = ob.modifiers.new("bevel", "BEVEL")
            md.width = bevel; md.segments = segs; md.limit_method = "ANGLE"
            md.angle_limit = math.radians(angle); md.harden_normals = True; md.miter_outer = "MITER_ARC"
        if wn: ob.modifiers.new("wn", "WEIGHTED_NORMAL").keep_sharp = True
        if parent: ob.parent = parent
        return ob

def empty(name, parent=None):
    e = bpy.data.objects.new(name, None); col.objects.link(e)
    if parent: e.parent = parent
    return e

def pol(r, t, z): return Vector((r * math.cos(t), r * math.sin(t), z))

# ======================================================================= palette (v3)
PURPLE = srgb(58, 0, 168)        # VaultScope purple #3A00A8, sampled from the official lockup
DUST = srgb(120, 113, 102)       # light road / site dust: on black paint dirt reads lighter, not darker
painted("crane", srgb(21, 21, 23), rough=0.4, grime=DUST, grime_amt=0.14, wear=0.32, wear_col=srgb(112, 110, 104),
        rust=0.3, objvar=0.35, coat=0.2, coat_rough=0.3)
painted("crane_char", srgb(40, 41, 43), rough=0.44, grime=DUST, grime_amt=0.14, wear=0.28, wear_col=srgb(122, 120, 114),
        rust=0.25, objvar=0.3)
painted("crane_dark", srgb(29, 29, 31), rough=0.5, grime=DUST, grime_amt=0.18, wear=0.22, wear_col=srgb(122, 120, 114), rust=0.2)
painted("crane_white", srgb(52, 53, 55), rough=0.36, grime=DUST, grime_amt=0.12, wear=0.15, coat=0.3)  # cab/cabinet panels
painted("hazard_yellow", srgb(228, 172, 18), rough=0.42, grime=DUST, grime_amt=0.12, wear=0.3, wear_col=srgb(40, 40, 40), streaks=False)
painted("stripe_red", srgb(196, 28, 24), rough=0.4, grime_amt=0.2, streaks=False)
metal_mat("galv", (0.6, 0.61, 0.62), rough=0.42, var=0.15, spangle=True)
metal_mat("bolt", (0.5, 0.5, 0.5), rough=0.45, var=0.15, scale=60)
metal_mat("steel", (0.42, 0.42, 0.43), rough=0.32)
metal_mat("steel_oily", (0.2, 0.2, 0.21), rough=0.3, var=0.1)
metal_mat("rope", (0.32, 0.32, 0.33), rough=0.36, var=0.08, scale=40)
metal_mat("alu", (0.86, 0.87, 0.88), rough=0.26, var=0.06, scale=30, aniso=0.6)
metal_mat("stainless", (0.72, 0.72, 0.73), rough=0.18, var=0.05, scale=30, aniso=0.4)
metal_mat("chrome", (0.94, 0.94, 0.95), rough=0.05, var=0.02)
metal_mat("rim_alu", (0.9, 0.9, 0.91), rough=0.13, var=0.05, scale=20, aniso=0.35)
metal_mat("brake", (0.25, 0.23, 0.22), rough=0.55, var=0.15, scale=8)
plain("rubber", (0.022, 0.022, 0.023), rough=0.78, var=0.06)
plain("hole", (0.004, 0.004, 0.004), rough=0.9, var=0.0)
plain("plastic_black", (0.026, 0.026, 0.028), rough=0.5, var=0.1)
plain("plastic_grey", srgb(46, 46, 48), rough=0.55, var=0.1)
plain("interior", srgb(34, 34, 36), rough=0.78, sheen=0.4)
plain("interior_dash", srgb(20, 20, 22), rough=0.6)
plain("seat", srgb(46, 46, 49), rough=0.85, var=0.1, scale=40, sheen=0.6)
plain("grating", (0.4, 0.4, 0.41), rough=0.45, metal=1.0, var=0.15)
plain("hose_red", srgb(168, 22, 18), rough=0.4)
plain("hose_yellow", srgb(222, 170, 22), rough=0.4)
plain("plate_white", srgb(225, 225, 220), rough=0.35)
painted("truck_paint", srgb(9, 9, 10), rough=0.26, grime=DUST, grime_amt=0.05, coat=1.0, coat_rough=0.03,
        metal=0.45, streaks=False, bump=0.008)
painted("truck_grey", srgb(36, 36, 38), rough=0.5, grime=DUST, grime_amt=0.12, coat=0.2, streaks=False, wear=0.15)
painted("chassis", srgb(14, 14, 15), rough=0.52, grime=DUST, grime_amt=0.3, wear=0.2, wear_col=srgb(96, 92, 86), rust=0.2)
glass("glass_cab", tint=(0.72, 0.76, 0.76))
lamp_mat("lamp_white", (0.98, 0.98, 0.97), 0.0, rough=0.08)

# ======================================================================= shared part helpers
def bolt(p, c, n, d=0.024, thread=False, mat="bolt"):
    """Washer and hex head seated at c, facing along n; thread=True adds a nut-side thread end."""
    c = Vector(c); n = Vector(n).normalized()
    p.cyl(c, c + n * 0.0035, d * 1.05, mat, 12)
    p.cyl(c + n * 0.0035, c + n * (0.0035 + d * 0.68), d * 0.9, mat, 6)
    if thread: p.cyl(c + n * (0.0035 + d * 0.68), c + n * (0.0035 + d * 1.3), d * 0.48, mat, 8)

def plate(p, c, u, v, a, b, t, mat):
    """Rectangular plate centred at c: a along u, b along v, thickness t along u x v."""
    u = Vector(u).normalized(); v = Vector(v).normalized(); n = u.cross(v).normalized()
    p.box(Vector(c), (a, b, t), mat, Matrix((u, v, n)).transposed())

def tri_plate(p, o, u, v, a, b, t, mat):
    """Right-angled gusset: corners o, o + u*a, o + v*b, thickness t."""
    o, u, v = Vector(o), Vector(u).normalized(), Vector(v).normalized()
    n = u.cross(v).normalized() * (t / 2)
    P = [o, o + u * a, o + v * b]
    p.raw([q - n for q in P] + [q + n for q in P], [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], mat, smooth=False)

def ring(p, c, axis, R, r, mat, segs=24, rsegs=8, arc=2 * math.pi, a0=0.0):
    """Torus (or arc of one) of radius R and wire radius r around axis through c."""
    c = Vector(c); ax = Vector(axis).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u)
    n = segs if arc >= 2 * math.pi - 1e-6 else segs + 1
    pts = [c + R * (math.cos(a0 + arc * k / segs) * u + math.sin(a0 + arc * k / segs) * v) for k in range(n)]
    p.tube(pts, r, mat, rsegs, closed=arc >= 2 * math.pi - 1e-6)

def railing(p, a, b, z0, posts=None, mat="crane", h=1.1, toe=True):
    """Handrail, knee rail, toe board and posts between two points at deck level z0."""
    a = Vector((a[0], a[1], z0)); b = Vector((b[0], b[1], z0))
    L = (b - a).length; n = posts or max(2, int(L / 1.4) + 1)
    for zz, r in ((h, 0.024), (h * 0.5, 0.02)):
        p.cyl(a + Vector((0, 0, zz)), b + Vector((0, 0, zz)), r, mat, 10)
    if toe: p.beam(a + Vector((0, 0, 0.08)), b + Vector((0, 0, 0.08)), 0.012, mat, h=0.15)
    for k in range(n):
        q = a.lerp(b, k / (n - 1))
        p.cyl(q, q + Vector((0, 0, h)), 0.022, mat, 10)
        p.box(q + Vector((0, 0, 0.006)), (0.09, 0.09, 0.012), mat)   # foot plate

def unit_cyl(name, r, mat, segs=8, parent=None):
    p = Part(name); p.cyl((0, 0, 0), (0, 0, 1), r, mat, segs, caps=False)
    return p.build(parent=parent)

def _apply_all(ob):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data; ob.modifiers.clear(); ob.data = me
    bpy.data.meshes.remove(old)

def bake_booleans(ob, cutters):
    """Apply the object's modifiers, then DIFFERENCE booleans with each cutter in turn, into a plain mesh."""
    _apply_all(ob)
    for c in cutters:
        n0 = len(ob.data.polygons)
        md = ob.modifiers.new("cut", "BOOLEAN"); md.operation = "DIFFERENCE"; md.object = c
        for k, v in (("solver", "EXACT"), ("material_mode", "TRANSFER"), ("use_self", True), ("use_hole_tolerant", True)):
            try: setattr(md, k, v)
            except Exception: pass
        _apply_all(ob)
        print("BAKE", ob.name, c.name, n0, "->", len(ob.data.polygons))
        if len(ob.data.polygons) == 0: raise SystemExit("boolean bake emptied " + ob.name)
    for c in cutters: bpy.data.objects.remove(c)
    return ob

def pol(r, t, z): return Vector((r * math.cos(t), r * math.sin(t), z))

# ------------------------------------------------------------------ ground
PICK_POS = pol(PICK_R, THETA0, 0)
def build_ground():
    p = Part("ground"); S = 1500
    p.quad([(-S, -S, 0), (S, -S, 0), (S, S, 0), (-S, S, 0)], "ground")
    p.build()
build_ground()

# ======================================================================= tower crane (flat-top, black)
PAD_TOP = 0.35
MAST_W = 2.0
SECTIONS = 6
SECTION_H = (MAST_TOP - PAD_TOP) / SECTIONS
CH = 0.16                    # mast chord: square hollow section
FL = 0.035                   # chord end flange
JIB_Z = MAST_TOP + 1.9       # centre line of the jib's bottom chords
JIB_H = 1.75
JIB_HALF = 0.62
JIB_START = 1.5
JIB_PANEL = 2.0
JIB_PANELS = 18
JIB_END = JIB_START + JIB_PANEL * JIB_PANELS
CJ_END = -13.4
HEAD_Z = JIB_Z + JIB_H

def build_foundation():
    p = Part("foundation")
    p.box((0, 0, PAD_TOP / 2 - 0.4), (7.0, 7.0, PAD_TOP + 0.8), "foundation")
    h = MAST_W / 2
    for sx in (-1, 1):
        for sy in (-1, 1):
            # cast-in foundation anchor: base plate, stub chord and gussets, anchor bolts
            p.box((sx * h, sy * h, PAD_TOP + 0.02), (0.62, 0.62, 0.04), "crane_dark")
            p.box((sx * h, sy * h, PAD_TOP + 0.04 + 0.11), (CH, CH, 0.22), "crane")
            for d in (Vector((1, 0, 0)), Vector((-1, 0, 0)), Vector((0, 1, 0)), Vector((0, -1, 0))):
                tri_plate(p, Vector((sx * h, sy * h, PAD_TOP + 0.04)) + d * (CH / 2), d, (0, 0, 1), 0.2, 0.2, 0.016, "crane")
            for k in range(8):
                a = k * math.pi / 4 + math.pi / 8
                bolt(p, (sx * h + 0.26 * math.cos(a), sy * h + 0.26 * math.sin(a), PAD_TOP + 0.04), (0, 0, 1), 0.03, thread=True)
    p.build(bevel=0.02)
build_foundation()

def mast_section_mesh():
    """One bolted mast section: square-tube chords with end flanges and gussets, angle horizontals,
    tube diagonals on gusset plates, internal ladder with hoops, rest platform, power cable."""
    p = Part("mast_section")
    h = MAST_W / 2; H = SECTION_H
    corners = [(-h, -h), (h, -h), (h, h), (-h, h)]
    for (x, y) in corners:
        ix = -1 if x > 0 else 1; iy = -1 if y > 0 else 1
        p.box((x, y, H / 2), (CH, CH, H - 2 * FL), "crane")
        for zf, sg in ((FL / 2, 1), (H - FL / 2, -1)):
            fx, fy = x - ix * 0.03, y - iy * 0.03          # flange sits a little proud of the outer corner
            p.box((fx, fy, zf), (0.4, 0.4, FL), "crane")
            for d in (Vector((1, 0, 0)), Vector((-1, 0, 0)), Vector((0, 1, 0)), Vector((0, -1, 0))):
                tri_plate(p, Vector((x, y, zf + sg * FL / 2)) + d * (CH / 2), d, (0, 0, sg), 0.1, 0.24, 0.014, "crane")
            for bx, by in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
                q = (fx + bx * 0.15, fy + by * 0.15)
                if sg > 0: bolt(p, (q[0], q[1], FL), (0, 0, 1), 0.03)
                else: bolt(p, (q[0], q[1], H - FL), (0, 0, -1), 0.03, thread=True)
    NB = 3
    z_lo, z_hi = FL + 0.16, H - FL - 0.16
    zs = [z_lo + (z_hi - z_lo) * k / NB for k in range(NB + 1)]
    for i in range(4):
        c0 = Vector((*corners[i], 0)); c1 = Vector((*corners[(i + 1) % 4], 0))
        d = (c1 - c0).normalized(); n = Vector((d.y, -d.x, 0))
        a0 = c0 + d * (CH / 2); a1 = c1 - d * (CH / 2)
        p.angle(a0 + Vector((0, 0, z_lo - 0.08)), a1 + Vector((0, 0, z_lo - 0.08)), 0.1, 0.01, "crane", sx=1, sy=1)
        p.angle(a0 + Vector((0, 0, z_hi + 0.08)), a1 + Vector((0, 0, z_hi + 0.08)), 0.1, 0.01, "crane", sx=1, sy=-1)
        nodes = set()
        for k in range(NB):
            flip = (k + i) % 2
            sa, sb = (0, 1) if flip else (1, 0)
            pa = (a0, a1)[sa] + Vector((0, 0, zs[k])); pb = (a0, a1)[sb] + Vector((0, 0, zs[k + 1]))
            p.cyl(pa + (pb - pa).normalized() * 0.06, pb - (pb - pa).normalized() * 0.06, 0.036, "crane", 12)
            nodes.add((sa, k)); nodes.add((sb, k + 1))
        for (side, k) in nodes:
            base = (a0, a1)[side]; din = d if side == 0 else -d
            plate(p, base + din * 0.08 + Vector((0, 0, zs[k])), din, (0, 0, 1), 0.16, 0.3, 0.012, "crane")
            for dz in (-0.07, 0.07):  # weld-on doubler bolts
                bolt(p, base + din * 0.11 + Vector((0, 0, zs[k] + dz)) + n * 0.006, n, 0.016)
    # internal ladder with safety hoops, rest platform at the top of each section
    lx = -h + 0.45
    for y in (-0.22, 0.22):
        p.box((lx, y, H / 2), (0.06, 0.016, H - 0.1), "crane_char")
    for k in range(int((H - 0.2) / 0.28)):
        p.cyl((lx, -0.22, 0.2 + k * 0.28), (lx, 0.22, 0.2 + k * 0.28), 0.013, "galv", 8)
    for k in range(5):
        z = 1.2 + k * (H - 1.6) / 4
        p.tube([(lx + 0.36 * math.cos(a), 0.36 * math.sin(a), z) for a in [math.pi * (-0.5 + t / 10) for t in range(11)]], 0.013, "crane_char", 6, caps=False)
    for a in (-math.pi / 4, 0.0, math.pi / 4):
        p.box((lx + 0.36 * math.cos(a), 0.36 * math.sin(a), 1.2 + (H - 1.6) / 2), (0.045, 0.01, H - 1.6), "crane_char")
    p.box((0.25, 0.0, H - 0.45), (MAST_W - 0.75, MAST_W - 0.45, 0.035), "grating")
    for s in (-1, 1):
        p.box((0.25, s * (MAST_W - 0.45) / 2, H - 0.45), (MAST_W - 0.75, 0.05, 0.08), "crane_char")
    # power cable down the inside of one chord, clamped every metre
    cx, cy = h - 0.13, h - 0.13
    p.cyl((cx, cy, 0.0), (cx, cy, H), 0.021, "plastic_black", 10)
    for k in range(int(H)):
        p.box((cx + 0.02, cy + 0.02, 0.5 + k), (0.08, 0.08, 0.03), "galv")
    return p

def build_mast():
    ob = mast_section_mesh().build(bevel=0.006)
    me = ob.data
    ob.location.z = PAD_TOP
    for i in range(1, SECTIONS):
        o = bpy.data.objects.new(f"mast_{i}", me)
        md = o.modifiers.new("bevel", "BEVEL"); md.width = 0.006; md.segments = 2; md.limit_method = "ANGLE"
        md.angle_limit = math.radians(40); md.harden_normals = True
        o.location.z = PAD_TOP + i * SECTION_H
        col.objects.link(o)
build_mast()

SLEW = empty("slew")
TROLLEY = empty("trolley", SLEW)

def build_slew_fixed():
    """Non-rotating top: tower-head adapter frame and the slewing ring's outer race with its gear teeth."""
    p = Part("slew_fixed"); z0 = MAST_TOP; h = MAST_W / 2
    for s in (-1, 1):
        p.box((0, s * h, z0 + 0.16), (MAST_W + 0.4, 0.28, 0.32), "crane")
        p.box((s * h, 0, z0 + 0.16), (0.28, MAST_W + 0.4, 0.32), "crane")
        for k in range(-3, 4):
            p.box((k * 0.3, s * (h + 0.17), z0 + 0.16), (0.014, 0.06, 0.28), "crane")
            p.box((s * (h + 0.17), k * 0.3, z0 + 0.16), (0.06, 0.014, 0.28), "crane")
    p.box((0, 0, z0 + 0.31), (MAST_W + 0.4, MAST_W + 0.4, 0.02), "crane")
    p.cyl((0, 0, z0 + 0.32), (0, 0, z0 + 0.46), 1.1, "crane_char", 96)
    for k in range(112):   # external gear teeth
        a = 2 * math.pi * k / 112
        p.box((1.125 * math.cos(a), 1.125 * math.sin(a), z0 + 0.39), (0.05, 0.03, 0.12), "steel_oily",
              Matrix.Rotation(a, 3, "Z"))
    for k in range(40):
        a = 2 * math.pi * (k + 0.5) / 40
        bolt(p, (1.04 * math.cos(a), 1.04 * math.sin(a), z0 + 0.46), (0, 0, 1), 0.022, thread=True)
    p.build(bevel=0.004)

def slew_drive(p, x, y, z0):
    """Slewing mechanism: pinion on the ring, planetary gearbox, brake, finned motor, fan cowl, terminal box."""
    p.cyl((x, y, z0 + 0.32), (x, y, z0 + 0.46), 0.1, "steel_oily", 20)
    for k in range(14):
        a = 2 * math.pi * k / 14
        p.box((x + 0.105 * math.cos(a), y + 0.105 * math.sin(a), z0 + 0.39), (0.03, 0.022, 0.12), "steel_oily", Matrix.Rotation(a, 3, "Z"))
    p.cyl((x, y, z0 + 0.46), (x, y, z0 + 1.08), 0.2, "crane_char", 32)
    for zz in (0.62, 0.8, 0.98):
        p.cyl((x, y, z0 + zz), (x, y, z0 + zz + 0.03), 0.225, "crane_char", 32)
    p.cyl((x, y, z0 + 1.08), (x, y, z0 + 1.12), 0.29, "crane_char", 32)
    for k in range(10):
        a = 2 * math.pi * k / 10
        bolt(p, (x + 0.255 * math.cos(a), y + 0.255 * math.sin(a), z0 + 1.12), (0, 0, 1), 0.018)
    p.cyl((x, y, z0 + 1.12), (x, y, z0 + 1.3), 0.17, "crane_dark", 28)
    p.cyl((x, y, z0 + 1.3), (x, y, z0 + 1.82), 0.165, "crane", 28)
    for k in range(18):
        a = 2 * math.pi * k / 18
        p.box((x + 0.178 * math.cos(a), y + 0.178 * math.sin(a), z0 + 1.56), (0.03, 0.008, 0.48), "crane", Matrix.Rotation(a, 3, "Z"))
    p.cyl((x, y, z0 + 1.82), (x, y, z0 + 1.98), 0.19, "crane_char", 28)
    p.cyl((x, y, z0 + 1.98), (x, y, z0 + 2.0), 0.15, "grating", 20)
    p.box((x + 0.2, y, z0 + 1.62), (0.12, 0.16, 0.14), "crane_char")
    p.cyl((x + 0.26, y, z0 + 1.58), (x + 0.26, y, z0 + 1.2), 0.016, "plastic_black", 8)

def build_slewing_unit():
    p = Part("slewing_unit")
    z0 = MAST_TOP
    p.cyl((0, 0, z0 + 0.46), (0, 0, z0 + 0.56), 0.98, "crane_char", 96)          # inner race
    for k in range(44):
        a = 2 * math.pi * k / 44
        bolt(p, (0.9 * math.cos(a), 0.9 * math.sin(a), z0 + 0.56), (0, 0, 1), 0.022)
    # slewing platform: welded box girders with web stiffeners
    for y in (-1.1, 1.1):
        p.box((0, y, z0 + 0.82), (3.4, 0.3, 0.52), "crane")
        for k in range(-5, 6):
            p.box((k * 0.3, y + math.copysign(0.17, y), z0 + 0.82), (0.014, 0.05, 0.48), "crane")
    for x in (-1.25, 1.25):
        p.box((x, 0, z0 + 0.82), (0.3, 1.9, 0.52), "crane")
    p.box((0, 0, z0 + 0.58), (2.2, 2.0, 0.04), "crane")
    for (x, y) in ((-0.9, 0.9), (-0.9, -0.9)):
        slew_drive(p, x, y, z0)
    # flat-top head: four posts from the platform to the top-chord tie, plus pin lugs for jib and counter-jib
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.angle((sx * 1.3, sy * 1.15, z0 + 1.08), (sx * 0.55, sy * 0.12, HEAD_Z - 0.08), 0.16, 0.016, "crane", sx=-sx, sy=-sy)
    for s in (-1, 1):
        p.beam((-1.5, s * 1.15, z0 + 1.08), (1.5, s * 1.15, z0 + 1.08), 0.14, "crane")
        p.beam((s * 1.3, -1.15, z0 + 1.12), (s * 1.3, 1.15, z0 + 1.12), 0.14, "crane")
        p.cyl((s * 1.3, -1.15, z0 + 1.12), (s * 0.55, 1.15, HEAD_Z - 0.4), 0.04, "crane", 10)
    p.box((0, 0, HEAD_Z - 0.04), (1.4, 0.4, 0.16), "crane")
    for x in (1.45, -1.45):
        for y in (-JIB_HALF, JIB_HALF):
            for dy in (-0.09, 0.09):     # double lug plates with pin, retaining plate and bolts
                p.box((x, y + dy, JIB_Z), (0.34, 0.03, 0.34), "crane")
            p.cyl((x, y - 0.16, JIB_Z), (x, y + 0.16, JIB_Z), 0.05, "steel", 16)
            p.box((x, y + 0.165, JIB_Z), (0.12, 0.012, 0.06), "galv")
            bolt(p, (x, y + 0.171, JIB_Z + 0.02), (0, 1, 0), 0.012)
        pin_joint(p, (x * 0.95, 0, HEAD_Z), (0, 1, 0), gap=0.16, r=0.045, lug=0.28)
        p.beam((x * 0.4, 0, z0 + 1.08), (x, -JIB_HALF, JIB_Z), 0.12, "crane")
        p.beam((x * 0.4, 0, z0 + 1.08), (x, JIB_HALF, JIB_Z), 0.12, "crane")
    # hoist rope guide sheave on the head, with guard plates
    p.cyl((0.0, -0.05, HEAD_Z + 0.3), (0.0, 0.05, HEAD_Z + 0.3), 0.32, "steel", 40)
    p.cyl((0.0, -0.025, HEAD_Z + 0.3), (0.0, 0.025, HEAD_Z + 0.3), 0.335, "steel_oily", 40)
    for y in (-0.075, 0.075):
        p.cyl((0.0, y - 0.006, HEAD_Z + 0.3), (0.0, y + 0.006, HEAD_Z + 0.3), 0.36, "crane", 40)
    p.cyl((0.0, -0.11, HEAD_Z + 0.3), (0.0, 0.11, HEAD_Z + 0.3), 0.035, "galv", 12)
    p.box((0, 0, HEAD_Z + 0.15), (0.2, 0.2, 0.3), "crane")
    # electrical cabinet on the platform
    p.box((1.0, -0.2, z0 + 1.08 + 0.65), (0.5, 1.0, 1.3), "crane_white")
    p.box((1.26, -0.2, z0 + 1.08 + 0.65), (0.01, 0.006, 1.2), "plastic_black")
    for z in (0.4, 0.9):
        p.box((1.26, 0.05, z0 + 1.08 + z), (0.025, 0.04, 0.08), "plastic_black")
    # platform grating and railings round the slewing unit
    p.box((0.2, 0, z0 + 1.1), (3.8, 3.4, 0.04), "grating")
    for a, b in (((-1.7, -1.7), (2.1, -1.7)), ((2.1, 1.7), (-1.7, 1.7))):
        railing(p, a, b, z0 + 1.12)
    p.build(bevel=0.006, parent=SLEW)

    # operator cab, cantilevered on the +y side, glazing towards the jib (+x)
    c = Part("operator_cab")
    x0, x1 = 0.05, 2.15
    y0, y1 = 1.75, 3.15
    zf, zr = z0 + 0.55, z0 + 2.75
    for x in (x0 + 0.3, x1 - 0.3):
        c.beam((x, 1.25, z0 + 0.75), (x, y0 + 0.1, z0 + 0.75), 0.16, "crane")
        c.beam((x, 1.25, z0 + 0.45), (x, y0 + 0.1, zf), 0.1, "crane")
    c.box(((x0 + x1) / 2, (y0 + y1) / 2, zf - 0.08), (x1 - x0 + 0.1, y1 - y0 + 0.1, 0.16), "crane")
    c.box((x0 + 0.25, (y0 + y1) / 2, (zf + zr) / 2), (0.5, y1 - y0, zr - zf), "crane_white")
    c.box(((x0 + x1) / 2, (y0 + y1) / 2, zr - 0.07), (x1 - x0, y1 - y0, 0.14), "crane_white")
    c.box(((x0 + x1) / 2, (y0 + y1) / 2, zf + 0.12), (x1 - x0, y1 - y0, 0.24), "crane_white")
    for y in (y0 + 0.04, y1 - 0.04):
        for x in (x0 + 0.5, x0 + 1.25, x1 - 0.04):
            c.box((x, y, (zf + zr) / 2), (0.07, 0.07, zr - zf), "crane")
        c.box(((x0 + x1) / 2 + 0.25, y, zf + 0.9), (x1 - x0 - 0.5, 0.06, 0.06), "crane")
    c.box((x1 - 0.04, (y0 + y1) / 2, zf + 0.75), (0.07, y1 - y0, 0.06), "crane")
    gl = 0.008
    c.box((x1 - 0.02, (y0 + y1) / 2, (zf + 0.26 + zr - 0.14) / 2), (gl, y1 - y0 - 0.1, zr - zf - 0.4), "glass")
    for y in (y0 + 0.02, y1 - 0.02):
        c.box(((x0 + 0.5 + x1) / 2, y, (zf + 0.26 + zr - 0.14) / 2), (x1 - x0 - 0.55, gl, zr - zf - 0.4), "glass")
    c.box(((x0 + 0.5 + x1) / 2, (y0 + y1) / 2, zf + 0.25), (x1 - x0 - 0.55, y1 - y0 - 0.1, gl), "glass")
    c.cyl((x1 + 0.01, y0 + 0.4, zr - 0.2), (x1 + 0.01, y0 + 1.1, zf + 0.9), 0.008, "plastic_black", 6)   # wiper
    cx, cy = x0 + 1.05, (y0 + y1) / 2
    c.box((cx, cy, zf + 0.62), (0.55, 0.55, 0.14), "seat")
    c.box((cx - 0.3, cy, zf + 1.0), (0.12, 0.55, 0.75), "seat")
    for s in (-1, 1):
        c.box((cx + 0.05, cy + s * 0.42, zf + 0.68), (0.6, 0.2, 0.3), "interior_dash")
        c.cyl((cx + 0.2, cy + s * 0.42, zf + 0.83), (cx + 0.22, cy + s * 0.42, zf + 1.0), 0.02, "plastic_black", 8)
    c.box((x1 - 0.25, cy, zr - 0.35), (0.25, 0.9, 0.18), "interior_dash")
    c.box((x1 - 0.3, cy + 0.3, zf + 1.25), (0.04, 0.32, 0.22), "interior_dash")     # monitor
    c.box((x0 + 0.25, cy, zf + 0.9), (0.3, 0.6, 0.9), "interior_dash")
    c.box((x0 + 0.6, cy, zr + 0.12), (0.7, 0.6, 0.24), "crane_white")              # air conditioner
    c.cyl((x1 - 0.1, cy, zr + 0.05), (x1 - 0.1, cy, zr + 0.15), 0.06, "lamp_amber", 12)
    c.build(bevel=0.012, parent=SLEW)

def pin_joint(p, c, axis, gap=0.18, r=0.05, lug=0.3):
    """Pinned section joint: double lug plates, pin, retaining plate with two bolts."""
    c = Vector(c); ax = Vector(axis).normalized()
    up = Vector((0, 0, 1)) if abs(ax.z) < 0.9 else Vector((1, 0, 0))
    u = up.cross(ax).normalized()
    for s in (-1, 1):
        plate(p, c + ax * s * gap / 2, u, up, lug, lug, 0.03, "crane")
    p.cyl(c - ax * (gap / 2 + 0.04), c + ax * (gap / 2 + 0.04), r, "steel", 16)
    plate(p, c + ax * (gap / 2 + 0.03), u, up, 0.06, 0.16, 0.012, "galv")
    for dz in (-0.05, 0.05):
        bolt(p, c + ax * (gap / 2 + 0.036) + up * dz, ax, 0.012)

def build_jib():
    p = Part("jib")
    zb, zt = JIB_Z, JIB_Z + JIB_H
    xs = [JIB_START + i * JIB_PANEL for i in range(JIB_PANELS + 1)]
    taper = lambda x: 1.0 if x <= JIB_END - JIB_PANEL else max(0.35, 1 - 0.65 * (x - (JIB_END - JIB_PANEL)) / JIB_PANEL)
    L = JIB_END - JIB_START
    # bottom chords: welded box with the trolley running flange, web stiffeners every metre
    for y in (-JIB_HALF, JIB_HALF):
        s = 1 if y > 0 else -1
        p.box(((JIB_START + JIB_END) / 2, y, zb), (L, 0.14, 0.18), "crane")
        p.box(((JIB_START + JIB_END) / 2, y + s * 0.04, zb - 0.1), (L, 0.22, 0.022), "crane")
        p.box(((JIB_START + JIB_END) / 2, y + s * 0.145, zb - 0.084), (L, 0.012, 0.012), "steel_oily")   # worn wheel track
        for k in range(int(L)):
            p.box((JIB_START + 0.5 + k, y + s * 0.075, zb - 0.04), (0.012, 0.012, 0.1), "crane")
    top = [(x, 0, zb + JIB_H * taper(x)) for x in [JIB_START] + [x + JIB_PANEL / 2 for x in xs[:-1]] + [JIB_END]]
    for a, b in zip(top, top[1:]):
        p.cyl(a, b, 0.076, "crane", 18)
    for i, x in enumerate(xs):
        p.angle((x, -JIB_HALF + 0.07, zb + 0.06), (x, JIB_HALF - 0.07, zb + 0.06), 0.08, 0.008, "crane", sx=1, sy=1)
        if i < len(xs) - 1:
            xm = x + JIB_PANEL / 2; ztm = zb + JIB_H * taper(xm)
            for y in (-JIB_HALF, JIB_HALF):
                v = Vector((0, -y, ztm - zb)).normalized()
                for xa in (x + 0.06, x + JIB_PANEL - 0.06):
                    a_ = Vector((xa, y * 0.92, zb + 0.1)); b_ = Vector((xm, 0, ztm - 0.06))
                    p.cyl(a_, b_, 0.034, "crane", 12)
                plate(p, (xm, y * 0.06, ztm - 0.09), (1, 0, 0), v, 0.32, 0.14, 0.012, "crane")      # top node plate
                if i % 1 == 0:
                    plate(p, (x, y * 0.9, zb + 0.13), (1, 0, 0), v, 0.36, 0.14, 0.012, "crane")      # bottom node plate
            a_, b_ = ((x + 0.06, -JIB_HALF + 0.08), (x + JIB_PANEL - 0.06, JIB_HALF - 0.08))
            if i % 2: a_, b_ = ((a_[0], -a_[1]), (b_[0], -b_[1]))
            p.cyl((a_[0], a_[1], zb + 0.03), (b_[0], b_[1], zb + 0.03), 0.026, "crane", 8)
            p.cyl((xm, 0, ztm - 0.06), (xm, 0, ztm + 0.06), 0.085, "crane", 18)                   # top-chord node collar
    # pinned section joints every 10 m
    for x in [JIB_START + 10.0 * k for k in range(1, 5) if JIB_START + 10.0 * k < JIB_END - 1]:
        for y in (-JIB_HALF, JIB_HALF):
            pin_joint(p, (x, y, zb + 0.02), (0, 1, 0), gap=0.2)
        pin_joint(p, (x, 0, zb + JIB_H * taper(x)), (0, 1, 0), gap=0.2, r=0.045, lug=0.26)
    # trolley-rope support rollers
    for x in xs[1::3]:
        p.cyl((x + 0.3, -0.12, zb - 0.02), (x + 0.3, 0.12, zb - 0.02), 0.045, "steel", 14)
        for y in (-0.13, 0.13):
            p.box((x + 0.3, y, zb + 0.02), (0.12, 0.012, 0.12), "crane")
    # jib nose: end frame, trolley-rope sheave with guard, trolley buffers, obstacle light
    p.box((JIB_END + 0.05, 0, zb + 0.25), (0.12, 2 * JIB_HALF + 0.2, 0.6), "crane")
    p.cyl((JIB_END + 0.2, -0.04, zb + 0.05), (JIB_END + 0.2, 0.04, zb + 0.05), 0.22, "steel", 28)
    for y in (-0.07, 0.07):
        p.cyl((JIB_END + 0.2, y - 0.006, zb + 0.05), (JIB_END + 0.2, y + 0.006, zb + 0.05), 0.25, "crane", 28)
    for y in (-JIB_HALF, JIB_HALF):
        p.cyl((JIB_END - 0.05, y, zb - 0.2), (JIB_END - 0.3, y, zb - 0.2), 0.08, "rubber", 16)
        p.cyl((JIB_START + 0.4, y, zb - 0.2), (JIB_START + 0.15, y, zb - 0.2), 0.08, "rubber", 16)
    ztip = zb + JIB_H * taper(JIB_END)
    p.cyl((JIB_END + 0.05, 0, ztip), (JIB_END + 0.05, 0, ztip + 0.12), 0.03, "crane", 8)
    p.cyl((JIB_END + 0.05, 0, ztip + 0.12), (JIB_END + 0.05, 0, ztip + 0.26), 0.07, "obstacle_red", 16)
    # walkway with toe boards and lifeline
    p.box(((JIB_START + JIB_END - 2) / 2, -JIB_HALF + 0.3, zb + 0.11), (JIB_END - JIB_START - 2, 0.4, 0.025), "grating")
    for y in (-JIB_HALF + 0.1, -JIB_HALF + 0.5):
        p.box(((JIB_START + JIB_END - 2) / 2, y, zb + 0.16), (JIB_END - JIB_START - 2, 0.008, 0.1), "crane_char")
    for x in xs[::2]:
        p.cyl((x, 0.0, zb + 0.1), (x, 0.0, zb + JIB_H * taper(x) - 0.1), 0.012, "galv", 6)
    p.cyl((JIB_START, 0.0, zb + 1.25), (JIB_END - 2, 0.0, zb + 1.1), 0.007, "rope", 6)
    p.cyl((0.95 * 1.45, 0, HEAD_Z), (JIB_START, 0, zt), 0.076, "crane", 18)     # flat-top tie over the head
    p.build(bevel=0.005, parent=SLEW)

def build_counter_jib():
    p = Part("counter_jib")
    zt = JIB_Z + 0.25
    x0, x1 = -1.45, CJ_END
    for y in (-1.0, 1.0):
        p.ibeam((x0, y, zt - 0.35), (x1, y, zt - 0.35), 0.24, 0.7, 0.014, 0.022, "crane")
        for k in range(14):      # web stiffeners
            x = x0 + (x1 - x0) * (k + 0.5) / 14
            for s in (-1, 1):
                p.box((x, y + s * 0.06, zt - 0.35), (0.012, 0.1, 0.65), "crane")
    for k in range(9):
        x = x0 + (x1 - x0) * k / 8
        p.ibeam((x, -0.88, zt - 0.2), (x, 0.88, zt - 0.2), 0.12, 0.22, 0.008, 0.012, "crane")
    for k in range(8):
        xa = x0 + (x1 - x0) * k / 8; xb = x0 + (x1 - x0) * (k + 1) / 8
        ya, yb = (-0.9, 0.9) if k % 2 else (0.9, -0.9)
        p.cyl((xa, ya, zt - 0.32), (xb, yb, zt - 0.32), 0.03, "crane", 8)
    for y in (-1.0, 1.0):     # pin joints at the head
        pin_joint(p, (x0 + 0.1, y, zt - 0.35), (0, 1, 0), gap=0.26, r=0.055, lug=0.36)
    p.box(((x0 + x1) / 2, 0, zt + 0.01), (abs(x1 - x0), 2.2, 0.035), "grating")
    for y in (-1.15, 1.15):
        railing(p, (x0, y), (x1, y), zt + 0.03)
    railing(p, (x1, -1.15), (x1, 1.15), zt + 0.03, posts=3)
    for y in (-0.9, 0.9):        # rigid tie bars from the head, with pinned forks
        p.cyl((-0.95 * 1.45, 0, HEAD_Z), (-6.0, y, zt + 0.02), 0.05, "crane", 14)
        pin_joint(p, (-6.0, y, zt + 0.06), (0, 1, 0), gap=0.12, r=0.035, lug=0.2)
    for y in (-1.0, 1.0):
        p.beam((-10.6, y, zt - 0.7), (CJ_END + 0.1, y, zt - 0.7), 0.2, "crane", h=0.3)
    p.cyl((CJ_END + 0.3, 1.1, zt + 1.15), (CJ_END + 0.3, 1.1, zt + 2.1), 0.025, "crane", 8)   # anemometer mast
    for k in range(3):
        a = 2 * math.pi * k / 3
        p.cyl((CJ_END + 0.3, 1.1, zt + 2.12), (CJ_END + 0.3 + 0.12 * math.cos(a), 1.1 + 0.12 * math.sin(a), zt + 2.12), 0.006, "galv", 6)
        p.cyl((CJ_END + 0.3 + 0.12 * math.cos(a), 1.1 + 0.12 * math.sin(a), zt + 2.12), (CJ_END + 0.3 + 0.12 * math.cos(a), 1.1 + 0.12 * math.sin(a) + 0.001, zt + 2.12), 0.035, "plastic_black", 10, r2=0.0)
    p.build(bevel=0.006, parent=SLEW)

    m = Part("machinery")
    # hoist winch: base frame, flanged drum with rope wraps, gearbox, brake disc + calliper, finned motor
    wx, wz = -4.6, zt + 0.72
    m.box((wx, 0, zt + 0.12), (2.1, 1.9, 0.18), "crane")
    for y in (-0.66, 0.66):
        m.box((wx - 0.2, y, zt + 0.62), (1.0, 0.05, 0.95), "crane")
        m.cyl((wx - 0.2, y - 0.04, wz), (wx - 0.2, y + 0.04, wz), 0.13, "crane_char", 24)    # bearing housing
    m.cyl((wx - 0.2, -0.6, wz), (wx - 0.2, 0.6, wz), 0.38, "steel_oily", 64)
    for y in (-0.58, 0.58):
        m.cyl((wx - 0.2, y - 0.02, wz), (wx - 0.2, y + 0.02, wz), 0.52, "crane", 64)          # drum flanges
    for k in range(17):
        yy = -0.555 + k * 0.066
        ring(m, (wx - 0.2, yy, wz), (0, 1, 0), 0.4 + 0.022 * (k % 2 == 0 and 0 or 1) * 0, 0.022, "rope", 64, 8)
    for k in range(15):
        yy = -0.52 + k * 0.074
        ring(m, (wx - 0.2, yy, wz), (0, 1, 0), 0.444, 0.022, "rope", 64, 8)
    m.box((wx - 0.2, 0.92, wz - 0.05), (0.7, 0.42, 0.75), "crane_char")                   # gearbox
    for k in range(5):
        m.box((wx - 0.55 + k * 0.17, 0.92, wz - 0.05), (0.02, 0.44, 0.7), "crane_char")
    m.cyl((wx + 0.45, 0.92, wz), (wx + 0.45, 1.0, wz), 0.3, "brake", 40)                     # brake disc
    m.box((wx + 0.45, 0.96, wz + 0.3), (0.16, 0.12, 0.14), "hazard_yellow")                  # calliper
    m.cyl((wx + 0.45, 0.85, wz), (wx + 0.45, -0.1, wz), 0.27, "crane", 36)                    # motor
    for k in range(24):
        a = 2 * math.pi * k / 24
        m.box((wx + 0.45 + 0.285 * math.cos(a), 0.37, wz + 0.285 * math.sin(a)), (0.03, 0.85, 0.008), "crane", Matrix.Rotation(-a, 3, "Y"))
    m.cyl((wx + 0.45, -0.1, wz), (wx + 0.45, -0.28, wz), 0.29, "crane_char", 36)
    m.box((wx + 0.45, 0.35, wz + 0.34), (0.22, 0.2, 0.12), "crane_char")
    # rope level-wind guard over the drum
    m.cyl((wx - 0.8, -0.58, wz + 0.45), (wx - 0.8, 0.58, wz + 0.45), 0.03, "galv", 10)
    # trolley winch, electrical house with louvres and door, resistor box
    m.cyl((-2.4, -0.5, zt + 0.45), (-2.4, 0.3, zt + 0.45), 0.24, "steel_oily", 40)
    for y in (-0.52, 0.32):
        m.cyl((-2.4, y - 0.015, zt + 0.45), (-2.4, y + 0.015, zt + 0.45), 0.3, "crane", 40)
    m.box((-2.4, 0.55, zt + 0.45), (0.5, 0.4, 0.5), "crane_char")
    m.cyl((-2.4, 0.75, zt + 0.45), (-2.4, 1.0, zt + 0.45), 0.17, "crane", 24)
    m.box((-7.4, -0.35, zt + 1.05), (1.7, 1.1, 2.0), "crane_white")
    m.box((-7.4, -0.35, zt + 2.08), (1.8, 1.2, 0.06), "crane_white")
    for k in range(6):
        m.box((-6.53, -0.35, zt + 0.4 + k * 0.3), (0.025, 0.9, 0.04), "crane_dark")
    m.box((-7.4, 0.205, zt + 1.05), (1.0, 0.012, 1.8), "crane_white")
    m.box((-7.0, 0.215, zt + 1.05), (0.04, 0.02, 0.12), "plastic_black")
    m.cyl((-7.4 + 0.86, 0.15, zt + 0.15), (-7.4 + 0.86, 0.15, zt + 1.6), 0.03, "plastic_black", 8)
    m.build(bevel=0.012, parent=SLEW)

    w = Part("counterweights")
    for k in range(5):
        x = -10.85 - k * 0.48
        w.box((x, 0, zt - 0.85 - 1.2), (0.44, 2.3, 2.4), "concrete_block")
        for y in (-0.7, 0.7):
            ring(w, (x, y, zt - 0.78), (1, 0, 0), 0.05, 0.014, "galv", 16, 6, arc=math.pi)
            w.box((x, y, zt - 0.85), (0.16, 0.1, 0.02), "galv")
    w.build(bevel=0.025, parent=SLEW)

    # VAULTSCOPE banners on both outer railings
    image_mat("banner", IMG["banner"], (1, 0, 0), (0, 0, 1), (-10.4, JIB_Z + 0.42), 7.0, 0.95)
    b = Part("banner")
    for y, rev in ((1.17, False), (-1.17, True)):
        z0_, z1_ = JIB_Z + 0.42, JIB_Z + 1.37
        q = [(-10.4, y, z0_), (-3.4, y, z0_), (-3.4, y, z1_), (-10.4, y, z1_)]
        if not rev: q = q[::-1]
        b.quad(q, "banner")
    bo = b.build(parent=SLEW)
    mb = image_mat("banner_n", IMG["banner"], (-1, 0, 0), (0, 0, 1), (3.4, JIB_Z + 0.42), 7.0, 0.95)
    bo.data.materials.append(mb)
    for f in bo.data.polygons:
        if f.center.y > 0: f.material_index = 1

def build_trolley():
    """Trolley (Katze): side frames with four wheels each on the running flanges, two hoist sheaves,
    rope terminations and a maintenance basket hanging off the jib side."""
    p = Part("katze")
    zb = JIB_Z
    for y in (-JIB_HALF - 0.19, JIB_HALF + 0.19):
        s = 1 if y > 0 else -1
        p.box((0, y, zb - 0.32), (1.6, 0.04, 0.72), "crane")
        for k in range(4):
            p.box((-0.6 + k * 0.4, y - s * 0.03, zb - 0.32), (0.06, 0.03, 0.66), "crane")
        for x in (-0.62, -0.28, 0.28, 0.62):
            p.cyl((x, y - s * 0.02, zb - 0.05), (x, y - s * 0.12, zb - 0.05), 0.085, "steel", 24)
            p.cyl((x, y - s * 0.12, zb - 0.05), (x, y - s * 0.14, zb - 0.05), 0.1, "steel", 24)       # wheel flange
            p.cyl((x, y + s * 0.0, zb - 0.05), (x, y + s * 0.04, zb - 0.05), 0.04, "galv", 12)
    p.box((0, 0, zb - 0.66), (1.6, 2 * JIB_HALF + 0.42, 0.14), "crane")
    for x in (-0.75, 0.75):
        p.box((x, 0, zb - 0.52), (0.1, 2 * JIB_HALF + 0.3, 0.3), "crane_char")
    for x in (-0.25, 0.25):
        p.cyl((x, -0.04, ROPE_TOP), (x, 0.04, ROPE_TOP), 0.27, "steel", 36)
        p.cyl((x, -0.015, ROPE_TOP), (x, 0.015, ROPE_TOP), 0.285, "steel_oily", 36)
        p.cyl((x, -0.07, ROPE_TOP), (x, 0.07, ROPE_TOP), 0.04, "galv", 12)
    for y in (-0.09, 0.09):
        p.box((0, y, ROPE_TOP), (0.95, 0.025, 0.5), "crane")
    for x, y in ((0.82, 0.08), (-0.82, -0.08)):      # trolley-rope terminations with turnbuckles
        p.cyl((x, y, zb - 0.12), (x + math.copysign(0.25, x), y, zb - 0.12), 0.02, "galv", 10)
    # maintenance basket on the -y side
    bx0, bx1, by = -0.55, 0.55, -JIB_HALF - 0.9
    for (x, yy) in ((bx0, by), (bx1, by), (bx0, by + 0.6), (bx1, by + 0.6)):
        p.box((x, yy, zb - 0.95), (0.04, 0.04, 1.3), "crane_char")
    for z in (zb - 1.58, zb - 1.0, zb - 0.45):
        for a_, b_ in (((bx0, by), (bx1, by)), ((bx0, by), (bx0, by + 0.6)), ((bx1, by), (bx1, by + 0.6))):
            p.cyl((a_[0], a_[1], z), (b_[0], b_[1], z), 0.016, "crane_char", 8)
    p.box(((bx0 + bx1) / 2, by + 0.3, zb - 1.6), (1.1, 0.6, 0.03), "grating")
    p.box((0, by + 0.6, zb - 0.32), (1.1, 0.06, 0.06), "crane_char")
    p.build(bevel=0.006, parent=TROLLEY)

build_slew_fixed()
build_slewing_unit()
build_jib()
build_counter_jib()
build_trolley()

JIB_ROPES = {k: unit_cyl("rope_" + k, 0.009, "rope", 8, SLEW) for k in ("hoist_in", "hoist_out", "trolley_in", "trolley_out")}
st = Part("rope_static")
st.cyl((-4.8, 0.0, JIB_Z + 0.25 + 1.16), (0.0, 0.0, HEAD_Z + 0.62), 0.009, "rope", 8)
st.cyl((0.0, 0.0, HEAD_Z + 0.62), (0.3, 0.0, HEAD_Z + 0.6), 0.009, "rope", 8)
st.cyl((0.3, 0.0, HEAD_Z + 0.6), (JIB_START, 0.0, ROPE_TOP + 0.27), 0.009, "rope", 8)
st.build(parent=SLEW)
FALLS = [unit_cyl("fall", 0.011, "rope", 10) for _ in (0, 1)]

def build_block():
    """Two-fall bottom block: sheave and guard between profiled side plates with warning chevrons,
    axle with retaining plates, crosshead, thrust-bearing housing, nut and a forged single hook with latch.
    Origin at the sheave axle (= bottom of the rope falls)."""
    p = Part("hook_block")
    p.cyl((0, -0.05, 0), (0, 0.05, 0), 0.25, "steel", 40)
    p.cyl((0, -0.02, 0), (0, 0.02, 0), 0.262, "steel_oily", 40)
    side = [(-0.36, 0.14), (0.36, 0.14), (0.42, -0.2), (0.32, -0.6), (-0.32, -0.6), (-0.42, -0.2)]
    for y in (-0.1, 0.1):
        p.slab(side, y - 0.014, y + 0.014, "crane", axis="Y")
    for k in range(5):
        for y in (-0.1155, 0.1155):
            p.box((-0.3 + k * 0.15, y, -0.3), (0.055, 0.003, 0.5), "hazard_yellow", Matrix.Rotation(0.55, 3, "Y"))
    for y in (-0.1, 0.1):   # spacers / tie bolts through both plates
        for (x, z) in ((-0.3, 0.06), (0.3, 0.06), (-0.26, -0.52), (0.26, -0.52)):
            p.cyl((x, -0.12, z), (x, 0.12, z), 0.022, "galv", 10)
    p.cyl((0, -0.135, 0), (0, 0.135, 0), 0.05, "galv", 16)
    for y in (-0.122, 0.122):
        p.box((0, y + math.copysign(0.004, y), 0.06), (0.08, 0.008, 0.18), "galv")
        bolt(p, (0, y + math.copysign(0.008, y), 0.12), (0, math.copysign(1, y), 0), 0.012)
    p.box((0, 0, -0.66), (0.56, 0.3, 0.14), "crane")
    p.cyl((0, 0, -0.73), (0, 0, -0.84), 0.12, "crane_char", 28)
    p.cyl((0, 0, -0.84), (0, 0, -0.9), 0.09, "steel", 6)                      # hook nut (hex)
    # forged hook: tapered shank, bowl of trapezoidal section approximated by a varying tube, point, latch
    R = 0.17; cz = -HOOK_DROP + R - 0.03
    pts, rs = [], []
    for k in range(6):
        pts.append((0.0, 0, -0.9 + (cz + R * 1.05 + 0.9) * k / 5)); rs.append(0.058 + 0.012 * k / 5)
    for k in range(1, 33):
        a = math.radians(100 + 300 * k / 32)
        t = k / 32
        pts.append((R * math.cos(a), 0, cz + R * math.sin(a)))
        rs.append(0.074 * (1 - 0.15 * abs(t - 0.45)) - 0.042 * max(0, t - 0.6) / 0.4)
    p.tube(pts, rs, "crane_char", 18)
    tip = Vector(pts[-1])
    p.cyl(tip + Vector((0, 0, 0.03)), Vector((0.03, 0, cz + R + 0.12)), 0.01, "galv", 6)
    ring(p, (0.03, 0, cz + R + 0.12), (0, 1, 0), 0.02, 0.005, "galv", 10, 4)
    return p.build(bevel=0.005)
BLOCK = build_block()

def build_link_set():
    """Four-leg sling top: pear-shaped master link (local y-z plane) seated in the hook bowl, and two
    intermediate links (x-z plane) hanging on its bottom bar, one per container end (local +-y).
    Origin at the hook's sling point."""
    p = Part("master_link")
    pts = []
    for t in range(40):
        a = 2 * math.pi * t / 40
        top = math.sin(a) < 0
        pts.append((0.0, (0.075 if top else 0.13) * math.cos(a), -0.11 - 0.17 * math.sin(a)))
    p.tube(pts, 0.024, "galv", 12, closed=True)      # top bar centre line 0.06 above the sling point
    for sy in (-1, 1):
        ptsi = [(0.05 * math.sin(2 * math.pi * t / 28), sy * 0.06, -0.328 + 0.09 * math.cos(2 * math.pi * t / 28)) for t in range(28)]
        p.tube(ptsi, 0.018, "galv", 10, closed=True)
    return p.build()
LINK = build_link_set()
LINK_DROP = 0.4    # sling point down to where the legs' eyes sit in the intermediate links

def build_lug(name):
    """Twist-in container lifting lug seated in a top corner casting. Origin at the casting top,
    plate in the local x-z plane (x points towards the container centre), eye at z = 0.12."""
    p = Part(name)
    p.box((0, 0, -0.02), (0.11, 0.055, 0.04), "steel")           # locking head in the aperture
    p.box((0, 0, 0.012), (0.15, 0.09, 0.024), "galv")             # collar on the casting
    p.slab([(-0.055, 0.024), (0.055, 0.024), (0.05, 0.1), (0.025, 0.155), (-0.025, 0.155), (-0.05, 0.1)], -0.011, 0.011, "galv", axis="Y")
    ring(p, (0, 0, 0.12), (0, 1, 0), 0.026, 0.008, "steel_oily", 16, 6)
    p.box((0.075, 0.0, 0.035), (0.03, 0.03, 0.05), "hazard_yellow")   # release handle
    return p.build(bevel=0.003)

def build_shackle(name):
    """Bow shackle. Origin on the pin axis (local y), bow towards local +z, crown at z = 0.15."""
    p = Part(name)
    pts = [(0.0, 0.045, 0.0), (0.0, 0.05, 0.06)] + \
          [(0.0, 0.06 * math.cos(math.pi * k / 14), 0.09 + 0.06 * math.sin(math.pi * k / 14)) for k in range(15)] + \
          [(0.0, -0.05, 0.06), (0.0, -0.045, 0.0)]
    p.tube(pts, 0.014, "galv", 10)
    p.cyl((0, -0.07, 0.0), (0, 0.07, 0.0), 0.016, "galv", 10)
    p.cyl((0, 0.07, 0.0), (0, 0.085, 0.0), 0.026, "galv", 6)
    for y in (-0.045, 0.045):
        p.cyl((0, y - 0.012, 0.0), (0, y + 0.012, 0.0), 0.026, "galv", 12)
    return p.build()

LUGS = [build_lug(f"lug_{i}") for i in range(4)]
SHACKLES = [build_shackle(f"shackle_{i}") for i in range(4)]
LEGS = []
for i in range(4):
    me = bpy.data.meshes.new(f"leg_{i}"); ob = bpy.data.objects.new(f"leg_{i}", me); col.objects.link(ob)
    LEGS.append(ob)

# ======================================================================= container (origin at its centre, doors at +y)
def corrugated_strip(part, mat, length, z0, z1, pitch, depth, out_dir, u_axis, origin):
    o = Vector(origin); u = Vector(u_axis); n = Vector(out_dir)
    prof = [(0.0, 0.0), (0.03, 1.0), (0.142, 1.0), (0.172, 0.0), (0.278, 0.0)]
    sc = pitch / prof[-1][0]
    pts = []; t = 0.0
    while t < length - 1e-6:
        for (pu, pd) in prof[:-1]:
            uu = t + pu * sc
            if uu > length: break
            pts.append((uu, pd * depth))
        t += pitch
    pts.append((length, 0.0))
    verts, faces = [], []
    for (uu, dd) in pts:
        b = o + u * uu + n * dd
        verts += [(b.x, b.y, b.z + z0), (b.x, b.y, b.z + z1)]
    for i in range(len(pts) - 1):
        faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    part.raw(verts, faces, mat)

def corner_casting(p, c, sx, sy, sz):
    """ISO 1161 corner fitting: cast block with chamfered edges and three apertures (dark, recessed)."""
    cast = (0.162, 0.178, 0.118)
    p.box(c, cast, "cont_plain")
    for (off, size) in (((0, 0, sz * cast[2] / 2), (0.064, 0.124, 0.004)),
                        ((sx * cast[0] / 2, 0, 0), (0.004, 0.124, 0.064)),
                        ((0, sy * cast[1] / 2, 0), (0.078, 0.004, 0.064))):
        p.box(Vector(c) + Vector(off), size, "hole")
        # raised lip round each aperture
        lip = [s + 0.024 if s > 0.01 else 0.003 for s in size]
        p.box(Vector(c) + Vector(off) * 1.0, lip, "cont_plain")
    return cast

def build_container():
    L, W, H = C_LEN, C_W, C_H
    hx, hy, hz = W / 2, L / 2, H / 2
    p = Part("container")
    cast = (0.162, 0.178, 0.118)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                c = Vector((sx * (hx - cast[0] / 2), sy * (hy - cast[1] / 2), sz * (hz - cast[2] / 2)))
                corner_casting(p, c, sx, sy, sz)
    for sx in (-1, 1):
        for sy in (-1, 1):
            d = 0.2 if sy > 0 else 0.15
            p.box((sx * (hx - 0.075), sy * (hy - d / 2), 0), (0.15, d, H - 2 * cast[2]), "cont_plain")
            if sy > 0:   # rear corner post: open channel facing the door hinges
                p.box((sx * (hx - 0.075), hy - 0.02, 0), (0.11, 0.012, H - 2 * cast[2] - 0.02), "cont_plain")
    for sx in (-1, 1):
        p.box((sx * (hx - 0.045), 0, -hz + 0.08), (0.09, L - 2 * cast[1], 0.16), "cont_plain")
        p.box((sx * (hx - 0.035), 0, hz - 0.05), (0.07, L - 2 * cast[1], 0.1), "cont_plain")
        p.box((sx * (hx - 0.012), 0, -hz + 0.165), (0.024, L - 2 * cast[1], 0.012), "cont_plain")   # rail lip
        for y in (-1.025, 1.025):
            p.box((sx * (hx - 0.03), y, -hz + 0.07), (0.07, 0.36, 0.12), "cont_plain")
            p.box((sx * (hx - 0.01), y, -hz + 0.07), (0.03, 0.3, 0.09), "hole")
    for sy in (-1, 1):
        p.box((0, sy * (hy - 0.07), -hz + 0.095), (W - 2 * cast[0], 0.14, 0.19 if sy > 0 else 0.17), "cont_plain")
        p.box((0, sy * (hy - 0.07), hz - 0.085), (W - 2 * cast[0], 0.14, 0.17 if sy > 0 else 0.13), "cont_plain")
    for sx, mat in ((1, "cont_side_p"), (-1, "cont_side_n")):
        corrugated_strip(p, mat, L - 2 * 0.17, -hz + 0.16, hz - 0.1, 0.278, 0.036,
                         (sx, 0, 0), (0, 1, 0), (sx * (hx - 0.05), -hy + 0.17, 0))
        p.box((sx * (hx - 0.07), 0, 0), (0.01, L - 0.34, H - 0.26), "cont_plain")
    corrugated_strip(p, "cont_plain", W - 2 * 0.15, -hz + 0.19, hz - 0.15, 0.278, 0.045,
                     (0, -1, 0), (1, 0, 0), (-hx + 0.15, -(hy - 0.06), 0))
    p.box((0, -(hy - 0.075), 0), (W - 0.3, 0.01, H - 0.3), "cont_plain")
    rv, rf = [], []
    n = 44
    for i in range(n + 1):
        y = -hy + 0.12 + (L - 0.24) * i / n
        dz = 0.016 * (0.5 + 0.5 * math.cos(i * math.pi))
        rv += [(-hx + 0.07, y, hz - 0.03 + dz), (hx - 0.07, y, hz - 0.03 + dz)]
    for i in range(n): rf.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    p.raw(rv, rf, "cont_plain")
    p.box((0, 0, hz - 0.06), (W - 0.14, L - 0.24, 0.01), "cont_plain")
    p.box((0, 0, -hz + 0.05), (W - 0.1, L - 0.2, 0.03), "cont_floor")
    for k in range(17):
        p.box((0, -hy + 0.3 + k * (L - 0.6) / 16, -hz + 0.07), (W - 0.12, 0.08, 0.12), "cont_plain")

    # door end (+y): two corrugated leaves, four locking bars with cams, keepers, handles and retainers,
    # four hinges a leaf, gaskets, CSC and customs plates
    dy = hy - 0.025
    leaf_w = (W - 2 * 0.15) / 2
    z0, z1 = -hz + 0.19, hz - 0.17
    for side in (-1, 1):
        xin, xout = side * 0.004, side * (leaf_w + 0.004)
        xl, xh = min(xin, xout), max(xin, xout)
        p.box(((xl + xh) / 2, dy, (z0 + z1) / 2), (leaf_w, 0.04, z1 - z0), "cont_door")
        for zz in (z0 + 0.04, z1 - 0.04):   # leaf top and bottom frame
            p.box(((xl + xh) / 2, dy + 0.026, zz), (leaf_w, 0.014, 0.08), "cont_door")
        for k in range(4):
            xc = xl + 0.1 + (k + 0.5) * (leaf_w - 0.2) / 4
            p.box((xc, dy + 0.028, (z0 + z1) / 2), ((leaf_w - 0.2) / 4 * 0.55, 0.016, z1 - z0 - 0.22), "cont_door")
        p.box((side * 0.002, dy + 0.025, (z0 + z1) / 2), (0.004, 0.03, z1 - z0), "rubber")
        p.box((xout, dy - 0.01, (z0 + z1) / 2), (0.012, 0.04, z1 - z0), "rubber")
        for frac in (0.25, 0.72):
            x = xl + leaf_w * frac
            p.cyl((x, dy + 0.085, z0 - 0.08), (x, dy + 0.085, z1 + 0.08), 0.022, "galv", 14)
            for zz in (z0 + 0.3, (z0 + z1) / 2 + 0.55, z1 - 0.3):
                p.box((x, dy + 0.055, zz), (0.08, 0.06, 0.05), "galv")
                for bx in (-0.028, 0.028):
                    bolt(p, (x + bx, dy + 0.085, zz), (0, 1, 0), 0.008, mat="galv")
            for zz in (z0 - 0.08, z1 + 0.08):
                p.box((x, dy + 0.085, zz), (0.1, 0.05, 0.06), "galv")
                p.box((x, dy + 0.04, zz + (0.02 if zz > 0 else -0.02)), (0.13, 0.05, 0.06), "galv")
            hz_ = (z0 + z1) / 2 - 0.2
            hd = 0.26 if x < 0 else -0.26
            p.box((x, dy + 0.1, hz_), (0.06, 0.04, 0.08), "galv")                              # handle hub
            p.cyl((x, dy + 0.11, hz_), (x + hd, dy + 0.11, hz_ - 0.015), 0.015, "galv", 10)
            p.box((x + hd, dy + 0.09, hz_), (0.06, 0.05, 0.13), "galv")
            p.cyl((x + hd + 0.02, dy + 0.12, hz_ + 0.05), (x + hd + 0.02, dy + 0.12, hz_ - 0.05), 0.006, "galv", 6)
        xo = side * (leaf_w + 0.06)
        for zz in (z0 + 0.14, z0 + (z1 - z0) * 0.37, z0 + (z1 - z0) * 0.63, z1 - 0.14):
            p.box((xo - side * 0.03, dy + 0.035, zz), (0.16, 0.04, 0.09), "galv")
            p.cyl((xo + side * 0.04, dy + 0.04, zz - 0.07), (xo + side * 0.04, dy + 0.04, zz + 0.07), 0.024, "galv", 12)
            p.cyl((xo + side * 0.04, dy + 0.04, zz + 0.07), (xo + side * 0.04, dy + 0.04, zz + 0.09), 0.03, "galv", 12)
    p.box((-leaf_w / 2 - 0.05, dy + 0.042, z0 + 0.45), (0.22, 0.004, 0.13), "alu")
    p.box((-leaf_w / 2 - 0.05, dy + 0.042, z0 + 0.62), (0.16, 0.004, 0.1), "alu")
    return p.build(bevel=0.006, segs=2, angle=35)
CONTAINER = build_container()

# ======================================================================= truck: unbranded European 4x2 tractor
# + 20 ft skeletal container chassis. Local +x forward, origin on the ground under the container centre.
TIRE_R = 0.535
LOADED_R = TIRE_R - 0.018            # static loaded radius: the tyre flattens a little onto the slab
KING_X = 3.2                         # kingpin = fifth-wheel centre
T_RA, T_FA = 2.62, 6.32              # tractor drive / steer axle (wheelbase 3.70 m)
TR_AX = (-1.62, -2.93)               # trailer tandem
FIFTH_Z = 1.21                       # coupling plane
CAB_XR, CAB_XF, CAB_YH, CAB_ZB = 5.45, 7.70, 1.25, 1.15

TRUCK = empty("truck")
TRAILER = empty("trailer", TRUCK)
TRACTOR = empty("tractor", TRUCK)

def build_wheel(name, kind):
    """kind 'steer' (315/80 R22.5), 'dual' (pair of 315/80 R22.5) or 'wide' (385/65 R22.5 single).
    Origin at the hub centre, axle along y, outer face towards +y. Aluminium disc wheels, ten nuts."""
    p = Part(name)
    tw, offs = {"steer": (0.315, (0.0,)), "dual": (0.315, (-0.172, 0.172)), "wide": (0.385, (0.0,))}[kind]
    RB = 0.286
    for oy in offs:
        hw = tw / 2
        prof = [(RB + 0.004, -hw + 0.034), (RB + 0.03, -hw + 0.012)]
        for k in range(1, 10):                       # sidewall with a slight bulge
            r = RB + 0.03 + (TIRE_R - 0.07 - RB - 0.03) * k / 9
            prof.append((r, -hw - 0.012 * math.sin(math.pi * k / 9) + 0.004))
        for k in range(1, 6):                        # rounded shoulder
            a = math.pi / 2 * k / 5
            prof.append((TIRE_R - 0.07 + 0.07 * math.sin(a), -hw + 0.004 + 0.05 * (1 - math.cos(a))))
        grooves = [-0.6, -0.2, 0.2, 0.6] if kind != "wide" else [-0.66, -0.33, 0.0, 0.33, 0.66]
        n = 28
        for k in range(1, n):
            x = -hw + 0.054 + (2 * hw - 0.108) * k / n
            r = TIRE_R - 0.006 * (x / hw) ** 2
            if any(abs(x - g * hw) < 0.007 for g in grooves): r -= 0.014
            prof.append((r, x))
        for (r, x) in reversed(prof[:-n + 1]):
            prof.append((r, -x))
        prof = [(r, oy + x) for (r, x) in prof]
        p.lathe(prof, "tire", 96)
        s = 1 if oy >= 0 else -1
        outer = (kind != "dual") or s > 0
        # rim: bead seats and flanges both sides, well
        for e in (-1, 1):
            p.lathe([(RB + 0.022, oy + e * (hw - 0.034)), (RB + 0.024, oy + e * (hw - 0.02)), (RB + 0.01, oy + e * (hw - 0.012)), (RB - 0.012, oy + e * (hw - 0.02))], "rim_alu", 72)
        p.cyl((0, oy - hw + 0.03, 0), (0, oy + hw - 0.03, 0), RB - 0.012, "rim_alu", 72, caps=False)
        if outer:
            face = oy + s * (hw - 0.05) if kind != "dual" else 0.02
            p.lathe([(RB - 0.012, oy + s * (hw - 0.03)), (RB - 0.03, face + s * 0.012), (0.2, face + s * 0.004),
                     (0.13, face), (0.0, face)], "rim_alu", 72)
            for k in range(10):            # hand holes
                a = 2 * math.pi * k / 10 + math.pi / 10
                p.cyl((0.225 * math.cos(a), face + s * 0.012, 0.225 * math.sin(a)), (0.225 * math.cos(a), face + s * 0.005, 0.225 * math.sin(a)), 0.03, "hole", 14)
            for k in range(10):            # wheel nuts with chrome caps on studs, 335 mm PCD
                a = 2 * math.pi * k / 10
                q = (0.1675 * math.cos(a), face, 0.1675 * math.sin(a))
                p.cyl(q, (q[0], face + s * 0.012, q[2]), 0.022, "steel", 12)
                p.cyl((q[0], face + s * 0.012, q[2]), (q[0], face + s * 0.04, q[2]), 0.016, "chrome", 6)
                p.cyl((q[0], face + s * 0.04, q[2]), (q[0], face + s * 0.05, q[2]), 0.013, "chrome", 10, r2=0.006)
            p.cyl((0, face, 0), (0, face + s * 0.07, 0), 0.1, "steel_oily", 24, r2=0.085)        # hub cap
            p.cyl((0, face + s * 0.07, 0), (0, face + s * 0.08, 0), 0.07, "steel_oily", 24)
            p.cyl((0.24, face + s * 0.01, 0.0), (0.24, face + s * 0.05, 0.03), 0.005, "steel", 6)  # valve
    # brake drum and back plate behind the wheel
    yb = -0.2 if kind == "dual" else -tw / 2 + 0.02
    p.cyl((0, yb, 0), (0, yb - 0.2, 0), 0.215, "brake", 40)
    p.cyl((0, yb - 0.2, 0), (0, yb - 0.24, 0), 0.24, "chassis", 40)
    return p.build(bevel=0.002)

WHEELS = []
WHEEL_DEF = [(T_FA, 1.03, "steer"), (T_FA, -1.03, "steer"), (T_RA, 0.875, "dual"), (T_RA, -0.875, "dual"),
             (TR_AX[0], 1.03, "wide"), (TR_AX[0], -1.03, "wide"), (TR_AX[1], 1.03, "wide"), (TR_AX[1], -1.03, "wide")]
_wheel_mesh = {}
for i, (x, y, kind) in enumerate(WHEEL_DEF):
    if kind not in _wheel_mesh:
        w = build_wheel(f"wheel_{i}", kind); _wheel_mesh[kind] = w.data
    else:
        w = bpy.data.objects.new(f"wheel_{i}", _wheel_mesh[kind]); col.objects.link(w)
        md = w.modifiers.new("bevel", "BEVEL"); md.width = 0.002; md.segments = 2; md.limit_method = "ANGLE"; md.harden_normals = True
    w["pos"] = (x, y); WHEELS.append(w)

def coil(p, a, b, rc, turns, rw, mat, sag=0.2):
    """Spiral air/electric line (suzie coil) from a to b, sagging in the middle."""
    a, b = Vector(a), Vector(b); d = b - a
    t_ = d.normalized(); n1 = t_.cross(Vector((0, 0, 1))).normalized(); n2 = t_.cross(n1)
    N = int(turns * 18); pts = []
    for i in range(N + 1):
        s = i / N; ang = 2 * math.pi * turns * s
        c = a + d * s - Vector((0, 0, 4 * sag * s * (1 - s)))
        k = min(1.0, s * 7, (1 - s) * 7)
        pts.append(c + (n1 * math.cos(ang) + n2 * math.sin(ang)) * rc * k)
    p.tube(pts, rw, mat, 8)

def build_tractor():
    p = Part("tractor_chassis")
    FT = 1.0; FH = 0.29; xr0, xr1 = 1.78, 7.5
    for y, o in ((0.43, -1), (-0.43, 1)):
        p.channel((xr0, y, FT - FH / 2), (xr1, y, FT - FH / 2), 0.085, FH, 0.009, "chassis", open_x=o)
        for k in range(int((xr1 - xr0) / 0.35)):
            x = xr0 + 0.2 + k * 0.35
            for dz in (-0.08, 0.08):
                bolt(p, (x, y - o * 0.0425, FT - FH / 2 + dz), (0, -o, 0), 0.012)
    for x in (1.9, 2.95, 3.9, 4.9, 5.9, 7.35):
        p.channel((x, -0.43, FT - 0.12), (x, 0.43, FT - 0.12), 0.08, 0.22, 0.008, "chassis", up=(0, 0, 1))
    # front axle: forged I-beam with drop, kingpins, parabolic springs, dampers, steering
    p.ibeam((T_FA, -0.78, LOADED_R - 0.06), (T_FA, 0.78, LOADED_R - 0.06), 0.1, 0.14, 0.02, 0.025, "chassis", up=(0, 0, 1))
    for y in (-0.82, 0.82):
        p.cyl((T_FA, y, LOADED_R - 0.12), (T_FA, y, LOADED_R + 0.12), 0.05, "steel_oily", 14)
        p.cyl((T_FA, y, LOADED_R), (T_FA, math.copysign(0.86, y), LOADED_R), 0.09, "chassis", 20)
    for y in (-0.43, 0.43):
        for k in range(2):
            p.box((T_FA, y, 0.74 - k * 0.035), (1.55 - k * 0.3, 0.08, 0.03), "chassis")
        p.box((T_FA, y, LOADED_R + 0.0), (0.14, 0.1, 0.12), "chassis")
        p.cyl((T_FA + 0.3, y + math.copysign(0.07, y), 0.6), (T_FA + 0.25, y + math.copysign(0.07, y), 0.92), 0.035, "steel_oily", 12)
    p.box((T_FA + 0.55, 0.36, 0.86), (0.25, 0.2, 0.25), "chassis")                     # steering box
    p.cyl((T_FA + 0.45, 0.62, 0.72), (T_FA + 0.1, 0.84, LOADED_R + 0.1), 0.025, "steel", 10)   # drag link
    p.cyl((T_FA - 0.15, -0.8, LOADED_R - 0.05), (T_FA - 0.15, 0.8, LOADED_R - 0.05), 0.022, "steel", 10)   # track rod
    # drive axle: banjo housing with differential, air suspension (four bellows), dampers, V-stay
    p.cyl((T_RA, -0.72, LOADED_R), (T_RA, 0.72, LOADED_R), 0.075, "chassis", 20)
    p.lathe([(0.0, -0.24), (0.18, -0.22), (0.25, -0.09), (0.26, 0.0), (0.23, 0.1), (0.12, 0.2), (0.0, 0.22)], "chassis", 32, axis="X", center=(T_RA, 0, LOADED_R))
    p.cyl((T_RA + 0.22, 0, LOADED_R + 0.04), (T_RA + 0.34, 0, LOADED_R + 0.04), 0.09, "chassis", 20)
    for y in (-0.55, 0.55):
        p.box((T_RA, y, LOADED_R + 0.06), (1.3, 0.12, 0.08), "chassis")                   # trailing beam
        for dx in (-0.48, 0.48):
            p.lathe([(0.0, 0.0), (0.11, 0.0), (0.15, 0.04), (0.16, 0.1), (0.14, 0.15), (0.16, 0.2), (0.15, 0.25), (0.11, 0.29), (0.0, 0.29)],
                    "rubber", 32, axis="Z", center=(T_RA + dx, y, LOADED_R + 0.1))
            p.box((T_RA + dx, y, LOADED_R + 0.41), (0.3, 0.28, 0.02), "chassis")
        p.cyl((T_RA - 0.25, y * 0.82, LOADED_R + 0.05), (T_RA - 0.15, y * 0.82, 0.92), 0.035, "steel_oily", 12)
        p.cyl((T_RA + 0.25, 0.0, LOADED_R + 0.22), (T_RA + 1.0, y * 0.75, 0.88), 0.03, "chassis", 10)
    # driveline under the cab
    p.box((6.4, 0, 0.98), (1.3, 0.72, 0.78), "truck_grey")
    p.box((5.35, 0, 0.92), (0.8, 0.52, 0.5), "truck_grey")
    p.cyl((4.95, 0, 0.84), (T_RA + 0.34, 0, LOADED_R + 0.04), 0.055, "steel_oily", 14)
    for x in (4.2, 3.4):
        p.cyl((x - 0.05, 0, 0.83 - (4.95 - x) * 0.09), (x + 0.05, 0, 0.83 - (4.95 - x) * 0.09), 0.08, "chassis", 14)
    # fifth wheel: mounting rails, pedestals, coupling plate with the V slot, ramps, release handle
    for y in (-0.45, 0.45):
        p.box((KING_X, y, FT + 0.03), (1.1, 0.14, 0.06), "chassis")
        p.box((KING_X, y * 0.8, FT + 0.11), (0.3, 0.12, 0.12), "chassis")
    zt = FIFTH_Z
    front = [(KING_X + 0.45 * math.cos(a), 0.45 * math.sin(a)) for a in [math.radians(-90 + 180 * k / 12) for k in range(13)]]
    p.slab(front, zt - 0.05, zt, "steel_oily")
    for s in (-1, 1):
        horn = [(KING_X, s * 0.05), (KING_X, s * 0.45), (KING_X - 0.38, s * 0.42), (KING_X - 0.48, s * 0.18), (KING_X - 0.46, s * 0.12)]
        if s < 0: horn = horn[::-1]
        p.slab(horn, zt - 0.05, zt, "steel_oily")
        p.box((KING_X - 0.4, s * 0.3, zt - 0.08), (0.2, 0.22, 0.04), "chassis")
    p.box((KING_X, 0, zt - 0.1), (0.9, 0.86, 0.06), "chassis")
    p.cyl((KING_X - 0.1, 0.45, zt - 0.08), (KING_X - 0.1, 0.72, zt - 0.1), 0.014, "steel", 8)
    p.box((KING_X - 0.1, 0.74, zt - 0.1), (0.05, 0.05, 0.1), "hazard_yellow")
    # rear: end crossmember, lamps, mudflaps and quarter fenders over the drive wheels
    p.box((xr0 + 0.03, 0, 0.82), (0.06, 1.0, 0.18), "chassis")
    for y in (-0.62, 0.62):
        p.box((xr0 - 0.02, y, 0.82), (0.08, 0.34, 0.12), "plastic_black")
        p.box((xr0 - 0.065, y + math.copysign(0.08, y), 0.82), (0.01, 0.16, 0.08), "lamp_red")
        p.box((xr0 - 0.065, y - math.copysign(0.07, y), 0.82), (0.01, 0.1, 0.08), "lamp_amber")
    for y in (-0.875, 0.875):
        p.box((T_RA - 0.68, y, 0.48), (0.012, 0.66, 0.62), "rubber")
        p.box((T_RA - 0.66, y, 0.82), (0.05, 0.6, 0.05), "chassis")
        pts = [(T_RA + 0.62 * math.cos(a), y, LOADED_R + 0.62 * math.sin(a)) for a in [math.pi * (0.12 + 0.5 * t / 10) for t in range(11)]]
        for a_, b_ in zip(pts, pts[1:]):
            p.obox(a_, b_, 0, 0, 0.7, 0.012, "plastic_black", up=(0, 0, 1))
    # tanks: aluminium fuel tank with straps (left), AdBlue; battery box, exhaust silencer, air tanks (right)
    tx0, tx1 = 3.75, 5.2
    tank = [(0.6, 0.5), (1.18, 0.5), (1.23, 0.58), (1.23, 0.98), (1.18, 1.02), (0.6, 1.02)]
    p.raw([(tx0, y, z) for y, z in tank] + [(tx1, y, z) for y, z in tank],
          [list(range(6))[::-1], list(range(6, 12))] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)], "alu", smooth=False)
    for x in (tx0 + 0.3, tx1 - 0.3):
        p.tube([(x, 0.6, 1.05), (x, 1.2, 1.05), (x, 1.26, 1.0), (x, 1.26, 0.56), (x, 1.2, 0.47), (x, 0.6, 0.47)], 0.012, "chassis", 8)
    p.cyl((tx0 + 0.6, 1.0, 1.02), (tx0 + 0.6, 1.0, 1.07), 0.06, "plastic_black", 16)
    p.box((tx0 - 0.3, 0.92, 0.78), (0.4, 0.4, 0.46), "plastic_black")
    p.cyl((tx0 - 0.3, 0.92, 1.01), (tx0 - 0.3, 0.92, 1.05), 0.05, "lamp_white", 14)
    p.box((4.85, -0.9, 0.78), (0.7, 0.56, 0.5), "plastic_black")                     # battery box
    p.box((4.85, -0.9, 1.04), (0.72, 0.58, 0.03), "plastic_grey")
    p.box((3.9, -0.92, 0.8), (0.9, 0.6, 0.55), "truck_grey")                          # silencer
    p.cyl((3.45, -1.05, 0.62), (3.38, -1.1, 0.42), 0.055, "stainless", 14)
    p.cyl((5.2, -0.45, 0.82), (4.35, -0.75, 0.82), 0.05, "stainless", 12)
    for y, x0_, x1_ in ((0.2, 4.0, 5.0), (-0.2, 4.0, 5.0), (0.2, 2.0, 2.5)):
        p.cyl((x0_, y, 0.7), (x1_, y, 0.7), 0.11, "chassis", 20)
    # catwalk behind the cab with an access ladder on the left
    p.box((4.65, 0, 1.3), (1.4, 0.95, 0.03), "grating")
    for x in (4.0, 5.3):
        p.box((x, 0, 1.15), (0.06, 0.9, 0.3), "chassis")
    for z in (0.62, 0.92):
        p.box((3.55, 0.62, z), (0.3, 0.2, 0.03), "grating")
    p.box((3.55, 0.72, 0.9), (0.32, 0.02, 0.8), "chassis")
    p.build(bevel=0.005, parent=TRACTOR)

def build_cab():
    xr, xf, yh, zb = CAB_XR, CAB_XF, CAB_YH, CAB_ZB
    shell = [(xr, zb), (xf, zb), (xf, 2.1), (7.42, 3.18), (7.05, 3.8), (6.6, 3.9), (xr, 3.9)]
    c = Part("truck_cab")
    c.slab(shell, -yh, yh, "truck_paint", axis="Y")
    cab = c.build(bevel=0.2, segs=12, angle=25)
    # cutters: hollow interior, window apertures, panel gaps
    cut = []
    inner = [(xr + 0.085, zb + 0.085), (xf - 0.085, zb + 0.085), (xf - 0.085, 2.08), (7.34, 3.1), (6.98, 3.7), (6.57, 3.81), (xr + 0.085, 3.81)]
    q = Part("cut_inner"); q.slab(inner, -yh + 0.085, yh - 0.085, "interior", axis="Y"); cut.append(q.build())
    w0, w1 = Vector((xf, 0, 2.1)), Vector((7.42, 0, 3.18))
    u = (w1 - w0).normalized(); nrm = Vector((u.z, 0, -u.x))
    q = Part("cut_ws"); mid = w0 + u * 0.56
    q.obox(mid + Vector((0, -1.0, 0)), mid + Vector((0, 1.0, 0)), 0, 0, 0.9, 0.4, "rubber", up=tuple(nrm)); cut.append(q.build())
    q = Part("cut_side")
    for s in (-1, 1):
        q.box((6.53, s * yh, 2.67), (1.32, 0.4, 0.9), "rubber")
    q.box((6.95, -yh, 1.7), (0.38, 0.4, 0.52), "rubber")          # kerb-view window in the passenger door
    cut.append(q.build())
    q = Part("cut_gaps")
    for s in (-1, 1):
        y = s * yh
        q.box((7.26, y, (zb + 3.3) / 2), (0.007, 0.05, 3.3 - zb + 0.02), "plastic_black")
        q.box((5.78, y, (zb + 3.3) / 2), (0.007, 0.05, 3.3 - zb + 0.02), "plastic_black")
        q.box(((5.78 + 7.26) / 2, y, 3.3), (7.26 - 5.78, 0.05, 0.007), "plastic_black")
    for z in (1.2, 2.05):   # front service hatch
        q.box((xf, 0, z), (0.05, 2.0, 0.007), "plastic_black")
    for y in (-1.0, 1.0):
        q.box((xf, y, (1.2 + 2.05) / 2), (0.05, 0.007, 0.85), "plastic_black")
    cut.append(q.build())
    bake_booleans(cab, cut)
    cab.parent = TRACTOR

    k = Part("cab_trim")
    MIR = Part("cab_mouldings")     # mirror housings and bumper: rounded mouldings
    # glazing with rubber seals; black ceramic band round the windscreen
    k.obox(mid + Vector((0, -1.01, 0)), mid + Vector((0, 1.01, 0)), 0, -0.03, 0.92, 0.008, "glass_cab", up=tuple(nrm))
    for t0, t1 in ((0.0, 0.07), (0.83, 0.92)):
        k.obox(mid + u * ((t0 + t1) / 2 - 0.46) + Vector((0, -1.0, 0)), mid + u * ((t0 + t1) / 2 - 0.46) + Vector((0, 1.0, 0)), 0, -0.024, t1 - t0, 0.004, "interior_dash", up=tuple(nrm))
    for s in (-1, 1):
        k.obox(mid + Vector((0, s * 0.985, 0)) - u * 0.46, mid + Vector((0, s * 0.985, 0)) + u * 0.46, 0, -0.024, 0.04, 0.004, "interior_dash", up=(0, 0, 1))
        y = s * (yh - 0.02)
        k.box((6.53, y, 2.67), (1.32, 0.008, 0.9), "glass_cab")
        for (cx_, cz_, sx_, sz_) in ((6.53, 2.22, 1.34, 0.02), (6.53, 3.12, 1.34, 0.02), (5.87, 2.67, 0.02, 0.92), (7.19, 2.67, 0.02, 0.92)):
            k.box((cx_, s * (yh - 0.005), cz_), (sx_, 0.025, sz_), "rubber")
    k.box((6.95, -(yh - 0.02), 1.7), (0.38, 0.008, 0.52), "glass_cab")
    for s in (-1, 1):
        # wipers parked along the screen base
        k.cyl(w0 + u * 0.1 + nrm * 0.03 + Vector((0, s * 0.95, 0)), w0 + u * 0.12 + nrm * 0.03 + Vector((0, s * 0.1, 0)), 0.01, "plastic_black", 6)
        k.cyl(w0 + u * 0.06 + nrm * 0.02 + Vector((0, s * 0.95, 0)), w0 + u * 0.1 + nrm * 0.03 + Vector((0, s * 0.95, 0)), 0.015, "plastic_black", 8)
        # door handles, grab rails, steps behind the front wheel
        k.box((5.95, s * (yh + 0.012), 2.05), (0.24, 0.024, 0.06), "plastic_black")
        k.cyl((5.62, s * (yh + 0.03), 1.4), (5.62, s * (yh + 0.03), 2.6), 0.017, "plastic_black", 10)
        k.cyl((7.32, s * (yh + 0.03), 1.5), (7.28, s * (yh + 0.03), 2.4), 0.017, "plastic_black", 10)
        k.box((5.62, s * (yh - 0.18), 0.8), (0.38, 0.36, 0.72), "plastic_black")
        for z in (0.56, 0.9):
            k.box((5.62, s * (yh - 0.1), z), (0.34, 0.22, 0.03), "grating")
        # mirrors: main + wide-angle on a two-arm bracket, kerb mirror below, front mirror on the passenger side
        mx = 7.35; my = s * (yh + 0.4)
        k.cyl((7.25, s * (yh - 0.02), 3.15), (mx, my, 3.15), 0.022, "plastic_black", 10)
        k.cyl((7.3, s * (yh - 0.02), 2.25), (mx, my, 2.22), 0.022, "plastic_black", 10)
        for zc, hh in ((2.85, 0.48), (2.43, 0.28)):
            mh = [(-0.05, -0.12), (0.03, -0.125), (0.06, -0.08), (0.06, 0.08), (0.03, 0.125), (-0.05, 0.12)]
            MIR.slab([(mx + a_, my + b_) for a_, b_ in mh], zc - hh / 2, zc + hh / 2, "plastic_black")
            MIR.box((mx - 0.052, my, zc), (0.004, 0.22, hh - 0.04), "chrome")
        k.box((5.5, s * (yh + 0.004), 3.45), (0.1, 0.008, 0.04), "lamp_amber")
        k.box((6.4, s * (yh + 0.004), 1.2), (0.12, 0.008, 0.05), "lamp_amber")       # side indicator
        # front fender over the steered wheel, flap behind it
        pts = [(T_FA + 0.64 * math.cos(a), s * (yh - 0.2), LOADED_R + 0.64 * math.sin(a)) for a in [math.pi * (0.03 + 0.94 * t / 16) for t in range(17)]]
        for a_, b_ in zip(pts, pts[1:]):
            k.obox(a_, b_, 0, 0, 0.42, 0.025, "plastic_black", up=(0, 0, 1))
        k.box((T_FA - 0.68, s * 1.03, 0.45), (0.012, 0.36, 0.5), "rubber")
    MIR.slab([(7.56, -yh - 0.15), (7.66, -yh - 0.16), (7.68, -yh + 0.04), (7.58, -yh + 0.06)], 3.22, 3.38, "plastic_black")   # front close-proximity mirror
    k.cyl((7.5, -yh + 0.1, 3.5), (7.62, -yh - 0.05, 3.33), 0.016, "plastic_black", 8)
    # front: slatted grille (no badge), headlamps in the bumper corners, bumper with step and fog lamps
    k.box((xf + 0.004, 0, 1.62), (0.012, 1.96, 0.8), "hole")
    for j in range(8):          # grille bars, the lower ones stepping in with the cab's taper
        w = 1.86 - 0.02 * (7 - j)
        k.box((xf + 0.014, 0, 1.27 + j * 0.098), (0.024, w, 0.045), "plastic_black")
    for z in (1.235, 2.0):
        k.box((xf + 0.016, 0, z), (0.03, 1.98, 0.03), "truck_paint")
    for y in (-0.99, 0.99):
        k.box((xf + 0.016, y, 1.62), (0.03, 0.03, 0.8), "truck_paint")
    k.box((xf + 0.03, 0, 1.92), (0.012, 1.7, 0.03), "stainless")      # bright trim bar, no badge
    bump = [(xf - 0.25, -1.24), (xf + 0.06, -1.22), (xf + 0.17, -1.08), (xf + 0.22, -0.8), (xf + 0.23, 0.0),
            (xf + 0.22, 0.8), (xf + 0.17, 1.08), (xf + 0.06, 1.22), (xf - 0.25, 1.24)]
    MIR.slab(bump, 0.5, 1.12, "plastic_grey")
    MIR.slab([(x - 0.03, y * 0.97) for x, y in bump], 0.42, 0.52, "plastic_black")
    k.box((xf + 0.21, 0, 0.98), (0.02, 0.8, 0.05), "grating")
    for s in (-1, 1):
        k.box((xf + 0.2, s * 0.88, 1.02), (0.04, 0.6, 0.2), "plastic_black")
        k.box((xf + 0.222, s * 0.88, 1.02), (0.008, 0.56, 0.17), "lamp_clear")
        for j in range(3):
            k.cyl((xf + 0.19, s * (0.68 + j * 0.17), 1.03), (xf + 0.21, s * (0.68 + j * 0.17), 1.03), 0.055, "chrome", 20)
        k.box((xf + 0.223, s * 0.88, 0.925), (0.006, 0.52, 0.018), "lamp_white")      # LED daytime strip
        k.box((xf + 0.222, s * 1.12, 1.02), (0.008, 0.08, 0.16), "lamp_amber")
        k.cyl((xf + 0.205, s * 0.95, 0.68), (xf + 0.22, s * 0.95, 0.68), 0.05, "lamp_clear", 16)
    k.box((xf + 0.22, 0, 0.68), (0.012, 0.3, 0.12), "plastic_black")
    # sun visor, roof lamps, roof hatch, rear extenders, connection panel on the back wall
    k.obox((7.36, -1.2, 3.25), (7.36, 1.2, 3.25), 0.1, 0.0, 0.3, 0.025, "plastic_black", up=(-0.6, 0, 1))
    for j in range(5):
        k.box((7.0, -0.5 + j * 0.25, 3.83), (0.06, 0.1, 0.05), "lamp_amber")
    k.box((6.0, 0, 3.92), (0.7, 0.7, 0.04), "plastic_black")
    for s in (-1, 1):
        k.box((xr - 0.1, s * (yh - 0.012), 2.6), (0.24, 0.025, 2.4), "truck_paint")
    k.box((xr - 0.02, 0.0, 1.75), (0.04, 0.5, 0.25), "chassis")
    for j, m in enumerate(("hose_red", "hose_yellow", "plastic_black")):
        k.cyl((xr - 0.04, -0.15 + j * 0.15, 1.75), (xr - 0.1, -0.15 + j * 0.15, 1.75), 0.04, m, 14)
    k.build(bevel=0.004, parent=TRACTOR)
    MIR.build(bevel=0.03, segs=5, angle=30, parent=TRACTOR)

    # interior seen through the glazing
    n_ = Part("cab_interior")
    n_.box((6.6, 0, 1.66), (2.1, 2.36, 0.1), "interior")                 # floor over the engine tunnel
    n_.slab([(7.18, 1.9), (7.6, 1.9), (7.6, 2.18), (7.38, 2.34), (7.18, 2.3)], -1.16, 1.16, "interior_dash", axis="Y")
    n_.box((7.32, 0.6, 2.38), (0.18, 0.5, 0.12), "interior_dash")        # instrument binnacle
    sw = Vector((7.06, 0.6, 2.28)); ax = Vector((0.85, 0, 0.53)).normalized()
    ring(n_, sw, ax, 0.24, 0.022, "plastic_black", 32, 8)
    n_.cyl(sw, sw + ax * 0.4, 0.035, "plastic_black", 10)
    for y in (0.6, -0.62):
        n_.box((6.55, y, 2.02), (0.52, 0.52, 0.14), "seat")
        n_.obox((6.3, y, 2.08), (6.18, y, 2.82), 0, 0, 0.5, 0.14, "seat", up=(1, 0, 0))
        n_.box((6.17, y, 2.95), (0.12, 0.3, 0.2), "seat")
        n_.box((6.55, y, 1.82), (0.4, 0.4, 0.2), "interior_dash")
    n_.box((6.88, 0.0, 1.95), (0.4, 0.3, 0.22), "interior_dash")          # centre console
    n_.box((5.82, 0, 2.05), (0.6, 2.3, 0.18), "seat")                     # lower bunk
    n_.box((5.82, 0, 2.95), (0.6, 2.3, 0.08), "seat")                     # upper bunk
    n_.box((7.15, 0, 3.6), (0.35, 2.2, 0.3), "interior_dash")             # overhead lockers
    n_.box((5.6, 0, 2.7), (0.04, 2.3, 2.1), "interior")
    n_.build(bevel=0.01, parent=TRACTOR)

def build_trailer():
    p = Part("trailer_chassis")
    TOP = 1.40
    prof = [(3.95, 0.19), (2.35, 0.19), (1.55, 0.46), (-0.85, 0.46), (-1.15, 0.3), (-3.95, 0.26)]
    for y in (-0.5, 0.5):
        tw_ = 0.01
        vs = []
        for x, d in prof: vs += [(x, y - tw_, TOP - 0.016), (x, y - tw_, TOP - d + 0.016), (x, y + tw_, TOP - 0.016), (x, y + tw_, TOP - d + 0.016)]
        faces = []
        for i in range(len(prof) - 1):
            a = 4 * i; b = 4 * (i + 1)
            faces += [(a, b, b + 1, a + 1), (a + 2, a + 3, b + 3, b + 2), (a + 1, b + 1, b + 3, a + 3)]
        faces += [(0, 1, 3, 2), (4 * (len(prof) - 1), 4 * (len(prof) - 1) + 2, 4 * (len(prof) - 1) + 3, 4 * (len(prof) - 1) + 1)]
        p.raw(vs, faces, "chassis", smooth=False)
        p.box((0, y, TOP - 0.008), (7.9, 0.16, 0.016), "chassis")                    # top flange
        for (xa, da), (xb, db) in zip(prof, prof[1:]):                               # bottom flange
            p.obox((xa, y, TOP - da + 0.008), (xb, y, TOP - db + 0.008), 0, 0, 0.16, 0.016, "chassis", up=(0, 0, 1))
        for x in (3.3, 2.6, 1.8, 1.0, 0.2, -0.6, -1.4, -2.2, -3.0, -3.7):         # web stiffeners
            for s in (-1, 1):
                p.box((x, y + s * 0.04, TOP - 0.1), (0.01, 0.07, 0.17), "chassis")
    for x in (3.85, 2.2, 0.9, -0.4, -1.95, -3.4):
        p.channel((x, -0.5, TOP - 0.11), (x, 0.5, TOP - 0.11), 0.07, 0.18, 0.007, "chassis")
    # upper coupler plate and kingpin
    p.box((3.15, 0, FIFTH_Z + 0.008), (1.6, 1.2, 0.016), "chassis")
    p.cyl((KING_X, 0, FIFTH_Z), (KING_X, 0, FIFTH_Z - 0.084), 0.045, "steel_oily", 20)
    # bolsters with twistlocks under the four bottom corner castings
    cx_, cy_ = C_LEN / 2 - 0.089, C_W / 2 - 0.081
    for sx in (-1, 1):
        p.box((sx * cx_, 0, DECK_TOP - 0.135), (0.26, 2.44, 0.25), "chassis")
        for sy in (-1, 1):
            x, y = sx * cx_, sy * cy_
            p.box((x, y, DECK_TOP - 0.008), (0.2, 0.2, 0.016), "galv")
            p.box((x, y, DECK_TOP - 0.06), (0.16, 0.16, 0.09), "galv")
            p.cyl((x, y + sy * 0.08, DECK_TOP - 0.07), (x, y + sy * 0.22, DECK_TOP - 0.14), 0.014, "galv", 8)
            p.box((x, y + sy * 0.23, DECK_TOP - 0.145), (0.04, 0.03, 0.06), "hazard_yellow")
    # landing gear: two legs, cross shaft, gearbox and crank handle, sand shoes, braces
    for y in (-0.62, 0.62):
        p.box((1.95, y, (TOP - 0.3 + 0.62) / 2 + 0.02), (0.14, 0.14, TOP - 0.3 - 0.62), "chassis")
        p.box((1.95, y, (0.62 + 0.4) / 2), (0.11, 0.11, 0.24), "steel")
        p.box((1.95, y, 0.38), (0.26, 0.2, 0.04), "chassis")
        p.box((1.95, y + math.copysign(0.08, y), TOP - 0.3), (0.2, 0.02, 0.32), "chassis")
        p.cyl((1.95, y, 0.9), (2.3, y * 0.8, TOP - 0.25), 0.025, "chassis", 8)
    p.cyl((1.95, -0.62, 0.95), (1.95, 0.62, 0.95), 0.03, "steel", 10)
    p.box((1.95, 0.74, 1.0), (0.18, 0.12, 0.22), "chassis")
    p.tube([(1.95, 0.8, 1.0), (1.95, 0.92, 1.0), (1.95, 0.95, 0.7), (1.83, 0.95, 0.66)], 0.013, "steel", 8)
    # suspension and axles: hangers, trailing arms, air bellows, dampers, axle beams, brake chambers
    for ax_x in TR_AX:
        p.cyl((ax_x, -0.92, LOADED_R), (ax_x, 0.92, LOADED_R), 0.065, "chassis", 20)
        for y in (-0.5, 0.5):
            zbot = TOP - 0.28
            p.box((ax_x + 0.62, y, (zbot + 0.55) / 2), (0.16, 0.14, zbot - 0.55), "chassis")
            p.cyl((ax_x + 0.62, y - 0.08, 0.6), (ax_x + 0.62, y + 0.08, 0.6), 0.04, "steel_oily", 12)
            p.obox((ax_x + 0.62, y, 0.6), (ax_x - 0.42, y, 0.46), 0, 0, 0.1, 0.07, "chassis", up=(0, 0, 1))
            p.box((ax_x, y, LOADED_R - 0.06), (0.16, 0.14, 0.1), "chassis")
            p.lathe([(0.0, 0.0), (0.12, 0.0), (0.16, 0.05), (0.17, 0.12), (0.15, 0.17), (0.17, 0.22), (0.13, 0.28), (0.0, 0.28)],
                    "rubber", 32, axis="Z", center=(ax_x - 0.42, y, 0.5))
            p.box((ax_x - 0.42, y, 0.79), (0.34, 0.32, 0.02), "chassis")
            p.box((ax_x - 0.42, y, (0.8 + zbot) / 2), (0.14, 0.12, zbot - 0.8), "chassis")
            p.cyl((ax_x + 0.25, y + math.copysign(0.1, y), 0.52), (ax_x + 0.5, y + math.copysign(0.1, y), 0.95), 0.032, "steel_oily", 12)
            p.cyl((ax_x - 0.12, y * 1.5, LOADED_R + 0.1), (ax_x - 0.3, y * 1.5, LOADED_R + 0.1), 0.085, "chassis", 18)   # brake chamber
            p.cyl((ax_x - 0.12, y * 1.5, LOADED_R + 0.1), (ax_x - 0.02, y * 1.5, LOADED_R + 0.02), 0.012, "steel", 6)
    # mudguards over the tandem, flaps, side guards, rear underride bar, lamps, plate holder
    for s in (-1, 1):
        y = s * 1.03
        x0_, x1_ = TR_AX[1] - 0.62, TR_AX[0] + 0.62
        p.box(((x0_ + x1_) / 2, y, 1.12), (x1_ - x0_, 0.46, 0.012), "plastic_black")
        for x in (x0_, x1_):
            p.box((x, y, 0.98), (0.012, 0.46, 0.28), "plastic_black")
        p.box((x0_ - 0.03, y, 0.5), (0.012, 0.46, 0.62), "rubber")
        for x in (x0_ + 0.4, x1_ - 0.4):
            p.box((x, s * 0.75, 1.16), (0.05, 0.5, 0.05), "chassis")
        for z in (0.55, 0.9):
            p.box((0.3, s * 1.2, z), (2.2, 0.03, 0.1), "alu")
        for x in (-0.7, 0.3, 1.3):
            p.box((x, s * 0.86, 0.75), (0.05, 0.7, 0.05), "chassis")
            p.box((x, s * 0.55, 1.05), (0.05, 0.05, 0.6), "chassis")
        for x in (-0.6, 1.0):     # side marker lamp + reflector on the bolster line
            p.box((x, s * 0.58, TOP - 0.25), (0.08, 0.01, 0.04), "lamp_amber")
    p.box((-3.98, 0, 0.5), (0.1, 2.3, 0.12), "chassis")
    for y in (-0.6, 0.6):
        p.box((-3.9, y, 0.85), (0.08, 0.08, 0.62), "chassis")
    for s in (-1, 1):
        y = s * 0.9
        p.box((-3.97, y, DECK_TOP - 0.17), (0.06, 0.42, 0.13), "plastic_black")
        p.box((-4.003, y + s * 0.1, DECK_TOP - 0.17), (0.008, 0.18, 0.1), "lamp_red")
        p.box((-4.003, y - s * 0.06, DECK_TOP - 0.17), (0.008, 0.08, 0.1), "lamp_amber")
        p.box((-4.003, y - s * 0.15, DECK_TOP - 0.17), (0.008, 0.06, 0.1), "lamp_clear")
        p.raw([(-4.0, y, 1.02), (-4.0, y + 0.1, 1.2), (-4.0, y - 0.1, 1.2)], [(0, 1, 2)], "reflector", smooth=False)
        p.raw([(-4.001, y, 1.02), (-4.001, y + 0.1, 1.2), (-4.001, y - 0.1, 1.2)], [(0, 2, 1)], "reflector", smooth=False)
        p.box((3.98, y + s * 0.2, TOP - 0.1), (0.04, 0.06, 0.05), "lamp_white")      # front marker
    p.box((-3.99, 0, 1.0), (0.01, 0.52, 0.12), "plate_white")
    p.box((-3.97, 0, 1.0), (0.04, 0.56, 0.16), "plastic_black")
    # front: coupling heads, sockets, toolbox
    for y, m in ((-0.2, "hose_red"), (0.0, "hose_yellow"), (0.2, "plastic_black")):
        p.box((3.97, y, TOP - 0.1), (0.05, 0.08, 0.08), m)
    p.box((2.85, -0.72, TOP - 0.42), (0.5, 0.35, 0.35), "plastic_black")
    p.cyl((0.5, 0, TOP - 0.38), (-0.4, 0, TOP - 0.38), 0.13, "chassis", 20)                  # air reservoir
    p.build(bevel=0.005, parent=TRAILER)

    # spiral lines from the back of the cab to the trailer front
    s_ = Part("suzies")
    for j, m in enumerate(("hose_red", "hose_yellow", "plastic_black")):
        y = -0.15 + j * 0.15
        coil(s_, (CAB_XR - 0.1, y, 1.75), (3.99, y * 1.3, TOP - 0.1), 0.045, 9, 0.008, m, sag=0.12 + 0.03 * j)
    s_.build(parent=TRACTOR)

build_tractor()
build_cab()
build_trailer()

# ------------------------------------------------------------------ world, sun
world = bpy.data.worlds.new("sky"); scene.world = world
world.use_nodes = True; wt = world.node_tree; wt.nodes.clear()
SUN_EL = math.radians(float(arg("--sun-el", "38")))
SUN_AZ = math.radians(float(arg("--sun-az", "-140")))  # bearing of the sun, from +x towards +y
sky = wt.nodes.new("ShaderNodeTexSky")
for t in ("MULTIPLE_SCATTERING", "NISHITA", "SINGLE_SCATTERING", "HOSEK_WILKIE"):
    try: sky.sky_type = t; break
    except Exception: pass
for k, v in (("sun_disc", False), ("sun_elevation", SUN_EL), ("sun_rotation", math.pi / 2 - SUN_AZ), ("altitude", 0.0),
             ("air_density", 1.0), ("dust_density", 4.0), ("aerosol_density", 4.0), ("ozone_density", 1.0)):
    try: setattr(sky, k, v)
    except Exception: pass
bg = wt.nodes.new("ShaderNodeBackground"); bg.inputs["Strength"].default_value = float(arg("--sky", "0.2"))
hs = wt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = float(arg("--skysat", "0.4"))
wt.links.new(sky.outputs[0], hs.inputs["Color"]); wt.links.new(hs.outputs["Color"], bg.inputs["Color"])
bg2 = wt.nodes.new("ShaderNodeBackground")
bg2.inputs["Color"].default_value = (BGC, BGC, BGC * 0.985, 1); bg2.inputs["Strength"].default_value = 1.0
lp = wt.nodes.new("ShaderNodeLightPath"); ms = wt.nodes.new("ShaderNodeMixShader")
wt.links.new(lp.outputs["Is Camera Ray"], ms.inputs[0]); wt.links.new(bg.outputs[0], ms.inputs[1]); wt.links.new(bg2.outputs[0], ms.inputs[2])
wo = wt.nodes.new("ShaderNodeOutputWorld"); wt.links.new(ms.outputs[0], wo.inputs["Surface"])

sun_data = bpy.data.lights.new("sun", "SUN")
sun_data.energy = float(arg("--sun", "4.2"))
sun_data.angle = math.radians(0.55)
sun_data.color = (1.0, 0.965, 0.92)
sun = bpy.data.objects.new("sun", sun_data); col.objects.link(sun)
sdir = Vector((math.cos(SUN_EL) * math.cos(SUN_AZ), math.cos(SUN_EL) * math.sin(SUN_AZ), math.sin(SUN_EL)))
sun.rotation_mode = "QUATERNION"; sun.rotation_quaternion = sdir.to_track_quat("Z", "Y")

# ------------------------------------------------------------------ the one camera
CAM_POS = vec("--cam", "0,-92,26")
CAM_YAW = math.radians(float(arg("--yaw", "90")))     # bearing the camera looks along (level, no roll)
LENS = float(arg("--lens", "35"))
SHIFT = vec("--shift", "0,-0.125")                      # lens shift of the desktop frame (keeps verticals vertical)
cam_data = bpy.data.cameras.new("cam")
cam_data.lens_unit = "MILLIMETERS"; cam_data.lens = LENS
cam_data.sensor_fit = "HORIZONTAL"; cam_data.sensor_width = 36.0
cam_data.clip_start = 0.1; cam_data.clip_end = 3000
cam_data.dof.use_dof = False
cam = bpy.data.objects.new("cam", cam_data); col.objects.link(cam)
cam.location = CAM_POS
cam.rotation_mode = "XYZ"; cam.rotation_euler = (math.pi / 2 + math.radians(float(arg("--pitch", "0"))), 0.0, CAM_YAW - math.pi / 2)
if "--pitch" in argv: print("WARNING: --pitch is for inspection renders only; the site camera is level")
scene.camera = cam
DESK_ASPECT = 16 / 9
if MOBILE:
    # portrait window cut from the desktop image plane: horizontal span u0..u1 and vertical centre vc,
    # all in desktop-frame units (u: 0..1 left to right, v: 0..1 bottom to top, v may exceed 0..1)
    u0, u1, vc = [float(v) for v in arg("--window", "0.21,0.79,0.5").split(",")]
    aspect = RES[0] / RES[1]
    w_mm = 36.0 * (u1 - u0)
    tx = ((u0 + u1) / 2 - 0.5 + SHIFT.x) * 36.0          # window centre on the sensor plane, in mm
    ty = ((vc - 0.5) / DESK_ASPECT + SHIFT.y) * 36.0
    cam_data.sensor_width = w_mm
def set_shift(sx, sy):
    """Desktop lens shift (sx, sy); the portrait frame is the window u0..u1 / vc cut from that same image plane."""
    if MOBILE:
        tx = ((u0 + u1) / 2 - 0.5 + sx) * 36.0          # window centre on the sensor plane, in mm
        ty = ((vc - 0.5) / DESK_ASPECT + sy) * 36.0
        # with sensor_fit HORIZONTAL Blender measures lens shift in units of the sensor width
        cam_data.shift_x = tx / w_mm; cam_data.shift_y = ty / w_mm
    else:
        cam_data.shift_x, cam_data.shift_y = sx, sy
set_shift(SHIFT.x, SHIFT.y)

# ------------------------------------------------------------------ simulate the whole sequence once
REAL_SECONDS = 120.0  # the operation as it would run for real; drives the pendulum
def trolley_w(p):
    s = state_at(p); return pol(s["radius"], s["theta"], ROPE_TOP)

def simulate():
    frames = []
    a = b = va = vb = 0.0
    sub = 40
    prev_T = trolley_w(0); prev_v = Vector((0, 0, 0))
    dt = REAL_SECONDS / (N_FRAMES - 1) / sub
    for f in range(N_FRAMES):
        p1 = f / (N_FRAMES - 1)
        if f > 0:
            p0 = (f - 1) / (N_FRAMES - 1)
            for k in range(1, sub + 1):
                p = p0 + (p1 - p0) * k / sub
                s = state_at(p); T = trolley_w(p)
                vel = (T - prev_T) / dt; acc = (vel - prev_v) / dt
                prev_T, prev_v = T, vel
                cs, sn = math.cos(s["theta"]), math.sin(s["theta"])
                ar = acc.x * cs + acc.y * sn; at = -acc.x * sn + acc.y * cs
                L = ROPE_TOP - (s["cb"] + C_H / 2) if s["loaded"] else ROPE_TOP - (s["hookY"] + HOOK_DROP) + 0.8
                w0 = math.sqrt(9.81 / max(L, 2)); z = 0.12  # damping incl. the slew drive's sway control
                ar = max(-3, min(3, ar)); at = max(-3, min(3, at))
                vb += (-ar / L - w0 * w0 * b - 2 * z * w0 * vb) * dt
                va += (-at / L - w0 * w0 * a - 2 * z * w0 * va) * dt
                b = max(-0.08, min(0.08, b + vb * dt)); a = max(-0.08, min(0.08, a + va * dt))
                if s["free"] < 0.01: a *= 0.97; b *= 0.97; va *= 0.97; vb *= 0.97
        s = state_at(p1)
        frames.append(dict(p=p1, s=s, a=a * s["free"], b=b * s["free"]))
    for i, fr in enumerate(frames):
        d = [frames[min(max(j, 0), N_FRAMES - 1)]["s"]["truckD"] for j in (i - 1, i, i + 1)]
        fr["truck_acc"] = (d[2] - 2 * d[1] + d[0]) / (REAL_SECONDS / (N_FRAMES - 1)) ** 2
    return frames
SIM = simulate()
if "--check-swing" in argv:
    for fr in SIM[::10]: print("SWING", round(fr["p"], 3), round(math.degrees(fr["a"]), 2), round(math.degrees(fr["b"]), 2))
    sys.exit(0)

def pivot_matrix(fr):
    s = fr["s"]
    return Matrix.Translation(trolley_w(fr["p"])) @ Matrix.Rotation(s["theta"], 4, "Z") @ Matrix.Rotation(fr["b"], 4, "Y") @ Matrix.Rotation(fr["a"], 4, "X")

def seg_matrix(a, b):
    d = b - a; L = max(d.length, 1e-4)
    return Matrix.Translation(a) @ d.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Diagonal((1, 1, L, 1))

THETA1 = THETA0 - SLEW_END
DROP_POS = pol(DROP_R, THETA1, 0)
HEADING = THETA1 + math.pi / 2
FWD = Vector((math.cos(HEADING), math.sin(HEADING), 0))

# ------------------------------------------------------------------ rigging: lugs in the top castings, bow shackles, wire-rope legs
CORNERS = [(sx, sy) for sy in (1, -1) for sx in (-1, 1)]
def corner_frames(CM):
    out = []
    for (sx, sy) in CORNERS:
        c = Vector((sx * (C_W / 2 - 0.081), sy * (C_LEN / 2 - 0.089), C_H / 2))
        ang = math.atan2(-sy * C_LEN / 2, -sx * C_W / 2)      # lug plate faces the middle of the roof
        out.append(CM @ Matrix.Translation(c) @ Matrix.Rotation(ang, 4, "Z"))
    return out

def shackle_pose(Mc, A):
    """The shackle swings about the lug pin so that its bow points along the leg."""
    pin = Mc @ Vector((0, 0, 0.12))
    d = Mc.to_3x3().inverted() @ (A - pin)
    phi = max(-1.45, min(1.45, math.atan2(d.x, d.z)))
    S = Mc @ Matrix.Translation((0, 0, 0.12)) @ Matrix.Rotation(phi, 4, "Y")
    return S, S @ Vector((0, 0, 0.15))

def link_leg_points(LM):
    return [LM @ Vector((0, -sy * 0.06, -LINK_DROP)) for (sx, sy) in CORNERS]

def _leg_len():
    CM = Matrix.Identity(4)
    tot = 0.0
    for Mc, (sx, sy) in zip(corner_frames(CM), CORNERS):
        A = Vector((0, sy * 0.06, C_H / 2 + SLING - LINK_DROP))
        _, B = shackle_pose(Mc, A); _, B = shackle_pose(Mc, A)
        tot += (A - B).length
    return tot / 4
LEG_LEN = _leg_len()

def leg_points(A, B, roof_z):
    """Wire-rope sling leg from A (link) to B (shackle crown): straight when taut, sagging onto the roof when slack."""
    c = (B - A).length
    n = 28
    sag = math.sqrt(max(0.0, 3 * c * (LEG_LEN - c) / 8))
    pts = []
    for i in range(n + 1):
        t = i / n
        q = A.lerp(B, t) - Vector((0, 0, 4 * sag * t * (1 - t)))
        q.z = max(q.z, roof_z + 0.016)
        pts.append(q)
    return pts

def set_leg(ob, pts):
    """Leg as a 16 mm wire rope with a pressed ferrule behind each eye."""
    cum = [0.0]
    for a, b in zip(pts, pts[1:]): cum.append(cum[-1] + (b - a).length)
    L = cum[-1]
    # resample so the ferrules get their own rings
    ts = sorted(set([i / 40 for i in range(41)] + [x / L for x in (0.1, 0.11, 0.3, 0.31) if x < L] + [1 - x / L for x in (0.1, 0.11, 0.3, 0.31) if x < L]))
    def at(t):
        d = t * L
        for i in range(len(cum) - 1):
            if cum[i + 1] >= d: return pts[i].lerp(pts[i + 1], (d - cum[i]) / max(cum[i + 1] - cum[i], 1e-9))
        return pts[-1]
    P = [at(t) for t in ts]
    R = [0.021 if (0.105 < t * L < 0.305 or 0.105 < (1 - t) * L < 0.305) else 0.013 for t in ts]
    p = Part("tmp"); p.tube(P, R, "rope", 10)
    p.tube([P[0], P[0] + (P[0] - P[1]).normalized() * 0.03], 0.016, "galv", 8)
    me = bpy.data.meshes.new(ob.name); p.bm.to_mesh(me); p.bm.free()
    me.materials.append(MATS["rope"]); me.materials.append(MATS["galv"])
    for f in me.polygons: f.use_smooth = True
    old = ob.data; ob.data = me
    bpy.data.meshes.remove(old)

# ------------------------------------------------------------------ the camera: follows the load
# Opens close on the slung container, pulls back through the slew, pushes in for the landing on the truck
# and widens out as the truck drives off. The camera stays level (no roll, no tilt) and aims up or down
# with lens shift, so verticals stay vertical. --cam/--yaw/--pitch override it for inspection renders.
FOLLOW = "--cam" not in argv
# p, bearing from the subject to the camera (deg), elevation (deg), distance (m), aim above the subject (m),
# weight of the aim toward the yard centre
SHOT = [(0.00, -55, 8, 17, 2.0, 0.0),
        (0.04, -57, 8, 18, 2.0, 0.0),
        (0.16, -50, 10, 26, 2.4, 0.0),
        (0.33, -15, 16, 68, 12.0, 0.0),
        (0.50, -100, 13, 34, 2.5, 0.0),
        (0.66, -100, 10, 21, 1.0, 0.0),
        (0.74, -102, 10, 22, 1.6, 0.0),
        (0.85, -100, 12, 28, 3.5, 0.0),
        (1.00, -92, 14, 70, 9.0, 0.35)]
YARD_AIM = Vector((0, -18, 9))
CAM_SMOOTH = float(arg("--cam-smooth", "9"))   # gaussian sigma in frames

def subject_at(p):
    s = state_at(p)
    if s["loaded"]: return pol(s["radius"], s["theta"], s["cb"] + C_H / 2)   # nominal, without the sway
    return DROP_POS + FWD * s["truckD"] + Vector((0, 0, DECK_TOP + C_H / 2))

def shot_at(p):
    for (p0, *a), (p1, *b) in zip(SHOT, SHOT[1:]):
        if p <= p1:
            t = (p - p0) / (p1 - p0); return [x + (y - x) * t for x, y in zip(a, b)]
    return list(SHOT[-1][1:])

def camera_path():
    eyes, aims = [], []
    for i in range(N_FRAMES):
        p = i / (N_FRAMES - 1)
        az, el, d, dz, w = shot_at(p)
        az, el = math.radians(az), math.radians(el)
        F = subject_at(p)
        F = F.lerp(YARD_AIM, w)
        eyes.append(F + d * Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el))))
        aims.append(F + Vector((0, 0, dz)))
    def smooth_list(vs):
        r = int(3 * CAM_SMOOTH) + 1
        k = [math.exp(-0.5 * (j / CAM_SMOOTH) ** 2) for j in range(-r, r + 1)]
        out = []
        for i in range(len(vs)):
            acc = Vector((0, 0, 0)); ws = 0.0
            for j, kw in zip(range(-r, r + 1), k):
                acc += vs[min(len(vs) - 1, max(0, i + j))] * kw; ws += kw
            out.append(acc / ws)
        return out
    return smooth_list(eyes), smooth_list(aims)

if FOLLOW:
    CAM_EYES, CAM_AIMS = camera_path()

def place_camera(i):
    if not FOLLOW: return
    E, A = CAM_EYES[i], CAM_AIMS[i]
    D = A - E
    yaw = math.atan2(D.y, D.x)
    cam.location = E
    cam.rotation_euler = (math.pi / 2, 0.0, yaw - math.pi / 2)
    horiz = math.hypot(D.x, D.y)
    set_shift(0.0, (LENS / 36.0) * D.z / horiz)

def pose_frame(fr):
    s = fr["s"]; p = fr["p"]
    place_camera(round(p * (N_FRAMES - 1)))
    SLEW.rotation_euler = (0, 0, s["theta"])
    TROLLEY.location = (s["radius"], 0, 0)
    R = s["radius"]
    def setr(o, a, b): o.matrix_basis = seg_matrix(Vector(a), Vector(b))
    setr(JIB_ROPES["hoist_in"], (JIB_START, 0, ROPE_TOP + 0.27), (R - 0.25, 0, ROPE_TOP + 0.27))
    setr(JIB_ROPES["hoist_out"], (R + 0.25, 0, ROPE_TOP + 0.27), (JIB_END - 0.1, 0, ROPE_TOP + 0.27))
    setr(JIB_ROPES["trolley_in"], (JIB_START, 0.08, JIB_Z - 0.12), (R - 0.82, 0.08, JIB_Z - 0.12))
    setr(JIB_ROPES["trolley_out"], (R + 0.82, -0.08, JIB_Z - 0.12), (JIB_END + 0.2, -0.08, JIB_Z - 0.12))
    P = pivot_matrix(fr)
    rope_len = ROPE_TOP - (s["hookY"] + HOOK_DROP)
    for f, x in zip(FALLS, (-0.25, 0.25)):
        f.matrix_world = P @ Matrix.Translation((x, 0, -rope_len)) @ Matrix.Diagonal((1, 1, rope_len, 1))
    BLOCK.matrix_world = P @ Matrix.Translation((0, 0, -rope_len))
    hook_pt = P @ Vector((0, 0, -rope_len - HOOK_DROP))

    # truck: the trailer settles about the kingpin under the container, the tractor squats as it pulls away
    truck_pos = DROP_POS + FWD * s["truckD"]
    TRUCK.matrix_world = Matrix.Translation(truck_pos) @ Matrix.Rotation(HEADING, 4, "Z")
    k = s["sag"] / 0.03
    pitch_tr = -s["sag"] / (KING_X - (TR_AX[0] + TR_AX[1]) / 2)
    TRAILER.matrix_basis = Matrix.Translation((0, 0, -0.008 * k)) @ Matrix.Translation((KING_X, 0, FIFTH_Z)) @ \
        Matrix.Rotation(pitch_tr, 4, "Y") @ Matrix.Translation((-KING_X, 0, -FIFTH_Z))
    squat = max(-0.006, min(0.006, -fr["truck_acc"] * 0.004))
    TRACTOR.matrix_basis = Matrix.Translation((0, 0, -0.008 * k)) @ Matrix.Translation((T_RA, 0, 0)) @ \
        Matrix.Rotation(squat, 4, "Y") @ Matrix.Translation((-T_RA, 0, 0))
    for w in WHEELS:
        x, y = w["pos"]
        M = TRUCK.matrix_world @ Matrix.Translation((x, y, LOADED_R)) @ Matrix.Rotation(s["truckD"] / LOADED_R, 4, "Y")
        if y < 0: M = M @ Matrix.Diagonal((1, -1, 1, 1))
        w.matrix_world = M

    # container: hanging from the start, then on the twistlocks
    deck_M = TRUCK.matrix_world @ TRAILER.matrix_basis @ Matrix.Translation((0, 0, DECK_TOP + C_H / 2)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
    if s["loaded"]:
        CM = P @ Matrix.Translation((0, 0, -rope_len - HOOK_DROP - SLING - C_H / 2)) @ Matrix.Rotation(math.pi, 4, "Z")
    else:
        CM = deck_M
    CONTAINER.matrix_world = CM
    roof_z = (CM @ Vector((0, 0, C_H / 2))).z
    # link set: hanging in the hook, or laid down on the roof after release
    lie = CM @ Matrix.Translation((0.3, 0, C_H / 2 + 0.03)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    hang = Matrix.Translation(hook_pt) @ Matrix.Rotation(s["theta"], 4, "Z")
    if s["link"] >= 1: LM = hang
    elif s["link"] <= 0: LM = lie
    else:
        t = s["link"]
        lt, lr, _ = lie.decompose(); ht, hr, _ = hang.decompose()
        LM = Matrix.Translation(lt.lerp(ht, t) + Vector((0, 0, 0.12 * math.sin(math.pi * t)))) @ lr.slerp(hr, t).to_matrix().to_4x4()
    LINK.matrix_world = LM
    As = link_leg_points(LM)
    for i, (Mc, A) in enumerate(zip(corner_frames(CM), As)):
        LUGS[i].matrix_world = Mc
        S, B = shackle_pose(Mc, A)
        SHACKLES[i].matrix_world = S
        set_leg(LEGS[i], leg_points(A, B, roof_z))
    bpy.context.view_layer.update()

# ------------------------------------------------------------------ render
os.makedirs(OUT, exist_ok=True)
todo = list(range(N_FRAMES)) if FRAMES == "all" else [int(x) for x in FRAMES.split(",")]
if "--check-camera" in argv:
    from bpy_extras.object_utils import world_to_camera_view
    for i in todo:
        pose_frame(SIM[i])
        print("CAM", i, tuple(round(v, 6) for v in cam.matrix_world.translation), tuple(round(v, 6) for v in cam.matrix_world.to_euler()), cam_data.lens, cam_data.shift_x, cam_data.shift_y)
    for name, P_ in (("mast_base", (0, 0, 0)), ("head", (0, 0, HEAD_Z)), ("pick", PICK_POS), ("drop", DROP_POS),
                     ("cab_front", DROP_POS + FWD * (CAB_XF + 0.3)), ("trailer_rear", DROP_POS - FWD * 4.0)):
        print("PROJ", name, tuple(round(v, 4) for v in world_to_camera_view(scene, cam, Vector(P_))))
    sys.exit(0)
if "--blend" in argv:
    pose_frame(SIM[todo[0]]); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "yard_v3.blend"))
skip = "--skip-existing" in argv
ext = {"WEBP": "webp", "JPEG": "jpg", "PNG": "png"}[FMT]
import time
for i in todo:
    path = os.path.join(OUT, f"{i:04d}.{ext}")
    if skip and os.path.exists(path): continue
    t0 = time.time()
    pose_frame(SIM[i])
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("FRAME_DONE", i, round(time.time() - t0, 1), flush=True)
print("ALL_DONE")
