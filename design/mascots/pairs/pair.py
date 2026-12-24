"""Two characters in one picture: python pair.py A|B OUT.png WIDTH SAMPLES (A is Tycho and Wick, B is Quint and Latch)"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit, importlib
def place(mod,opt,at,scale,turn=(0,0,0)):
    before=set(bpy.data.objects); importlib.import_module(mod).build(opt); g=group('at-'+mod,None,at,turn); g.scale=(scale,)*3
    for o in set(bpy.data.objects)-before-{g}:
        if o.parent is None: o.parent=g
def pair(a,b,out,w,h,n):
    s=studio((w,h),n,target=(0,0,1.45),dist=19,up=4,world=((.22,.20,.55),.30)); reflections()
    place(*a); place(*b); shot(s,out)
if __name__=='__main__':
    which,out,w,n=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); h=int(w*.62)
    if which=='A': pair(('tycho',dict(mood='happy',lx=16,ly=8),(-1.32,.1,.62),1.0,(0,0,10)),('wick',dict(mood='happy',lx=-14,ly=8),(1.42,-.25,-.18),1.0,(0,0,-8)),out,w,h,n)
    else: pair(('quint',dict(mood='happy',lx=14,ly=-8),(-1.52,.2,.72),.98,(0,0,8)),('latch',dict(mood='calm',lx=-20,ly=10),(1.36,-.2,-.05),.98,(0,0,4)),out,w,h,n)
