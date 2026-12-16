import numpy as np,torch,torch.nn as nn,torch.nn.functional as F,time,sys
from torchvision.models.segmentation import lraspp_mobilenet_v3_large
from torchvision.models import MobileNet_V3_Large_Weights
torch.set_num_threads(4);torch.manual_seed(0)
d=np.load('val.npz');t=np.load('tr.npz')
X=torch.from_numpy(np.concatenate([t['X'],d['X']])).permute(0,3,1,2);Y=torch.from_numpy(np.concatenate([t['Y'],d['Y']])).long()
n=len(X);te=slice(n-100,n);tr=slice(0,n-100)
m=lraspp_mobilenet_v3_large(weights=None,weights_backbone=MobileNet_V3_Large_Weights.IMAGENET1K_V1,num_classes=3)
mean=torch.tensor([.485,.456,.406]).view(1,3,1,1);std=torch.tensor([.229,.224,.225]).view(1,3,1,1)
def prep(x):return (x.float()/255-mean)/std
def fwd(x):
    o=m(prep(x))['out'];return o
EP=int(sys.argv[1]);opt=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=1e-4)
steps=EP*((n-100)//16);sch=torch.optim.lr_scheduler.OneCycleLR(opt,2e-3,total_steps=steps)
w=torch.tensor([1.,1.5,2.])
def miou():
    m.eval();I=np.zeros(3);U=np.zeros(3)
    with torch.no_grad():
        for i in range(n-100,n,20):
            p=fwd(X[i:i+20]);p=F.interpolate(p,size=Y.shape[1:],mode='bilinear').argmax(1);t=Y[i:i+20]
            for c in range(3):I[c]+=((p==c)&(t==c)).sum();U[c]+=((p==c)|(t==c)).sum()
    m.train();return I/U
t0=time.time()
for ep in range(EP):
    perm=torch.randperm(n-100)
    for i in range(0,len(perm)-15,16):
        idx=perm[i:i+16];x=X[idx];y=Y[idx]
        if np.random.rand()<.5:x=x.flip(3);y=y.flip(2)
        x=(x.float()*(0.8+0.4*torch.rand(len(x),1,1,1))).clamp(0,255)
        o=F.interpolate(m(prep(x))['out'],size=y.shape[1:],mode='bilinear')
        loss=F.cross_entropy(o,y,weight=w);opt.zero_grad();loss.backward();opt.step();sch.step()
    torch.save(m.state_dict(),'m2.pt')
    if True:print(ep,round(loss.item(),3),miou().round(3),int(time.time()-t0),flush=True)

