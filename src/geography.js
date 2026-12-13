export function roomAt(x,z){
  if(z<-31)return x<0?'Berry Bakery':'Bubble Bay'
  if(z>-10)return 'Lantern Castle'
  if(z>-15.72&&Math.abs(x)<4)return 'The Crossroads'
  return x<0?'Honey Hollow':'Moonlight Grove'
}
