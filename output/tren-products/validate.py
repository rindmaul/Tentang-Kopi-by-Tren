from pathlib import Path
import bpy,sys,runpy,json
kind='mobile' if 'mobile' in sys.argv else 'router'
out=Path(__file__).resolve().parent.parent/('tren-'+kind)
skill=Path('C:/Users/ASUS/.codex/skills/blender-agent-studio/plugins/blender-agent-studio/skills/blender-asset-validation/scripts')
for ext,name in [('blend','authored'),('glb','exported')]:
    sys.argv=['blender','--','--input',str(out/('tren-'+kind+'.'+ext)),'--output',str(out/(name+'-metrics.json'))]
    runpy.run_path(str(skill/'inspect_asset.py'),run_name='__main__')
a=json.loads((out/'authored-metrics.json').read_text());e=json.loads((out/'exported-metrics.json').read_text())
used=lambda d:sorted({m for ob in d['meshes'] for m in ob['material_slots'] if m})
required={'Router_housing','Rear_IO_panel','Front_badge'} if kind=='router' else {'Mobile_rear_shell','Front_glass','Screen_brand','Rear_symbol'}
checks={'authored_hard_gate':a['hard_gate_pass'],'exported_hard_gate':e['hard_gate_pass'],'required_names':required.issubset(bpy.data.objects.keys()),'triangle_counts_match':a['totals']['triangles']==e['totals']['triangles'],'material_names_match':used(a)==used(e),'triangle_budget':e['totals']['triangles']<40000,'payload_budget':(out/('tren-'+kind+'.glb')).stat().st_size<5000000,'no_degenerate_faces':e['totals']['degenerate_faces']==0,'no_zero_edges':e['totals']['zero_length_edges']==0}
(out/'validation.json').write_text(json.dumps(checks,indent=2))
sys.argv=['blender','--','--input',str(out/('tren-'+kind+'.glb')),'--output-dir',str(out/'evidence'),'--resolution','640','--presentation','neutral']
runpy.run_path(str(skill/'render_evidence.py'),run_name='__main__')
(out/'validation-complete.txt').write_text('OK')
