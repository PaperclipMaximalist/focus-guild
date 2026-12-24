from kit import *
CAM=dict(target=(0,0,1.28),dist=15.5,up=7)
def build(o):
    mood=o.get('mood','calm')
    LK={'worry':(0,10),'focus':(0,-8)}.get(mood,(0,-3)); LK=(float(o.get('lx',LK[0])),float(o.get('ly',LK[1])))
    brass=stuff('brass','#D9A24A','#A8702C',rough=.22,rough2=.42,metal=1,scale=3,bump=.05,bscale=30)
    enamel=stuff('enamel','#2A2470','#1C1650',rough=.28,coat=.6,scale=2.5)
    root=group('root',at=(0,0,0),turn=(0,-7,0))
    c=group('globe',root,(0,0,1.45))
    # the glass globe, in a brass meridian
    sphere('glass',.86,glass(rimk=.55),c,seg=96,rings=64)
    # night inside the back half
    back=blob('night',(.83,.83,.83),stuff('night','#171040','#3A2180',rough=.9,scale=1.6,glow=.12),c,seg=96,rings=60)
    import bmesh
    bm=bmesh.new(); bm.from_mesh(back.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().y<.05],context='FACES'); bm.to_mesh(back.data); bm.free()
    rng=random.Random(4); st=mat('star','#FFE9B8',glow=4)
    for i in range(46):
        a,b=rng.uniform(-80,80),rng.uniform(-70,75); v=Euler((R(b),0,R(a))).to_matrix()@Vector((0,.80,0)); sphere('st',rng.choice([.006,.008,.013]),st,c,v,seg=8,rings=6)
    # eyes: two telescopes on a yoke
    m={'calm':(50,62,-3,3),'happy':(66,40,-5,5),'focus':(16,44,16,-16),'worry':(44,60,-22,22),'asleep':(-22,42,0,0)}[mood]
    for sx in (-1,1):
        g=group('scope',c,(sx*.335,-.36,.04),(0,0,sx*9))
        lathe('barrel',[(.20,.0),(.295,.0),(.315,.02),(.315,.10),(.335,.12),(.335,.17),(.315,.19),(.285,.17),(.285,.0)],brass,g,(0,.20,0),(90,0,0))
        lathe('barrel2',[(.30,0),(.27,-.12),(.19,-.26),(.12,-.34)],enamel,g,(0,.2,0),(90,0,0))
        eye(g,(0,.04,0),.262,'#FFB52E','#E0561A',look=(-sx*7+LK[0],LK[1]),pupil=22,size=50,glow=.7)
        lid('lid',.268,enamel,g,m[0],m[2] if sx<0 else m[3],thick=.03).location=(0,.04,0)
        lid('lid2',.268,enamel,g,m[1],0,lower=True,thick=.03).location=(0,.04,0)
    tube('yoke',smooth_path([(-.33,-.05,.12),(0,-.2,.34),(.33,-.05,.12)],30),.028,brass,c)
    tube('mast',[(0,-.12,.34),(0,0,.82)],.03,brass,c); tube('mast2',[(0,-.1,-.30),(0,0,-.82)],.03,brass,c)
    # caps where the globe is held
    lathe('top',[(0,.2),(.05,.2),(.07,.14),(.13,.11),(.24,.02),(.27,-.06),(.255,-.08)],brass,c,(0,0,.83))
    sphere('knob',.065,stuff('gem','#FF4FA3',glow=1.2),c,(0,0,1.07))
    lathe('cup',[(.44,.10),(.47,.06),(.46,.0),(.36,-.12),(.2,-.2),(.11,-.24),(.11,-.34),(0,-.34)],brass,c,(0,0,-.80))
    # two hollow rings with today on them: five worlds, five quests
    hoops=[(1.17,(30,12,0),[(200,.10,'#FF4FA3',1),(318,.135,'#7B6CFF',0)]),(1.50,(24,-24,0),[(236,.115,'#48D6E8',1),(345,.085,'#FFB52E',0),(120,.12,'#9B7BFF',0)])]
    for rad,turn,ws in hoops:
        h=group('ring',c,turn=turn)
        pts=[(rad*math.cos(2*math.pi*i/128),rad*math.sin(2*math.pi*i/128),0) for i in range(128)]
        tube('band',pts,.052,brass,h,closed=True,flat=.55); tube('inlay',[(p[0]*1.0,p[1]*1.0,0) for p in pts],.036,enamel,h,closed=True,flat=1.0)
        for i in range(36):
            a=2*math.pi*i/36; blob('tick',(.008,.03 if i%3 else .045,.036),brass,h,(rad*math.cos(a),rad*math.sin(a),0),(0,0,math.degrees(a)+90),square=4,seg=12,rings=8)
        for a,r,col,lit in ws:
            p=(rad*math.cos(R(a)),rad*math.sin(R(a)),0)
            sphere('world',r,stuff('w'+col,col,'#FFFFFF' if lit else '#2A2470',rough=.35,coat=.4,scale=7,glow=1.1 if lit else 0,contrast=(.45,.8)),h,p); hoop('wr',r*1.25,r*1.25,.012,brass,h,p,(70,0,30))
    # the plumb: he always finds level
    d=group('plumb',c,(0,0,-1.14),(0,7,0))
    for i in range(3): hoop('link',.05,.035,.013,brass,d,(0,0,-.05-.075*i),(90,0,90*(i%2)))
    lathe('bob',[(0,.0),(.05,0),(.06,-.03),(.15,-.07),(.19,-.15),(.18,-.23),(.10,-.40),(.03,-.56),(0,-.60)],enamel,d,(0,0,-.27))
    lathe('bobband',[(.186,.02),(.205,.02),(.205,-.03),(.186,-.03)],brass,d,(0,0,-.43)); lathe('tip',[(.066,0),(.03,-.09),(0,-.13)],mat('tip','#FF4FA3',glow=2.5),d,(0,0,-.76))
    lamp((0,-.5,-.1),14,(1,.7,.35),.15,c)
