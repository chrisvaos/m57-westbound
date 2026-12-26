# Turns a straightened photo scan into a clean closed shell plus a photo texture.
# The shell is measured along rays from a capsule inside the car: along the middle they fan out around a line, at each end they fan out from a point.
# Where the scan has holes or guesses (windows, roof, wheels) the surface is filled smoothly from what is known around it.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from photo_scan import *
from scipy import ndimage as nd, sparse as sp; from scipy.sparse.linalg import spsolve; from scipy.spatial import cKDTree
k=sys.argv[1]; here=os.path.dirname(os.path.abspath(__file__)); D=json.load(open(here+'/photo_cars.json'))[k]; L=D['L']; out=here+'/models/photo/'; os.makedirs(out,exist_ok=True)
A=np.load(sys.argv[2]) if len(sys.argv)>2 else frame(points(*load(here+'/models/scan/'+D['f']+'.glb'),2600000),L); X=A[:,:3].astype(float); C=A[:,6:].astype(float); NN=A[:,3:6]
UA,UB,YC,RO=D['foh']+.05,L-(L-D['foh']-D['wb'])-.05,.42*D['H']+.02,.85; S0,S1=UA-RO*np.pi/2,UB+RO*np.pi/2
def to(X):
    x,y,u=X[...,0],X[...,1]-YC,X[...,2]; h=np.hypot(x,y); t=np.arctan2(x,y); a,b=UA-u,u-UB; s=np.where(a>0,UA-RO*np.arctan2(a,h),np.where(b>0,UB+RO*np.arctan2(b,h),u)); r=np.where(a>0,np.hypot(a,h),np.where(b>0,np.hypot(b,h),h)); return s,t,r
def back(s,t,r):
    f=np.clip((UA-s)/RO,0,np.pi/2); g=np.clip((s-UB)/RO,0,np.pi/2); q=f+g; h=r*np.cos(q); return np.stack([h*np.sin(t),YC+h*np.cos(t),np.clip(s,UA,UB)-r*np.sin(f)+r*np.sin(g)],-1)
def inside(P,a,b):
    P=np.array(P); q=np.zeros(np.shape(a),bool); j=len(P)-1
    for i in range(len(P)): q^=((P[i,1]>b)!=(P[j,1]>b))&(a<(P[j,0]-P[i,0])*(b-P[i,1])/(P[j,1]-P[i,1]+1e-12)+P[i,0]); j=i
    return q
def grow(P,d): P=np.array(P,float); c=P.mean(0); v=P-c; return (c+v*(1+d/np.linalg.norm(v,axis=1)[:,None])).tolist()
def face(P,x,y): return inside(P,np.abs(x),y)
def trap(T,x,y,d=0): (a,b),(c,e)=T; return (y>b-d)&(y<e+d)&(np.abs(x)<np.interp(y,[b,e],[a,c])+d)
H=.026; ns=int(np.ceil((S1-S0)/H)); nt=int(np.ceil(np.pi/(H/.62))); TM=np.pi; hs=(S1-S0)/ns; ht=TM/nt
s,t,r=to(X); x,y,u=X.T
wheel=np.zeros(len(X),bool)
for ax in(D['foh'],D['foh']+D['wb']): wheel|=(np.hypot(u-ax,y-D['cy'])<D['Ra']+.015)
ok=(y>.17)&(np.abs(x)<D['W']/2+.035)&~wheel&(y<np.interp(u,*np.array([[0,1.3]]+D['roof']+[[L,1.75]]).T)+.02 if True else 0)
ok&=~((np.abs(x)>np.where(y>D['ws'][0][1]-.03,D['W']/2-.12,D['W']/2+.012))&(u>D['wu'][0]+.1)&(u<D['wu'][0]+.8)&(y>D['ws'][0][1]-.09)) # mirrors
for a0,a1,b0,b1,sd in D.get('cut',[]): ok&=~((u>a0)&(u<a1)&(y>b0)&(y<b1)&(x*sd>.3))
# a line along the middle of the car: windows, roof and everything seen through them is thrown away and filled in
def unsure(P,d):
    x,y,u=P[...,0],P[...,1],P[...,2]; g=np.zeros(x.shape,bool)
    for G in D['glass']: g|=inside(grow(G,d),u,y)&(np.abs(x)>.38)
    b,w=D['ws'][0][1],D['ws'][1][0]; g|=(u>D['wu'][0]+.28)&(u<D['roof'][0][0]+.1)&(np.abs(x)<w*.97)&(y>b-.45)
    if 'rv' in D: g|=(u>D['roof'][-1][0]-.1)&(u<D['rv']-.22)&(np.abs(x)<D['rg'][1][0]*.95)&(y>D['rg'][0][1]-.4)
    g|=(u>D['wu'][0])&(u<D['wu'][1])&trap(D['ws'],x,y,d)&(np.abs(x)<.75); g|=(u>D['ru'])&(u<D.get('rv',9))&trap(D['rg'],x,y,d)
    g|=(np.abs(x)<np.interp(u,[D['roof'][0][0]-.25,D['roof'][0][0]+.15,D['roof'][-1][0]-.1,D['roof'][-1][0]],[D['ws'][1][0]*.96,D['xr'],D['xr'],D['xr']*.9]))&(u>D['roof'][0][0]-.12)&(u<D['roof'][-1][0]-.015)&(y>D['ws'][1][1]-.35); return g
