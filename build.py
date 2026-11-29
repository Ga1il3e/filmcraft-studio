"""Build dist/index.html: one self-contained page (libraries bundled, no CDN at runtime except Google Fonts)."""
import re, subprocess
src = open('index.html', encoding='utf-8').read()
app = re.search(r'<script type="module">(.*)</script>', src, re.S).group(1)
open('src/app.js', 'w', encoding='utf-8').write(app)
subprocess.run(['npx', 'esbuild', 'src/app.js', '--bundle', '--minify', '--format=esm', '--target=es2020', '--outfile=dist/app.js', '--log-level=warning'], check=True)
js = open('dist/app.js', encoding='utf-8').read().replace('</script', '<\\/script')
out = re.sub(r'<script type="importmap">.*?</script>\n', '', src, flags=re.S)
out = re.sub(r'<script type="module">.*</script>', lambda m: '<script type="module">' + js + '</script>', out, flags=re.S)
open('dist/index.html', 'w', encoding='utf-8').write(out)
print('dist/index.html', len(out) // 1024, 'KB')
