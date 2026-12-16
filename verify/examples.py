"""Незалежна перевірка чисел у js/data-examples.js."""
import numpy as np, heapq
from scipy.linalg import solve_continuous_are as care, expm
from scipy.optimize import minimize
from scipy.signal import ss2tf
ok=lambda n,a,b,t=1e-6:print(('ok  ' if np.allclose(a,b,atol=t) else 'BAD ')+n)
M=lambda *r:np.array(r,float)
A=M([0,1],[-6,-5]);ok('ode2ss',ss2tf(A,M([0],[2]),M([1,0]),[[0]])[0],[[0,0,2]]);ok(' poles',sorted(np.linalg.eigvals(A)),[-3,-2])
n,d=ss2tf(M([0,1],[-2,-3]),M([0],[1]),M([3,1]),[[0]]);ok('ss2tf',np.r_[n[0],d],[0,1,3,1,3,2])
f=lambda x,u:np.array([x[1],-10*np.sin(x[0])-2*x[1]+2*u]);xp=np.array([np.pi,0]);e=1e-6
J=np.array([(f(xp+e*v,0)-f(xp-e*v,0))/2/e for v in np.eye(2)]).T;ok('linearize',J,[[0,1],[10,-2]],1e-5);ok(' Ad',np.eye(2)+.1*J,[[1,.1],[1,.8]],1e-5);ok(' root',max(np.linalg.eigvals(J)),-1+11**.5,1e-5)
E=expm(M([0,1,0],[0,0,.5],[0,0,0])*.2);ok('zoh',E[:2],[[1,.2,.01],[0,1,.1]])
t=np.arange(500)/60;ok('nyquist',np.cos(2*np.pi*130*t),np.cos(2*np.pi*10*t))
H=M([2,4,0,0],[1,6,1,0],[0,2,4,0],[0,1,6,1]);ok('hurwitz',[np.linalg.det(H[:i,:i]) for i in (1,2,3,4)],[2,8,28,28]);ok(' stable',max(np.roots([1,2,6,4,1]).real)<0,True)
ok('hurwitzK',np.roots([1,6,8,48])[np.argmax(np.roots([1,6,8,48]).real)].real,0);ok(' inner',max(np.roots([1,6,8,47.9]).real)<0<max(np.roots([1,6,8,48.1]).real),True)
X=lambda w:np.polyval([1,3,4,6],1j*w);ok('mikhailov',[X(w) for w in(0,1,2**.5,2,3)],[6,3+3j,2*2**.5*1j,-6,-21-15j]);ok(' stable',max(np.roots([1,3,4,6]).real)<0,True)
W=lambda s:3/(s*(s+1)*(s+3));ok('gm',W(1j*3**.5),-.25)
w=4*2**.5/(2j*(2j+2));ok('pm',[abs(w),np.degrees(np.angle(w))],[1,-135])
A=M([1,2],[0,3]);B=M([1],[1]);C=M([1,0]);ok('kalman',[np.linalg.matrix_rank(np.c_[B,A@B]),np.linalg.matrix_rank(np.r_[C,C@A])],[1,2])
P=M([0,0],[3,4],[9,12],[9,15]);ok('path',np.linalg.norm(np.diff(P,axis=0),axis=1).sum(),18)
ok('trap',[10/2+2/1],[7]);ok('obstacle',4+2*1.9+10+(20-4-2*(4-.01)/2-1)/2,23.305)
def ast():
    ob={(2,1)};q=[(0,(0,1))];D={(0,1):0}
    while q:
        g,(x,y)=heapq.heappop(q)
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                n=(x+dx,y+dy)
                if n==(x,y) or not(0<=n[0]<4 and 0<=n[1]<3) or n in ob or(dx and dy and((x+dx,y) in ob or(x,y+dy) in ob)):continue
                c=g+(1.4 if dx and dy else 1)
                if c<D.get(n,9e9)-1e-9:D[n]=c;heapq.heappush(q,(c,n))
    return D[3,1]
ok('astar',ast(),4.4)
qn=M([2,2])[0]+M([4,3])[0]/5;ok('rrt',np.r_[qn,2+np.linalg.norm(qn-[2,0]),np.linalg.norm(qn),np.linalg.norm(qn-[3.1,3])],[2.8,2.6,4.72,3.82,.5],.005)
ok('bang',[.5*4*1**2+4*2-.5*2*4,4*1-2*2],[6,0])
I=0;pe=None;o=[]
for e in(3,2,0):I+=.5*e;o.append(np.clip(2*e+I+(0 if pe is None else e-pe),-5,5));pe=e
ok('pid',o,[5,5,.5]);ok('zn',[.6*8,1.125*4,.1*16,1.2*3.9/.6,.6*3.9/.36,.6*3.9],[4.8,4.5,1.6,7.8,6.5,2.34])
ok('lqr1',care(M([3]),M([1]),M([4]),M([.25])),2)
B=M([0],[.5]);P=care(M([0,1],[0,0]),B,np.diag([4.,1]),M([1]));ok('lqr2',P,[[6,4],[4,6]]);ok(' k',-B.T@P,[[-2,-3]])
h=np.maximum(0,M([2,1],[-1,-2])@[.5,-1]+.5);ok('nn',h@[4,3]-1,7)
x=np.array([3.,-2]);v=.5*np.array([1,0])+2*np.array([.5,.5])*([1,-1]-x)+2*np.array([.25,.5])*([0,1]-x);ok('pso',np.r_[v,x+v],[-3,4,0,2])
ok('fof',[1e4*.2+2,1e10*np.hypot(.03,.04)],[2002,5e8],1)
J=lambda u:4+u[0]**2+(2+u[0])**2+u[1]**2+(2+u[0]+u[1])**2
ok('mpc',[*minimize(J,[0,0]).x,J([-1.2,-.4])],[-1.2,-.4,6.4],1e-4);r=minimize(J,[0,0],bounds=[(-1,None)]*2);ok(' bounds',[*r.x,r.fun],[-1,-.5,6.5],1e-4)
