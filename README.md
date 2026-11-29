# FilmCraft Studio

Internal review and approval app for FilmCraft's clinic videos and daily posters.

- `index.html`: the app source (Preact + htm, Supabase JS). Edit this.
- `python3 build.py`: bundles everything into `dist/index.html`, one self-contained file to host anywhere static.
- Database: Supabase project `filmcraft-admin` (jwxrohqrbskfvfswzqpw). The key in the page is the publishable key; access is enforced by row-level security (members only, admins write).
- Files: Google Drive `FilmCraft-Library`, filled by `E:\FilmCraft\Projects\_tools\filmcraft_sync.py` on the clinic PC.