i=((s-S0)/hs).astype(int); j=np.abs(t)/ht; j=j.astype(int); good=ok&(i>=0)&(i<ns)&(j<nt)
def field(sel):
    q=sel&good; o=np.lexsort((r[q],j[q],i[q])); a,b,c=i[q][o],j[q][o],r[q][o]; key=a*nt+b; e=np.r_[np.nonzero(np.diff(key))[0],len(key)-1]; st=np.r_[0,e[:-1]+1]; F=np.full(ns*nt,np.nan); n=e-st+1; F[key[e]]=c[st+(n*.90).astype(int).clip(0,n-1)]; F[key[e][n<3]]=np.nan; return F.reshape(ns,nt)
Fa,Fb=field(x>0),field(x<0); d=np.abs(Fa-Fb); F=np.where(np.isnan(Fa),Fb,np.where(np.isnan(Fb),Fa,np.where(d<.03,(Fa+Fb)/2,np.fmax(Fa,Fb))))
gs=S0+(np.arange(ns)+.5)*hs; gt=(np.arange(nt)+.5)*ht; GS,GT=np.meshgrid(gs,gt,indexing='ij')
def fill(F,W,extra=None):
    # smoothest surface through the trusted cells (thin-plate), trusted cells pulled hard
    n=ns*nt; I=np.arange(n).reshape(ns,nt); rows=[]
    def lap(ax):
        m=[ns,nt][ax]; e=np.ones(m); T=sp.diags([e[:-1],-2*e,e[:-1]],[-1,0,1]).tolil(); T[0,0]=-1; T[-1,-1]=-1; return T.tocsr()
    LA=sp.kron(lap(0),sp.eye(nt))/hs**2*.0007+sp.kron(sp.eye(ns),lap(1))/(ht*.75)**2*.0007; w=np.where(np.isnan(F),0,W); b=np.where(np.isnan(F),0,F)*w; M=LA.T@LA+sp.diags(w.ravel()); b=b.ravel()
    if extra is not None: M=M+sp.diags(extra[1].ravel()); b=b+(extra[0]*extra[1]).ravel()
    return spsolve((M+sp.eye(n)*1e-9).tocsc(),b).reshape(ns,nt)
G=fill(np.where(np.isnan(F),np.nan,nd.grey_closing(np.nan_to_num(F,nan=0),(25,21))),np.ones_like(F)*.3)
ry=np.interp(gs,*np.array(D['roof']).T)
for it in range(6):
    P=back(GS,GT,G); un=unsure(P,.012); Q=np.where(un,np.nan,F)
    # throw out what sits far inside its surroundings
    med=nd.median_filter(G,9); Q=np.where(Q<med-.07,np.nan,Q); yr=np.interp(P[...,2],*np.array(D['roof']).T); on=(P[...,2]>D['roof'][0][0])&(P[...,2]<D['roof'][-1][0])&(np.abs(P[...,0])<.5)&(P[...,1]>1.1)
    tgt=(yr-YC-.035*(P[...,0]/.55)**2)/np.maximum(np.cos(GT),.3); G=fill(Q,np.ones_like(F),(np.where(on,tgt,0),np.where(on,.25,0)))
