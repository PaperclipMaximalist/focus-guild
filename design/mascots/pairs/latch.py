from kit import *
CAM=dict(target=(0,0,1.02),dist=14.5,up=9)
def plank(name,sz,m,parent,at,turn=(0,0,0)): return blob(name,sz,m,parent,at,turn,square=7,square_z=7,seg=48,rings=24)
def build(o):
    wood=stuff('wood','#8A4A24','#5E2E16',rough=.55,rough2=.75,scale=3,bump=.35,bscale=9,stretch=(.6,4,6)); wood2=stuff('wood2','#A05A2C','#74401F',rough=.55,rough2=.75,scale=3,bump=.35,bscale=9,stretch=(.6,4,6))
    iron=stuff('brass','#E0AA4E','#A8702C',rough=.24,rough2=.45,metal=1,scale=3,bump=.06,bscale=30); dark=mat('maw','#1A0B1E',rough=.9,coat=0); velvet=stuff('velvet','#C22B58','#8E1A45',rough=.75,scale=6,sheen=.6)
    root=group('root',turn=(0,0,-22)); W,D,H=.92,.60,.46
    # box of planks
    bx=group('box',root,(0,0,.72))
    for i in range(3): 
        z=-H+.155+i*.305
        for y in (-D,D): plank('pl',(W,.055,.148),wood if i%2 else wood2,bx,(0,y,z))
        for x in (-W,W): plank('pe',(.055,D,.148),wood2 if i%2 else wood,bx,(x*.985,0,z))
    plank('floor',(W,D,.05),wood,bx,(0,0,-H+.02)); 
    blob('inside',(W*.93,D*.93,.05),dark,bx,(0,0,H-.16),square=6)
    for x in (-W,W):
        for y in (-D,D): blob('corner',(.085,.085,H+.03),iron,bx,(x*.98,y,0),square=5)
    for z in (H,-H): 
        for y in (-D-.02,D+.02): blob('band',(W+.04,.05,.05),iron,bx,(0,y,z),square=5)
        for x in (-W-.0,W+.0): blob('band',(.05,D+.04,.05),iron,bx,(x,0,z),square=5)
    for x in (-.62,-.31,.31,.62):
        for z in (H,-H): sphere('rv',.028,iron,bx,(x,-D-.065,z),seg=16,rings=10)
    # lid: half a barrel, thrown back; it is his brow
    op=float(o.get('open',{'peek':17,'fed':46,'grumpy':27}.get(o.get('mood'),34))); mood=o.get('mood','calm'); ez=min(.30,.30*op/34); lk_=dict(peek=(-14,-2),fed=(8,8),grumpy=(4,-4)).get(mood,(8,2)); lo=dict(peek=(70,0),fed=(60,0),grumpy=(18,-16)).get(mood,(48,10)); ld=group('lid',bx,(0,D,H+.05),(-op,0,0)); n=7
    for i in range(n):
        a=math.pi*(i+.5)/n; c=(0,-D+D*math.cos(a)*1.0,.44*math.sin(a)); ang=math.degrees(math.atan2(.44*math.cos(a),-D*math.sin(a)))
        plank('st',(W,.055,.142),wood if i%2 else wood2,ld,c,(90+ang if False else math.degrees(math.atan2(math.cos(a)*.44*0+0,1))+ (90-math.degrees(math.atan2(math.sin(a)/.44,math.cos(a)/D)))*-1+90-90,0,0))
    def arch(x,r,m,k=1.06): 
        pts=[(x,-D+D*k*math.cos(math.pi*i/40),.46*k*math.sin(math.pi*i/40)) for i in range(41)]; return tube('arch',pts,r,m,ld,seg=14)
    for x in (-W,W): 
        arch(x*.99,.07,iron)
        V=[(x*.97,-D,0)]+[(x*.97,-D+D*math.cos(math.pi*i/40),.46*math.sin(math.pi*i/40)) for i in range(41)]; mesh('end',V,[(0,i+1,i+2) for i in range(40)],wood,ld)
    mesh('backing',[(x*W*.95,y,H-.1+z) for y,z in ((D-.03,0),) for x in (-1,1)]+[(W*.95,D-.03,H+.35),(-W*.95,D-.03,H+.35)],[(0,1,2,3)],dark,bx); [mesh('hinge',[(x*W*.96,D-.02,H-.05),(x*W*.96,D-.02,H+.35),(x*W*.96,D-.42,H+.02)],[(0,1,2)],dark,bx) for x in (-1,1)]
    for x in (-.45,.45): arch(x,.05,iron)
    blob('lf',(W+.04,.055,.06),iron,ld,(0,-2*D-.0,0),square=5); blob('lb',(W+.02,.05,.05),iron,ld,(0,0,0),square=5)
    V=[]; mesh('under',[(-W*.94,-2*D+.03,.02),(W*.94,-2*D+.03,.02),(W*.94,-.03,.02),(-W*.94,-.03,.02)],[(0,1,2,3)],dark,ld)
    ivory=stuff('ivory','#FFF1D0','#E8CE98',rough=.35,coat=.4,scale=5)
    # blunt little teeth, one gold, one missing
    for i,x in enumerate((-.74,-.52,-.18,.18,.40,.62,.80)): blob('t',(.075,.05,.10 if i%2 else .125),iron if i==4 else ivory,ld,(x,-2*D+.03,-.07),taper=-.0,drop=(1.25,.7),square=2.6)
    for i,x in enumerate((-.64,-.38,.36,.66)): blob('t',(.075,.05,.09),ivory,bx,(x,-D+.03,H+.08),taper=.35,square=2.6)
    # eyes up in the dark
    for sx,r in ((-1,.225),(1,.20)): 
        g=eye(bx,(sx*.31,-.18,H+ez),r,'#8CE04A','#1F9A5A',look=(sx*-5+lk_[0]+float(o.get('lx',0)),lk_[1]+float(o.get('ly',0))),pupil=20,size=54,glow=.8); lid('lid',r*1.03,stuff('lidskin','#5B2A6E','#43204F',rough=.6,scale=6),g,lo[0],sx*lo[1],thick=.02)
    if mood=='fed':
        for sx,r in ((-1,.225),(1,.20)): lid('ll',r*1.03,shapes._mats['lidskin'],group('e2',bx,(sx*.31,-.18,H+ez)),24,0,lower=True,thick=.02)
    # the tongue is a quest scroll
    pts=[(.02,.1,H+.02),(.02,-.35,H+.10),(.04,-.68,H+.10),(.07,-.86,H-.18),(.08,-.90,H-.55),(.12,-1.00,H-.98),(.18,-1.25,H-1.12)]
    if mood=='peek': pts=[(.02,.1,H-.02),(.02,-.35,H+.05),(.04,-.62,H+.06),(.05,-.76,H-.02),(.05,-.80,H-.16),(.05,-.80,H-.30),(.05,-.80,H-.42)]
    t=cloth('tongue',pts,lambda t:.30-.02*t,stuff('paper','#F6E9CB','#E6D0A0',rough=.8,scale=4,bump=.1),bx,thick=.016,curl=.03,n=60)
    c=smooth_path(pts,60)
    for j,(k,w) in enumerate(((.47,.17),(.55,.2),(.63,.14),(.71,.18))):
        i=int(k*len(c)); p=c[i]; nr=(c[i+1]-c[i-1]).normalized().cross(Vector((1,0,0))); nr=nr if nr.y<0 else -nr; tube('ln',[p+nr*.03+Vector((-.10,0,0)),p+nr*.03+Vector((-.10+w*1.5,0,0))],.013,mat('ink','#6A3F2A',rough=.8),bx,seg=8); sphere('ck',.024,mat('okk' if j<2 else 'nok','#2FA35C' if j<2 else '#C9AE7C'),bx,p+nr*.028+Vector((-.19,0,0)),seg=16,rings=10)
    lathe('wax',soft_disc(.10,.05),velvet,bx,tuple(c[int(.84*len(c))]+Vector((0,-.03,.04))),(62,0,0))
    # lock for a nose
    lk=group('lock',bx,(0,-D-.10,H-.32),(0,0,0)); lk.location.x=-.44; blob('lk',(.13,.05,.15),iron,lk,square=4); sphere('kh',.035,dark,lk,(0,-.05,.02)); blob('kh2',(.016,.02,.05),dark,lk,(0,-.05,-.04),square=4)
    # what he guards
    rng=random.Random(2)
    for i in range(34):
        x,y=rng.uniform(-.8,.8),rng.uniform(-.45,.35); lathe('coin',soft_disc(.09,.028),stuff('gold','#FFC94A','#E89A22',rough=.2,metal=1,scale=4),bx,(x,y,H-.09+rng.uniform(0,.09)),(rng.uniform(-35,35),rng.uniform(-35,35),0),seg=28)
    for x,y,cx in ((-.66,-.30,'#FF4FA3'),(.66,-.22,'#48D6E8'),(.60,.15,'#9B7BFF')):
        g=mesh('gem',[(0,0,.16)]+[(.10*math.cos(i*math.pi/3),.10*math.sin(i*math.pi/3),.03) for i in range(6)]+[(0,0,-.12)],[(0,i+1,(i+1)%6+1) for i in range(6)]+[(7,(i+1)%6+1,i+1) for i in range(6)],mat('gem'+cx,cx,rough=.08,coat=1,glow=.6),bx); g.location=(x,y,H+.08); g.rotation_euler=(.3,.4,x)
        for p in g.data.polygons: p.use_smooth=False
    # stubby feet
    for x,y in ((-.66,-.42),(.66,-.42),(-.6,.4),(.6,.4)):
        blob('leg',(.15,.15,.16),stuff('hide','#6A3580','#4C265E',rough=.6,scale=7,bump=.2),root,(x,y,.18)); blob('foot',(.19,.24,.10),shapes._mats['hide'],root,(x,y-.08,.09))
        for k in (-1,0,1): blob('claw',(.042,.07,.045),ivory,root,(x+k*.11,y-.30,.07))
    # patched up from the road
    p=blob('patch',(.13,.02,.12),stuff('cloth','#2F7A6A','#235C50',rough=.9,scale=20),bx,(.52,-D-.055,-.10),(0,12,0),square=5)
    for k in range(4): a=math.pi/4+k*math.pi/2; tube('st',[(.10*math.cos(a),-.02,.10*math.sin(a)),(.17*math.cos(a),-.015,.16*math.sin(a))],.011,ivory,p,seg=6)
    lamp((0,-.1,H+.35),9,(1,.75,.35),.15,bx)
