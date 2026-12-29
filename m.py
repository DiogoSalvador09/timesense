from PIL import Image
D='C:/Users/diogo/AppData/Local/Temp/claude/53293023dc29ecdf/699aa326-cb45-4cb2-ab5e-3dbddbf29439/images/'
for n in '12':
    im=Image.open(D+n+'.png').convert('L');w,h=im.size;p=im.load();print(n,w,h)
    x0,y0=(108,66) if n=='1' else (70,30);x1=w-8 if n=='1' else w
    print('rows',[(y,sum(p[x,y]>90 for x in range(x0,x1))) for y in range(y0,h)])
    print('cols',[(x,sum(p[x,y]>90 for y in range(y0,h))) for x in range(x0,x1)])
    im.crop((x0,y0,x1,h)).resize(((x1-x0)*8,(h-y0)*8),0).save(f'm{n}.png')
