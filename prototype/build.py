src=open('src.html').read(); p=open('parser.js').read()
open('index.html','w').write(src.replace('/*PARSER*/',p))
