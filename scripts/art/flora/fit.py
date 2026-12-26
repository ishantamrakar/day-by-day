import sys
import numpy as np
from PIL import Image
S=sys.argv[1]
C=['3a86ff','9b5de5','fb5607','f9c74f','40916c','1d3a8f','f72585','ffe08a']
X=[]
for sp in ['dawnpane','heirloom','evenleaf','hearthorb','spirereed']:
    n=np.array(Image.open(S+f'fit-{sp}-n.png').convert('RGBA')).astype(float)
    for c in C:
        d=np.array(Image.open(S+f'fit-{sp}-{c}.png').convert('RGBA')).astype(float); m=n[...,3]>200
        t=np.clip((np.array([int(c[i:i+2],16) for i in (0,2,4)])/255)**2.2,.02,.955)
        X.append((c,n[m][:,1],d[m][:,:3],t))
bins=np.arange(24,257,16); A=[];B=[];ctr=[]
for lo,hi in zip(bins[:-1],bins[1:]):
    xs=[];ys=[]
    for c,g,d,t in X:
        k=(g>=lo)&(g<hi)
        if k.sum()<5: continue
        for j in range(3): xs.append(np.log(t[j])); ys.append(2.2*np.log(np.maximum(d[k][:,j].mean(),2)/255))
    if len(xs)<12: A.append(np.nan);B.append(np.nan);ctr.append((lo+hi)/2);continue
    a,b=np.polyfit(xs,ys,1); A.append(a);B.append(b);ctr.append((lo+hi)/2); print(int((lo+hi)/2),'A %.2f B %.2f'%(a,b))
A=np.array(A);B=np.array(B);ctr=np.array(ctr);ok=~np.isnan(A)
e={}
for c,g,d,t in X:
    a=np.interp(g,ctr[ok],A[ok]);b=np.interp(g,ctr[ok],B[ok]); p=255*np.minimum(1,(np.exp(b)[:,None]*t[None]**a[:,None]))**(1/2.2)
    e.setdefault(c,[]).append(np.abs(p-d).mean())
print({c:round(np.mean(v),1) for c,v in e.items()}, 'mean',np.mean([np.mean(v) for v in e.values()]))
