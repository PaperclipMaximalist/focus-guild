"""One character: python run.py tycho|wick|quint|latch OUT.png [width] [samples] [mood=happy]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, importlib
who,out=sys.argv[1],sys.argv[2]; w=int(sys.argv[3]) if len(sys.argv)>3 else 500; n=int(sys.argv[4]) if len(sys.argv)>4 else 24
mod=importlib.import_module(who); opt=dict(a.split('=') for a in sys.argv[5:])
s=kit.studio((w,int(w*1.1)),n,**getattr(mod,'CAM',{})); kit.reflections(**getattr(mod,'SKY',{})); mod.build(opt); kit.shot(s,out)
if opt.get('bloom','1')=='1': kit.bloom(s,out)
