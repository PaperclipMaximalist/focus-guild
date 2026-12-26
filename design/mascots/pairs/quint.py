from kit import *
CAM=dict(target=(0,0,1.15),dist=15.5,up=5)
def build(o):
    mood=o.get('mood','calm'); U,T,Lw,lk_=dict(calm=(46,8,70,(0,-2)),happy=(64,8,38,(0,4)),focus=(14,-16,46,(0,-10)),worry=(46,24,70,(0,10)),asleep=(-22,0,42,(0,0))).get(mood,(50,4,70,(0,-2)))
    brass=stuff('brass','#D9A24A','#A8702C',rough=.22,rough2=.42,metal=1,scale=3,bump=.05,bscale=30)
    enamel=stuff('enamel','#3B2A8C','#251A66',rough=.3,coat=.6,scale=2.5)
    rub=stuff('rubber','#54409E','#3C2C80',rough=.5,scale=5)
    root=group('root',turn=(0,8,0)); b=group('quint',root,(0,0,1.45))
    def prof(t):  # crown to rim
        a=t*math.pi*.5; r=.98*math.sin(a)**.8; return (r*(1+.10*max(0,t-.75)/.25), .92*math.cos(a)**.9-.02 if t<1 else -.02)
    P=[prof(i/40) for i in range(41)]
    _g=kit_lathe('bellglass',P,glass(rimk=.7),b)
    kit_lathe('inner',[(r*.90,z*.88-.02) for r,z in P],stuff('inner','#2A1A70','#7A2FA8',rough=.8,scale=1.3,glow=.16),b,keep_back=True)
    for i in range(12):
        a=2*math.pi*(i+.5)/12
        tube('rib',[(r*1.005*math.cos(a),r*1.005*math.sin(a),z) for r,z in P[3:]],.016,brass,b)
    lathe('crown',[(0,.24),(.05,.24),(.07,.16),(.05,.12),(.10,.09),(.22,.03),(.28,-.03)],brass,b,(0,0,.88)); hoop('hang',.075,.075,.02,brass,b,(0,0,1.18),(90,0,0))
    # scalloped rim with lamps
    n=12; hoop('rim',1.09,1.09,.055,brass,b,(0,0,-.04),wave=lambda a:.045*math.cos(n*a))
    for i in range(n):
        a=2*math.pi*i/n; sphere('bulb',.045,mat('bulb','#FFC25C',glow=4),b,(1.1*math.cos(a),1.1*math.sin(a),-.05-.0))
    # eyes on a hollow collar
    hoop('collar',.60,.60,.07,enamel,b,(0,0,-.14),flat=.7); hoop('collar2',.44,.44,.05,brass,b,(0,0,-.27))
    for sx in (-1,1):
        g=group('e',b,(sx*.345,-.52,.27),(0,0,sx*10))
        lathe('bez',[(.27,0),(.31,.01),(.32,.07),(.29,.09),(.27,.07)],brass,g,(0,.05,0),(90,0,0)); eye(g,(0,0,0),.27,'#6FF0E0','#1E8FC8',look=(-sx*8+lk_[0]+float(o.get('lx',0)),lk_[1]+float(o.get('ly',0))),pupil=20,size=52,glow=.8)
        lid('lid',.275,enamel,g,U,sx*T,thick=.03); lid('lid2',.275,enamel,g,Lw,0,lower=True,thick=.03)
    # a heart that swings like a clapper
    tube('cl',[(0,0,.8),(0,.05,.1),(0,.05,-.2)],.02,brass,b); sphere('clap',.16,mat('heart','#FF5FA8',glow=3),b,(0,.05,-.36)); lamp((0,-.3,-.2),16,(1,.4,.7),.15,b)
    # arms: a tool for every job
    A=[(-.75,-.30,[(-.55,-.2,-.3),(-.95,-.35,-.62),(-.80,-.5,-1.02),(-1.12,-.5,-1.22)]),
       (-.3,-.5,[(-.3,-.35,-.3),(-.42,-.5,-.75),(-.22,-.45,-1.15),(-.42,-.5,-1.52)]),
       (.1,0,[(.08,-.2,-.35),(.18,-.3,-.8),(.02,-.3,-1.25),(.16,-.3,-1.72)]),
       (.5,0,[(.35,-.35,-.3),(.58,-.45,-.72),(.42,-.45,-1.1),(.70,-.5,-1.42)]),
       (.8,0,[(.58,-.15,-.3),(.98,-.3,-.5),(.98,-.45,-.9),(1.28,-.5,-1.0)])]
    for k,(x,y,p) in enumerate(A):
        c=smooth_path(p,36); tube('arm',c,lambda t:.075*(1-.55*t),rub,b)
        for i in range(2,len(c)-1,3):
            d=(c[i+1]-c[i-1]).normalized(); h=hoop('seg',.078*(1-.55*i/len(c)),.078*(1-.55*i/len(c)),.014,brass,b,c[i],seg=8); h.rotation_mode='QUATERNION'; h.rotation_quaternion=d.to_track_quat('Z','Y')
        e=c[-1]
        if k==0:   # quest slip
            s=blob('slip',(.17,.012,.22),stuff('paper','#F3E6C8','#E2CD9E',rough=.8,scale=5),b,e+Vector((-.02,-.03,-.2)),(0,14,0),square=5)
            for j in range(3): blob('ln',(.10-.03*(j==2),.006,.012),mat('ink','#5B3FB0'),s,(0,-.013,.02-.06*j),square=4)
            blob('seal',(.05,.015,.05),mat('wax','#C8245E',rough=.3),s,(0,-.015,.12))
        elif k==4: # stamp
            g=group('st',b,e,(0,-15,0)); lathe('h',[(0,.10),(.07,.08),(.08,.03),(.035,-.04),(.05,-.12),(.15,-.15),(.16,-.24),(0,-.24)],brass,g); lathe('hp',[(.15,-.235),(.15,-.27),(0,-.27)],mat('wax','#C8245E',rough=.3),g)
        elif k==2: # pocket watch
            g=group('w',b,e+Vector((0,0,-.14)),(80,0,8)); lathe('wc',soft_disc(.15,.07),brass,g); lathe('wf',soft_disc(.12,.08),mat('dial','#FFF3D6',glow=.5),g); blob('h1',(.01,.045,.01),mat('ink','#5B3FB0'),g,(0,.035,.045)); blob('h2',(.035,.01,.01),mat('ink','#5B3FB0'),g,(.03,0,.045))
        else: # grabber
            for j in range(3):
                a=2*math.pi*j/3+.4; tube('f',smooth_path([e,e+Vector((.07*math.cos(a),.07*math.sin(a),-.05)),e+Vector((.05*math.cos(a),.05*math.sin(a),-.14))],10),.018,brass,b)
def kit_lathe(name,P,m,parent,keep_back=False):
    import kit
    ob=kit._lathe(name,P,m,parent,seg=96)
    if keep_back:
        import bmesh
        bm=bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().y<-.1],context='FACES'); bm.to_mesh(ob.data); bm.free()
    return ob
