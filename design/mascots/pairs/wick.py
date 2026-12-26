from kit import *
import wick_wings
CAM=dict(target=(0,0,1.25),dist=17,up=6)
def wing(name,outline,root_,tint,parent,uvs,pic,edge,sx,spot=None):
    """A wing: a fan from its root to its outline, arched, with a thick dark hem."""
    n=len(outline); rings=22; V=[];F=[];UV=[]
    rx,rz=root_
    for side in (0,1):
        for i in range(rings+1):
            t=i/rings
            for j,(x,z) in enumerate(outline):
                px,pz=rx+(x-rx)*t,rz+(z-rz)*t
                y=.10*math.sin(t*math.pi*.9)*(-1)+.10*t*t+.03*math.sin(j/n*math.pi*2*7)*t*t*.5+(.02 if side else -.02)
                V.append((px*sx,y,pz)); UV.append((px*uvs[0]+uvs[1],pz*uvs[0]+uvs[2]))
    row=n; off=(rings+1)*n
    for i in range(rings):
        for j in range(n):
            a,b=i*row+j,i*row+(j+1)%n; F.append((a,b,b+row,a+row)); F.append((off+a,off+a+row,off+b+row,off+b))
    for j in range(n): a,b=rings*row+j,rings*row+(j+1)%n; F.append((a,b,off+b,off+a))
    ob=mesh(name,V,F,pic,parent); setuv_list(ob,UV)
    # hem and veins
    out=[V[rings*row+j] for j in range(n)]; out=[(p[0],0.10*1-.10*math.sin(math.pi*.9)+.0,p[2]) for p in out]
    tube('hem',[V[rings*row+j] for j in range(n)],.030,edge,parent,closed=True,seg=10)
    for f in (.12,.28,.45,.62,.8):
        j=int(f*n); tube('vein',[Vector(V[i*row+j])+Vector((0,-.004,0)) for i in range(0,rings+1)],lambda t:.017*(1-.6*t),edge,parent,seg=8)
    return ob
def setuv_list(ob,UV):
    uv=ob.data.uv_layers.new(name='uv')
    for l in ob.data.loops: uv.data[l.index].uv=UV[l.vertex_index]
