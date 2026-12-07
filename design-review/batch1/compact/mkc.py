import glob,os,re
for f in sorted(glob.glob('/home/user/twiqo/design-review/batch1/[0-3][0-9]_*.html')):
    s=open(f).read()
    s=s.replace('href="mock.css"','href="../mock.css"').replace('src="mock.js"','src="../mock.js"').replace('"../current/','"../../current/').replace("'../current/","'../../current/").replace('../../docs/','../../../docs/')
    n=os.path.basename(f)
    fill=any(n.startswith(p) for p in ('01_','02_','03_','07_','09_','14_','18_','19_'))
    s=s.replace('</head>','<link rel="stylesheet" href="compact.css">'+('<script src="fill.js"></script>' if fill else '')+'</head>',1)
    open('/home/user/twiqo/design-review/batch1/compact/'+os.path.basename(f),'w').write(s)
print('ok')
