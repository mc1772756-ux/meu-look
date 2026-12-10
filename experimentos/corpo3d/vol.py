import sys; sys.path.insert(0,'/tmp/c3d/exp')
import numpy as np, corpo_sint as cs
from fotos import corte
def area(p): x,z=p[:,0],p[:,1]; return 0.5*abs(np.dot(x,np.roll(z,1))-np.dot(z,np.roll(x,1)))
for nome,k,bu,gl,be in [('magra',.88,1.2,1.0,0),('media',1.0,2.2,2.0,.8),('curvas',1.05,3.2,3.2,.5),('plus',1.3,3.0,2.5,3.0)]:
    tr=cs.corpo(k,bu,gl,be); v=0
    for row in range(cs.A):
        t=1-(row+.5)/cs.A; parts,_=cs.secoes(t,tr,k)
        v+=sum(area(q) for q in parts)
    print(nome,'real',round(v*(165/cs.A)**3/1000,1))
