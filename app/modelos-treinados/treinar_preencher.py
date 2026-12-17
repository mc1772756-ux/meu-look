import numpy as np,torch,torch.nn as nn,torch.nn.functional as F,time,sys
torch.set_num_threads(4);torch.manual_seed(0);np.random.seed(0)
t=np.load('tr.npz');X=torch.from_numpy(t['X'][:6000]).permute(0,3,1,2).contiguous()  # uint8 N,3,224,160
Xv=torch.from_numpy(np.load('val.npz')['X'][-100:]).permute(0,3,1,2).contiguous()
H,W=224,160
def mask(n):
    m=torch.zeros(n,1,H,W)
    for i in range(n):
        k=np.random.randint(1,4)
        for _ in range(k):
            r=np.random.rand()
            if r<.4: # barra: faixa horizontal
                y0=np.random.randint(int(.5*H),int(.8*H));h=np.random.randint(10,40);x0=np.random.randint(int(.15*W),int(.3*W));x1=np.random.randint(int(.65*W),int(.85*W))
            elif r<.8: # lateral/manga: faixa vertical
                w=np.random.randint(8,24);x0=np.random.choice([np.random.randint(0,int(.3*W)),np.random.randint(int(.6*W),W-w)]);x1=x0+w;y0=np.random.randint(int(.2*H),int(.5*H));h=np.random.randint(40,100)
            else: # ombro
                y0=np.random.randint(int(.15*H),int(.3*H));h=np.random.randint(10,25);x0=np.random.choice([np.random.randint(int(.1*W),int(.35*W)),np.random.randint(int(.6*W),int(.85*W))]);x1=x0+np.random.randint(15,40)
            m[i,:,y0:y0+h,x0:min(W,x1)]=1
    return m
def blk(i,o):return nn.Sequential(nn.Conv2d(i,o,3,padding=1),nn.BatchNorm2d(o),nn.ReLU(True),nn.Conv2d(o,o,3,padding=1),nn.BatchNorm2d(o),nn.ReLU(True))
class U(nn.Module):
    def __init__(s,c=24):
        super().__init__();s.a=blk(4,c);s.b=blk(c,2*c);s.c=blk(2*c,4*c);s.d=blk(4*c,6*c)
        s.u3=blk(6*c+4*c,4*c);s.u2=blk(4*c+2*c,2*c);s.u1=blk(2*c+c,c);s.o=nn.Conv2d(c,3,1)
    def forward(s,x):
        a=s.a(x);b=s.b(F.max_pool2d(a,2));c=s.c(F.max_pool2d(b,2));d=s.d(F.max_pool2d(c,2))
        c=s.u3(torch.cat([c,F.interpolate(d,size=c.shape[2:])],1));b=s.u2(torch.cat([b,F.interpolate(c,size=b.shape[2:])],1));a=s.u1(torch.cat([a,F.interpolate(b,size=a.shape[2:])],1))
        return torch.sigmoid(s.o(a))
def inp(x,m):return torch.cat([x*(1-m),m],1)
if __name__=='__main__':
    EP=int(sys.argv[1]);m=U();opt=torch.optim.AdamW(m.parameters(),2e-3);n=len(X);bs=16
    sch=torch.optim.lr_scheduler.OneCycleLR(opt,2e-3,total_steps=EP*(n//bs));t0=time.time()
    mv=mask(100);xv=Xv.float()/255
    for ep in range(EP):
        p=torch.randperm(n)
        for i in range(0,n-bs+1,bs):
            x=X[p[i:i+bs]].float()/255;mk=mask(bs)
            if np.random.rand()<.5:x=x.flip(3)
            o=m(inp(x,mk));loss=(F.l1_loss(o*mk,x*mk,reduction='sum')/mk.sum().clamp(min=1))+0.2*F.l1_loss(o*(1-mk),x*(1-mk))
            opt.zero_grad();loss.backward();opt.step();sch.step()
        m.eval()
        with torch.no_grad():
            o=m(inp(xv,mv));l=(F.l1_loss(o*mv,xv*mv,reduction='sum')/mv.sum()).item()
            mean=(xv*(1-mv)).sum((2,3),keepdim=True)/(1-mv).sum((2,3),keepdim=True);b=(F.l1_loss(mean*mv,xv*mv,reduction='sum')/mv.sum()).item()
        m.train();print(ep,round(loss.item(),4),'val L1',round(l,4),'base cor media',round(b,4),int(time.time()-t0),flush=True)
        torch.save(m.state_dict(),'inp.pt')
