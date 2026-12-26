import sys, math, os, random, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'tock3d'))
WORK = os.path.join(tempfile.gettempdir(), 'mascot-pairs')
os.makedirs(WORK, exist_ok=True)
import bpy, numpy as np
from mathutils import Vector, Matrix, Euler
import shapes
from shapes import *
from shapes import _pw
R=math.radians

def nodes(m):
    if hasattr(m,'use_nodes'): m.use_nodes=True
    return m.node_tree, next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')

def stuff(name, colour, colour2=None, rough=0.5, metal=0.0, coat=0.0, scale=6.0, bump=0.0, bscale=40.0, stretch=(1,1,1), glow=0, sheen=0, sss=0, contrast=(0.35,0.65), rough2=None):
    """A material with some life in it: two colours blended by noise, a little bump, roughness that varies."""
    if name in shapes._mats: return shapes._mats[name]
    m=mat(name,colour,rough=rough,metal=metal,coat=coat,glow=glow,sss=sss)
    t,b=nodes(m); L=t.links.new; N=t.nodes.new
    co=N('ShaderNodeTexCoord'); mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=stretch; L(co.outputs['Object'],mp.inputs[0])
    if colour2 or rough2 is not None:
        n=N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=6; L(mp.outputs[0],n.inputs['Vector'])
        r=N('ShaderNodeValToRGB'); r.color_ramp.elements[0].position,r.color_ramp.elements[1].position=contrast
        r.color_ramp.elements[0].color=srgb(colour); r.color_ramp.elements[1].color=srgb(colour2 or colour)
        L(n.outputs[0],r.inputs[0]); L(r.outputs[0],b.inputs['Base Color'])
        if rough2 is not None:
            q=N('ShaderNodeMapRange'); q.inputs['To Min'].default_value=rough; q.inputs['To Max'].default_value=rough2; q.inputs['From Min'].default_value=.3; q.inputs['From Max'].default_value=.7
            L(n.outputs[0],q.inputs[0]); L(q.outputs[0],b.inputs['Roughness'])
    if bump:
        n=N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=bscale; n.inputs['Detail'].default_value=5; L(mp.outputs[0],n.inputs['Vector'])
        u=N('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=0.02; L(n.outputs[0],u.inputs['Height']); L(u.outputs[0],b.inputs['Normal'])
    if sheen:
        b.inputs['Sheen Weight'].default_value=sheen; b.inputs['Sheen Roughness'].default_value=.4
    return m

def glass(name='glass', tint='#DDE6FF', rim='#9FB4FF', rimk=0.35):
    """Thin glass: clear, real reflections, a faint lit edge."""
    if name in shapes._mats: return shapes._mats[name]
    m=clear_glass(name,rim)
    for n in m.node_tree.nodes:
        if n.type=='MATH' and n.operation=='MULTIPLY': n.inputs[1].default_value=rimk
        if n.type=='EMISSION': n.inputs['Strength'].default_value=0.8
        if n.type=='FRESNEL': n.inputs['IOR'].default_value=1.12
        if n.type=='BSDF_TRANSPARENT': n.inputs[0].default_value=srgb(tint)
    return m

def sphere(name,r,m,parent=None,at=(0,0,0),seg=64,rings=40): return blob(name,(r,r,r),m,parent,at,seg=seg,rings=rings)

def cap(name, r, half, material, parent, look=(0,0), inner=0.0, n=20, seg=64, flat=1.0, squash=1.0):
    """A piece of a ball's skin: from angle `inner` to `half` (degrees) round the direction it looks in."""
    verts,faces=[],[]
    for i in range(n+1):
        a=R(inner+(half-inner)*i/n)
        for j in range(seg):
            t=2*math.pi*j/seg
            v=Vector((math.sin(a)*math.cos(t)*squash, -math.cos(a), math.sin(a)*math.sin(t)))
            verts.append(v.normalized()*r)
    for i in range(n):
        for j in range(seg):
            a,b=i*seg+j,i*seg+(j+1)%seg
            faces.append((a,a+seg,b+seg,b))
    ob=mesh(name,verts,faces,material,parent)
    ob.rotation_euler=(R(look[1]),0,R(look[0]))
    return ob

def lid(name, r, material, parent, open_, tilt=0, lower=False, thick=0.05, seg=64):
    """Half a shell that swings over the eye. open_ 90 is clear of the front, 0 is half shut."""
    verts,faces=[],[]; rings=24
    for k,rr in enumerate((r,r+thick)):
        for i in range(rings+1):
            a=math.pi/2*i/rings
            for j in range(seg):
                t=2*math.pi*j/seg
                verts.append((rr*math.cos(a)*math.cos(t),rr*math.cos(a)*math.sin(t),rr*math.sin(a)))
    row=seg; off=(rings+1)*seg
    for i in range(rings):
        for j in range(seg):
            a,b=i*row+j,i*row+(j+1)%row
            faces.append((a,a+row,b+row,b)); faces.append((off+a,off+b,off+b+row,off+a+row))
    for j in range(seg):
        a,b=j,(j+1)%seg; faces.append((a,b,off+b,off+a))
    ob=mesh(name,verts,faces,material,parent)
    x=(-1 if not lower else 1)*open_
    ob.rotation_euler=Euler((R(x+(180 if lower else 0)),R(tilt),0),'XYZ')
    return ob

def eye(parent, at, r, iris, iris2, white='#F6F1E6', look=(0,0), pupil=20, size=48, turn=(0,0,0), glow=0.5, spark=True, dark='#0B0716', spark_at=(-20,24)):
    g=group('eye',parent,at,turn)
    sphere('ball',r,mat('eye-white-'+white,white,rough=.12,coat=1),g)
    n='iris-'+iris
    if n not in shapes._mats:
        m=mat(n,iris,rough=.25,coat=1,glow=glow); t,b=nodes(m)
        co=t.nodes.new('ShaderNodeTexCoord'); s=t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(co.outputs['Object'],s.inputs[0])
        q=t.nodes.new('ShaderNodeMapRange'); q.inputs['From Min'].default_value=-r*.7; q.inputs['From Max'].default_value=r*.6; t.links.new(s.outputs['Z'],q.inputs[0])
        ra=t.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].color=srgb(iris2); ra.color_ramp.elements[1].color=srgb(iris); t.links.new(q.outputs[0],ra.inputs[0])
        for i in ('Base Color','Emission Color'): t.links.new(ra.outputs[0],b.inputs[i])
    d=mat('eye-dark-'+dark,dark,rough=.1,coat=1)
    cap('iris-edge',r*1.006,size+4,d,g,look); cap('iris',r*1.014,size,shapes._mats[n],g,look); cap('pupil',r*1.022,pupil,d,g,look)
    if spark:
        w=mat('spark','#FFFFFF',glow=3)
        cap('spark',r*1.035,10.5,w,g,(look[0]+spark_at[0],look[1]-spark_at[1])); cap('spark2',r*1.035,4.5,w,g,(look[0]+18,look[1]+20))
    return g