G0=nd.gaussian_filter(G,3.6,mode='nearest'); G=nd.gaussian_filter(G,.95,mode='nearest'); G=np.concatenate([G[:,:1],G],1); G0=np.concatenate([G0[:,:1],G0],1); T_=np.r_[0,gt]; SS,TT=np.meshgrid(gs,T_,indexing='ij'); V=back(SS,TT,G)
print(k,'grid',V.shape,'box',np.abs(V[...,0]).max().round(3)*2,V[...,1].max().round(3),V[...,2].min().round(3),V[...,2].max().round(3))
# ---------- texture: across = along the car, down = round it from one sill over the roof to the other ----------
TW,TH=1024,1024; ps=S0+(np.arange(TW)+.5)/TW*(S1-S0); pt=-TM+(np.arange(TH)+.5)/TH*2*TM; PS,PT=np.meshgrid(ps,pt); g2=np.concatenate([G[:,:0:-1],G],1); t2=np.r_[-T_[:0:-1],T_]; R2=nd.map_coordinates(g2,[np.interp(PS,gs,np.arange(ns)),np.interp(PT,t2,np.arange(len(t2)))],order=1,mode='nearest'); S=back(PS,PT,R2)
nrm=np.cross(np.gradient(S,axis=1),np.gradient(S,axis=0)); nrm/=np.linalg.norm(nrm,axis=-1)[...,None]+1e-9; nrm*=np.sign((nrm*(S-np.array([0,YC,L/2]))).sum(-1))[...,None]
m=(np.abs(r)<9)&(y>.1)&~((np.abs(x)>D['W']/2+.03))&~((np.abs(x)>np.where(y>D['ws'][0][1]-.03,D['W']/2-.10,D['W']/2+.012))&(u>D['wu'][0]+.1)&(u<D['wu'][0]+.8)&(y>D['ws'][0][1]-.07)); Y=X[m]; c=C[m]; tr=cKDTree(Y); un2=unsure(S,.004)
def take(Sx): dd,ii=tr.query(Sx.reshape(-1,3),k=4,workers=2); w=1/(dd+.002)**2; w/=w.sum(1)[:,None]; return (c[ii]**2.2*w[...,None]).sum(1).reshape(S.shape)**(1/2.2),dd[:,0].reshape(S.shape[:2])
I1,d1=take(S); I2,d2=take(S*[-1,1,1]); use=D['use']; mid=(np.abs(nrm[...,0])>.72)&(np.abs(S[...,0])>.45)
bad1=d1>.028; bad2=d2>.028; sw=(bad1&~bad2)|(mid&(np.sign(S[...,0])!=use)&~bad2); wsw=nd.gaussian_filter(sw.astype(float),2)[...,None]; I=I1*(1-wsw)+I2*wsw; hole=(bad1&bad2)|un2
sx,sy,su=S[...,0],S[...,1],S[...,2]; ax_=0
for a0,a1,b0,b1,sd in D.get('cut',[]): hole|=(su>a0)&(su<a1)&(sy>b0)&(sy<b1)&(sx*sd>.3)
gl=np.zeros(sx.shape,bool)
for Gp in D['glass']: gl|=inside(Gp,su,sy)&(np.abs(sx)>.38)
pil=np.zeros_like(gl)
for a,b,w in D['pil']: lo,hi=D['ws'][0][1],D['ws'][1][1]; pil|=(np.abs(su-(a+(b-a)*(sy-lo)/(hi-lo)))<w/2)&gl
gl|=(su>D['wu'][0])&(su<D['wu'][1])&trap(D['ws'],sx,sy)&(np.abs(sx)<.75); gl|=(su>D['ru'])&(su<D.get('rv',9))&trap(D['rg'],sx,sy)
near=nd.binary_dilation(gl,iterations=4)&~gl
front,rear=su<L/2,su>L/2
lamp=(front&((inside(D['hs'],su,sy)&(np.abs(sx)>.45))|face(D['hf'],sx,sy))&(su<.75))|(rear&((inside(D['ts'],su,sy)&(np.abs(sx)>.5))|face(D['tf'],sx,sy))&(su>L-.75))
gr=np.zeros_like(gl)
for Gp in D['gr']: gr|=front&(su<.55)&face(Gp,sx,sy)
wide=k=='camry'; lin=np.clip(I,0,1)**2.2; lum=lin@[.25,.6,.15]; mx,mn=lin.max(-1),lin.min(-1); sat=(mx-mn)/(mx+1e-4); body=~(gl|lamp|gr|hole)&(sy>D.get('low',.45))
hue=lin/(lum[...,None]+1e-4); ref=np.median(hue[body&(sy>.7)&(lum>np.percentile(lum[body],35))],0); far=np.abs(hue-ref).max(-1)>(9 if wide else .34)
if k=='outback98': far&=~((lin[...,2]>lin[...,0]*1.08)&(sy>.55)&(lum>.05))
big=body&~far&(lum>(.004 if wide else .10)); 
def blur(a,s): return nd.gaussian_filter(a,s)
base=blur(lum*big,28)/np.maximum(blur(big.astype(float),28),1e-3); base=np.where(blur(big.astype(float),28)>.02,base,np.median(lum[big]))
sh=lum/np.maximum(base,1e-3); lowtrim=sy<D.get('trim',.30)
tl=lamp&rear&(sat<.42)&(np.abs(hue-ref).max(-1)<.3)&(sh>.55)&(k not in('forester00','forester')); lamp&=~tl; pw=(body|tl)&~far&(sh>(.0 if wide else .42))&~lowtrim; pw|=hole&~gl&~near&(sy>max(.55,D.get('low',.45)))&(np.abs(nrm[...,0])>.5); pw|=(un2&~gl)&(sy>1.0)&~near; pw=nd.binary_opening(pw,iterations=1); pw=nd.binary_closing(pw,iterations=2)&~(gl|lamp|gr)
# small dirt and noise off the paint; seams and badges stay
shade=np.clip(sh,.12,1.35); shade=np.where(hole|(sh<.42)&wide,np.where(hole,1,np.clip(.72+sh*.6,0,1)),shade); fl=blur(shade,1.2); dv=np.abs(fl-1); q=np.clip((dv-.06)/.34,0,1); q=q*q*(3-2*q); shade=1+(fl-1)*(.22*(1-q))+(shade-1)*q; p=blur(pw.astype(float),.7)
col=lin/np.maximum(np.where(body,1,1),1)[...,None]; ex=np.percentile(lum[big],60); gain=(.55/ex if not wide else 2.2); gain=np.clip(gain,.6,2.4); col=np.clip(col*gain,0,1); col=np.where((wide&~lamp)[...,None] if wide else False,(lum*gain)[...,None]*.6,col); col=np.where((hole&~gl)[...,None],.02,col); col=np.where(near[...,None],np.minimum(col,.02),col)
gcol=np.array([.010,.013,.015]); col=np.where(gl[...,None],gcol,col); col=np.where(pil[...,None],.006,col)
rgb=col*(1-p[...,None])+(np.clip(shade*.5,0,1)**1)[...,None]*p[...,None]; img=np.clip(rgb,0,1)**(1/2.2)
Image.fromarray((img*255+.5).astype('uint8')[::-1]).save(out+k+'.jpg',quality=86,subsampling=0)
gloss=gl&~pil; Image.fromarray((np.stack([p,blur(gloss.astype(float),.6),blur(lamp.astype(float),.8)],-1)*255).astype('uint8')[::-1]//8*8).save(out+k+'_m.png',optimize=True)
json.dump(dict(V=np.round(V,4).reshape(-1,3).tolist(),S=np.round(back(SS,TT,G0),4).reshape(-1,3).tolist(),ns=ns,nt=nt+1,map=[UA,UB,YC,RO,S0,S1,TM]),open(out+k+'.json','w')); Image.fromarray((img*255).astype('uint8')).resize((900,900)).save(sys.argv[3]) if len(sys.argv)>3 else 0
print(k,'paint %.2f glass %.2f holes %.2f'%(p.mean(),gl.mean(),hole.mean()),[os.path.getsize(out+k+e)//1024 for e in('.jpg','_m.png','.json')])
