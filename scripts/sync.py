"""Copy the shared app from the claude.ai version (../weeknight) and make the phone page.

The app code (app.js, data.js) is the same in both versions. The phone page adds the
web-app manifest, home-screen icons, safe-area layout and platform.js, which stands in
for claude.ai's storage and Claude access. Run from the repository root:
    python3 scripts/sync.py
"""
import pathlib, re, shutil, sys

root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / 'weeknight'
for f in ('app.js', 'data.js'):
    shutil.copy(src / f, root / f)

html = (src / 'index.html').read_text()
head = '''<meta name="theme-color" content="#2a1a2e">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Weeknight">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
'''
html = html.replace('<meta name="viewport" content="width=device-width, initial-scale=1">',
                    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' + head, 1)
html = re.sub(r'<meta name="claude:search"[^>]*>\n', '', html)
html = html.replace('<script src="data.js"></script>', '<script src="platform.js"></script>\n<script src="data.js"></script>', 1)
css = ('.band{padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}\n'
       'main{padding-bottom:max(64px,env(safe-area-inset-bottom,0px))}\n'
       'html{-webkit-tap-highlight-color:transparent}\n</style>')
html = html.replace('</style>', css, 1)
assert 'platform.js' in html and 'manifest.webmanifest' in html
(root / 'index.html').write_text(html)
print('synced from', src)