def fur(name, roots, normals, length, width, material, parent=None, lean=(0,0,-0.4), jitter=0.35, seed=1, steps=4, colours=None):
    """Tapered strands, as one mesh. roots, normals: (n,3) arrays; length: number or (n,)."""
    rng=np.random.default_rng(seed); n=len(roots); roots=np.asarray(roots,float); nr=np.asarray(normals,float)
    nr/=np.linalg.norm(nr,axis=1,keepdims=True)
    d=nr+rng.normal(0,jitter,(n,3)); d/=np.linalg.norm(d,axis=1,keepdims=True)
    ln=(np.full(n,length) if np.isscalar(length) else np.asarray(length))*rng.uniform(.75,1.15,n)
    ln=ln[:,None]; ax=np.cross(d,rng.normal(size=(n,3))); ax/=np.linalg.norm(ax,axis=1,keepdims=True); ay=np.cross(d,ax)
    lean=np.asarray(lean,float); V=[]
    for i in range(steps+1):
        t=i/steps; c=roots+d*ln*t+lean*ln*t*t; w=width*(1-t)**.7+width*.04
        for k in range(3):
            a=2*math.pi*k/3; V.append(c+ax*math.cos(a)*w+ay*math.sin(a)*w)
    V=np.stack(V,1).reshape(-1,3); m=(steps+1)*3
    q=[]
    for i in range(steps):
        for k in range(3): q.append((i*3+k,i*3+(k+1)%3,(i+1)*3+(k+1)%3,(i+1)*3+k))
    F=(np.arange(n)[:,None,None]*m+np.array(q)[None]).reshape(-1,4)
    me=bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.astype(np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype=np.int32))
    me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.update(calc_edges=True)
    if colours is not None:
        ca=me.color_attributes.new('col','FLOAT_COLOR','POINT'); c=np.repeat(np.asarray(colours,np.float32),m,0); ca.data.foreach_set('color',np.c_[c,np.ones(len(c),np.float32)].astype(np.float32).ravel())
    ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); me.materials.append(material)
    if parent: ob.parent=parent
    return ob

