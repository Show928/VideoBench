// Deterministic AVC Main CAVLC motion fields. The long-term IDR plate
// is reference 0 for every P slice, so motion never accumulates blur.
#include <bits/stdc++.h>
using namespace std;
struct Bits{
 vector<unsigned char> buf; int count=0;
 void bit(int b){if(count%8==0)buf.push_back(0);buf.back()|=(b&1)<<(7-count%8);count++;}
 void fixed(int x,int n){while(n)bit(x>>--n);}
 void ue(int x){int n=31-__builtin_clz(x+1);fixed(x+1,2*n+1);}
 void se(int x){ue(x>0?2*x-1:-2*x);}
 void flush(){bit(1);while(count%8)bit(0);fwrite("\0\0\1\x41",1,4,stdout);
 int z=0;for(auto v:buf){if(z==2&&v<4){putchar(3);z=0;}putchar(v);z=v==0?z+1:0;}}
};
struct V{int x=0,y=0;bool zero()const{return !x&&!y;}};
int med(int a,int b,int c){return a+b+c-min({a,b,c})-max({a,b,c});}
int main(int argc,char**argv){
 if(argc!=6)return 1;
 int id=atoi(argv[1]),k=atoi(argv[2]),fps=atoi(argv[3]),start=atoi(argv[4]),duration=atoi(argv[5]);
 int w=120*k,h=1080*k/16;
 vector<V> field(w*h);
 for(int f=1;f<fps*duration;f++){
  int n=start*fps+f;double t=double(f)/fps;
  fill(field.begin(),field.end(),V{});
  auto rect=[&](int x,int y,int width,int height,double dx,double dy){
    V v{int(round(dx*4)),int(round(dy*4))};
    for(int r=y;r<y+height;r+=16)fill_n(field.begin()+r/16*w+x/16,width/16,v);
  };
  for(int j=0;j<16;j++){
   int b=!!(n&(32768>>j));
   rect(w*8+j*32,32,32,32,(16+b-j)*32,0);
   if(id==14)rect((80+j*64)*k,368*k,48*k,112*k,(1040+64*b-64*j)*k,0);
  }
  if(id==9){
   double a=fmod(t*150,48)*k;
   for(int x:{120,1184})rect(x*k,176*k,640*k,688*k,-a,0);
   rect(720*k,352*k,560*k,192*k,-sin(t*2*M_PI)*192*k,0);
  }
  if(id==10){
   // Sample the closest equivalent spoke from the wheel.
   double a=-fmod(t*2*M_PI*.6,M_PI/9),s=sin(a),c=cos(a);
   for(int y=224*k;y<800*k;y+=16)for(int x=352*k;x<944*k;x+=16){
    int u=x+8-650*k,v=y+8-510*k;
    if(u*u+v*v<284*284*k*k)rect(x,y,16,16,u*(c-1)-v*s,v*(c-1)+u*s);
   }
   // Copy an intact moving square into a uniform lane.
   rect(96*k,752*k,128*k,128*k,160*k,0);
   int x=round((96+fmod(t*310,1584))*k/16)*16;
   rect(x,752*k,128*k,128*k,96*k-x,0);
  }
  if(id==11||id==13){
   for(int j=0;j<5;j++){
    double a=t*(id==11?.7:2.3)*(j+1);
    rect(176*k,(144+160*j)*k,1536*k,144*k,96*k*sin(a),18*k*sin(a*2));
   }
  }
  if(id==15){
   rect(80*k,160*k,720*k,688*k,0,-fmod(t*31,8)*k);
   int shift=int(740*k*(1-cos(t*2.0))/32)*16;
   rect(1024*k,160*k,720*k,48*k,0,64*k);
   // Long displacements are horizontal for the marker, vertical for this lane.
   rect(1024*k,160*k+shift,720*k,48*k,0,-shift);
  }
  int lo=0;
  for(int end:{4*w,(h/2)*w,w*h}){
   Bits b;b.ue(lo);b.ue(0);b.ue(0);b.fixed(f,4);
   b.bit(1);b.ue(0); // one active reference
   b.bit(1);b.ue(2);b.ue(0);b.ue(3); // select long-term plate
   if(id==12&&lo){
    double fade=min({1.,t/1.1,(duration-t)/1.1});bool flash=t>3.1&&t<3.3;
    int scale=flash?0:round(64*fade);
    b.ue(6);b.ue(6);b.bit(1);b.se(scale);b.se(flash?117:round(16*(1-fade)));
    b.bit(1);for(int j=0;j<2;j++){b.se(scale);b.se(min(127,128-2*scale));}
   }else{b.ue(0);b.ue(0);b.bit(0);b.bit(0);}
   b.bit(0);b.se(0);b.ue(1);
   int run=0;
   for(int i=lo;i<end;i++){
    bool left=i%w,up=i>=lo+w;
    V a=left?field[i-1]:V{},u=up?field[i-w]:V{},c=up?field[i-w+(i%w==w-1?-1:1)]:V{},v=field[i];
    V p=up?V{med(a.x,u.x,c.x),med(a.y,u.y,c.y)}:a;
    V skip=a.zero()||u.zero()?V{}:p;
    if(skip.x==v.x&&skip.y==v.y){run++;continue;}
    b.ue(run);run=0;b.ue(0);b.se(v.x-p.x);b.se(v.y-p.y);b.ue(0);
   }
   if(run)b.ue(run);
   b.flush();lo=end;
  }
 }
}
