# The downloaded cars: which part is which material, and the real car's size in metres (length, height, and lateral scale kx).
import numpy as np
def van(p,C,m): # solid cargo sides and the pre-2008 nose, which tools/owned_cars.mjs draws
    lab=np.full(len(C),m,dtype=object)
    if m in ('glass','black'): lab[(C[:,2]<.36)&(C[:,2]>-2.2)&(abs(C[:,0])>.6)]='paint'
    if m!='paint' and m!='glass': lab[(C[:,2]>2.30)&(C[:,1]>.72)&(C[:,1]<1.30)]='skip'
    return lab
def longer(W): # the extended body carries its extra length behind the rear arch
    u=W[:,2]; W[:,2]=u+.375*np.clip((u-4.84)/.45,0,1); return W
CARS={
 'aries': dict(file='low_poly_game_ready_car_-_dodge_aries_k_sedan',L=4.53,H=1.345,kx=1.365,mat=[
   (r'^car_body','paint'),(r'black_rubber','clad'),(r'Holder_Steel','chrome'),(r'Divider','chrome'),(r'front_light_body','bucket'),(r'black_grill','dark'),(r'steel_grill','chrome'),(r'front_light_main','beam'),(r'Orange','amber'),(r'front_light_plastic','bucket'),(r'dark_red','redDim'),(r'rare_light_red','red'),(r'light_gray','rev'),(r'Door_handle|door_handles','chrome'),(r'^windows','glass'),(r'mirror_bosy','paint'),(r'Mirror_Screen','gloss'),(r'Tires|Rims|bolt','skip')]),
 'galant': dict(file='mitsubishi_galant_8',L=4.765,H=1.415,kx=1.0,dense=1,h=[.013,.075,.22],mat=[
   (r'Object_(29|3\d|4\d|5\d|6\d|7\d|8\d)$','skip'),(r'body_color','paint'),(r'^Glass.*Object_8$','glass'),(r'^Glass','clear'),(r'chrome','chrome'),(r'blue_diode','beam'),(r'red_glass','red'),(r'nostrils','dark'),(r'badge','chrome'),(r'black_matte','clad'),(r'turn_signal|orange','amber'),(r'red_light_bulb','red'),(r'rear_white','rev'),(r'Leather','seat')]),
 'mini': dict(file='wip_mini_cooper_r53',L=3.655,H=1.416,kx=.853,dense=1,h=[.010,.06,.20],mat=[
   (r'Plane','skip'),(r'Circle.00[123]_0','skip'),(r'Material.005|WIndows','glass'),(r'Circle_0','paint')]),
 'e250': dict(file='ford_econoline_e-series',L=5.635,H=2.11,kx=.975,tri=van,fix=longer,mat=[
   (r'Rims|Tires|Number_Plate','skip'),(r'Base','paint'),(r'Glass_Border','black'),(r'Glass','glass'),(r'Plastic','clad'),(r'Dark','dark'),(r'Metal','satin'),(r'Logo','blue'),(r'Emblem','satin'),(r'Front_Light','beam'),(r'_Indicator$','amber'),(r'Tail_Ind|Brake','red'),(r'Revers','rev')]),
}