def closed(pts,n=80):
    p=[Vector((a,b,0)) for a,b in pts]; m=len(p); out=[]
    for s in range(m):
        a,b,c,d=p[s-1],p[s],p[(s+1)%m],p[(s+2)%m]
        for i in range(n//m):
            t=i/(n//m); v=.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3); out.append((v.x,v.y))
    return out
def build(o):
    mood=o.get('mood','calm'); M=dict(calm=(2,0,74,0,0,(4,0)),happy=(13,0,84,0,8,(4,4)),drawn=(9,6,88,-4,0,(-20,6)),sleepy=(-22,0,4,8,-8,(4,-8)),brave=(16,-4,40,-16,0,(4,0)))[mood]
    rust=stuff('hem','#7A3420','#5A2418',rough=.8,scale=8); gold=stuff('brass','#D9A24A','#A8702C',rough=.25,rough2=.45,metal=1,scale=3)
    leather=stuff('leather','#7B4424','#56301C',rough=.5,rough2=.7,scale=9,bump=.25,bscale=60); fm=furmat()
    root=group('root',at=(0,0,0),turn=(0,5,-8)); wg=group('wings',root,(0,.30,1.22))
    for f,seed in (('map1.png',3),('map2.png',11)): wick_wings.draw(os.path.join(WORK,f),seed)
    up,lo=picture('map1',os.path.join(WORK,'map1.png'),light=os.path.join(WORK,'route1.png')),picture('map2',os.path.join(WORK,'map2.png'),light=os.path.join(WORK,'route2.png'))
    U=closed([(.10,.0),(.35,.50),(.85,.98),(1.38,1.12),(1.52,.92),(1.36,.55),(1.22,.10),(.95,-.16),(.5,-.14)],108)
    Lw=closed([(.10,-.05),(.55,-.12),(.98,-.22),(1.12,-.52),(.96,-.86),(.80,-1.08),(.66,-.90),(.38,-.72),(.16,-.42)],108)
    for sx in (-1,1):
        g=group('w',wg,turn=(0,-sx*M[0],-sx*16)); wing('up',U,(.08,0),None,g,(.52,.12,.40),up,rust,sx); g2=group('w2',wg,(0,.08,0),(0,-sx*M[0]*.5,-sx*10)); wing('lo',Lw,(.08,-.1),None,g2,(.62,.12,.85),lo,rust,sx)
        for (gx,x,z,r) in ((g,.98,.52,.17),(g2,.68,-.52,.13)):   # eye spots: a compass each
            q=group('spot',gx,(sx*x,-.075 if gx is g else -.06,z),(90,0,0)); lathe('s1',soft_disc(r,.03),rust,q); lathe('s2',soft_disc(r*.8,.045),stuff('cream','#F7E3B4','#E8C88A',rough=.8),q); 
            ob=mesh('rose',[(0,0,.03)]+[((r*.72 if i%2==0 else r*.2)*math.sin(math.pi*i/4),(r*.72 if i%2==0 else r*.2)*math.cos(math.pi*i/4),.026) for i in range(8)],[(0,(i+1)%8+1,i+1) for i in range(8)],mat('red','#C2342E',rough=.6),q); 
            for p in ob.data.polygons: p.use_smooth=False
    furlid=stuff('furlid','#EBC48C','#D9A566',rough=.95,scale=14,bump=.5)
    # body: a warm egg of fur
    cream,tan,brown=lin('#FFF0D2'),lin('#E9B777'),lin('#8E4E2C')
    bs=(.42,.38,.52); by=group('body',root,(0,0,.86)); sphere('b',1,stuff('under','#C98C52',rough=.9),by).scale=(.40,.36,.50)
    p,nn,v=on_blob(9000,bs,1,.12); band=(np.sin(v[:,2]*11)>0)[:,None]; col=np.where(band,tan,brown); col=np.where((v[:,1]<-.45)[:,None]&(np.abs(v[:,0])<.55)[:,None],cream,col); fur('f1',p,nn,.085,.011,fm,by,lean=(0,0,-.7),colours=col)
    hs=(.50,.44,.44); hd=group('head',root,(0,-.06,1.56),(2,M[1],0)); sphere('h',1,stuff('under','#C98C52',rough=.9),hd).scale=(.48,.42,.42)
    p,nn,v=on_blob(9000,hs,2); keep=np.ones(len(p),bool)
    for sx in (-1,1): keep&=np.linalg.norm(p-np.array([sx*.245,-.34,.02]),axis=1)>.21
    p,nn,v=p[keep],nn[keep],v[keep]; col=np.where((v[:,2]>.45)[:,None],tan,cream); fur('f2',p,nn,.07,.010,fm,hd,lean=(0,0,-.15),colours=col)
    # the ruff
    rng=np.random.default_rng(5); a=rng.uniform(0,2*math.pi,9000); zz=rng.uniform(-.12,.10,9000); rr=.37+rng.uniform(0,.05,9000)
    p=np.c_[rr*np.cos(a),rr*np.sin(a)*.92-.02,1.13+zz]; nn=np.c_[np.cos(a),np.sin(a),.12+zz*3]; fur('ruff',p,nn,.22,.015,fm,root,lean=(0,0,-.18),jitter=.22,colours=np.where((zz<-.05)[:,None],tan,cream))
    for sx in (-1,1):
        e=eye(hd,(sx*.245,-.285,.02),.225,'#6B2BD0','#FF9A3C',white='#1A0E2A',look=(-sx*13+(M[5][0] if mood=='drawn' else -2)+float(o.get('lx',0)),M[5][1]+float(o.get('ly',0))),pupil=26,size=74,glow=.55,dark='#120820',turn=(0,0,sx*20)); 
        lid('lid',.232,furlid,hd,M[2],sx*M[3],thick=.018).location=(sx*.245,-.285,.02)
        if mood in ('happy','sleepy'): lid('lid2',.232,furlid,hd,50 if mood=='happy' else 50,0,lower=True,thick=.018).location=(sx*.245,-.285,.02)
        # feather antennae
        c=smooth_path([(sx*.16,-.14,.36),(sx*.30,-.20,.66+M[4]*.004),(sx*(.56-M[0]*.004),-.24,.90+M[4]*.008+M[0]*.003),(sx*.86,-.26,.92+M[0]*.013+M[4]*.012)],40); tube('ant',c,lambda t:.022*(1-.7*t),rust,hd,seg=8)
        for i in range(5,len(c)-1):
            t=i/len(c); d=(c[i+1]-c[i-1]).normalized(); n_=Vector((-d.z,0,d.x)); L=.20*math.sin(math.pi*min(1,t*.95+.06))**.7
            for s in (-1,1): tube('br',smooth_path([c[i],c[i]+(n_*s+d*.35).normalized()*L*.6,c[i]+(n_*s+d*.9).normalized()*L],6),lambda q:.0115*(1-.6*q),rust,hd,seg=6)
        sphere('cheek',.06,mat('cheek','#F08A6A',rough=.8),hd,(sx*.36,-.30,-.14)).scale=(1,.4,.7)
        # little arms and boots
    tube('mouth',smooth_path([(-.10 if mood=='happy' else -.075,-.50,-.155 if mood=='happy' else -.17),(0,-.51,-.17 if mood in ('happy','sleepy') else -.215),(.10 if mood=='happy' else .075,-.50,-.155 if mood=='happy' else -.17)],10),.016,mat('mth','#4A1E1A'),hd,seg=8)
    for sx,h in ((-1,(-.52,-.52,.98)),(1,(.50,-.50,1.02))):
        a_=smooth_path([(sx*.34,-.12,1.05),(sx*.52,-.30,.88),h],16); tube('arm',a_,.062,stuff('armf','#8E4E2C','#6E3A20',rough=.9,scale=20,bump=.6),root); sphere('hand',.085,leather,root,h)
        lathe('boot',[(0,.16),(.10,.16),(.125,.13),(.11,.0),(.12,-.06),(0,-.07)],leather,root,(sx*.17,-.10,.34)); blob('toe',(.125,.19,.09),leather,root,(sx*.18,-.19,.28),square=2.4); lathe('cuff',[(.10,.02),(.135,.02),(.135,-.03),(.10,-.03)],gold,root,(sx*.17,-.10,.50))
    if mood=='happy': sphere('open',.085,mat('mth','#4A1E1A'),hd,(0,-.485,-.205)).scale=(1.15,.42,.85); sphere('tg',.05,mat('tg','#E8697A',rough=.5),hd,(0,-.512,-.235)).scale=(1.1,.4,.6)
    bd=group('badge',root,(0,-.60,1.10),(78,0,0)); lathe('bg',soft_disc(.095,.04),gold,bd); mesh('bs',[(0,0,.034)]+[((.07 if i%2==0 else .026)*math.sin(math.pi*i/4),(.07 if i%2==0 else .026)*math.cos(math.pi*i/4),.028) for i in range(8)],[(0,(i+1)%8+1,i+1) for i in range(8)],mat('amethyst','#8A4DFF',rough=.15,coat=1,glow=.9),bd)
    # satchel with quests in it, on a strap
    tube('strap',smooth_path([(-.36,-.20,1.12),(-.10,-.46,.98),(.20,-.45,.76),(.40,-.25,.62)],24),.034,leather,root,flat=.5)
    sg=group('bag',root,(.44,-.26,.55),(0,-6,28)); blob('bag',(.20,.10,.16),leather,sg,square=4); blob('flap',(.205,.112,.09),stuff('flap','#5E3219','#4A2714',rough=.5,scale=9,bump=.2),sg,(0,-.004,.08),square=4); blob('buckle',(.035,.02,.04),gold,sg,(0,-.115,.0),square=5)
    for i,(x,t_) in enumerate(((-.08,-8),(.02,5),(.10,14))): lathe('roll',[(0,.12),(.034,.12),(.034,-.12),(0,-.12)],stuff('paper','#F3E6C8','#E2CD9E',rough=.8,scale=5),sg,(x,.0,.22),(0,t_,0))
    # and the lantern it cannot leave alone
    lg=group('lan',root,(-.56,-.60,.74),(0,4,0)); hoop('bail',.075,.075,.012,gold,lg,(0,0,.20),(90,0,0)); lathe('lt',[(0,.17),(.03,.16),(.10,.10),(.12,.07),(.0,.07)],gold,lg); lathe('lb',[(0,-.14),(.12,-.14),(.13,-.17),(.0,-.18)],gold,lg)
    for i in range(4): tube('p',[(.10*math.cos(i*math.pi/2+.78),.10*math.sin(i*math.pi/2+.78),.08),(.10*math.cos(i*math.pi/2+.78),.10*math.sin(i*math.pi/2+.78),-.15)],.011,gold,lg,seg=8)
    blob('fl',(.055,.055,.085),mat('flame','#FFB648',glow=5),lg,(0,0,-.04),taper=.5); lamp((0,-.02,-.02),26,(1,.62,.25),.06,lg)
