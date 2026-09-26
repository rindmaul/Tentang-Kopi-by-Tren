"""Photo-informed TREN Home and Mobile assets. Blender 5.2; -- router|mobile [--graybox]."""
from pathlib import Path
import sys, math, json, time, hashlib, traceback
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_tools as t
import bpy
from mathutils import Vector
import numpy as np

PRODUCT='mobile' if 'mobile' in sys.argv else 'router'
OUT=Path(__file__).resolve().parent.parent/('tren-'+PRODUCT)
GRAY='--graybox' in sys.argv
START=time.time()
t.OUT=OUT;t.TEX=OUT/'textures';t.TEX.mkdir(exist_ok=True)
t.W,t.H,t.D=(.082,.152,.017) if PRODUCT=='mobile' else (.09,.205,.075)
W,H,D=t.W,t.H,t.D
M=t.material;box=t.box;line=t.line;text=t.text;panel=t.panel

def capsule(name,w,h,d,loc,mat):
    ob=t.shell(name,[(-d/2,w,h,min(w,h)*.499),(d/2,w,h,min(w,h)*.499)],mat)
    ob.location=(loc[0],loc[1],loc[2]-H/2)
    return ob

def ellipse(name,rings,mat):
    verts=[];n=128
    for z,rx,ry in rings:
        verts.extend((rx*math.cos(a*2*math.pi/n),ry*math.sin(a*2*math.pi/n),z) for a in range(n))
    faces=[tuple(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            k=(i+1)%n;faces.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    ob=t.mesh_obj(name,verts,faces,mat)
    ob.data.polygons[0].use_smooth=False;ob.data.polygons[-1].use_smooth=False
    return ob

def cut(ob,cutter):
    bpy.context.view_layer.objects.active=ob
    mod=ob.modifiers.new('Recess','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)

def logo(name,loc,w,matcolor,back=False,part='full'):
    mat=M(name+'_ink',matcolor,.38)
    im=bpy.data.images.get('TREN-logo-HD-transparent.png') or bpy.data.images.load(str(t.ROOT/'public/images/TREN-logo-HD-transparent.png'))
    im.pack();nt=mat.node_tree;node=nt.nodes.new('ShaderNodeTexImage');node.image=im
    nt.links.new(node.outputs['Alpha'],nt.nodes.get('Principled BSDF').inputs['Alpha']);mat.surface_render_method='DITHERED'
    bounds={'full':(0,1,0,1),'symbol':(0,.265,0,1),'word':(.29,1,.12,.88)}[part]
    u0,u1,v0,v1=bounds;h=w*(im.size[1]*(v1-v0))/(im.size[0]*(u1-u0))
    ob=panel(name,loc,w,h,mat,back)
    for uv in ob.data.uv_layers.active.data:uv.uv=(u0+uv.uv.x*(u1-u0),v0+uv.uv.y*(v1-v0))
    return ob

def router():
    green=M('Emerald_polymer',(.001,.24,.07),.32)
    dark=M('Inset_charcoal',(.006,.014,.019),.4)
    white=M('White_print',(.86,.91,.94),.5)
    socket=M('Socket_interior',(.002,.004,.005),.56)
    metal=M('Socket_metal',(.12,.17,.19),.3,.8)
    gold=M('Contact_gold',(.52,.30,.04),.25,.8)
    led=M('Indicator_green',(.012,.23,.08),.3)
    if not GRAY:t.micrograin(green)
    body=ellipse('Router_housing',[(.001,.042,.0345),(.002,.044,.0365),(.004,.045,.0375),(H-.002,.045,.0375),(H-.0005,.0448,.0373),(H,.044,.0365)],green)
    # Capsule recess matches the observed black rear I/O strip.
    cut(body,capsule('Rear_recess_cutter',.027,.130,.034,(0,.041,.083),dark))
    # Keep the manufactured ellipse shading continuous across the Boolean cut.
    normals=[None]*len(body.data.loops)
    for face in body.data.polygons:
        c=face.center
        outer=(c.x/.045)**2+(c.y/.0375)**2>.80 and abs(face.normal.z)<.4
        for li in face.loop_indices:
            v=body.data.vertices[body.data.loops[li].vertex_index].co
            n=Vector((v.x/(.045**2),v.y/(.0375**2),0)).normalized() if outer else face.normal
            normals[li]=tuple(n)
    body.data.normals_split_custom_set(normals)
    insert=capsule('Rear_IO_panel',.0262,.129,.002,(0,.026,.083),dark)
    ellipse('Black_base',[(0,.041,.033),(.002,.043,.035)],dark)
    ellipse('Inset_top',[(H+.00008,.0428,.0353),(H+.00020,.0428,.0353)],dark)
    capsule('Front_badge',.019,.0195,.0018,(0,-.0371,.070),dark)
    if GRAY:return
    logo('Front_symbol',(0,-.03803,.070),.013,(.94,.96,.98),part='symbol')
    logo('Rear_symbol',(0,.02706,.132),.015,(.94,.96,.98),True,'symbol')
    for i,(label,z) in enumerate([('4G',.055),('WiFi',.047),('SYS',.039)]):
        capsule('Front_LED_'+label,.0009,.001,.0004,(0,-.0376,z+.0022),socket)
        text('Front_label_'+label,label,(0,-.03756,z-.001),.002,dark,align='CENTER')
    for idx,(label,z) in enumerate([('WAN',.109),('LAN1',.084),('LAN2',.059)]):
        cut(insert,box('Port_cutter',(0,.027,z),(.017,.010,.017),socket,0))
        box(label+'_cavity',(0,.0248,z),(.017,.001,.018),socket,0)
        for s in [-1,1]:
            box(label+'_side_'+str(s),(s*.0081,.028,z),(.0007,.009,.0178),metal,0)
            box(label+'_rim_'+str(s),(0,.031,z+s*.0085),(.0167,.0006,.00065),metal,0)
        # Interior walls, connector key notch and separate eight contact fingers.
        box(label+'_roof',(0,.027,z+.008),(.0155,.007,.001),socket,0)
        for s in [-1,1]:box(label+'_key_'+str(s),(s*.0053,.027,z-.0069),(.0045,.007,.0027),socket,0)
        for j in range(8):
            x=(j-3.5)*.00105
            line(label+'_contact_'+str(j),[(x,.0245,z+.003),(x,.027,z+.006),(x,.029,z+.0062)],gold,.00015)
        for s in [-1,1]:box(label+'_LED_'+str(s),(s*.0055,.0314,z+.0065),(.0014,.0004,.0015),led if s<0 else gold,0)
        text(label+'_label',label,(0,.02715,z+.010),.0023,white,True,'CENTER')
    # Reset pinhole and DC barrel jack visible beneath the LAN sockets.
    capsule('Reset_hole',.0018,.0018,.0003,(.007,.0273,.034),socket)
    text('Reset_label','RESET',(.003,.0274,.033),.0019,white,True)
    capsule('DC_jack_outer',.008,.008,.003,(.004,.0279,.023),metal)
    capsule('DC_jack_hole',.0059,.0059,.0003,(.004,.0295,.023),socket)
    capsule('DC_center_pin',.0011,.0011,.0005,(.004,.0298,.023),metal)
    text('DC_label','DC IN',(-.001,.0274,.0205),.0018,white,True)

def mobile():
    yellow=M('Lemon_polymer',(.40,.54,.0005),.3)
    dark=M('Black_frame',(.005,.008,.011),.35)
    glass=M('Display_glass',(.001,.003,.008),.13)
    p=glass.node_tree.nodes.get('Principled BSDF');p.inputs['Coat Weight'].default_value=.3;p.inputs['Coat Roughness'].default_value=.10
    ink=M('Rear_tonal_print',(.27,.34,.002),.45)
    cyan=M('Screen_cyan',(.012,.51,.8),.38)
    p=cyan.node_tree.nodes.get('Principled BSDF');p.inputs['Emission Color'].default_value=(.006,.4,.65,1);p.inputs['Emission Strength'].default_value=.4
    if not GRAY:t.micrograin(yellow)
    r=.0035
    t.shell('Mobile_rear_shell',[(.0005,W,H,r),(.0068,W,H,r),(.0082,W-.001,H-.001,r),(.0085,W-.002,H-.002,r)],yellow)
    t.shell('Mobile_frame',[(-.0079,W-.001,H-.001,r),(.0003,W-.0001,H-.0001,r)],dark)
    t.shell('Yellow_front_lip',[(-.0085,W,H,r),(-.0075,W,H,r)],yellow)
    t.shell('Front_glass',[(-.00875,W-.003,H-.004,.0028),(-.0085,W-.003,H-.004,.0028)],glass)
    capsule('Earpiece_slot',.009,.0016,.00015,(0,-.00888,.143),dark)
    if GRAY:return
    sy=-.00892
    # Recreated screen design; all elements are native editable Blender geometry.
    logo('Screen_brand',(0,sy,.115),.041,(.015,.64,.92))
    text('Screen_clock','15:59',(0,sy,.094),.0105,cyan,align='CENTER')
    text('Screen_date','Jum, Sep 18',(0,sy,.087),.0028,cyan,align='CENTER')
    text('Screen_status','4G  ||||  15:59',(.032,sy,.134),.0024,cyan,align='RIGHT')
    text('Screen_network','4G',(-.030,sy,.134),.0024,cyan)
    text('Screen_unlock','Geser ke atas untuk membuka',(0,sy,.017),.00245,cyan,align='CENTER')
    # Latitude/longitude network hemisphere, deliberately composed in lower display.
    nodes=[];radius=.039;cx=-.020;cz=.039
    for lat in np.linspace(-1.1,1.1,9):
        row=[]
        for lon in np.linspace(-1.35,1.35,11):
            x=cx+radius*math.cos(lat)*math.sin(lon)
            z=cz+radius*math.sin(lat)
            row.append((x,sy-.00002,z) if -.034<x<.034 and .023<z<.077 else None)
        nodes.append(row)
    dim=M('Globe_connections',(.005,.055,.13),.5)
    for i,row in enumerate(nodes):
        for j,pt in enumerate(row):
            if pt is None:continue
            for ni,nj in [(i+1,j),(i,j+1),(i+1,j+1)]:
                if ni<len(nodes) and nj<len(row) and nodes[ni][nj]:line('Globe_edge',[pt,nodes[ni][nj]],dim,.000075)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.00046 if (i+j)%3 else .0007,location=pt)
            ob=bpy.context.object;ob.name='Globe_node';ob.scale.y=.18;ob.data.materials.append(cyan);ob.parent=t.assembly
    logo('Rear_symbol',(0,.00855,.105),.014,(.27,.34,.002),True,'symbol')
    logo('Rear_wordmark',(0,.00855,.046),.027,(.27,.34,.002),True,'word')
    text('Rear_specs','4G Wifi Portable',(0,.00856,.017),.0021,ink,True,'CENTER')
    text('Rear_origin','BUATAN INDONESIA',(0,.00856,.013),.0017,ink,True,'CENTER')

def main():
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    t.assembly=bpy.data.objects.new('TREN_'+PRODUCT.title(),None);bpy.context.collection.objects.link(t.assembly)
    t.assembly['dimensions_status']='INFERRED, not measured';t.assembly['surface_status']='Photo-informed procedural material, not a scan'
    (mobile if PRODUCT=='mobile' else router)()
    sc=bpy.context.scene;sc.unit_settings.system='METRIC';sc.render.engine='CYCLES';sc.cycles.samples=32;sc.cycles.use_denoising=True
    sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-.65;sc.render.image_settings.file_format='PNG';sc.render.resolution_percentage=100
    t.lighting()
    # Light powers scaled for the taller products.
    for ob in bpy.data.objects:
        if ob.type=='LIGHT':ob.location*=1.6;ob.data.energy*=2.1;t.aim(ob,(0,0,H/2))
    floor=M('Studio_floor',(.035,.047,.065),.65)
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.00015));stage=bpy.context.object;stage.name='Studio_floor';stage.data.materials.append(floor)
    hero=t.camera('Hero',(H*.8,-H*1.7,H*.82),H*1.4)
    front=t.camera('Reference_Front',(0,-.6,H/2),H*1.22)
    rear=t.camera('Reference_Back',(H*.65,H*1.7,H*.77),H*1.4)
    if GRAY:
        for m in bpy.data.materials:
            if m.use_nodes and m.name!='Studio_floor':
                p=m.node_tree.nodes.get('Principled BSDF')
                if p:p.inputs['Base Color'].default_value=(.3,.3,.3,1)
        t.render(front,'graybox-front.png',650,850);t.render(hero,'graybox-perspective.png',650,850)
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'graybox.blend'));return
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/('tren-'+PRODUCT+'-studio.blend')))
    bpy.ops.object.select_all(action='DESELECT')
    parts=[o for o in t.assembly.children if o.type in {'MESH','FONT','CURVE'}]
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.convert(target='MESH')
    # Join static small details by material, preserving major enclosure names.
    preserve={'Router_housing','Rear_IO_panel','Black_base','Inset_top','Front_badge','Mobile_rear_shell','Mobile_frame','Yellow_front_lip','Front_glass','Earpiece_slot'}
    groups={}
    for o in t.assembly.children:
        if o.type=='MESH' and o.name not in preserve and len(o.data.materials)==1:groups.setdefault(o.data.materials[0].name,[]).append(o)
    for name,items in groups.items():
        if len(items)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in items:o.select_set(True)
        bpy.context.view_layer.objects.active=items[0];bpy.ops.object.join();bpy.context.object.name=name+'_details'
    for o in t.assembly.children:
        if o.type=='MESH' and not o.data.uv_layers:
            uv=o.data.uv_layers.new(name='SurfaceUV')
            for i,l in enumerate(o.data.loops):
                v=o.matrix_world@o.data.vertices[l.vertex_index].co;uv.data[i].uv=(v.x/W+.5,v.z/H)
    bpy.context.collection.objects.unlink(stage)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/('tren-'+PRODUCT+'.blend')))
    bpy.ops.object.select_all(action='DESELECT')
    for o in t.assembly.children:o.select_set(True)
    t.assembly.select_set(True);bpy.context.view_layer.objects.active=t.assembly
    target=OUT/('tren-'+PRODUCT+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,export_apply=True,export_extras=True)
    bpy.context.collection.objects.link(stage)
    t.render(hero,'hero.png',1000,1200);t.render(rear,'rear.png',1000,1200)
    (OUT/'build-manifest.json').write_text(json.dumps({'product':PRODUCT,'blender':bpy.app.version_string,'dimensions_m':[W,D,H],'dimensions_status':'inferred','bytes':target.stat().st_size,'duration_seconds':round(time.time()-START,1),'build_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()},indent=2))
    (OUT/'build-complete.txt').write_text('OK')

try:main()
except Exception:
    (OUT/'build-error.txt').write_text(traceback.format_exc());raise