def furmat(name='fur', rough=.75):
    if name in shapes._mats: return shapes._mats[name]
    m=mat(name,'#FFFFFF',rough=rough,coat=0); t,b=nodes(m); a=t.nodes.new('ShaderNodeVertexColor'); a.layer_name='col'; t.links.new(a.outputs[0],b.inputs['Base Color'])
    b.inputs['Sheen Weight'].default_value=.4
    return m

def lin(h): return np.array(srgb(h)[:3])

def on_blob(n, size, seed=0, taper=0.0, square=2.0):
    rng=np.random.default_rng(seed); v=rng.normal(size=(n,3)); v/=np.linalg.norm(v,axis=1,keepdims=True); s=np.array(size)
    p=v*s; k=1-taper*v[:,2]; p[:,0]*=k; p[:,1]*=k
    nn=v/s; return p,nn/np.linalg.norm(nn,axis=1,keepdims=True),v

def picture(name, path, rough=.8, bump=.2, glow=0, light=None):
    m=mat(name,'#FFFFFF',rough=rough,coat=0); t,b=nodes(m)
    im=t.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(path); uv=t.nodes.new('ShaderNodeUVMap'); t.links.new(uv.outputs[0],im.inputs[0]); t.links.new(im.outputs[0],b.inputs['Base Color'])
    if light:
        i2=t.nodes.new('ShaderNodeTexImage'); i2.image=bpy.data.images.load(light); t.links.new(uv.outputs[0],i2.inputs[0]); t.links.new(i2.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=2.2
    if glow: t.links.new(im.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=glow
    if bump:
        n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=50; u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=.01; t.links.new(n.outputs[0],u.inputs['Height']); t.links.new(u.outputs[0],b.inputs['Normal'])
    return m

def setuv(ob, f):
    me=ob.data; uv=me.uv_layers.new(name='uv')
    for l in me.loops: uv.data[l.index].uv=f(me.vertices[l.vertex_index].co)

def studio(size=(900,1000), samples=48, target=(0,0,1.2), dist=15, up=8, lens=100, key=(1,.86,.68), cool=(.42,.5,1), world=((.30,.32,.62),.35), side=0):
    bpy.ops.wm.read_factory_settings(use_empty=True); shapes._mats.clear()
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples; s.cycles.use_denoising=True; s.cycles.max_bounces=8; s.cycles.transparent_max_bounces=16
    s.render.film_transparent=True; s.render.resolution_x,s.render.resolution_y=size; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    s.view_settings.view_transform='Khronos PBR Neutral'


    w=bpy.data.worlds.new('w'); s.world=w
    if hasattr(w,'use_nodes'): w.use_nodes=True
    bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(*world[0],1); bg.inputs[1].default_value=world[1]
    cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera=cam; cam.data.lens=lens; cam.data.sensor_fit='VERTICAL'
    t=Vector(target); e=R(up); a=R(side); cam.location=t+Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*dist; cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
    def light(n,at,p,c,sz,mirror=True):
        l=bpy.data.lights.new(n,'AREA'); l.energy,l.color,l.size=p,c,sz; o=bpy.data.objects.new(n,l); s.collection.objects.link(o); o.location=at; o.visible_glossy=mirror
        o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    light('key',(-3.4,-4.0,4.6),620,key,2.2,False)
    light('fill',(4.4,-3.6,1.0),110,cool,4)
    light('rim',(3.0,3.4,4.0),620,(1,.93,.85),1.6)
    light('rim2',(-3.8,2.8,1.4),260,cool,2)
    return s

def lamp(at, power, colour, r=.1, parent=None):
    l=bpy.data.lights.new('lamp','POINT'); l.energy,l.color,l.shadow_soft_size=power,colour,r; o=bpy.data.objects.new('lamp',l); bpy.context.scene.collection.objects.link(o); o.location=at
    if parent: o.parent=parent
    return o

def shot(s,path):
    s.render.filepath=path; bpy.ops.render.render(write_still=True)

_lathe=lathe
def lathe(name, profile, material, parent=None, at=(0,0,0), turn=(0,0,0), seg=96, bevel=0.012):
    """Turned on a lathe, with its edges broken so they catch the light."""
    P=[Vector(p) for p in profile]; out=[P[0]]
    for a,b,c in zip(P,P[1:],P[2:]):
        u,v=(a-b),(c-b); k=min(bevel,u.length*.4,v.length*.4)
        if k<1e-5 or u.normalized().dot(v.normalized())<-.985: out.append(b); continue
        p,q=b+u.normalized()*k,b+v.normalized()*k
        for t in (0,.33,.67,1): out.append(p*(1-t)**2+b*2*t*(1-t)+q*t*t)
    out.append(P[-1])
    ob=_lathe(name,out,material,parent,at,turn,seg); ob.data.set_sharp_from_angle(angle=R(50)); return ob

def reflections(strength=1.6, warm='#FFD9A0', cool='#5A62D8', dark='#0C0A22'):
    """What shiny things see: a warm window above, a dark band, a cool floor. It does not light the scene."""
    w=bpy.context.scene.world.node_tree; N=w.nodes.new; L=w.links.new
    out=next(n for n in w.nodes if n.type=='OUTPUT_WORLD'); bg=next(n for n in w.nodes if n.type=='BACKGROUND')
    g=N('ShaderNodeTexCoord'); s=N('ShaderNodeSeparateXYZ'); L(g.outputs['Generated'],s.inputs[0]); r=N('ShaderNodeValToRGB'); q=N('ShaderNodeMapRange'); q.inputs['From Min'].default_value=-1; L(s.outputs['Z'],q.inputs[0]); L(q.outputs[0],r.inputs[0])
    e=r.color_ramp.elements; e[0].position=.0; e[0].color=srgb(cool); e[1].position=1; e[1].color=srgb(warm)
    for p,c in ((.38,cool),(.47,dark),(.60,dark),(.68,warm)): e.new(p).color=srgb(c)
    b=N('ShaderNodeBackground'); b.inputs[1].default_value=strength; L(r.outputs[0],b.inputs[0])
    lp=N('ShaderNodeLightPath'); m=N('ShaderNodeMixShader'); L(lp.outputs['Is Glossy Ray'],m.inputs[0]); L(bg.outputs[0],m.inputs[1]); L(b.outputs[0],m.inputs[2]); L(m.outputs[0],out.inputs[0])


def bloom(s, path, strength=1.0):
    """A second picture with every lamp off but the lit parts, blurred and laid back as light in the air."""
    from PIL import Image, ImageChops, ImageFilter
    lamps_=[o for o in s.objects if o.type=='LIGHT']; w=s.world.node_tree; bgs=[n for n in w.nodes if n.type=='BACKGROUND']; keep=[(n.inputs[1].default_value) for n in bgs]
    for o in lamps_: o.hide_render=True
    for n in bgs: n.inputs[1].default_value=0
    rx,ry,sm=s.render.resolution_x,s.render.resolution_y,s.cycles.samples; s.render.resolution_x,s.render.resolution_y,s.cycles.samples=max(1,rx//2),max(1,ry//2),8; t=path+'.glow.png'; shot(s,t)
    s.render.resolution_x,s.render.resolution_y,s.cycles.samples=rx,ry,sm
    for o in lamps_: o.hide_render=False
    for n,v in zip(bgs,keep): n.inputs[1].default_value=v
    im=Image.open(path).convert('RGBA'); g=Image.open(t).convert('RGBA'); os.remove(t); flat=Image.new('RGB',g.size); flat.paste(g,(0,0),g); k=ry/1000
    air=None
    for r,a in ((5,.55),(16,.60),(46,.60)):
        q=flat.filter(ImageFilter.GaussianBlur(r*k/2)).point(lambda v,a=a:int(min(255,v*a*strength))); air=q if air is None else ImageChops.add(air,q)
    air=air.resize(im.size,Image.BICUBIC); A=np.asarray(im).astype(np.float32)/255; L=np.asarray(air).astype(np.float32)/255
    al=A[...,3:]; la=L.max(-1,keepdims=True); front=A[...,:3]*al; col=1-(1-front)*(1-L); out=np.maximum(al,la+al*(1-la)); rgb=np.where(out>1e-4,col/np.maximum(out,1e-4),0)
    Image.fromarray((np.clip(np.concatenate([rgb,out],-1),0,1)*255+.5).astype(np.uint8)).save(path)
